"""brainVSS B3c v2: the README's tables (v2 runs on the development split and on fresh f, against v1, rVSS a19b and
spaCy, by area and by whether the label's groups are all contiguous).
  python summarize2.py [.local-data/brainvss/b3c]
"""
import glob, json, os, sys
import numpy as np

B = sys.argv[1] if len(sys.argv) > 1 else '/home/salboaie/work/sopworlds/soplang-nlu/.local-data/brainvss/b3c'
runs = {}
for f in sorted(glob.glob(os.path.join(B, 'v2', 'runs', '*', 'result.json'))):
    r = json.load(open(f)); runs[r['run']] = r

# v1 (chart + structured-star critic, seed 1) per message, split the same way
v1 = {}
pm = os.path.join(B, 'search-vsa-mlp-s1.per-message.jsonl')
if os.path.exists(pm):
    for line in open(pm):
        p = json.loads(line)
        gold = {tuple(g) for g in p['label']}; pred = {tuple(g) for g in p['critic']}
        cont = all(g[-1] - g[0] + 1 == len(g) for g in gold)
        for key in (p['area'], 'all', 'label contiguous' if cont else 'label not contiguous'):
            a = v1.setdefault(key, [0, 0, 0, 0, 0]); a[0] += 1; a[1] += int(pred == gold); a[2] += len(pred & gold); a[3] += len(pred); a[4] += len(gold)


def fmt(e):
    return '%d (%.1f%%) | %.3f' % (e['exact'], e['exact %'], e['F1'])


def v1cell(key):
    n, ex, hit, pr, gd = v1[key]; p, r = hit / pr, hit / gd
    return '%d (%.1f%%) | %.3f' % (ex, 100 * ex / n, 2 * p * r / (p + r))


print('Development split (exact grouping and F1 against the label), epoch kept\n')
print('| Run | Options | Dev exact | Dev F1 | Kept epoch | Train violations by epoch |')
print('| --- | --- | ---: | ---: | ---: | --- |')
for name, r in runs.items():
    d = r['dev']['all']['critic']; kept = max(r['log'], key=lambda x: x['dev']['exact'])['epoch']
    vio = ','.join(str(x.get('train violations', '-')) for x in r['log'] if x['epoch'] > 0)
    print('| %s | %s | %.1f%% | %.3f | %d | %s |' % (name, ', '.join('%s=%s' % kv for kv in r['opts'].items() if kv[0] != 'init') + (' (init)' if 'init' in r['opts'] else ''), d['exact %'], d['F1'], kept, vio))
for key in ('webmeet', 'general', 'all', 'label contiguous', 'label not contiguous'):
    print('\nFresh f, %s: exact grouping | group F1\n' % key)
    any_r = next(iter(runs.values()))['fresh f'][key]
    print('| Reader | Messages | Exact | F1 |'); print('| --- | ---: | ---: | ---: |')
    if v1: print('| v1 chart + critic (vsa-mlp-s1) | %d | %s |' % (v1[key][0], v1cell(key)))
    for name, r in runs.items():
        e = r['fresh f'][key]['critic']; print('| v2 %s | %d | %s |' % (name, e['messages'], fmt(e)))
    for ref in ('rvss', 'spacy'):
        e = any_r[ref]; print('| %s | %d | %s |' % (ref, e['messages'], fmt(e)))
print('\nSearch errors (label scores above the decoded grouping, fresh f):', {n: r['fresh f']['label scores above the decoded grouping (search errors)'] for n, r in runs.items()})

# what differs, as diagnose.py for v1: over fresh-f messages whose label groups are all contiguous and whose grouping
# is wrong, missed label groups and extra groups by size
side = json.load(open(os.path.join(B, 'v2', 'data.fresh.json')))
size = lambda g, n: 'whole message' if len(g) == n else '1 word' if len(g) == 1 else '2-3 words' if len(g) <= 3 else '4+ words'
print('\nWrong fresh-f messages with contiguous labels: missed / extra groups by size')
print('| Run | Wrong | Missed 1 / 2-3 / 4+ / whole | Extra 1 / 2-3 / 4+ / whole |')
print('| --- | ---: | --- | --- |')
d1 = os.path.join(B, 'diagnose-vsa-mlp-s1.json')
if os.path.exists(d1):
    d = json.load(open(d1)); K = ['1 word', '2-3 words', '4+ words', 'whole message']
    print('| v1 vsa-mlp-s1 | %d | %s | %s |' % (d['wrong, label contiguous'], ' / '.join(str(d['missed label groups'].get(k, 0)) for k in K), ' / '.join(str(d['extra found groups'].get(k, 0)) for k in K)))
for name in runs:
    pm = os.path.join(B, 'v2', 'runs', name, 'fresh.per-message.jsonl')
    if not os.path.exists(pm): continue
    wrong, miss, extra = 0, {}, {}
    for line in open(pm):
        p = json.loads(line); f = side[str(p['line'])]
        gold = {tuple(g) for g in f['label']}
        if not all(g[-1] - g[0] + 1 == len(g) for g in gold): continue
        n = max(max(g) for g in gold) + 1
        pred = {tuple(range(i, j + 1)) for i, j in p['pred']}
        if pred == gold: continue
        wrong += 1
        for g in gold - pred: miss[size(g, n)] = miss.get(size(g, n), 0) + 1
        for g in pred - gold: extra[size(g, n)] = extra.get(size(g, n), 0) + 1
    K = ['1 word', '2-3 words', '4+ words', 'whole message']
    print('| v2 %s | %d | %s | %s |' % (name, wrong, ' / '.join(str(miss.get(k, 0)) for k in K), ' / '.join(str(extra.get(k, 0)) for k in K)))
