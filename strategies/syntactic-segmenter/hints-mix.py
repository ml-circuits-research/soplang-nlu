"""Data files of the hint-head variants trained on the corpus-annotations labels (hints-data-corpus.mjs), all measured on
the same held-out pieces as h4 (the split=eval pieces of h4's data file, kept as they are):
  human   the corpus pieces + h4's held-out pieces
  mix     the corpus pieces + h4's training pieces with their act labels removed (references and person kept: the audit of
          2026-12-08 found about half of the semantic-goal training goals wrong) + h4's held-out pieces
  mixall  the corpus pieces + every h4 piece, act labels kept
  measure the corpus-annotations eval pieces as split=eval, with h4's training pieces (only for the baselines of measure)
  python hints-mix.py <variant> <corpus.jsonl> <h4 data.jsonl> <out.jsonl> [corpus-eval.jsonl]
"""
import json, sys
variant, corpus, h4, out = sys.argv[1:5]
rows = lambda p: [json.loads(l) for l in open(p) if l.strip()]
H4 = rows(h4)
lines = []
if variant == 'measure':
    lines = [r for r in H4 if r['split'] == 'train'] + [dict(r, split='eval') for r in rows(sys.argv[5])]
else:
    lines = [r for r in rows(corpus) if r['split'] == 'train']
    for r in H4:
        if r['split'] == 'eval': lines.append(r); continue
        if variant == 'human': continue
        if variant == 'mix':
            r = dict(r, act=[-1] * len(r['act']))
            if not any(x != -1 for x in r['ref']) and not any(x >= 0 for x in r['person']): continue
        lines.append(r)
with open(out, 'w') as f:
    for r in lines: f.write(json.dumps(r) + '\n')
print(variant, len(lines), 'pieces;', sum(r['split'] == 'eval' for r in lines), 'held out')
