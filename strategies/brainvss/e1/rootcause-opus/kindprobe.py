"""brainVSS E1 root cause (Opus): do the learned word kinds carry what the open and close decisions need? (owner's
question, 2026-11-30). On fresh f with E1c (teacher forcing on the label):

1. Kind purity. For every word: the top kind (argmax of the 64-kind posterior) against (a) the word's gold key,
   (b) head vs dependent (nominal words), (c) what happens at the word: closes before it (0/1/2+), opens (0/1/2+), the
   types it opens. Normalised mutual information I(top kind; label) / H(label), purity (share of words whose label is
   their kind's majority label), and a linear probe (2-fold over messages) from the full posterior (64) and from the
   kind vector the gates use (real and imaginary parts, 2,048), against the majority baseline.
2. Oracle-kind upper bound. Residual probe on E1c's gate logits (2-fold over messages): add one-hots of the incoming
   word's gold key, the opener's gold key, the previous member's gold key, the type of X, and their conjunctions
   (incoming x opener, incoming x previous, incoming x type of X). These labels are probe inputs only, never a reader's.
   Counted: the close and open errors left.
  python kindprobe.py <run> <fresh-f prefix> <out.json>
"""
import json, os, sys
import numpy as np, torch, torch.nn as nn
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from olib import load, contexts, K, KEYS, C_KIND, C_X, C_LAB, C_XT, C_CUR, C_NB, e1train
from prep import C_OPEN

torch.set_num_threads(2); torch.manual_seed(1); np.random.seed(1)
m, EV = load(sys.argv[1], sys.argv[2], torch.device('cpu'))
NKY = len(KEYS) + 1          # + none (the end token, or no opener)
tokkey, tokmsg, tokpi, tokkap, tokout = [], [], [], [], []
recs = {k: [] for k in ('msg', 'kind', 'lab', 'gates', 'om', 'ks', 'ko', 'kp', 'xt')}
with torch.no_grad():
    for s in range(0, EV.n, 64):
        ms = np.arange(s, min(EV.n, s + 64)); b = EV.batch(ms, torch.device('cpu'))
        kap, pi, piY, c = contexts(m, b)
        _, _, gates, _, _ = m.core(c)
        T = len(b['wid'])
        key = torch.full((T,), NKY - 1, dtype=torch.long)
        wr = torch.nonzero(b['cw'] < 0)[:, 0]
        key[b['tok0'][b['wire'][wr]] + b['p'][wr]] = b['y'][wr].clamp_min(0)
        tm = torch.repeat_interleave(torch.as_tensor(ms), torch.as_tensor(EV.msgs[ms][:, 1]))
        rec = b['rec']; kind = rec[:, C_KIND]; lab = rec[:, C_LAB]; cur = rec[:, C_CUR]
        ncl = torch.zeros(T, dtype=torch.long).index_add(0, cur, ((kind == K['CLOSE']) & (lab == 1)).long())
        nop = torch.zeros(T, dtype=torch.long).index_add(0, cur, ((kind == K['OPEN']) & (lab > 0)).long())
        typ = torch.zeros(T, 5, dtype=torch.long)
        oi = torch.nonzero((kind == K['OPEN']) & (lab > 0))[:, 0]
        typ.index_put_((cur[oi], lab[oi]), torch.ones(len(oi), dtype=torch.long), accumulate=True)
        isw = b['right'] > 0       # words, not the end token
        tokkey.append(key[isw]); tokmsg.append(tm[isw]); tokpi.append(pi[isw]); tokkap.append(torch.cat([kap.real, kap.imag], 1)[isw].half())
        tokout.append(torch.cat([ncl[:, None], nop[:, None], typ[:, 1:]], 1)[isw])
        sel = torch.nonzero(((kind == K['CLOSE']) | (kind == K['OPEN'])) & (lab >= 0))[:, 0]
        op = rec[sel, C_OPEN]
        # previous member's gold key: the key of X's last member so far (a closed child counts as 'none' here)
        X = rec[sel, C_X]; nb = rec[sel, C_NB]; has = (X >= 0) & (nb > 0)
        prow = (b['wfirst'][X.clamp_min(0)] + nb - 1).clamp_min(0)
        kp = torch.where(has & (b['cw'][prow] < 0), b['y'][prow].clamp_min(0), torch.full_like(X, NKY - 1))
        recs['msg'].append(torch.as_tensor(ms)[b['rmsg']][sel]); recs['kind'].append(kind[sel]); recs['lab'].append(lab[sel])
        recs['gates'].append(gates[sel]); recs['om'].append(e1train.open_mask(b)[sel]); recs['ks'].append(key[cur[sel]])
        recs['ko'].append(torch.where(op >= 0, key[op.clamp_min(0)], torch.full_like(op, NKY - 1))); recs['kp'].append(kp); recs['xt'].append(rec[sel, C_XT])
