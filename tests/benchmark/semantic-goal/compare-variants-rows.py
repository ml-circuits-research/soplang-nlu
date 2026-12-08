# python3 tests/benchmark/semantic-goal/compare-variants-rows.py <store of judged circuits> <run A> <run B> [x: print the rows that differ in verdict]
# Paired comparison per row (one row = one decision unit; goals of one row move together when one hint changes a link):
# for each row with differing goals, the number accepted among its differing goals in A against B; sign test on rows.
import json, sys, glob, math
from collections import defaultdict
store, A, B = sys.argv[1:4]
V = {}
for f in glob.glob(store + '/*.jsonl'):
    for l in open(f):
        r = json.loads(l)
        for j in r['judgments']: V[(r['context'], r['input'], j['sop'])] = j
rows = lambda d: {(r.get('context') or '', r['input']): r for r in map(json.loads, open(d + '/baseline.jsonl'))}
a, b = rows(A), rows(B)
win = lose = tie = 0; ex = []
for k, ra in a.items():
    rb = b.get(k)
    if not rb: continue
    n = max(len(ra['goals']), len(rb['goals']))
    da = [ra['goals'][i] for i in range(n) if i < len(ra['goals']) and (i >= len(rb['goals']) or ra['goals'][i] != rb['goals'][i])]
    db = [rb['goals'][i] for i in range(n) if i < len(rb['goals']) and (i >= len(ra['goals']) or ra['goals'][i] != rb['goals'][i])]
    if not da and not db: continue
    acc = lambda g: (V.get((k[0], k[1], g)) or {}).get('verdict') == 'accepted'
    sa, sb = sum(map(acc, da)), sum(map(acc, db))
    if sa > sb: lose += 1
    elif sb > sa: win += 1
    else: tie += 1
    if sa != sb: ex.append((k, da, db, sa, sb))
m = win + lose
p = min(1, 2 * sum(math.comb(m, i) for i in range(0, min(win, lose) + 1)) / 2 ** m) if m else 1
print(json.dumps({'rows differing': win + lose + tie, 'rows hints better': win, 'rows off better': lose, 'rows tie': tie, 'sign p': round(p, 3)}))
if len(sys.argv) > 4:
    for k, da, db, sa, sb in ex:
        print('=' * 100); print('CONTEXT:', k[0][:300]); print('INPUT:', k[1][:600]); print(f'off accepted {sa}, hints accepted {sb}')
        for tag, gs in (('OFF', da), ('HINTS', db)):
            for g in gs:
                j = V.get((k[0], k[1], g)) or {}
                print(f'--- {tag} [{j.get("verdict")}] {str(j.get("note") or j.get("cause") or "")[:300]}'); print(g)
