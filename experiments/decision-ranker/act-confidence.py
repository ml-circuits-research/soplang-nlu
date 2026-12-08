"""How sure is the act-type hint when it is right? Precision and coverage of the h4 act head on the held-out pieces, by
predicted type and confidence: the numbers an abstaining goal-type classifier would start from (2026-12-08)."""
import json, sys, os
from collections import Counter
import torch
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'strategies', 'syntactic-segmenter'))
import hints as Hm, segmenter as S
trunk, hp, data, out = sys.argv[1:5]
torch.set_num_threads(4)
ck = Hm.trunk_ck(trunk); m, fz = S.from_ck(ck); hm = Hm.load_hints(hp, ck)
ev = Hm.read(data, 'eval'); H = Hm.encode_all(m, fz, ev, 'cpu'); Y = [Hm.labels(r) for r in ev]
C = Counter()
with torch.no_grad():
    for s in range(0, len(ev), 64):
        idx = list(range(s, min(len(ev), s + 64))); h, mask, ys = Hm.batch_of(H, Y, idx, 'cpu'); o = hm(h, mask)
        p = torch.softmax(o['act'].float(), -1); conf, pred = p.max(-1)
        sel = ys['act'] != -100
        for c, pr, y in zip(conf[sel].tolist(), pred[sel].tolist(), ys['act'][sel].tolist()):
            t = Hm.ACTS[pr]; g = t if t in ('info', 'query', 'task', 'constraint') else 'other 16'
            for th in (0.0, 0.8, 0.9, 0.95):
                if c >= th: C[(g, th, 'n')] += 1; C[(g, th, 'ok')] += pr == y
            C[(g, 'labelled')] += Hm.ACTS[y] == t if g != 'other 16' else Hm.ACTS[y] not in ('info', 'query', 'task', 'constraint')
res = {}
for g in ('info', 'query', 'task', 'constraint', 'other 16'):
    res[g] = {str(th): [C[(g, th, 'n')], round(C[(g, th, 'ok')] / max(1, C[(g, th, 'n')]), 3)] for th in (0.0, 0.8, 0.9, 0.95)}
    res[g]['labelled words of this type'] = C[(g, 'labelled')]
json.dump(res, open(out, 'w'), indent=1); print(json.dumps(res))
