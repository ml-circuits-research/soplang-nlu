"""brainVSS B2, the guided score (DESIGN section 5): the candidate circuit's grouping is replayed (its moves, by
to-moves.mjs), the B1 route book places every star with its drawings, keys read as the candidate has them (the pair
drawing, the beacon and the kind track read the candidate's earlier keys), and what it builds is compared with the
candidate's compiled S*. Per circuit:
  derivable        1 when the oracle derives the circuit's moves (else every other feature is 0)
  cos_min/mean     per-wire cosine between C~_X (the route book's voted addresses) and C*_X (the candidate's keys)
  lp_min/mean      log-probability the route book gives each star's key in the candidate
  n_diff, sh_diff  stars whose key the route book would choose differently (number, share)
  gap_max          largest log-probability gap between the route book's choice and the candidate's key
  agree_min        lowest drawing agreement on the candidate's key (mean over the five drawings of each one's own
                   log-probability of that key)
  resid_max        largest residual: 1 - cos(C~_X, C^_X), C^_X compiled from the keys the route book reads itself
  n_wires, log_words
  python features.py <route book run dir> <moves.jsonl> <stations,...> <out.jsonl> [--device cpu|cuda] [--threads 2] [--bs 256]
     [--timing N]  (CPU: also score N circuits one at a time, the per-circuit time)
"""
import argparse, json, math, os, sys, time
import numpy as np, torch
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, '/home/salboaie/work/sopworlds/soplang-nlu/strategies/rvss/model'); sys.path.insert(0, os.path.join(HERE, '..', 'b1'))
import train as T          # brainVSS b1/train.py (before prep: prep puts rVSS's model folder first on the path)
import prep as P

FEATS = ['derivable', 'cos_min', 'cos_mean', 'lp_min', 'lp_mean', 'n_diff', 'sh_diff', 'gap_max', 'agree_min', 'resid_max', 'n_wires', 'log_words']
# --beacon (the owner's hypothesis: the beacon signals confidence): the beacon drawing's own reading of each star against
# the vote: stars where its own key differs from the voted key (number, share, any), where it differs from the candidate's
# key (number), its own margin (min, mean) and its own log-probability of the candidate's key (min)
BEACON = ['bc_diff_n', 'bc_diff_sh', 'bc_diff_any', 'bc_diffcand_n', 'bc_margin_min', 'bc_margin_mean', 'bc_lpcand_min']


def build(lines, post, prefix):
    msgs, W, R, toks, posts, keep = [], [], [], [], [], []
    vocab = {}
    for li, o in enumerate(lines):
        if not o.get('moves'): continue
        try: wires, rows, bad = P.message_rows(o)
        except Exception: continue
        mi = len(msgs); w0 = len(W); t0 = len(toks); r0 = len(R)
        pp = post.get(chr(1).join(o['words'])); Pm = np.zeros((len(o['words']), P.NST), np.float16)
        if pp is not None and len(pp) == len(o['words']):
            for i, lst in enumerate(pp):
                for j, v in lst: Pm[i, j] = v
        posts.append(Pm)
        for w in o['words']: toks.append(vocab.setdefault(w, len(vocab)))
        msgs.append((t0, len(o['words']), w0, len(wires), r0, len(rows), 1, 0))
        for par, d, t, tf, s, op, amb in wires: W.append((mi, -1 if par < 0 else w0 + par, d, t, tf, s, op, amb))
        for X, p, styp, k, i, prev, cw, cl in rows: R.append((mi, w0 + X, p, styp, k, i, -1 if prev < 0 else r0 + prev, -1 if cw < 0 else w0 + cw, cl))
        keep.append(li)
    np.savez(prefix + '.npz', msgs=np.array(msgs, np.int64), wires=np.array(W, np.int64), rows=np.array(R, np.int64), toks=np.array(toks, np.int64), post=np.concatenate(posts))
    json.dump(list(vocab), open(prefix + '.vocab.json', 'w'))
    return keep


def load_rb(run, extra_words, dev):
    ck = torch.load(run + '/model.pt', map_location=dev, weights_only=False); args = ck['args']; words = ck['words']
    vi = {w: i for i, w in enumerate(words)}
    for w in extra_words: vi.setdefault(w, len(vi))
    Wst = torch.as_tensor(T.word_stars(list(vi), args['D'])).to(dev)
    rb = T.RouteBook(args['D'], Wst, M=args['M'], drop=[x for x in args['drop'].split(',') if x], dist=not args['no_dist'],
                     beacon_kind=args.get('beacon_kind', False), beacon_filled=args.get('beacon_filled', False), beacon_raw=args.get('beacon_raw', False)).to(dev)
    sd = ck['rb']; sd['W'] = Wst; rb.load_state_dict(sd); rb.eval()
    return rb, vi


