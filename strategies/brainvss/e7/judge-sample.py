"""brainVSS E7: a Codex judging part of the picks no judge had seen (compare.py --unknown-out): for each chooser on the
whole pool, a random sample of at most --per its unknown picks (seed fixed), as one CSV (n, text, sop) for
tests/benchmark/syntax/codex/judge-batch.mjs; and the map back (n -> mid, core) for the verdicts.
  python judge-sample.py <unknown.jsonl> <pool circuits.jsonl> <out part.csv> [--per 300] [--who pool:E7,pool:ModernBERT,pool:B2] [--seed 3]
  python judge-sample.py --back <part.csv> <part.verdicts.jsonl> <out judged.jsonl>
"""
import argparse, csv, json, random, sys
ap = argparse.ArgumentParser(); ap.add_argument('a'); ap.add_argument('b'); ap.add_argument('c'); ap.add_argument('--per', type=int, default=300)
ap.add_argument('--who', default='pool:E7,pool:ModernBERT,pool:B2'); ap.add_argument('--seed', type=int, default=3); ap.add_argument('--back', action='store_true')
a = ap.parse_args()
if a.back:
    rows = {int(r['n']): r for r in csv.DictReader(open(a.a))}
    with open(a.c, 'w') as f:
        k = 0
        for l in open(a.b):
            v = json.loads(l); r = rows.get(int(v['n']))
            if r is None: continue
            f.write(json.dumps({'mid': int(r['mid']), 'core': r['core'], 'verdict': 'accepted' if v['grade'] == 'L8' else 'rejected', 'grade': v['grade']}) + '\n'); k += 1
    print(k); sys.exit()
U = [json.loads(l) for l in open(a.a)]
sop = {}
for l in open(a.b):
    o = json.loads(l); sop[o['cid']] = o['sop']
random.seed(a.seed); pick = {}
for w in a.who.split(','):
    cand = [u for u in U if w in u['who']]
    random.shuffle(cand)
    for u in cand[:a.per]: pick[(u['mid'], u['core'])] = u
with open(a.c, 'w', newline='') as f:
    wr = csv.writer(f); wr.writerow(['n', 'text', 'sop', 'mid', 'core'])
    for n, ((mid, core), u) in enumerate(sorted(pick.items(), key=lambda x: (x[0][0], x[0][1]))):
        wr.writerow([n + 1, u['text'], sop[f"{mid}:{u['i']}"], mid, core])
print(len(pick))
