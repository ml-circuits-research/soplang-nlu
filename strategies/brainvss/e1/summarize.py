"""brainVSS E1: decisions under teacher forcing on fresh f, next to the rVSS controls of B3 (same 66,844 gold moves of
fresh f; the held-out rVSS chain: control-s1 = epoch 2, heldout-e8 = epoch 8; a19b saw the fresh-f texts).

  python summarize.py <e1 run dir> [<e1 run dir> ...]
"""
import json, os, sys
HERE = os.path.dirname(os.path.abspath(__file__))
B3 = os.path.join(os.path.dirname(HERE), 'b3', 'results')
ROWS = ['all | all', 'place | all', 'close | all', 'close | 1', 'close | 2-3', 'close | 4-7', 'close | 8+', 'close | after the last word, or no wire open',
        'open | all', 'open | 0', 'open | 1', 'open | 2-3', 'open | 4-7', 'open | 8+', 'claim | all', 'coord | all', 'reopen | all', 'point | all']
cols = []
for name in ('control-s1', 'heldout-e8', 'a19b'):
    f = os.path.join(B3, name + '-by-decision.json')
    if os.path.exists(f): cols.append(('rVSS ' + name, json.load(open(f))))
for d in sys.argv[1:]:
    r = json.load(open(os.path.join(d, 'result.json')))
    cols.append(('E1 ' + os.path.basename(d.rstrip('/')), r['fresh f (teacher forcing)']['moves (as rVSS counts decisions)']))
print('| decision | n | ' + ' | '.join(c[0] for c in cols) + ' |')
print('| --- | ---: | ' + ' | '.join('---:' for _ in cols) + ' |')
for k in ROWS:
    n = next((c[1][k]['n'] for c in cols if k in c[1]), 0)
    print(f'| {k} | {n} | ' + ' | '.join(('%.4f' % c[1][k]['acc']) if k in c[1] else '' for c in cols) + ' |')
for d in sys.argv[1:]:
    r = json.load(open(os.path.join(d, 'result.json')))
    print('\n' + os.path.basename(d.rstrip('/')), 'records (fresh f, teacher forcing):')
    for k, v in r['fresh f (teacher forcing)']['records'].items():
        if '|' in k and not k.endswith('| all'): continue
        print(f'  {k}: {v["acc"]:.4f} of {v["n"]}')
    print('  messages with every move right:', r['fresh f (teacher forcing)']['messages with every move right'])
    print('  mean per-wire cos:', r['fresh f (teacher forcing)']['mean per-wire cos'])
    print('  dev split: all moves', r['dev split (teacher forcing)']['moves (as rVSS counts decisions)']['all | all'])
