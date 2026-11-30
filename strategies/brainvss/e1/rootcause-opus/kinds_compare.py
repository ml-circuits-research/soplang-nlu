"""brainVSS E1 root cause (Opus): is E1's kind cleanup softer than rVSS's? The same kind formula (window of word stars and
station posteriors, permutation-coded, soft cleanup over 64 kind stars, a second level) run on every fresh-f token with
E1c's learned parameters and with the held-out rVSS's (b3 heldout-e8; no punctuation stars in rVSS's window).
  python kinds_compare.py <E1 run> <rVSS model.pt> <fresh-f prefix> <out.json>
"""
import json, sys, os
import numpy as np, torch
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from olib import load

m, EV = load(sys.argv[1], sys.argv[3], torch.device('cpu'))
rv = torch.load(sys.argv[2], map_location='cpu', weights_only=False)['state']
res = {'rho equal': bool(torch.equal(rv['rho'], m.rho)), 'station stars equal': bool(torch.allclose(rv['Hs'], m.Hs))}
b = EV.batch(np.arange(EV.n), torch.device('cpu'))
def stats(name):
    with torch.no_grad():
        kap, pi = m.kinds(b['wid'], b['left'], b['right'], b['post'], b['gb'], b['ga'])
    pm = pi.max(1).values.numpy(); ent = (-(pi * pi.clamp_min(1e-12).log()).sum(1)).numpy(); r = kap.abs().pow(2).mean(1).sqrt().numpy()
    res[name] = {'top kind probability: mean / p10 / p50 / p90': [round(float(x), 3) for x in (pm.mean(), *np.percentile(pm, [10, 50, 90]))],
                 'entropy (nats; uniform over 64 = 4.16): mean': round(float(ent.mean()), 3),
                 'rms modulus of the kind vector: mean / p10 / p90': [round(float(x), 3) for x in (r.mean(), *np.percentile(r, [10, 90]))],
                 'tokens': int(len(pm))}
stats('E1c')
with torch.no_grad():
    for k in ('lam', 'lamh', 'K', 'beta_k', 'lam2', 'K2', 'beta_k2', 'g2'): getattr(m, k).copy_(rv[k])
    m.lamg.zero_()
stats('held-out rVSS (heldout-e8)')
json.dump(res, open(sys.argv[4], 'w'), indent=1); print(json.dumps(res, indent=1))
