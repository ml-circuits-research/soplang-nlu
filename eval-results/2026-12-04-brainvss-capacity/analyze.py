"""brainVSS capacity diagnosis, step 1 (no training): teacher-forced decisions of a trained E1 model on record sets, by
sentence length and word position, where the first wrong move falls, and the margins of the memory reads.

  python analyze.py --run <run dir with model.pt> --code <E1 code dir (snapshot)> --set name=<records prefix> ... --out <json>
                    [--texts name=<real.jsonl with origin per text>]

Per gold move (as train.evaluate counts them: a move is right when every record it needs is right) it keeps: the
message's word count n, the word position p (0-based, the latest word among its records), its family and distance
bucket. Per message: every move right, and the relative position p/n of the first wrong move. Margins (crosstalk):
  G1, G2      the gate pair memories (one read per record): top attention weight, the cosine Re(q . conj Q_m) / D of
              the best and second slot, the spread of the cosines over all slots (the noise floor of random unit
              phasors is 1 / sqrt(2D) = 0.0221 at D = 1024)
  A, B        the route book's opener and pair memories: the same
  kind pi     the first-level word kind distribution's top weight (per token)
  wire kind   the constellation kind distribution's top weight (const_kind on the bundle of the wire's members) by the
              wire's member count (the one superposition whose size grows with the text)
  wire cos    train.forward's per-wire cosine between the reader's soft star and the label's compiled star, by members
"""
import argparse, json, math, os, sys
from collections import defaultdict
import numpy as np
import torch

ap = argparse.ArgumentParser()
ap.add_argument('--run', required=True); ap.add_argument('--code', required=True); ap.add_argument('--set', action='append', required=True)
ap.add_argument('--out', required=True); ap.add_argument('--bs', type=int, default=128); ap.add_argument('--cpu', action='store_true')
ap.add_argument('--origin', default='', help='real.jsonl of a set: split its messages by origin (records file: <prefix>.texts.json order)')
a = ap.parse_args()
sys.path.insert(0, a.code)
import train as T
from model import E1, Data, word_stars, gap_stars, GateMem
from prep import C_KIND, C_CUR, C_LAB, C_NB, C_X, FAM, BUCKETS

dev = torch.device('cpu' if a.cpu else 'cuda')
ck = torch.load(os.path.join(a.run, 'model.pt'), map_location='cpu', weights_only=False)
A = ck['args']; D = A['D']; words = list(ck['words']); gaps = list(ck['gaps'])
vocab = {w: i for i, w in enumerate(words)}; gvoc = {g: i for i, g in enumerate(gaps)}
sets = []
for s in a.set:
    nm, pre = s.split('=', 1)
    for w in json.load(open(pre + '.vocab.json')): vocab.setdefault(w, len(vocab))
    for g in json.load(open(pre + '.gaps.json')): gvoc.setdefault(g, len(gvoc))
    sets.append((nm, pre))
words, gaps = list(vocab), list(gvoc)
W = torch.as_tensor(word_stars(words, D)); G = torch.as_tensor(gap_stars(gaps, D))
model = E1(D, W, G, M=A['M'], beacon_raw=not A.get('beacon_phase', False), holder=A.get('holder', False), stack=A.get('stack', False),
           coord=A.get('coord', False), gm=A.get('gm', 0), pairlin=A.get('pairlin', False), rp=A.get('rp', False), starread=A.get('starread', 0),
           fast_real=A.get('fast_real', False), fast_votes=A.get('fast_votes', False), starread_lin=A.get('starread_lin', False), look_lex=A.get('look_lex', False),
           C=A.get('C', 64), C2=A.get('C2', 64), CK=A.get('CK', 64), lex_rows=A.get('lex_rows', 0), kind_rows=A.get('kind_rows', 0),
           no_stations=A.get('no_stations', False), msg_star=A.get('msg_star', False), msg_decay=A.get('msg_star_decay', 0.8), msg_max=A.get('msg_star_max', 0),
           kind_attn=A.get('kind_attn', 0), kind_attn_dk=A.get('kind_attn_dk', 16), kind_attn_passes=A.get('kind_attn_passes', 1))
st = {k: v for k, v in ck['state'].items() if k not in ('W', 'G', 'DV')}
for rb, nr in (('kindrow', A.get('kind_rows', 0)), ('lexrow', A.get('lex_rows', 0))):
    if rb in st:
        v = torch.full((len(words),), nr, dtype=torch.long); v[:len(st[rb])] = st[rb]; st[rb] = v
r = model.load_state_dict(st, strict=False)
assert not r.unexpected_keys and set(r.missing_keys) <= {'W', 'G'}, r
model = model.to(dev).eval()

