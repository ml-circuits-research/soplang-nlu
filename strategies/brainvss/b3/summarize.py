"""brainVSS B3: decisions right under teacher forcing on fresh f, by kind and distance (as rVSS measures them: the
distance from the incoming word to the opener of the wire the decision acts on), and the stop rule of DESIGN B3:
open at 8+ words must rise by at least 2 points and close at 2-3 words by at least 1 point over a19b, in three seeds.
  python summarize.py [$SOP_NLU_LOCAL_DATA/brainvss/b3/runs]
"""
import os as _os, sys as _sys
_sys.path.insert(0, _os.path.join(_os.path.dirname(_os.path.abspath(__file__)), '../../../lib'))
from local_paths import LOCAL_DATA  # noqa: E402  (lib/local_paths.py: the local data and runs folders)
import json, os, sys

D = sys.argv[1] if len(sys.argv) > 1 else LOCAL_DATA + '/brainvss/b3/runs'
KEYS = ['all | all', 'open | 1', 'open | 2-3', 'open | 4-7', 'open | 8+', 'close | 1', 'close | 2-3', 'close | 4-7', 'close | 8+', 'place | all',
        'coord | all', 'claim | all', 'reopen | all', 'point | all']


def load(r):
    for f in ('by-decision.json', 'by-decision-d19nf-fresh-f.json'):
        p = os.path.join(D, r, f)
        if os.path.exists(p): return json.load(open(p))
    return None


runs = [r for r in ('a19b', 'control-s1', 'control-s2', 'control-s3', 'vote-s1', 'vote-s2', 'vote-s3') if load(r)]
R = {r: load(r) for r in runs}
print('| Decision | n | ' + ' | '.join(runs) + ' |'); print('| --- | ---: |' + ' ---: |' * len(runs))
for k in KEYS:
    n = next((R[r][k]['n'] for r in runs if k in R[r]), 0)
    print(f'| {k} | {n:,} | ' + ' | '.join(f"{R[r][k]['acc']:.4f}" if k in R[r] else '-' for r in runs) + ' |')
acc = lambda r, k: R[r][k]['acc'] if r in R and k in R[r] else None
print()
for ref in ('a19b', 'control'):
    for s in (1, 2, 3):
        v = 'vote-s%d' % s; c = ref if ref == 'a19b' else 'control-s%d' % s
        if v in R and c in R:
            d8 = 100 * (acc(v, 'open | 8+') - acc(c, 'open | 8+')); d23 = 100 * (acc(v, 'close | 2-3') - acc(c, 'close | 2-3'))
            print(f'{v} - {c}: open 8+ {d8:+.2f} points (needs +2), close 2-3 {d23:+.2f} (needs +1) -> {"passes" if d8 >= 2 and d23 >= 1 else "fails"}')
