"""Held-out accuracy of hint heads per source (the `src` of each piece): act all / rarer (not info/query/task), ref
in piece / outside / none, person. Used for the corpus-annotations eval pieces (hints-data-corpus.mjs eval).
  python hints-measure-by-source.py --trunk <dir> --data <jsonl> --hints a.pt [b.pt ...] --out res.json"""
import argparse, json, os, sys
from collections import defaultdict
import torch
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import hints as Hm
import segmenter as S

ap = argparse.ArgumentParser(); ap.add_argument('--trunk', required=True); ap.add_argument('--data', required=True)
ap.add_argument('--hints', nargs='+', required=True); ap.add_argument('--out'); ap.add_argument('--threads', type=int, default=4)
a = ap.parse_args(); torch.set_num_threads(a.threads)
ck = Hm.trunk_ck(a.trunk); m, fz = S.from_ck(ck, 'cpu')
ev = Hm.read(a.data, 'eval'); H = Hm.encode_all(m, fz, ev, 'cpu'); Y = [Hm.labels(r) for r in ev]
res = {}
for hp in a.hints:
    hm = Hm.load_hints(hp, ck, 'cpu'); C = defaultdict(lambda: [0, 0])
    with torch.no_grad():
        for s in range(0, len(ev), 64):
            idx = list(range(s, min(len(ev), s + 64))); h, mask, ys = Hm.batch_of(H, Y, idx, 'cpu'); o = hm(h, mask)
            for b, i in enumerate(idx):
                src = ev[i].get('src', '?'); n = len(ev[i]['words'])
                pa = o['act'][b, :n].argmax(-1).tolist(); pp = o['person'][b, :n].argmax(-1).tolist(); pr = o['ref'][b, :n, :n + 2].argmax(-1).tolist()
                for j in range(n):
                    ya, yp, yr = Y[i]['act'][j], Y[i]['person'][j], Y[i]['ref'][j]
                    for key in (src, 'all'):
                        if ya != -100:
                            C[key + ' act'][0] += pa[j] == ya; C[key + ' act'][1] += 1
                            if Hm.ACTS[ya] not in ('info', 'query', 'task'): C[key + ' act rarer'][0] += pa[j] == ya; C[key + ' act rarer'][1] += 1
                        if yr != -100:
                            kind = 'none' if yr == 0 else 'outside' if yr == 1 else 'in piece'
                            C[key + ' ref'][0] += pr[j] == yr; C[key + ' ref'][1] += 1
                            C[key + ' ref ' + kind][0] += pr[j] == yr; C[key + ' ref ' + kind][1] += 1
                        if yp != -100: C[key + ' person'][0] += pp[j] == yp; C[key + ' person'][1] += 1
    res[hp] = {k: v for k, v in sorted(C.items())}
print(json.dumps(res, indent=1))
if a.out: json.dump(res, open(a.out, 'w'), indent=1)