# ---- hooks: the memory reads
CAP = {}
def gm_hook(name):
    def f(mod, inp, out):
        q = inp[0]
        if not CAP.get('on') or q.shape[0] == 0: return
        Qp = torch.polar(torch.ones_like(mod.Q), mod.Q)
        cos = (q @ Qp.conj().T).real / mod.D                   # (N, M) cosines (|q_i| = 1 for unit phasors)
        top2 = cos.topk(2, -1).values
        att = torch.softmax(mod.beta * cos * math.sqrt(mod.D), -1).max(-1).values
        CAP.setdefault(name, []).append((q.shape[0], att, top2[:, 0], top2[:, 1], cos.std(-1), q.abs().mean(-1)))
    return f
for nm in ('G1', 'G2'): getattr(model, nm).register_forward_hook(gm_hook(nm))
def mem_hook(name):
    m = getattr(model, name)
    def f(mod, inp, out):
        q = inp[0]
        if not CAP.get('on') or q.shape[0] == 0: return
        Qp = torch.polar(torch.ones_like(mod.Q), mod.Q) if not torch.is_complex(mod.Q) else mod.Q
        cos = (q @ Qp.conj().T).real / D
        top2 = cos.topk(2, -1).values
        CAP.setdefault(name, []).append((q.shape[0], None, top2[:, 0], top2[:, 1], cos.std(-1), q.abs().mean(-1)))
    m.register_forward_hook(f)
for nm in ('A', 'B'):
    if hasattr(model, nm): mem_hook(nm)
_mem = model._mem
def mem_patch(m, q):     # fast_real bypasses the module call: run the hook by hand
    if CAP.get('on') and m in (getattr(model, 'A', None), getattr(model, 'B', None)) and model.fast_real:
        for h in m._forward_hooks.values(): h(m, (q,), None)
    return _mem(m, q)
model._mem = mem_patch

LB = ['1-5', '6-10', '11-20', '21-40', '41+']
lb = lambda n: LB[0] if n <= 5 else LB[1] if n <= 10 else LB[2] if n <= 20 else LB[3] if n <= 40 else LB[4]
PB = ['0-4', '5-9', '10-19', '20-39', '40+']
pb = lambda p: PB[0] if p < 5 else PB[1] if p < 10 else PB[2] if p < 20 else PB[3] if p < 40 else PB[4]
MB = ['1', '2', '3', '4', '5-6', '7-9', '10+']
mb = lambda m: MB[min(m, 5) - 1] if m <= 4 else MB[4] if m <= 6 else MB[5] if m <= 9 else MB[6]

