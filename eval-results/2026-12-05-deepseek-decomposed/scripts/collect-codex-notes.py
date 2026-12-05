"""Collects the Codex judge notes for the long-label calibration rows (matched by text) into calib-<kind>.jsonl:
{n, text, sop, codex_grade, codex_note, deepseek_grade}. kind = written | spacy.
  python3 -I collect-codex-notes.py"""
import csv, glob, json, os, sys
csv.field_size_limit(10**9)
here = os.path.dirname(os.path.abspath(__file__))
work = os.path.join(here, '../../../../webmeet-dataset/imported/_work/real-segments-v1')
for kind, pattern in (('written', 'write/*/*.circuits.jsonl'), ('spacy', 'judge/spacy/*/*.circuits.jsonl')):
    notes = {}
    for c in sorted(glob.glob(os.path.join(work, pattern))):
        v = c.replace('.circuits.jsonl', '.verdicts.jsonl')
        if not os.path.exists(v): continue
        by = {json.loads(l)['n']: json.loads(l) for l in open(c) if l.strip()}
        for l in open(v):
            if not l.strip(): continue
            g = json.loads(l); r = by.get(g['n'])
            if r: notes.setdefault(r['text'], (g['grade'], g.get('note', ''), r['sop']))
    d = os.path.join(work, 'long/calibration', kind)
    rows = list(csv.DictReader(open(os.path.join(d, '0001.csv'))))
    cg = {json.loads(l)['n']: json.loads(l)['grade'] for l in open(os.path.join(d, '0001.codex.jsonl'))}
    dg = {json.loads(l)['n']: json.loads(l)['grade'] for l in open(os.path.join(d, '0001.deepseek.jsonl'))}
    with open(os.path.join(here, '..', f'calib-{kind}.jsonl'), 'w') as f:
        for r in rows:
            n = int(r['n']); g, note, sop = notes.get(r['text'], (None, None, None))
            assert sop == r['sop'] and g == cg[n], (kind, n)
            f.write(json.dumps({'n': n, 'text': r['text'], 'sop': r['sop'], 'codex_grade': g, 'codex_note': note, 'deepseek_grade': dg.get(n)}) + '\n')
    print(kind, len(rows))
