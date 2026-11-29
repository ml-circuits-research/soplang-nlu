"""brainVSS E1 root cause (Opus), step 4: does the reading's own constellation (the per-wire cosine, built from the
route book's voted addresses with soft receivers) push the gates against their cross-entropy?

On a set of messages, the gradient of each training loss (train.losses: key, cos, close, open, gather, form) with
respect to each group of gate parameters (G1..G6 values and keys, gl, gs) and of the route book. Reports per group the
gradient norm of each loss and the cosine between the cosine-loss gradient and the gate cross-entropy gradient
(close + open): negative = the reading's constellation pulls the gates away from the label's opens and closes.
  python gradcheck.py <run dir> <data prefix> <out.json> [--limit 960]
"""
import argparse, json, os, sys
import numpy as np, torch
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from olib import load, batches, e1train

ap = argparse.ArgumentParser(); ap.add_argument('run'); ap.add_argument('data'); ap.add_argument('out')
ap.add_argument('--limit', type=int, default=960); ap.add_argument('--threads', type=int, default=2); ap.add_argument('--bs', type=int, default=48)
a = ap.parse_args()
torch.set_num_threads(a.threads); dev = torch.device('cpu')
m, EV = load(a.run, a.data, dev)
m.train()
groups = {}
for n, p in m.named_parameters():
    g = n.split('.')[0]
    if g in ('G1', 'G2', 'G3', 'G4', 'G5', 'G6', 'gl', 'gs'): groups.setdefault('gate ' + g, []).append(p)
    elif g in ('A', 'B', 'Lm', 'thP', 'thPC', 'thT', 'b', 'QB', 'VB', 'g', 'beta'): groups.setdefault('route book', []).append(p)
    elif g in ('K', 'K2', 'lam', 'lamh', 'lamg', 'lam2', 'beta_k', 'beta_k2', 'g2', 'KC', 'beta_c'): groups.setdefault('kinds', []).append(p)
allp = [p for ps in groups.values() for p in ps]
acc = {}


def grads(loss):
    gs = torch.autograd.grad(loss, allp, retain_graph=True, allow_unused=True)
    out = {}; i = 0
    for gname, ps in groups.items():
        v = []
        for p in ps:
            g = gs[i]; i += 1
            v.append((g if g is not None else torch.zeros_like(p)).reshape(-1))
        out[gname] = torch.cat(v).detach()
    return out


for ms, b in batches(EV, dev, a.bs, a.limit):
    out = e1train.forward(m, b, want_cos=True)
    L = e1train.losses(out, b)
    L['gate CE (close + open)'] = L['close'] + L['open']
    for ln in ('cos', 'gate CE (close + open)', 'key', 'close', 'open'):
        g = grads(L[ln])
        for gname, v in g.items():
            acc.setdefault(ln, {}).setdefault(gname, torch.zeros_like(v)).add_(v)
    print(ms[-1] + 1, {k: round(float(v), 4) for k, v in L.items()}, flush=True)
res = {}
for gname in groups:
    gc = acc['cos'][gname]; ge = acc['gate CE (close + open)'][gname]
    cos = float((gc * ge).sum() / (gc.norm() * ge.norm()).clamp_min(1e-12))
    res[gname] = {'|grad| cos loss': float(gc.norm()), '|grad| gate CE': float(ge.norm()), '|grad| key CE': float(acc['key'][gname].norm()),
                  'cos(grad cos loss, grad gate CE)': round(cos, 4),
                  'cos(grad cos loss, grad close CE)': round(float((gc * acc['close'][gname]).sum() / (gc.norm() * acc['close'][gname].norm()).clamp_min(1e-12)), 4),
                  'cos(grad cos loss, grad open CE)': round(float((gc * acc['open'][gname]).sum() / (gc.norm() * acc['open'][gname].norm()).clamp_min(1e-12)), 4)}
json.dump(res, open(a.out, 'w'), indent=1)
print(json.dumps(res, indent=1))