def acc(): return [0, 0]
def mean(): return [0.0, 0]
res = {'model': a.run, 'D': D, 'noise floor 1/sqrt(2D)': round(1 / math.sqrt(2 * D), 4), 'sets': {}}
for nm, pre in sets:
    Dt = Data(pre, vocab, gvoc)
    origin = None
    if a.origin and nm.startswith('real'):
        o_ = {}
        for l in open(a.origin): x = json.loads(l); o_[x['text']] = x.get('origin') or x.get('file')
        origin = [o_.get(t, '?') for t in json.load(open(pre + '.texts.json'))]
    S = defaultdict(acc); M_ = defaultdict(mean); firstw = defaultdict(lambda: [0] * 10)
    for s in range(0, Dt.n, a.bs):
        ms = np.arange(s, min(Dt.n, s + a.bs))
        b = Dt.batch(ms, dev, evals=True)
        CAP.clear(); CAP['on'] = True
        with torch.no_grad():
            out = T.forward(model, b); right = T.record_right(out, b)
        CAP['on'] = False
        rec = b['rec']; cur = rec[:, C_CUR]
        nwords = (b['left'] + b['right']).cpu().numpy()                     # per token: the message's word count (n + 1 tokens)
        left = b['left'].cpu().numpy()
        rn = nwords[cur.cpu().numpy()]; rp_ = left[cur.cpu().numpy()]
        rmsg = b['rmsg'].cpu().numpy()
        msg_n = np.zeros(b['nmsg'], np.int64); msg_n[rmsg] = rn
        mo = [origin[i] for i in ms] if origin else None
        # gold moves
        qr = b['q_rec']; qe = b['q_ev'].cpu().numpy()
        ok = torch.where(qr >= 0, right[qr.clamp_min(0)], torch.zeros_like(qr, dtype=torch.bool)).cpu().numpy()
        qpos = np.where(qr.cpu().numpy() >= 0, rp_[qr.clamp_min(0).cpu().numpy()], -1)
        nev = b['nev']; evr = np.ones(nev, bool); np.logical_and.at(evr, qe, ok)
        evp = np.full(nev, -1); np.maximum.at(evp, qe, qpos)
        em = b['ev_msg'].cpu().numpy(); fam = b['ev_fam'].cpu().numpy(); bk = b['ev_bucket'].cpu().numpy()
        for e in range(nev):
            n = int(msg_n[em[e]]); p = int(evp[e]); r_ = int(evr[e]); L = lb(n)
            keys = [('move', L), ('move pos', L, pb(max(p, 0))), ('move fam', L, FAM[fam[e]]), ('move dist', L, BUCKETS[bk[e]]),
                    ('move relpos', L, min(9, int(10 * max(p, 0) / max(1, n))))]
            if mo: keys.append(('move origin', mo[em[e]], L))
            for k in keys: S[k][0] += r_; S[k][1] += 1
        for i in range(b['nmsg']):
            sel = em == i; n = int(msg_n[i]); L = lb(n); bad = sel & ~evr
            S[('msg all right', L)][0] += int(not bad.any()); S[('msg all right', L)][1] += 1
            if mo: S[('msg all right origin', mo[i], L)][0] += int(not bad.any()); S[('msg all right origin', mo[i], L)][1] += 1
            if bad.any():
                fp = evp[bad].min(); firstw[L][min(9, int(10 * max(fp, 0) / max(1, n)))] += 1
                S[('wrong moves per wrong message', L)][0] += int(bad.sum()); S[('wrong moves per wrong message', L)][1] += 1
        # margins per record (G1, G2, A, B read once per record, in record order)
        rc = right.cpu().numpy()
        for name, chunks in CAP.items():
            if name == 'on': continue
            for (nrow, att, c1, c2, sd, qa) in chunks:
                if nrow != len(rec): continue
                arrs = {'top cos': c1, 'cos gap top-2nd': c1 - c2, 'cos spread over slots': sd, '|q|': qa}
                if att is not None: arrs['top attention weight'] = att
                for an, v in arrs.items():
                    v = v.cpu().numpy()
                    lbr = np.searchsorted([5, 10, 20, 40], rn, side='left')    # 0..4 = LB index
                    for li in range(5):
                        mm = lbr == li
                        if mm.any():
                            for tag, msk in (('all', mm), ('wrong', mm & ~rc), ('right', mm & rc)):
                                if msk.any(): x = M_[(name, an, LB[li], tag)]; x[0] += float(v[msk].sum()); x[1] += int(msk.sum())
        # kinds and wire kinds
        pit = out['pi'].max(-1).values.cpu().numpy()
        lbt = np.searchsorted([5, 10, 20, 40], nwords, side='left')
        for li in range(5):
            mm = lbt == li
            if mm.any(): x = M_[('kind pi', 'top weight', LB[li], 'all')]; x[0] += float(pit[mm].sum()); x[1] += int(mm.sum())
        nmem = np.bincount(b['wire'].cpu().numpy(), minlength=len(b['wt']))
        wd = b['wdepth'].cpu().numpy(); real_w = (wd > 0) & (nmem > 0)
        piY = out['piY'].max(-1).values.cpu().numpy(); cosw = out['cos'].cpu().numpy() if 'cos' in out else None
        for wi in np.nonzero(real_w)[0]:
            k = mb(int(nmem[wi]))
            x = M_[('wire kind', 'top weight', k, 'all')]; x[0] += float(piY[wi]); x[1] += 1
            if cosw is not None: x = M_[('wire cos', 'soft vs label star', k, 'all')]; x[0] += float(cosw[wi]); x[1] += 1
    R = {}
    for k, v in sorted(S.items(), key=lambda kv: str(kv[0])):
        R.setdefault(k[0], {})[' | '.join(map(str, k[1:]))] = {'right': v[0], 'n': v[1], 'acc': round(v[0] / max(1, v[1]), 4)} if k[0] != 'wrong moves per wrong message' else {'mean': round(v[0] / max(1, v[1]), 2), 'messages': v[1]}
    for k, v in sorted(M_.items(), key=lambda kv: str(kv[0])):
        R.setdefault('margin ' + k[0] + ' | ' + k[1], {})[' | '.join(k[2:])] = {'mean': round(v[0] / max(1, v[1]), 4), 'n': v[1]}
    R['first wrong move, relative position decile (messages with a wrong move)'] = {L: firstw[L] for L in LB if sum(firstw[L])}
    res['sets'][nm] = R
    print(nm, 'done', Dt.n, flush=True)
json.dump(res, open(a.out, 'w'), indent=1)
print('wrote', a.out)
