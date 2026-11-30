"""brainVSS E1 job C: reachability of the labels (parity_check.reachable, the v6 reader: reopen/point, the end open,
--parity2) with context.VALID at 0, 1 and 2, and what blocks the labels each level loses.
  python reach_valid.py <labels.jsonl> [<labels.jsonl> ...]"""
import sys, json, collections
sys.argv, files = sys.argv[:1], sys.argv[1:]
import parity_check as PC
from context import set_valid

for f in files:
    labels = {}
    for l in open(f):
        o = json.loads(l); labels.setdefault(o['text'], o)
    res = {}
    base = None
    for lv in (0, 1, 2):
        set_valid(lv); why = collections.Counter(); ok = set()
        for t, o in labels.items():
            r = PC.reachable(o, True, True, True)
            if r is None: ok.add(t)
            else: why[r] += 1
        lost = (base - ok) if base is not None else set()
        if base is None: base = ok
        res[lv] = dict(labels=len(labels), reachable=len(ok), pct=round(100 * len(ok) / len(labels), 2), lost_vs_0=len(lost),
                       lost_examples=sorted(lost)[:3], blocked_by_new=dict(collections.Counter(PC.reachable(labels[t], True, True, True) for t in lost).most_common(8)))
    print(f, json.dumps(res, indent=1))
