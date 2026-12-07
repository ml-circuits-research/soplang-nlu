"""brainVSS root cause: is the close gate short of information, or of a scorer that can use it?

A plain two-layer network (not part of any design: a measuring instrument) is trained to take the close decision
(close the wire on top before this word, or stay) from the SAME information E1c's close gate gets, read from the same
training records and the same trained E1c kinds, and is compared with E1c's own gate on the fresh-f records:
  A  what the gate sees: the kinds (posteriors) of the incoming word, of the opener, previous member and last child of
     the wire X on top, of its holder H and of the next ancestor; their keys; the empty keys of X, H, ancestor; the types;
     the distances; the next two words' kinds; the count of stars held aside
  B  A plus what rVSS's view has and the gate has not: the kinds of the words -3..+4 around the incoming word, the last
     three members of X before the previous one (kind and key), how many wires were already closed at this word, whether
     the wire asked just received a closed wire, and the number of open wires above the message level (1, 2, 3+)
If A reads much better than the gate, the information is there and the gate's scorer loses it; if only B does, the
view is short; if neither, the kinds (or the task) are the limit.

  python probe.py <run dir> <out.json> [--train-messages 15000] [--epochs 4]
         [--kinds-from <rVSS run dir>] [--no-piy] [--verify 20]
--kinds-from: the word kinds (both posteriors: the 64 first-level kinds pi and the 64 second-level K2 kinds pi2) are the
  held-out rVSS's (strategies/rvss/model/net.py VSA.kinds: its fixed word stars from the word strings, core.Stars.f, and
  the same station-HMM posteriors E1 reads), not E1c's; rVSS has no pseudo-word </s>: no window reaches it and its own
  kinds are zeros (rVSS's "no token"); rVSS has no gap (punctuation) stars. The closed-child kinds piY stay E1c's.
--no-piy: the closed-child kinds piY are zeros (how much they matter).
--verify N: with --kinds-from, check on the first N fresh-f messages that the kinds computed here equal what rVSS's own
  reading code computes from the words (decode.py VSAScorer.kinds), with the station posteriors of the files and of E1's
  records (stored as float16).
"""
import os as _os, sys as _sys
_sys.path.insert(0, _os.path.join(_os.path.dirname(_os.path.abspath(__file__)), '../../../../lib'))
from local_paths import LOCAL_DATA  # noqa: E402  (lib/local_paths.py: the local data and runs folders)
import sys, json, argparse, time
import numpy as np, torch, torch.nn as nn
sys.path.insert(0, 'strategies/rvss/model'); sys.path.insert(0, 'strategies/brainvss/e1')
import train as T
from model import E1, Data, word_stars, gap_stars, polar, NK
from prep import K, C_KIND, C_LAB, C_X, C_NB, C_STOK, C_CUR, C_XT, C_OPEN, C_DPOS, C_PS, C_NHELD, C_H, C_HNB, C_HDPOS, C_HXT, C_HOPEN, C_A, C_ANB, C_AXT, C_AOPEN, C_MSG


def load_rvss(run, vocab):
    """the held-out rVSS's kind machinery (net.VSA) with its word stars for the words of an E1 vocabulary"""
    from core import Stars
    from net import VSA
    ck = torch.load(run + '/model.pt', map_location='cpu', weights_only=False); a = ck['args']; D = a['D']
    S = Stars(D); W = torch.as_tensor(np.stack([S.f(w) for w in vocab]))
    v = VSA(len(ck['labels']), D, a['C'], a['P'], torch.zeros(1, D, dtype=torch.complex64), W, torch.as_tensor(S.phi_s), torch.as_tensor(S.perm),
            sit=a.get('sit', 0), lex=a.get('lex', False), k2=a.get('k2', 0), hmm=25 if a.get('hmm') else 0, view=a.get('view', 2), rb=a.get('rb', 0), path=a.get('path', 0))
    v.load_state_dict({k: x for k, x in ck['state'].items() if k not in ('wordstars', 'atomstars')}, strict=False); v.eval()
    assert v.k2 and v.hmm and not v.lex
    return v


