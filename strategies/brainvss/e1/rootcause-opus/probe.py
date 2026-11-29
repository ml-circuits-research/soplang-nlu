"""brainVSS E1 root cause (Opus), step 2: what information the gates lack. A probe, not a reader.

Under teacher forcing (the label's moves; contexts as they stand at each decision), for every CLOSE record (close gate
of the top constellation X before the incoming word s) and every OPEN record (open gate of s), a logistic regression
is fitted on E1c's own gate logits plus one extra block of features, with 2-fold cross-fitting over messages (fit on
the messages of one half, count the errors on the other, and swap). Gain over the "logits only" probe = information
the extra block carries that E1c's gates do not use. Blocks:
  star      the kind-track star of the open constellation X so far, as B0 compiles a wire but with kinds in place of word
            stars: phase(sum_members R_key (x) Zs(p_j - a_X) (x) kind_j), a closed child entering as its type star bound
            to its soft constellation kind (E1's own kind track; E1 computes this sum only when X closes, then cleans it
            up to one of 64 constellation kinds; the gates never see it for an open X)
  star*s    the same star bound with the incoming word's kind (permuted), as rVSS binds its parts with the word
  rvss      rVSS's "cur" part: the last 6 word members and last 5 children of X, each R_key (x) Zs(p_s - p_j) (x) kind_j
            (offset from the incoming word, clipped at 12), plus the type and opener terms, divided by sqrt(number of
            terms) (no phase normalisation, as rVSS), bound with the incoming word's kind
  at        where X will go in its holder (its key, or held aside): rVSS decides this when X opens (open:nominal:subject),
            E1 only when X closes
  casc      how many closes the label has already made at this word (rVSS's view has the last two moves)
  at+casc   both
  rvss+at+casc
Counts: premature closes (the probe closes where the label stays), missed closes, and for OPEN records: opens where the
label places, no open where the label opens, wrong type.
  python probe.py <run dir> <data prefix> <out.json> [--limit N]
"""
import argparse, json, math, os, sys, time
import numpy as np, torch, torch.nn as nn
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from olib import load, batches, contexts, K, KEYS, C_KIND, C_X, C_LAB, C_XT, C_CUR, C_NB, C_DPOS, e1train
from prep import C_PS, C_SWIRE, C_STOK

ap = argparse.ArgumentParser(); ap.add_argument('run'); ap.add_argument('data'); ap.add_argument('out')
ap.add_argument('--limit', type=int, default=0); ap.add_argument('--threads', type=int, default=2); ap.add_argument('--bs', type=int, default=48)
ap.add_argument('--steps', type=int, default=400)
a = ap.parse_args()
torch.set_num_threads(a.threads); dev = torch.device('cpu'); torch.manual_seed(1)
m, EV = load(a.run, a.data, dev)
D = m.D; NKEY = len(KEYS)
F = {}


def push(k, v):
    F.setdefault(k, []).append(v.detach().cpu().numpy() if torch.is_tensor(v) else np.asarray(v))


def reals(z):
    return torch.cat([z.real, z.imag], 1).float()


t0 = time.time()
with torch.no_grad():
    for ms, b in batches(EV, dev, a.bs, a.limit):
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
        push('star', reals(star).half()); push('stars', reals(star * qs).half()); push('rvss', reals(cur * qs).half())
        print(f'{ms[-1] + 1} messages {time.time() - t0:.0f}s', flush=True)
A = {k: np.concatenate(v) for k, v in F.items()}
print('features', {k: v.shape for k, v in A.items()}, flush=True)


def onehot(v, n):
    o = np.zeros((len(v), n), np.float32); o[np.arange(len(v)), np.clip(v, 0, n - 1)] = 1; return o