key = torch.cat(tokkey).numpy(); msg = torch.cat(tokmsg).numpy(); PI = torch.cat(tokpi).numpy(); KAP = torch.cat(tokkap).float().numpy(); OUT = torch.cat(tokout).numpy()
R = {k: torch.cat(v).numpy() for k, v in recs.items()}
top = PI.argmax(1)
res = {'words': int(len(key))}


def H(y):
    p = np.bincount(y) / len(y); p = p[p > 0]; return float(-(p * np.log(p)).sum())


def nmi_purity(x, y):
    hy = H(y); hyx = 0.0; pur = 0
    for k in np.unique(x):
        s = x == k; hyx += s.mean() * H(y[s]); pur += np.bincount(y[s]).max()
    return {'I(top kind; label) / H(label)': round((hy - hyx) / hy, 3) if hy > 0 else None, 'purity of the top kind': round(pur / len(y), 4),
            'majority baseline': round(np.bincount(y).max() / len(y), 4), 'H(label) nats': round(hy, 3)}


def linprobe(X, y, steps=300, l2=1e-4):
    acc = np.zeros(len(y), bool); ncls = int(y.max()) + 1
    for f in (0, 1):
        tr = (msgsel % 2) != f; te = ~tr
        Xt = torch.as_tensor(X[tr]); mu = Xt.mean(0, keepdim=True); sd = Xt.std(0, keepdim=True) + 1e-3
        lin = nn.Linear(X.shape[1], ncls); opt = torch.optim.Adam(lin.parameters(), lr=0.01); yt = torch.as_tensor(y[tr]).long()
        for _ in range(steps):
            loss = nn.functional.cross_entropy(lin((Xt - mu) / sd), yt) + l2 * (lin.weight ** 2).sum(); opt.zero_grad(); loss.backward(); opt.step()
        with torch.no_grad(): acc[te] = (lin((torch.as_tensor(X[te]) - mu) / sd).argmax(1).numpy() == y[te])
    return round(float(acc.mean()), 4)


ncl = np.minimum(OUT[:, 0], 2); nop = np.minimum(OUT[:, 1], 2)
optype = np.where(OUT[:, 1] == 0, 0, 1 + OUT[:, 2:].argmax(1))          # first type opened (0: none)
labels = {'gold key': (np.ones(len(key), bool), key),
          'head vs dependent (nominal words)': (np.isin(key, [KEYS.index('head'), KEYS.index('dependent')]), (key == KEYS.index('head')).astype(int)),
          'closes before the word (0/1/2+)': (np.ones(len(key), bool), ncl),
          'opens at the word (0/1/2+)': (np.ones(len(key), bool), nop),
          'what the word opens (none, or the first type)': (np.ones(len(key), bool), optype),
          'closes x opens (0/1/2+ each)': (np.ones(len(key), bool), ncl * 3 + nop)}
pur = {}
for name, (s, y) in labels.items():
    msgsel = msg[s]
    d = nmi_purity(top[s], y[s])
    d['linear probe on the 64-kind posterior'] = linprobe(PI[s], y[s])
    d['linear probe on the kind vector (2,048 reals)'] = linprobe(KAP[s], y[s], steps=200, l2=1e-3)
    pur[name] = d; print(name, d, flush=True)