def rvss_kinds(v, wid, left, right, post):
    """rVSS's (pi, pi2, kap) of a batch's tokens; E1's token runs end with the pseudo-word </s> (right == 0), which rVSS
    has not: the windows end at the last word (right - 1) and the rows of </s> are zeros"""
    r = right - 1
    with torch.no_grad():
        kap, pi = v.kinds(wid, left, r, post.float()); kap = kap[:-1]
        kap1 = pi.to(torch.complex64) @ torch.polar(torch.ones_like(v.K), v.K); n = len(wid); ar = torch.arange(n); x2 = 0
        for j, d in enumerate(range(-3, 4)):
            ok = ((left >= -d) if d < 0 else (r >= d) if d > 0 else torch.ones_like(left, dtype=torch.bool))[:, None]
            x2 = x2 + v.lam2[j] * kap1[(ar + d).clamp(0, n - 1)][:, v.rho[j]] * ok
        x2 = x2 / x2.abs().clamp_min(1e-6)
        pi2 = torch.softmax(v.beta_k2 * (x2 @ torch.polar(torch.ones_like(v.K2), v.K2).conj().T).real / v.D, -1)
    end = (right == 0)[:, None]
    return pi * ~end, pi2 * ~end, kap


def verify(v, run, D, nmsg):
    """kinds computed here (E1's records: word ids, float16 posteriors) against rVSS's own reading code (words, posteriors
    of the station files) on the first nmsg messages of D"""
    import importlib.util
    sp = importlib.util.spec_from_file_location('rvss_decode', 'strategies/rvss/model/decode.py')
    dec = importlib.util.module_from_spec(sp); sp.loader.exec_module(dec)
    ck = torch.load(run + '/model.pt', map_location='cpu', weights_only=False); sc = dec.VSAScorer(ck)
    b = D.batch(np.arange(nmsg), 'cpu'); wid, right = b['wid'], b['right']
    ends = torch.nonzero(right == 0)[:, 0].tolist(); starts = [0] + [e + 1 for e in ends[:-1]]
    msgs = [[D.vocab[int(t)] for t in wid[s:e]] for s, e in zip(starts, ends)]
    keys = {'\u0001'.join(ws) for ws in msgs}; st = {}
    for f in ck['args']['hmm'].split(','):
        for line in open(f):
            o = json.loads(line)
            if o['key'] in keys: st[o['key']] = o['post']
    _, _, kap = rvss_kinds(v, wid, b['left'], right, b['post'])
    dp = []
    for s, e, ws in zip(starts, ends, msgs):
        P = np.zeros((len(ws) + 1, 25), np.float32)
        for i, lst in enumerate(st['\u0001'.join(ws)]):
            for j, p in lst: P[i, j] = p
        dp.append(P)
    _, _, kap_x = rvss_kinds(v, wid, b['left'], right, torch.as_tensor(np.concatenate(dp)))
    d16, d32, dpost, mag = 0.0, 0.0, 0.0, 0.0
    for k, (s, e, ws) in enumerate(zip(starts, ends, msgs)):
        ref = torch.as_tensor(sc.kinds(ws, dp[k][:-1])[:-1])          # rVSS's reading code: words -> kinds
        d16 = max(d16, float((kap[s:e] - ref).abs().max())); d32 = max(d32, float((kap_x[s:e] - ref).abs().max()))
        dpost = max(dpost, float((b['post'][s:e].float() - torch.as_tensor(dp[k][:-1])).abs().max())); mag = max(mag, float(ref.abs().max()))
    r = {'messages': len(msgs), 'words': sum(map(len, msgs)), 'max |kind star here - rVSS decode.py|, posteriors of the station files': d32,
         'max |kind star here - rVSS decode.py|, posteriors of E1 records (float16)': d16, 'max |E1 record posterior - station file posterior|': dpost,
         'max |kind star| (scale)': mag, 'example': ' '.join(msgs[0])}
    print('verify', r, flush=True)
    return r


