"""Codex validity on the long texts by length (words, sentences) and by source, from run/rows.jsonl, run/parts.jsonl,
the parts' circuits and run/combined.jsonl; judge results from run/judge/*.verdicts.jsonl.
  python3 -I eval-results/2026-11-29-long-texts-codex/analyse.py  -> prints a JSON summary and writes summary.json"""
import collections, json, os, re

HERE = os.path.dirname(os.path.abspath(__file__))
RUN = os.path.join(HERE, 'run')
WORD = re.compile(r"[^\W_]+(?:['’][^\W_]+)*")


def jsonl(path):
    return [json.loads(l) for l in open(path, encoding='utf8') if l.strip()] if os.path.exists(path) else []


rows = jsonl(os.path.join(RUN, 'rows.jsonl'))
parts = jsonl(os.path.join(RUN, 'parts.jsonl'))
combined = {o['id']: o for o in jsonl(os.path.join(RUN, 'combined.jsonl'))}
done = set()
for f in {p['file'] for p in parts}:
    for c in jsonl(os.path.join(RUN, 'parts', f.replace('.csv', '.circuits.jsonl'))): done.add((f, c['n']))
cut_ids = {p['id'] for p in parts if p['of'] > 1}
sentences = lambda t: max(1, len(re.findall(r'[.!?]+["”’)]?(?=\s|$)', t)))
WB = [(0, 40), (40, 80), (80, 150), (150, 250), (250, 400), (400, 10000)]
SB = [(1, 2), (2, 4), (4, 7), (7, 12), (12, 1000)]
band = lambda x, bands: next(f'{a}-{b - 1}' for a, b in bands if a <= x < b)
tab = {'words': collections.defaultdict(lambda: [0, 0]), 'sentences': collections.defaultdict(lambda: [0, 0]),
       'source': collections.defaultdict(lambda: [0, 0]), 'cut': collections.defaultdict(lambda: [0, 0])}
for r in rows:
    ok = r['id'] in combined
    w = len(WORD.findall(r['text']))
    for k, v in (('words', band(w, WB)), ('sentences', band(sentences(r['text']), SB)), ('source', r['dir']), ('cut', 'cut' if r['id'] in cut_ids else 'whole')):
        tab[k][v][0] += 1; tab[k][v][1] += ok
partsDone = sum((p['file'], p['n']) in done for p in parts)
summary = {'texts': len(rows), 'valid': len(combined), 'parts': len(parts), 'partsValid': partsDone,
           **{k: {b: {'texts': n, 'valid': ok, 'share': round(ok / n, 3) if n else None} for b, (n, ok) in sorted(v.items())} for k, v in tab.items()}}
judge = collections.defaultdict(collections.Counter)
jdir = os.path.join(RUN, 'judge')
if os.path.isdir(jdir):
    for f in sorted(os.listdir(jdir)):
        if f.endswith('.verdicts.jsonl'):
            for v in jsonl(os.path.join(jdir, f)): judge[f.split('-0')[0]][v['grade']] += 1
summary['judge'] = {k: dict(v) for k, v in judge.items()}
json.dump(summary, open(os.path.join(HERE, 'summary.json'), 'w'), indent=1)
print(json.dumps(summary, indent=1))
