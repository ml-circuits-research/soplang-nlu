"""brainVSS E1 root cause (Opus): close errors by the sharpness of the two pair memories' attention (G1, G2), stratified by
the cascade index (closes already made at the word) and by the members the constellation has so far; and by cascade
index and wire type. Input: anatomy.py's output.
  python strata.py <anatomy.npz> <out.json>
"""
import json, sys
import numpy as np

A = dict(np.load(sys.argv[1], allow_pickle=True))
ci = np.nonzero(A['kind'] == 3)[0]; y = A['lab'][ci]; z = A['gates'][ci, 0]; err = (z > 0) != (y == 1)
pre = (z > 0) & (y == 0); mis = (z <= 0) & (y == 1)
t1 = A['g1_top'][ci]; t2 = A['g2_top'][ci]; casc = A['casc'][ci]; nb = A['nb'][ci]; xt = A['xt'][ci]
out = {}
sharp = (t1 > 0.6) & (t2 > 0.6); diff = (t1 < 0.6) & (t2 < 0.6)
for nm, s in (('both memories sharp (top>0.6)', sharp), ('one sharp', ~sharp & ~diff), ('both diffuse (top<0.6)', diff)):
    out[nm] = {'n': int(s.sum()), 'errors': int(err[s].sum()), 'premature': int(pre[s].sum()), 'missed': int(mis[s].sum()), 'error %': round(100 * err[s].mean(), 2)}
strat = {}
for cn, cs in (('casc 0', casc == 0), ('casc 1', casc == 1), ('casc 2+', casc >= 2)):
    for bn, bs in (('nb 1', nb == 1), ('nb 2', nb == 2), ('nb 3+', nb >= 3)):
        s = cs & bs
        if s.sum() < 200: continue
        strat[cn + ', ' + bn] = {'n': int(s.sum()), 'error % sharp': round(100 * err[s & sharp].mean(), 2) if (s & sharp).sum() else None, 'n sharp': int((s & sharp).sum()),
                                 'error % diffuse': round(100 * err[s & diff].mean(), 2) if (s & diff).sum() else None, 'n diffuse': int((s & diff).sum())}
out['stratified by cascade index and members so far'] = strat
cb = {}
for c in range(5):
    s = np.minimum(casc, 4) == c
    cb[str(c) if c < 4 else '4+'] = {'n': int(s.sum()), 'label closes': int((y[s] == 1).sum()), 'premature': int(pre[s].sum()), 'missed': int(mis[s].sum())}
out['close errors by cascade index (closes already at the word)'] = cb
tb = {}
for t, nm in enumerate(['nominal', 'relation', 'coordination', 'clause']):
    s = xt == t; tb[nm] = {'n': int(s.sum()), 'premature': int(pre[s].sum()), 'missed': int(mis[s].sum())}
out['close errors by type of X'] = tb
json.dump(out, open(sys.argv[2], 'w'), indent=1); print(json.dumps(out, indent=1))