def fit_eval(Xtr, ytr, Xte, nout, mask_tr=None, mask_te=None, l2=1e-3):
    """logistic (nout = 1) or softmax regression, full batch Adam; -> test logits"""
    Xtr = torch.as_tensor(Xtr, dtype=torch.float32); Xte = torch.as_tensor(Xte, dtype=torch.float32)
    mu = Xtr.mean(0, keepdim=True); sd = Xtr.std(0, keepdim=True).clamp_min(1e-3)
    Xtr = (Xtr - mu) / sd; Xte = (Xte - mu) / sd
    lin = nn.Linear(Xtr.shape[1], nout); nn.init.zeros_(lin.weight); nn.init.zeros_(lin.bias)
    opt = torch.optim.Adam(lin.parameters(), lr=0.05)
    yt = torch.as_tensor(ytr)
    for s in range(a.steps):
        z = lin(Xtr)
        if nout == 1: loss = nn.functional.binary_cross_entropy_with_logits(z[:, 0], yt.float())
        else:
            z = z.masked_fill(~torch.as_tensor(mask_tr), -1e9); loss = nn.functional.cross_entropy(z, yt.long())
        loss = loss + l2 * (lin.weight ** 2).sum()
        opt.zero_grad(); loss.backward(); opt.step()
    with torch.no_grad():
        z = lin(Xte)
        if nout > 1: z = z.masked_fill(~torch.as_tensor(mask_te), -1e9)
    return z.numpy()


res = {}
fold = A['msg'] % 2
blocks = {
    'logits only': [],
    'star': ['star'], 'star*s': ['stars'], 'rvss': ['rvss'],
    'at': ['at'], 'casc': ['casc'], 'at+casc': ['at', 'casc'], 'rvss+at+casc': ['rvss', 'at', 'casc'], 'star*s+at+casc': ['stars', 'at', 'casc'],
}


def feats(idx, names, base):
    parts = [base[idx]]
    for n in names:
        if n == 'at': parts.append(onehot(A['at'][idx], NKEY + 2))
        elif n == 'casc': parts.append(onehot(A['casc'][idx], 5))
        else: parts.append(A[n][idx].astype(np.float32))
    return np.concatenate(parts, 1)


for dec in ('CLOSE', 'OPEN'):
    I = np.nonzero(A['kind'] == K[dec])[0]
    y = A['lab'][I]
    if dec == 'CLOSE': base = A['gates'][:, :1]; own = (A['gates'][I, 0] > 0).astype(int)
    else:
        g = A['gates'][:, 1:6].copy(); g[~A['om']] = -30; base = g; own = np.where(A['om'][I], A['gates'][I, 1:6], -1e9).argmax(1)
    def count(pred):
        if dec == 'CLOSE':
            return {'premature (closes, label stays)': int(((pred == 1) & (y == 0)).sum()), 'missed (stays, label closes)': int(((pred == 0) & (y == 1)).sum()),
                    'wrong': int((pred != y).sum()), 'n': int(len(y)), 'label closes': int((y == 1).sum())}
        return {'opens where label places': int(((pred > 0) & (y == 0)).sum()), 'no open where label opens': int(((pred == 0) & (y > 0)).sum()),
                'wrong type': int(((pred > 0) & (y > 0) & (pred != y)).sum()), 'wrong': int((pred != y).sum()), 'n': int(len(y))}
    res[dec] = {'E1c gates (no probe)': count(own)}
    for bn, names in blocks.items():
        pred = np.zeros(len(I), np.int64)
        for f in (0, 1):
            tr = I[fold[I] != f]; te = I[fold[I] == f]
            ytr = A['lab'][tr]
            if dec == 'CLOSE':
                z = fit_eval(feats(tr, names, base), ytr, feats(te, names, base), 1)
                pred[fold[I] == f] = (z[:, 0] > 0).astype(int)
            else:
                z = fit_eval(feats(tr, names, base), ytr, feats(te, names, base), 5, A['om'][tr], A['om'][te])
                pred[fold[I] == f] = z.argmax(1)
        res[dec][bn] = count(pred)
        print(dec, bn, res[dec][bn], f'{time.time() - t0:.0f}s', flush=True)
json.dump(res, open(a.out, 'w'), indent=1)
print(json.dumps(res, indent=1))
