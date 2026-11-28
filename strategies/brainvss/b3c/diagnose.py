"""brainVSS B3c: why the grouping search fails, on fresh f (diagnosis only, nothing is chosen from it).

  python diagnose.py <messages.jsonl> <critic run dir> <search per-message.jsonl> <out.json>

For every message whose label groups are all contiguous (the only ones the chart can reach) and whose found grouping
is not the label's:
  - search error or critic error: the chart's objective (sum of the chosen spans' log-odds, each span with the
    structure of its chosen sub-spans) of the label's grouping against the found one. If the label scores higher, the
    search missed a better answer; if not, the critic prefers the wrong grouping.
  - what differs: missed label groups and extra found groups, by size (1 word, 2-3, 4 or more, the whole message).
"""
import json, sys, os
import numpy as np, torch
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import search as S
from stars3c import Stars, Message


def node_of(spans, i, j):
    inner = [s for s in spans if s != (i, j) and s[0] >= i and s[1] <= j]
    top = sorted(s for s in inner if not any(t != s and t[0] <= s[0] and s[1] <= t[1] for t in inner))
    cov = {p for a, b in top for p in range(a, b + 1)}
    own = tuple(p for p in range(i, j + 1) if p not in cov); kids = tuple(node_of(spans, a, b) for a, b in top)
    return kids[0] if (not own and len(kids) == 1) else (own, kids)


def main():
    msgs, run, per, out = sys.argv[1:5]
    torch.set_num_threads(1)
    st = Stars(); sc = S.Scorer(run)
    found = {}
    for line in open(per):
        p = json.loads(line); found[p['text']] = {frozenset(g) for g in p['critic']}
    objective = lambda M, groups: float(sc.logits(M, [(node_of(sorted((min(g), max(g)) for g in groups), min(g), max(g)), set(g)) for g in groups]).sum())
    res = {'wrong, label contiguous': 0, 'label scores higher (search error)': 0, 'found scores higher or equal (critic error)': 0,
           'missed label groups': {}, 'extra found groups': {}, 'by area': {}}
    size = lambda g, n: 'whole message' if len(g) == n else '1 word' if len(g) == 1 else '2-3 words' if len(g) <= 3 else '4+ words'
    for line in open(msgs):
        m = json.loads(line)
        if m['text'] not in found: continue
        gold = S.groups_of(m['acc'][0]); f = found[m['text']]
        if f == gold or not all(max(g) - min(g) + 1 == len(g) for g in gold): continue
        M = Message(st, m['words'], m['gaps']); n = M.n
        res['wrong, label contiguous'] += 1
        a = res['by area'].setdefault(m['area'], {'wrong': 0, 'search error': 0})
        a['wrong'] += 1
        if objective(M, gold) > objective(M, f) + 1e-6: res['label scores higher (search error)'] += 1; a['search error'] += 1
        else: res['found scores higher or equal (critic error)'] += 1
        for g in gold - f: k = size(g, n); res['missed label groups'][k] = res['missed label groups'].get(k, 0) + 1
        for g in f - gold: k = size(g, n); res['extra found groups'][k] = res['extra found groups'].get(k, 0) + 1
    print(json.dumps(res, indent=1)); json.dump(res, open(out, 'w'), indent=1)


if __name__ == '__main__':
    main()