def feats(m, b, extra, R=None, nopiy=False):
    """features of the CLOSE records of a batch -> (A, B extras, label, E1c gate right, mask info)
    R: rVSS's kind machinery (load_rvss) in place of E1c's word kinds; nopiy: closed-child kinds are zeros"""
    with torch.no_grad():
        if extra: out = T.forward(m, b, want_cos=False)                 # fresh f: E1c's own gate is needed too
        else:
            kap_, pi_ = m.kinds(b['wid'], b['left'], b['right'], b['post'], b['gb'], b['ga'])
            out = dict(pi=pi_, piY=m.child_kinds(b, kap_), gates=torch.zeros(len(b['rec']), 7))
        # the kind star of a word is pi @ K + g2 * (pi2 @ K2): both posteriors together are all it carries
        kap1 = out['pi'].to(torch.complex64) @ polar(m.K); n = len(kap1); ar = torch.arange(n); x2 = 0
        for j, d in enumerate(range(-3, 4)):
            ok = ((b['left'] >= -d) if d < 0 else (b['right'] >= d) if d > 0 else torch.ones_like(b['left'], dtype=torch.bool))[:, None]
            x2 = x2 + m.lam2[j] * kap1[(ar + d).clamp(0, n - 1)][:, m.rho[j]] * ok
        x2 = x2 / x2.abs().clamp_min(1e-6)
        pi2 = torch.softmax(m.beta_k2 * (x2 @ polar(m.K2).conj().T).real / m.D, -1)
    pi = torch.cat([out['pi'], pi2], 1); piY = out['piY']; rec = b['rec']; kind = rec[:, C_KIND]
    if R is not None: pi = torch.cat(rvss_kinds(R, b['wid'], b['left'], b['right'], b['post'])[:2], 1)
    if nopiy: piY = torch.zeros_like(piY)
    sel = torch.nonzero(kind == K['CLOSE'])[:, 0]
    r = rec[sel]; lab = r[:, C_LAB]
    y = b['y']; oh = nn.functional.one_hot(y.clamp_min(0), NK).float() * (y >= 0)[:, None]; co = torch.cumsum(oh, 0)
    rch = b['cw'] >= 0; rtok = b['tok0'][b['wire']] + b['p']; lc = b['lastchild']
    C = pi.shape[1]; CK = piY.shape[1]
    def member(row, ok):
        """a member row as [word kind, child kind, key], zero where not ok"""
        rw = row.clamp_min(0); isc = rch[rw]
        wk = pi[rtok[rw]] * (~isc & ok)[:, None]; ckd = piY[b['cw'][rw].clamp_min(0)] * (isc & ok)[:, None]
        return torch.cat([wk, ckd, oh[rw] * ok[:, None]], 1)
    def wire(W, nb, xt, op, full):
        isw = (W >= 0) & (nb > 0); Wc = W.clamp_min(0); wf = b['wfirst'][Wc]; pr = (wf + nb - 1).clamp_min(0)
        prev = member(pr, isw)
        l = torch.where(isw, lc[pr], torch.full_like(pr, -1)); lastc = member(l, l >= 0)[:, C:]
        fil = ((co[pr] - co[wf] + oh[wf]) > 0.5) & isw[:, None]
        ko = pi[op.clamp_min(0)] * (op >= 0)[:, None]
        x = [ko, prev, lastc, fil.float(), nn.functional.one_hot(xt.clamp(0, 5), 6).float(), (nb.clamp(0, 6) / 6.0)[:, None].float()]
        ex = []
        if full:
            for j in (1, 2, 3): ex.append(member(pr - j, isw & (nb > j)))
        return torch.cat(x, 1), (torch.cat(ex, 1) if ex else None), isw, pr
    X = r[:, C_X]
    fx, ex_x, isw, pr = wire(X, r[:, C_NB], r[:, C_XT], r[:, C_OPEN], True)
    fh, _, _, _ = wire(r[:, C_H], r[:, C_HNB], r[:, C_HXT], r[:, C_HOPEN], False)
    fa, _, _, _ = wire(r[:, C_A], r[:, C_ANB], r[:, C_AXT], r[:, C_AOPEN], False)
    cur = r[:, C_CUR]; right_ = b['right']; left_ = b['left']
    n1 = torch.where(right_[cur] >= 1, cur + 1, cur); n2 = torch.where(right_[n1] >= 1, n1 + 1, n1)
    sc = torch.stack([r[:, C_DPOS].float().clamp(-12, 12) / 12, (r[:, C_PS] - b['p'][pr]).float().clamp(-12, 12) / 12 * isw, r[:, C_HDPOS].float().clamp(-12, 12) / 12], 1)
    A = torch.cat([pi[cur], fx, fh, fa, pi[n1] * (right_[cur] >= 1)[:, None], pi[n2] * (right_[cur] >= 2)[:, None], sc,
                   nn.functional.one_hot(r[:, C_NHELD].clamp(0, 3), 4).float()], 1)
    # extras (rVSS's view): window, earlier members, cascade index, just received a closed wire, depth
    win = []
    for d in (-3, -2, -1, 1, 2, 3, 4):
        ok = (left_[cur] >= -d) if d < 0 else (right_[cur] >= d)
        win.append(pi[(cur + d).clamp(0, len(pi) - 1)] * ok[:, None])
    # cascade index: CLOSE records with label 1 just before this one, at the same word of the same message
    kk = kind.cpu().numpy(); cu = rec[:, C_CUR].cpu().numpy(); la = rec[:, C_LAB].cpu().numpy(); ms = b['rmsg'].cpu().numpy()
    casc = np.zeros(len(kk), np.int64); run = 0; prevkey = None
    for i in range(len(kk)):
        key = (ms[i], cu[i])
        if key != prevkey: run = 0; prevkey = key
        if kk[i] == K['CLOSE']:
            casc[i] = run
            if la[i] == 1: run += 1
        elif kk[i] == K['OPEN'] and la[i] > 0: run = 0
    casc = torch.as_tensor(casc)[sel]
    hreal = (r[:, C_HXT] != 5) & (r[:, C_HXT] != 4); areal = (r[:, C_AXT] != 5) & (r[:, C_AXT] != 4)
    depth = hreal.long() + (hreal & areal).long()               # 0: X alone above the message level, 1: X and its holder, 2: three wires or more
    B = torch.cat(win + [ex_x, nn.functional.one_hot(casc.clamp(0, 4), 5).float(), nn.functional.one_hot(depth.clamp(0, 2), 3).float()], 1)
    gate_right = ((out['gates'][sel, 0] > 0).long() == lab)
    return A.half(), B.half(), lab.float(), gate_right, casc, r[:, C_XT]


