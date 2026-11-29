"""brainVSS E1 root cause (Opus), step 2b: what information the gates lack, a residual probe fitted on training messages.

As probe.py (same feature blocks), but: the probe is residual (its logits are E1c's own gate logits plus a learned
linear correction that starts at zero, so it can only move away from E1c where the extra block predicts the label
better), it is fitted on --train-msgs random training messages (E1c's teacher-forced decisions are as accurate on the
dev split as on fresh f, so its training messages are not over-fitted), with the L2 weight chosen on 10% of them, and
it is counted on all of fresh f. One more block:
  pairlin   the two pair codes the gate memories G1 and G2 read (T_X (x) kind(opener) (x) kind(s) (x) Zs(distance to
            origin), and the same with the previous member), read linearly instead of through a 256-slot attention
  python probe2.py <run dir> <train prefix> <fresh-f prefix> <out.json> [--train-msgs 5000]
"""
import argparse, gc, json, math, os, sys, time
import numpy as np, torch, torch.nn as nn
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from olib import load, Data, K, KEYS, C_KIND, C_X, C_LAB, C_XT, C_CUR, C_NB, C_DPOS, e1train
from prep import C_PS

ap = argparse.ArgumentParser(); ap.add_argument('run'); ap.add_argument('train'); ap.add_argument('data'); ap.add_argument('out')
ap.add_argument('--train-msgs', type=int, default=5000); ap.add_argument('--threads', type=int, default=2); ap.add_argument('--bs', type=int, default=48)
ap.add_argument('--epochs', type=int, default=6); ap.add_argument('--test-limit', type=int, default=0)
a = ap.parse_args()
torch.set_num_threads(a.threads); dev = torch.device('cpu'); torch.manual_seed(1); np.random.seed(1)
m, EV = load(a.run, a.data, dev)
D = m.D; NKEY = len(KEYS)
F = {}


def push(k, v):
    F.setdefault(k, []).append(v.detach().cpu().numpy() if torch.is_tensor(v) else np.asarray(v))


def reals(z):
    return torch.cat([z.real, z.imag], 1).float()


def contexts(m, b):
    kap, pi = m.kinds(b['wid'], b['left'], b['right'], b['post'], b['gb'], b['ga'])
    piY = m.child_kinds(b, kap)
    return kap, pi, piY, m.resolve(b, kap, pi, piY)


