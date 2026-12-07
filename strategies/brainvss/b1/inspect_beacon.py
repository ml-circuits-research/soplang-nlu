"""brainVSS B1: why the beacon lowers keys right at 60,000 messages. For trained runs, on fresh f (previous keys given):
the keys read for the stars of a chosen key, the vote's mean weight per drawing for them and for all stars, and what
each drawing alone says for them.
  python inspect_beacon.py <run> [<run> ...] [--key negation]
"""
import os as _os, sys as _sys
_sys.path.insert(0, _os.path.join(_os.path.dirname(_os.path.abspath(__file__)), '../../../lib'))
from local_paths import LOCAL_DATA  # noqa: E402  (lib/local_paths.py: the local data and runs folders)
import argparse, json, os, sys, zlib
import numpy as np, torch
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import train as T

ap = argparse.ArgumentParser(); ap.add_argument('runs', nargs='+'); ap.add_argument('--key', default='negation'); a = ap.parse_args()
B = LOCAL_DATA + '/brainvss/b1/'
dev = torch.device('cuda')
out = {}
for run in a.runs:
    ck = torch.load(B + 'runs/' + run + '/model.pt', map_location=dev, weights_only=False); args = ck['args']; words = ck['words']
    vocab = {w: i for i, w in enumerate(words)}
    EV = T.Data(B + 'fresh-f', vocab)
    W = torch.as_tensor(T.word_stars(words, args['D'])).to(dev)
    rb = T.RouteBook(args['D'], W, M=args['M'], drop=[d for d in args['drop'].split(',') if d], dist=not args['no_dist'],
                     beacon_kind=args.get('beacon_kind', False), beacon_filled=args.get('beacon_filled', False), beacon_raw=args.get('beacon_raw', False)).to(dev)
    rb.load_state_dict(ck['rb']); rb.eval()
    gates = {}
    def hook(mod, inp, outp): gates['g'] = torch.softmax(outp, -1)
    rb.g.register_forward_hook(hook)
    with torch.no_grad():
        b = EV.batch(np.arange(EV.n), dev); y = b['y']
        lg, alone = rb(b, y, alone=True)
        g = gates['g']; k = T.KEYS.index(a.key); sel = y == k
        pred = lg.argmax(1)
        conf = {T.KEYS[j]: int(((pred == j) & sel).sum()) for j in range(len(T.KEYS)) if ((pred == j) & sel).any()}
        res = {'stars': int(sel.sum()), 'read as': conf,
               'mean vote weight, these stars': {d: round(float(g[sel, i].mean()), 3) for i, d in enumerate(T.DRAW)},
               'mean vote weight, all stars': {d: round(float(g[:, i].mean()), 3) for i, d in enumerate(T.DRAW)},
               'alone right on these stars': {d: round(float((alone[sel, i].argmax(1) == k).float().mean()), 3) for i, d in enumerate(T.DRAW)},
               'beacon alone reads these stars as': {T.KEYS[j]: int(((alone[sel, 4].argmax(1) == j)).sum()) for j in range(len(T.KEYS)) if (alone[sel, 4].argmax(1) == j).any()},
               'by wire type': {T.TYP[t]: [int(((pred == y) & sel & (b['wt'][b['wire']] == t)).sum()), int((sel & (b['wt'][b['wire']] == t)).sum())] for t in range(4) if (sel & (b['wt'][b['wire']] == t)).any()}}
        # the beacon's learned weight for this key against the keys it competes with, per wire type
        res['beacon weight b[type, key]'] = {T.TYP[t]: {kk: round(float(rb.b[t, T.KEYS.index(kk)]), 2) for kk in T.DOM[T.TYP[t]]} for t in (1, 3)}
    out[run] = res
    print(run, json.dumps(res, indent=1), flush=True)
json.dump(out, open(B + 'inspect-beacon-%s.json' % a.key, 'w'), indent=1)