def score_batch(rb, b, beacon=False):
    """-> (nmsg, len(FEATS)-1) features of the derivable circuits of one batch"""
    y = b['y']; nm = int(b['msg'].max().item()) + 1
    lg, cos, _, alone, addr = rb(b, y, want_cos=True, alone=True, want_addr=True)
    lp = torch.log_softmax(lg, -1); ok = y >= 0; yc = y.clamp_min(0)
    lpy = lp.gather(1, yc[:, None])[:, 0]; best = lp.max(1).values; diff = (lp.argmax(1) != y) & ok
    la = torch.log_softmax(alone, -1).gather(2, yc[:, None, None].expand(-1, alone.shape[1], 1))[:, :, 0]
    agree = la.clamp_min(-30).mean(1)
    rcos, _ = rb.wire_cos(b, addr, lp.argmax(1))
    m, wm = b['msg'], b['wmsg']
    inf = torch.full((nm,), float('inf'), device=y.device)
    def smin(v, idx, sel): return inf.clone().scatter_reduce(0, idx[sel], v[sel], 'amin')
    def smax(v, idx, sel): return (-inf).clone().scatter_reduce(0, idx[sel], v[sel], 'amax')
    def smean(v, idx, sel):
        s = torch.zeros(nm, device=y.device).index_add(0, idx[sel], v[sel]); c = torch.zeros(nm, device=y.device).index_add(0, idx[sel], torch.ones_like(v[sel]))
        return s / c.clamp_min(1)
    allw = torch.ones_like(cos, dtype=torch.bool)
    nst = torch.zeros(nm, device=y.device).index_add(0, m, ok.float())
    ndiff = torch.zeros(nm, device=y.device).index_add(0, m, diff.float())
    nw = torch.zeros(nm, device=y.device).index_add(0, wm, torch.ones_like(cos))
    nwords = torch.zeros(nm, device=y.device).index_add(0, m, ((b['st'] == 4) & ok).float())
    cols = [smin(cos, wm, allw), smean(cos, wm, allw), smin(lpy, m, ok), smean(lpy, m, ok), ndiff, ndiff / nst.clamp_min(1),
            smax(best - lpy, m, ok), smin(agree, m, ok), smax(1 - rcos, wm, allw), nw, torch.log1p(nwords)]
    if beacon:
        bl = torch.log_softmax(alone[:, 4], -1); bk = bl.argmax(1); b2 = bl.topk(2, -1).values; bm = (b2[:, 0] - b2[:, 1]).clamp(0, 50)
        bd = ((bk != lp.argmax(1)) & ok).float(); bdc = ((bk != y) & ok).float()
        nbd = torch.zeros(nm, device=y.device).index_add(0, m, bd)
        cols += [nbd, nbd / nst.clamp_min(1), (nbd > 0).float(), torch.zeros(nm, device=y.device).index_add(0, m, bdc),
                 smin(bm, m, ok), smean(bm, m, ok), smin(bl.gather(1, yc[:, None])[:, 0].clamp_min(-50), m, ok)]
    f = torch.stack(cols, 1)
    return torch.nan_to_num(f, nan=0.0, posinf=0.0, neginf=0.0)


def main():
    ap = argparse.ArgumentParser(); ap.add_argument('run'); ap.add_argument('moves'); ap.add_argument('stations'); ap.add_argument('out')
    ap.add_argument('--device', default='cpu'); ap.add_argument('--threads', type=int, default=2); ap.add_argument('--bs', type=int, default=256)
    ap.add_argument('--timing', type=int, default=0); ap.add_argument('--beacon', action='store_true')
    a = ap.parse_args()
    torch.set_num_threads(a.threads); dev = torch.device(a.device)
    post = {}
    for f in a.stations.split(','):
        for l in open(f): o = json.loads(l); post[o['key']] = o['post']
    lines = [json.loads(l) for l in open(a.moves)]
    prefix = os.path.splitext(a.out)[0] + '-set'
    keep = build(lines, post, prefix)
    vocab = json.load(open(prefix + '.vocab.json'))
    rb, vi = load_rb(a.run, vocab, dev)
    D = T.Data(prefix, vi)
    names = FEATS + (BEACON if a.beacon else [])
    F = np.zeros((len(lines), len(names)), np.float32)
    t0 = time.time()
    with torch.no_grad():
        for s in range(0, D.n, a.bs):
            b = D.batch(np.arange(s, min(D.n, s + a.bs)), dev)
            F[np.array(keep[s:s + a.bs]), 1:] = score_batch(rb, b, a.beacon).cpu().numpy()
    F[np.array(keep), 0] = 1
    batch_s = time.time() - t0
    timing = None
    if a.timing:
        with torch.no_grad():
            ts = []
            for i in range(min(a.timing, D.n)):
                t1 = time.perf_counter(); b = D.batch(np.array([i]), dev); score_batch(rb, b); ts.append(time.perf_counter() - t1)
        timing = {'circuits': len(ts), 'ms median': round(1000 * float(np.median(ts)), 2), 'ms mean': round(1000 * float(np.mean(ts)), 2), 'ms p90': round(1000 * float(np.percentile(ts, 90)), 2)}
    with open(a.out, 'w') as fo:
        for o, f in zip(lines, F):
            r = {k: v for k, v in o.items() if k not in ('words', 'gaps', 'moves')}
            r['features'] = [round(float(x), 5) for x in f]
            fo.write(json.dumps(r) + '\n')
    info = {'circuits': len(lines), 'derivable': len(keep), 'device': a.device, 'threads': a.threads, 'seconds (batched)': round(batch_s, 1),
            'ms per circuit (batched)': round(1000 * batch_s / max(1, len(keep)), 2), 'one at a time': timing, 'features': names, 'route book': a.run}
    json.dump(info, open(a.out + '.info.json', 'w'), indent=1); print(json.dumps(info))


if __name__ == '__main__':
    main()
