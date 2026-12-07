"""brainVSS E1 root cause (Opus): the night runs side by side. Teacher forcing on the dev split and fresh f (train.py's
result.json: close and open errors, moves right, messages with every move right) and greedy free running (night.sh's
decodes: exact, grouping, word keys).
  python compare_night.py <out.md> run ...
"""
import os as _os, sys as _sys
_sys.path.insert(0, _os.path.join(_os.path.dirname(_os.path.abspath(__file__)), '../../../../lib'))
from local_paths import LOCAL_DATA  # noqa: E402  (lib/local_paths.py: the local data and runs folders)
import json, os, sys
E = LOCAL_DATA + '/brainvss/e1/runs'; O = LOCAL_DATA + '/brainvss/rootcause-opus/decode'
runs = sys.argv[2:]
rows = []


def tf(r, split):
    d = r.get(split)
    if not d: return {}
    rec = d['records']; g = lambda k: rec.get(k, {'right': 0, 'n': 0})
    prem = sum(rec[k]['right'] for k in rec if k.startswith('premature close (gold stays) |'))
    miss = sum(rec[k]['right'] for k in rec if k.startswith('missed close (gold closes) |'))
    on = g('OPEN, gold none'); oo = g('OPEN, gold opens')
    return {'premature': prem, 'missed': miss, 'close wrong': prem + miss, 'open wrong (gold none)': on['n'] - on['right'],
            'open wrong (gold opens)': oo['n'] - oo['right'], 'moves right': d['moves (as rVSS counts decisions)']['all | all']['acc'],
            'messages all moves right': d['messages with every move right']['acc']}


lines = ['| run | split | premature | missed | close wrong | open wrong (gold none / gold opens) | moves right | messages with every move right | free: exact | free: grouping | free: word keys |',
         '| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |']
for run in runs:
    p = os.path.join(E, run, 'result.json')
    r = json.load(open(p)) if os.path.exists(p) else {}
    for split, tag in (('dev split (teacher forcing)', 'dev'), ('fresh f (teacher forcing)', 'fresh-f')):
        t = tf(r, split)
        mp = os.path.join(O, f'{run}-{tag}-b1-measure.json')
        mm = json.load(open(mp))['all'] if os.path.exists(mp) else {}
        lines.append(f"| {run} | {tag} | {t.get('premature', '')} | {t.get('missed', '')} | {t.get('close wrong', '')} | {t.get('open wrong (gold none)', '')} / {t.get('open wrong (gold opens)', '')} | "
                     f"{t.get('moves right', '')} | {t.get('messages all moves right', '')} | {mm.get('exact % (of decoded messages)', '')} | {mm.get('grouping exact %', '')} | {mm.get('word keys right %', '')} |")
open(sys.argv[1], 'w').write('\n'.join(lines) + '\n'); print('\n'.join(lines))