res['1. kind purity'] = pur


# 2. oracle-kind upper bound for the gates
def oh(v, n): o = np.zeros((len(v), n), np.float32); o[np.arange(len(v)), v] = 1; return o


def conj(a, na, b, nb_): return oh(a * nb_ + b, na * nb_)


def resid(names, dec):
    I = np.nonzero(R['kind'] == K[dec])[0]; y = R['lab'][I]
    if dec == 'CLOSE': B = R['gates'][I, :1]
    else: B = np.where(R['om'][I], R['gates'][I, 1:6], -1e4)
    parts = []
    for n in names:
        if n == 'incoming key': parts.append(oh(R['ks'][I], NKY))
        if n == 'opener key': parts.append(oh(R['ko'][I], NKY))
        if n == 'previous member key': parts.append(oh(R['kp'][I], NKY))
        if n == 'type of X': parts.append(oh(R['xt'][I], 5))
        if n == 'incoming x opener': parts.append(conj(R['ks'][I], NKY, R['ko'][I], NKY))
        if n == 'incoming x previous': parts.append(conj(R['ks'][I], NKY, R['kp'][I], NKY))
        if n == 'incoming x type of X': parts.append(conj(R['ks'][I], NKY, R['xt'][I], 5))
    X = np.concatenate(parts, 1) if parts else np.zeros((len(I), 1), np.float32)
    nout = 1 if dec == 'CLOSE' else 5
    pred = np.zeros(len(I), np.int64)
    for f in (0, 1):
        tr = (R['msg'][I] % 2) != f; te = ~tr
        lin = nn.Linear(X.shape[1], nout); nn.init.zeros_(lin.weight); nn.init.zeros_(lin.bias)
        opt = torch.optim.Adam(lin.parameters(), lr=0.01)
        Xt, Bt, yt = torch.as_tensor(X[tr]), torch.as_tensor(B[tr]), torch.as_tensor(y[tr])
        for _ in range(300):
            z = Bt + lin(Xt)
            loss = nn.functional.binary_cross_entropy_with_logits(z[:, 0], yt.float()) if nout == 1 else nn.functional.cross_entropy(z, yt.long())
            loss = loss + 1e-4 * (lin.weight ** 2).sum(); opt.zero_grad(); loss.backward(); opt.step()
        with torch.no_grad(): z = (torch.as_tensor(B[te]) + lin(torch.as_tensor(X[te]))).numpy()
        pred[te] = (z[:, 0] > 0).astype(int) if nout == 1 else z.argmax(1)
    if dec == 'CLOSE':
        return {'premature': int(((pred == 1) & (y == 0)).sum()), 'missed': int(((pred == 0) & (y == 1)).sum()), 'wrong': int((pred != y).sum())}
    return {'opens where label places': int(((pred > 0) & (y == 0)).sum()), 'no open where label opens': int(((pred == 0) & (y > 0)).sum()),
            'wrong type': int(((pred > 0) & (y > 0) & (pred != y)).sum()), 'wrong': int((pred != y).sum())}


ub = {}
for bn, names in {'none (recalibrated E1c)': [], 'incoming key': ['incoming key'], 'incoming + opener keys': ['incoming key', 'opener key'],
                  'incoming, opener, previous keys, type of X': ['incoming key', 'opener key', 'previous member key', 'type of X'],
                  'all, with conjunctions': ['incoming key', 'opener key', 'previous member key', 'type of X', 'incoming x opener', 'incoming x previous', 'incoming x type of X']}.items():
    ub[bn] = {'close': resid(names, 'CLOSE'), 'open': resid(names, 'OPEN')}; print(bn, ub[bn], flush=True)
res['2. oracle-kind upper bound (residual probe on E1c logits, 2-fold over fresh-f messages)'] = ub
json.dump(res, open(sys.argv[3], 'w'), indent=1); print(json.dumps(res, indent=1))
