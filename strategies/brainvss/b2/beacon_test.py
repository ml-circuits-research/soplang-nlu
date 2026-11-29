"""brainVSS B2: the owner's hypothesis that the beacon signals confidence. The calibration (calibrate.py's logistic
regression; trained on set A, A-dev for checking, fresh f only measured) with the 12 guided-score features, with the 7
beacon features added (features.py --beacon), and with the beacon features alone; and each beacon feature's AUC.
  python beacon_test.py <registry features.jsonl> <fresh features.jsonl> <modernbert scores.jsonl> <out.json>
"""
import json, sys, os
import numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from calibrate import auc, fit, rule, lowest, load

reg, fr, mb, outp = sys.argv[1:5]
R = load(reg); Fr = load(fr); M = {o['n']: o['score'] for o in load(mb)}
names = json.load(open(fr + '.info.json'))['features']
X = np.array([o['features'] for o in R], float); y = np.array([o['label'] for o in R], float); sets = np.array([o['set'] for o in R])
tr, dv = sets == 'A', sets == 'A-dev'
Xf = np.array([o['features'] for o in Fr], float); bad = np.array([o['bad'] for o in Fr]); dis = np.array([o['disagree'] for o in Fr])
mbs = np.array([M[o['n']] for o in Fr]); share = dis.mean()
base = list(range(12)); bc = list(range(12, len(names)))
res = {'beacon features': names[12:], 'fresh f circuits': len(Fr), 'bad': int(bad.sum())}
for name, cols in (('12 guided features', base), ('12 guided + 7 beacon features', base + bc), ('7 beacon features alone', bc)):
    model, w = fit(X[tr][:, cols], y[tr]); s = model(Xf[:, cols])
    res[name] = {'A-dev AUC': round(auc(model(X[dv][:, cols]), y[dv] == 0), 4), 'fresh f AUC': round(auc(s, bad), 4),
                 'fresh f AUC, where spaCy and rVSS agree': round(auc(s[~dis], bad[~dis]), 4),
                 'caught at the baseline flag share (%.1f%%)' % (100 * share): rule(lowest(s, share), bad),
                 'with ModernBERT (mean of probabilities), fresh f AUC': round(auc((s + mbs) / 2, bad), 4),
                 'weights': {names[c]: v for c, v in zip(cols, w.values())}}
res['each beacon feature alone, fresh f AUC (higher value = more acceptable)'] = {names[c]: round(auc(Xf[:, c], bad), 4) for c in bc}
print(json.dumps(res, indent=1)); json.dump(res, open(outp, 'w'), indent=1)