def extract(DS, ids):
    F.clear(); t0 = time.time()
    with torch.no_grad():
      for s0 in range(0, len(ids), a.bs):
        ms = ids[s0:s0 + a.bs]; b = DS.batch(ms, dev, evals=False)
        kap, pi, piY, c = contexts(m, b)
        _, _, gates, _, _ = m.core(c)
        rec = b['rec']; kind = rec[:, C_KIND]; lab = rec[:, C_LAB]
        sel = torch.nonzero(((kind == K['CLOSE']) | (kind == K['OPEN'])) & (lab >= 0))[:, 0]
        om = e1train.open_mask(b)
        X = rec[sel, C_X]; nb = rec[sel, C_NB]; isX = (X >= 0) & (nb > 0)
        p_s = rec[sel, C_PS]; org = p_s - rec[sel, C_DPOS]
        # every row's kind-track star (as model.resolve)
        KCc = torch.polar(torch.ones_like(m.KC), m.KC)
        rch = b['cw'] >= 0; rtok = b['tok0'][b['wire']] + b['p']
        ks_row = torch.where(rch[:, None], m.T[b['st'].clamp_max(3)] * (piY[b['cw'].clamp_min(0)].to(torch.complex64) @ KCc), m.T[4] * kap[rtok])
        # (record, member) pairs
        n_ = torch.where(isX, nb, torch.zeros_like(nb))
        ridx = torch.repeat_interleave(torch.arange(len(sel)), n_)
        start = torch.cumsum(n_, 0) - n_
        j = torch.arange(len(ridx)) - start[ridx]
        row = b['wfirst'][X.clamp_min(0)][ridx] + j
        y = b['y'][row].clamp_min(0); pj = b['p'][row]
        term_star = m.R[y] * m.Zs(pj - org[ridx]) * ks_row[row]
        star = torch.zeros(len(sel), D, dtype=torch.complex64).index_add(0, ridx, term_star)
        star = star / star.abs().clamp_min(1e-6)
        star = torch.where(isX[:, None], star, torch.zeros_like(star))
        qs = c['ks'][sel][:, m.qperm]
        # rVSS cur part: last 6 words and last 5 children, offsets from the incoming word; type and opener terms
        ischild = rch[row]
        # keep the last 6 word members and the last 5 child members of each record
        keep = torch.zeros(len(ridx), dtype=torch.bool)
        rl = ridx.tolist(); ic = ischild.tolist(); seen = {}
        for i in range(len(rl) - 1, -1, -1):
            k_ = (rl[i], ic[i]); seen[k_] = seen.get(k_, 0) + 1
            keep[i] = seen[k_] <= (5 if ic[i] else 6)
        off = (p_s[ridx] - pj).clamp(-12, 12)
        tv = m.R[y] * m.Zs(off) * ks_row[row] * keep[:, None]
        cnt = torch.zeros(len(sel)).index_add(0, ridx, keep.float())
        op = rec[sel, 13]
        tterm = m.TX[rec[sel, C_XT]]
        oterm = m.TX[rec[sel, C_XT]] * c['ko'][sel] * m.Zs((p_s - op.clamp_min(0)).clamp(-12, 12)) * (op >= 0)[:, None]
        cur = torch.zeros(len(sel), D, dtype=torch.complex64).index_add(0, ridx, tv) + tterm + oterm
        cur = cur / (cnt + 2).sqrt()[:, None]
        # where X goes in its holder (its key in the label's tree, or held aside: a claimed star was held when it opened)
        cwr = b['cw']; atk = torch.full((len(b['wt']),), NKEY, dtype=torch.long)
        rows_child = torch.nonzero(cwr >= 0)[:, 0]
        atk[cwr[rows_child]] = b['y'][rows_child].clamp_min(0)
        at = torch.where(X >= 0, atk[X.clamp_min(0)], torch.full_like(X, NKEY + 1))
        # casc: closes already at this word
        key = (b['rmsg'] * 10000 + rec[:, C_CUR]).numpy(); kd = kind.numpy()
        casc = np.zeros(len(key), np.int64); last = None; cntc = 0
        for i in range(len(key)):
            if key[i] != last: last = key[i]; cntc = 0
            casc[i] = cntc
            if kd[i] == K['CLOSE']: cntc += 1
        push('msg', torch.as_tensor(ms)[b['rmsg']][sel]); push('kind', kind[sel]); push('lab', lab[sel]); push('xt', rec[sel, C_XT])
        push('gates', gates[sel]); push('om', om[sel]); push('at', at); push('casc', np.minimum(casc[sel.numpy()], 4))
        push('stars', reals(star * qs).half()); push('rvss', reals(cur * qs).half())
        push('q12', torch.cat([reals(m.TX[rec[sel, C_XT]] * c['ko'][sel] * qs * m.Zs(rec[sel, C_DPOS])), reals(m.TX[rec[sel, C_XT]] * c['kprev'][sel] * qs * m.Zs(c['dprev'][sel]))], 1).half())
        if (s0 // a.bs) % 20 == 0: print(f'{s0 + len(ms)} of {len(ids)} messages {time.time() - t0:.0f}s', flush=True)
    return {k: np.concatenate(v) for k, v in F.items()}

TE = extract(EV, np.arange(a.test_limit or EV.n))
print('fresh f features', {k: v.shape for k, v in TE.items()}, flush=True)
# training messages: the word and gap stars of the model must cover their vocabulary
TRD = Data(a.train)
W = torch.as_tensor(__import__('olib').word_stars(TRD.vocab, D)); G = torch.as_tensor(__import__('olib').gap_stars(TRD.gvocab, D))
m.W = W; m.G = G
pool = np.nonzero(TRD.msgs[:, 8] == 0)[0]
ids = np.sort(np.random.choice(pool, a.train_msgs, replace=False))
TR = extract(TRD, ids)
del TRD; gc.collect()
print('train features', {k: v.shape for k, v in TR.items()}, flush=True)


def onehot(v, n):
    o = np.zeros((len(v), n), np.float32); o[np.arange(len(v)), np.clip(v, 0, n - 1)] = 1; return o


def feats(S, idx, names):
    parts = []
    for n in names:
        if n == 'at': parts.append(onehot(S['at'][idx], NKEY + 2))
        elif n == 'casc': parts.append(onehot(S['casc'][idx], 5))
        else: parts.append(S[n][idx].astype(np.float32))
    return np.concatenate(parts, 1) if parts else np.zeros((len(idx), 0), np.float32)


def base_logits(S, idx, dec):
    if dec == 'CLOSE': return S['gates'][idx, :1].astype(np.float32)
    g = S['gates'][idx, 1:6].astype(np.float32); return np.where(S['om'][idx], g, -1e4)


def fit(Xtr, Btr, ytr, Xva, Bva, yva, dec, l2):
    nout = 1 if dec == 'CLOSE' else 5
    mu = Xtr.mean(0, keepdims=True); sd = Xtr.std(0, keepdims=True) + 1e-3
    lin = nn.Linear(Xtr.shape[1], nout); nn.init.zeros_(lin.weight); nn.init.zeros_(lin.bias)
    opt = torch.optim.Adam(lin.parameters(), lr=1e-3)
    def loss_of(X, B, y, reg=True):
        z = torch.as_tensor(B) + lin((torch.as_tensor(X) - torch.as_tensor(mu)) / torch.as_tensor(sd))
        L = nn.functional.binary_cross_entropy_with_logits(z[:, 0], torch.as_tensor(y).float()) if nout == 1 else nn.functional.cross_entropy(z, torch.as_tensor(y).long())
        return L + (l2 * (lin.weight ** 2).sum() if reg else 0), z
    with torch.no_grad():
        lv0, _ = loss_of(Xva, Bva, yva, reg=False)
    best = (float(lv0), {k: v.clone() for k, v in lin.state_dict().items()})     # the zero correction is a candidate
    for ep in range(a.epochs):
        perm = np.random.permutation(len(ytr))
        for s in range(0, len(perm), 4096):
            j = perm[s:s + 4096]; L, _ = loss_of(Xtr[j], Btr[j], ytr[j]); opt.zero_grad(); L.backward(); opt.step()
        with torch.no_grad():
            lv, _ = loss_of(Xva, Bva, yva, reg=False)
        if float(lv) < best[0]: best = (float(lv), {k: v.clone() for k, v in lin.state_dict().items()})
    lin.load_state_dict(best[1])
    def predict(X, B):
        with torch.no_grad():
            z = torch.as_tensor(B) + lin((torch.as_tensor(X) - torch.as_tensor(mu)) / torch.as_tensor(sd))
        return z.numpy()
    return best[0], predict


blocks = {'logits only (recalibrated)': [], 'at': ['at'], 'casc': ['casc'], 'at+casc': ['at', 'casc'],
          'pairlin': ['q12'], 'rvss': ['rvss'], 'star*s': ['stars'], 'rvss+at+casc': ['rvss', 'at', 'casc'], 'pairlin+rvss+at+casc': ['q12', 'rvss', 'at', 'casc']}
res = {}
for dec in ('CLOSE', 'OPEN'):
    It = np.nonzero(TR['kind'] == K[dec])[0]; Ie = np.nonzero(TE['kind'] == K[dec])[0]
    va = np.random.rand(len(It)) < 0.1; Itr, Iva = It[~va], It[va]
    ye = TE['lab'][Ie]
    def count(z):
        if dec == 'CLOSE':
            p = (z[:, 0] > 0).astype(int)
            return {'premature (closes, label stays)': int(((p == 1) & (ye == 0)).sum()), 'missed (stays, label closes)': int(((p == 0) & (ye == 1)).sum()), 'wrong': int((p != ye).sum()), 'n': int(len(ye))}
        p = z.argmax(1)
        return {'opens where label places': int(((p > 0) & (ye == 0)).sum()), 'no open where label opens': int(((p == 0) & (ye > 0)).sum()),
                'wrong type': int(((p > 0) & (ye > 0) & (p != ye)).sum()), 'wrong': int((p != ye).sum()), 'n': int(len(ye))}
    res[dec] = {'E1c gates (no probe)': count(base_logits(TE, Ie, dec)), 'fit decisions': int(len(Itr))}
    for bn, names in blocks.items():
        Xtr, Xva, Xte = feats(TR, Itr, names), feats(TR, Iva, names), feats(TE, Ie, names)
        if not names: Xtr, Xva, Xte = [np.ones((len(i), 1), np.float32) for i in (Itr, Iva, Ie)]
        out = None
        for l2 in (1e-4, 1e-3, 1e-2):
            lv, pr = fit(Xtr, base_logits(TR, Itr, dec), TR['lab'][Itr], Xva, base_logits(TR, Iva, dec), TR['lab'][Iva], dec, l2)
            if out is None or lv < out[0]: out = (lv, pr, l2)
        res[dec][bn] = dict(count(out[1](Xte, base_logits(TE, Ie, dec))), l2=out[2], val_loss=round(out[0], 5))
        print(dec, bn, res[dec][bn], flush=True)
        json.dump(res, open(a.out, 'w'), indent=1)
print(json.dumps(res, indent=1))