class MLP(nn.Module):
    def __init__(self, d):
        super().__init__(); self.net = nn.Sequential(nn.Linear(d, 512), nn.ReLU(), nn.Linear(512, 256), nn.ReLU(), nn.Linear(256, 1))
    def forward(self, x): return self.net(x)[:, 0]


def fit(Xtr, ytr, Xte, epochs, seed=1):
    torch.manual_seed(seed)
    net = MLP(Xtr.shape[1]); opt = torch.optim.Adam(net.parameters(), 1e-3)
    n = len(Xtr); bs = 512; steps = epochs * (n // bs); sched = torch.optim.lr_scheduler.OneCycleLR(opt, 2e-3, total_steps=steps)
    for e in range(epochs):
        perm = torch.randperm(n)
        for i in range(0, n - bs + 1, bs):
            idx = perm[i:i + bs]
            loss = nn.functional.binary_cross_entropy_with_logits(net(Xtr[idx].float()), ytr[idx])
            opt.zero_grad(); loss.backward(); opt.step(); sched.step()
    with torch.no_grad():
        return torch.cat([net(Xte[i:i + 8192].float()) for i in range(0, len(Xte), 8192)])


def main():
    ap = argparse.ArgumentParser(); ap.add_argument('run'); ap.add_argument('out'); ap.add_argument('--train-messages', type=int, default=15000)
    ap.add_argument('--epochs', type=int, default=4); ap.add_argument('--threads', type=int, default=2)
    ap.add_argument('--kinds-from', default=''); ap.add_argument('--no-piy', action='store_true'); ap.add_argument('--verify', type=int, default=0)
    a_ = ap.parse_args(); torch.set_num_threads(a_.threads)
    E = LOCAL_DATA + '/brainvss/e1'; RV = {}
    ck = torch.load(a_.run + '/model.pt', map_location='cpu', weights_only=False); a = ck['args']
    def load(prefix):
        D = Data(prefix); W = torch.as_tensor(word_stars(D.vocab, 1024)); G = torch.as_tensor(gap_stars(D.gvocab, 1024))
        m = E1(1024, W, G, holder=a.get('holder', False), stack=a.get('stack', False), coord=a.get('coord', False))
        m.load_state_dict({k: v for k, v in ck['state'].items() if k not in ('W', 'G')}, strict=False); m.eval()
        RV['v'] = load_rvss(a_.kinds_from, D.vocab) if a_.kinds_from else None     # not an attribute of m: E1 has its own R (key stars)
        return D, m
    def collect(D, m, ids, gate):
        P = [[] for _ in range(6)]
        for s in range(0, len(ids), 128):
            f = feats(m, D.batch(ids[s:s + 128], 'cpu'), gate, RV['v'], a_.no_piy)
            for i, x in enumerate(f): P[i].append(x)
            if (s // 128) % 20 == 0: print('   ', s, len(ids), flush=True)
        return [torch.cat(x) for x in P]
    t0 = time.time()
    EV, m = load(E + '/v3/fresh-f')
    ver = verify(RV['v'], a_.kinds_from, EV, a_.verify) if a_.verify and RV['v'] is not None else None
    te = collect(EV, m, np.arange(EV.n), True); print('fresh f records', len(te[2]), round(time.time() - t0), 's', flush=True)
    del EV, m
    TR, m = load(E + '/v3/train')
    rng = np.random.default_rng(7)
    cand = np.nonzero(TR.msgs[:, 8] == 0)[0]                  # not the dev split
    ids = np.sort(rng.choice(cand, a_.train_messages, replace=False))
    tr = collect(TR, m, ids, False); print('train records', len(tr[2]), round(time.time() - t0), 's', flush=True)
    del TR
    res = {'train messages': a_.train_messages, 'train close records': len(tr[2]), 'fresh-f close records': len(te[2]),
           'word kinds (pi, pi2)': ('rVSS ' + a_.kinds_from) if a_.kinds_from else 'E1c', 'closed-child kinds (piY)': 'dropped (zeros)' if a_.no_piy else 'E1c'}
    if ver: res['kind check'] = ver
    lab = te[2] > 0.5; gate = te[3]; casc = te[4]; xt = te[5]
    def report(name, right):
        r = {'all': [int(right.sum()), len(right)], 'label close': [int(right[lab].sum()), int(lab.sum())], 'label stay': [int(right[~lab].sum()), int((~lab).sum())]}
        for nm, mk in (('first decision at the word', casc == 0), ('later decisions at the word', casc >= 1), ('wire asked is a nominal', xt == 0), ('wire asked is a clause', xt == 3)):
            r[nm] = [int(right[mk].sum()), int(mk.sum())]
            r[nm + ', label close'] = [int(right[mk & lab].sum()), int((mk & lab).sum())]; r[nm + ', label stay'] = [int(right[mk & ~lab].sum()), int((mk & ~lab).sum())]
        res[name] = {k: dict(right=v[0], n=v[1], wrong_pct=round(100 * (1 - v[0] / max(1, v[1])), 2)) for k, v in r.items()}
        print('%-44s wrong %.2f%% (label close %.2f%%, label stay %.2f%%; first %.2f%%, later %.2f%%)' % (name, res[name]['all']['wrong_pct'], res[name]['label close']['wrong_pct'],
              res[name]['label stay']['wrong_pct'], res[name]['first decision at the word']['wrong_pct'], res[name]['later decisions at the word']['wrong_pct']), flush=True)
    report("E1c's own close gate", gate)
    lgA = fit(tr[0], tr[2], te[0], a_.epochs); report('plain network on what the gate sees (A)', (lgA > 0) == lab)
    lgB = fit(torch.cat([tr[0], tr[1]], 1), tr[2], torch.cat([te[0], te[1]], 1), a_.epochs); report("plain network on A + rVSS's view extras (B)", (lgB > 0) == lab)
    json.dump(res, open(a_.out, 'w'), indent=1)


if __name__ == '__main__':
    main()
