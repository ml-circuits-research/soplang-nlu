"""brainVSS E7b: a Codex Sol sample of the circuits no judge had seen, for one held-out set: up to --pool of E7b's
unknown picks on the whole pool (compare.py --unknown-out, who contains pool:E7), up to --top of the reader's unknown
top-1 circuits and up to --read of its other unknown readings (readings.mjs --unknown-out); random, seed fixed,
deduplicated by (message, core). Writes one CSV (n, text, sop, mid, core, who) for
tests/benchmark/syntax/codex/judge-batch.mjs, and maps the verdicts back.
  python judge-sample.py <unknown picks.jsonl> <pool circuits.jsonl> <unknown readings.jsonl> <out.csv> [--pool 300] [--top 150] [--read 150]
  python judge-sample.py --back <part.csv> <verdicts.jsonl> <out judged.jsonl>
"""
import argparse, csv, json, random, sys
ap = argparse.ArgumentParser(); ap.add_argument('a'); ap.add_argument('b'); ap.add_argument('c'); ap.add_argument('d', nargs='?')
ap.add_argument('--pool', type=int, default=300); ap.add_argument('--top', type=int, default=150); ap.add_argument('--read', type=int, default=150)
ap.add_argument('--seed', type=int, default=7); ap.add_argument('--back', action='store_true')
a = ap.parse_args()
if a.back:
    rows = {int(r['n']): r for r in csv.DictReader(open(a.a))}
    k = 0
    with open(a.c, 'w') as f:
        for l in open(a.b):
            v = json.loads(l); r = rows.get(int(v['n']))
            if r is None: continue
            f.write(json.dumps({'mid': int(r['mid']), 'core': r['core'], 'verdict': 'accepted' if v['grade'] == 'L8' else 'rejected', 'grade': v['grade'], 'who': r['who']}) + '\n'); k += 1
    print(k); sys.exit()
random.seed(a.seed)
sop = {}
for l in open(a.b):
    o = json.loads(l); sop[o['cid']] = o['sop']
U = [json.loads(l) for l in open(a.a)]
P = [u for u in U if 'pool:E7' in u['who']]; random.shuffle(P)
R = [json.loads(l) for l in open(a.c)]
T = [r for r in R if 'top1' in r['who']]; O = [r for r in R if 'top1' not in r['who']]; random.shuffle(T); random.shuffle(O)
pick = {}
for u in P[:a.pool]: pick[(u['mid'], u['core'])] = (u['text'], sop[f"{u['mid']}:{u['i']}"], 'pool pick')
for lst, n, who in ((T, a.top, 'reader top-1'), (O, a.read, 'reader reading')):
    k = 0
    for r in lst:
        if k >= n: break
        key = (r['mid'], r['core'])
        if key in pick: pick[key] = (pick[key][0], pick[key][1], pick[key][2] + '+' + who); continue
        pick[key] = (r['text'], r['sop'], who); k += 1
with open(a.d, 'w', newline='') as f:
    w = csv.writer(f); w.writerow(['n', 'text', 'sop', 'mid', 'core', 'who'])
    for n, ((mid, core), (text, s, who)) in enumerate(sorted(pick.items(), key=lambda x: (x[0][0], x[0][1]))):
        w.writerow([n + 1, text, s, mid, core, who])
print(len(pick))
