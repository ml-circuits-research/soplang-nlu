"""brainVSS E1 root cause (Opus): tables from anatomy.py's output.
  python analyze_anatomy.py <anatomy.npz> <out.json>
1. Each gate term: spread of its contribution, and mean ablation (its contribution replaced by its mean over the
   decisions of that kind, so its information is removed but not its average offset): premature / missed closes,
   wrong opens, against E1c as trained.
2. Hypothesis 1: error rates by quintile of the vector diagnostics (norm of the incoming kind, confidence of the kind
   cleanup, norm of the pair codes, sharpness of the gate memories), and by wire depth, stack depth, message length,
   cascade index.
"""
import json, sys
import numpy as np

A = dict(np.load(sys.argv[1], allow_pickle=True)); names = list(A['names'])
CLOSE, OPEN = 3, 4
res = {}


def close_counts(z, y):
    p = z > 0
    return {'premature': int((p & (y == 0)).sum()), 'missed': int((~p & (y == 1)).sum()), 'wrong': int((p != (y == 1)).sum())}


def open_counts(Z, y, om):
    Z = np.where(om, Z, -1e9); p = Z.argmax(1)
    return {'opens where label places': int(((p > 0) & (y == 0)).sum()), 'no open where label opens': int(((p == 0) & (y > 0)).sum()),
            'wrong type': int(((p > 0) & (y > 0) & (p != y)).sum()), 'wrong': int((p != y).sum())}


ci = np.nonzero(A['kind'] == CLOSE)[0]; oi = np.nonzero(A['kind'] == OPEN)[0]
yc = A['lab'][ci]; yo = A['lab'][oi]
zc = A['gates'][ci, 0]; Zo = A['gates'][oi, 1:6]; om = A['openmask'][oi]
res['n'] = {'close decisions': int(len(ci)), 'label closes': int((yc == 1).sum()), 'open decisions': int(len(oi)), 'label opens': int((yo > 0).sum())}
res['E1c as trained'] = {'close': close_counts(zc, yc), 'open': open_counts(Zo, yo, om)}
abl = {}
for j, n in enumerate(names):
    pc = A['parts'][ci, j, 0]; po = A['parts'][oi, j, 1:6]
    zc2 = zc - pc + pc.mean(); Zo2 = Zo - po + po.mean(0, keepdims=True)
    cc = close_counts(zc2, yc); oc = open_counts(Zo2, yo, om)
    abl[n] = {'close: sd of contribution': round(float(pc.std()), 3), 'open: sd of contribution (mean over options)': round(float(po.std(0).mean()), 3),
              'close ablated': cc, 'open ablated': oc,
              'delta wrong close': cc['wrong'] - res['E1c as trained']['close']['wrong'], 'delta wrong open': oc['wrong'] - res['E1c as trained']['open']['wrong']}
res['mean ablation of one term'] = dict(sorted(abl.items(), key=lambda kv: -(kv[1]['delta wrong close'] + kv[1]['delta wrong open'])))
# grouped ablations
grp = {'every gs (route-book vote) term': [n for n in names if n.startswith('gs:')],
       'gs: drawings only (5 per destination)': [n for n in names if n.startswith('gs:') and 'drawing' in n],
       'gs: in holder H': [n for n in names if n.startswith('gs:') and n.endswith(' in H')],
       'gs: in top X': [n for n in names if n.startswith('gs:') and n.endswith(' in X')],
       'E1c additions (G3, G4, G5, gs)': [n for n in names if n.startswith(('G3', 'G4', 'G5', 'gs:'))],
       'pair memories G1 + G2': [n for n in names if n.startswith(('G1', 'G2'))],
       'every gl term': [n for n in names if n.startswith('gl:')]}
ga = {}
for g, ns in grp.items():
    js = [names.index(n) for n in ns]
    pc = A['parts'][ci][:, js, 0].sum(1); po = A['parts'][oi][:, js, 1:6].sum(1)
    cc = close_counts(zc - pc + pc.mean(), yc); oc = open_counts(Zo - po + po.mean(0, keepdims=True), yo, om)
    ga[g] = {'close': cc, 'open': oc}
res['mean ablation of a group of terms'] = ga


def quint(v, mask, err, label):
    v = v[mask]; e = err[mask]; ok = ~np.isnan(v); v, e = v[ok], e[ok]
    if not len(v): return {}
    qs = np.quantile(v, [0, .2, .4, .6, .8, 1])
    out = {}
    for i in range(5):
        s = (v >= qs[i]) & ((v <= qs[i + 1]) if i == 4 else (v < qs[i + 1]))
        out['q%d [%.3g, %.3g]' % (i + 1, qs[i], qs[i + 1])] = {'n': int(s.sum()), 'error %': round(100 * float(e[s].mean()), 2) if s.sum() else None}
    return out


errc = (zc > 0) != (yc == 1)
Zm = np.where(om, Zo, -1e9); erro = Zm.argmax(1) != yo
h1 = {}
for dname, idx, err in (('close', ci, errc), ('open', oi, erro)):
    t = {}
    for v in ('ks_rms', 'pi_max', 'pi_ent', 'q1_rms', 'q2_rms', 'ko_rms', 'kprev_rms', 'g1_top', 'g1_eff', 'g2_top', 'g2_eff', 'g3_top', 'g3_eff'):
        t[v] = quint(A[v][idx].astype(float), np.ones(len(idx), bool), err, v)
    for v, bins in (('wdepth', [0, 1, 2, 3, 4, 5, 99]), ('sdepth', [1, 2, 3, 4]), ('nt', [0, 6, 11, 16, 26, 41, 999]), ('casc', [0, 1, 2, 3, 99]), ('nb', [0, 1, 2, 3, 5, 8, 99])):
        x = A[v][idx]; tb = {}
        for lo, hi in zip(bins[:-1], bins[1:]):
            s = (x >= lo) & (x < hi)
            if s.sum(): tb['[%d, %d)' % (lo, hi)] = {'n': int(s.sum()), 'error %': round(100 * float(err[s].mean()), 2)}
        t[v] = tb
    h1[dname] = t
res['hypothesis 1: error rate by vector diagnostic and by position'] = h1
# norms summary
res['vector norms (rms modulus per element; 1 = unit phasor)'] = {v: {'mean': round(float(np.nanmean(A[v])), 3), 'p10': round(float(np.nanpercentile(A[v], 10)), 3), 'p90': round(float(np.nanpercentile(A[v], 90)), 3)}
                                                                 for v in ('ks_rms', 'ko_rms', 'kprev_rms', 'q1_rms', 'q2_rms', 'pi_max', 'g1_top', 'g1_eff', 'g2_top', 'g2_eff', 'g3_top', 'g3_eff')}
json.dump(res, open(sys.argv[2], 'w'), indent=1)
print(json.dumps(res, indent=1)[:20000])
