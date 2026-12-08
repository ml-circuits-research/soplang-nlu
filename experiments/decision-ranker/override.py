"""The ranker as a cautious override (2026-12-08): keep the rules' choice unless the ranker gives another option a
probability at least `t` higher. 5-fold CV grouped by text, wide options, linear scorer, several L2 strengths."""
import json, sys
from collections import Counter
import torch
import ranker as Rk
R = [json.loads(l) for l in open(sys.argv[1]) if l.strip()]
torch.set_num_threads(4)
D, dim = Rk.build(R, True); F5 = Rk.folds(D); res = {}
for l2 in (1e-3, 1e-2, 3e-2):
    C = Counter()
    for j in range(5):
        tr = [i for k, f in enumerate(F5) if k != j for i in f]; m = Rk.train(D, tr, dim, l2=l2)
        M, valid, gold, rules, E = Rk.pack(D, F5[j], 0)
        with torch.no_grad(): p = torch.softmax(m(M).masked_fill(~valid, -1e4), 1)
        best = p.argmax(1); margin = p.gather(1, best[:, None])[:, 0] - p.gather(1, rules[:, None])[:, 0]
        for t in (0.0, 0.2, 0.4, 0.6):
            pick = torch.where(margin >= t, best, rules) if t > 0 else best
            ok = gold.gather(1, pick[:, None])[:, 0]; rok = gold.gather(1, rules[:, None])[:, 0]
            C[(t, 'ok')] += int(ok.sum()); C[(t, 'changed')] += int((pick != rules).sum()); C[(t, 'fixed')] += int((ok & ~rok).sum()); C[(t, 'broken')] += int((rok & ~ok).sum())
        C['rules'] += int(gold.gather(1, rules[:, None]).sum()); C['n'] += len(F5[j])
    res[str(l2)] = {'rules': round(100 * C['rules'] / C['n'], 1), **{str(t): dict(acc=round(100 * C[(t, 'ok')] / C['n'], 1), changed=C[(t, 'changed')], fixed=C[(t, 'fixed')], broken=C[(t, 'broken')]) for t in (0.0, 0.2, 0.4, 0.6)}}
    print(l2, json.dumps(res[str(l2)]), flush=True)
json.dump(res, open(sys.argv[2], 'w'), indent=1)
