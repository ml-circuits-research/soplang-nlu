"""brainVSS B1: the README's tables from the runs' result.json files.
  python summarize.py [$SOP_NLU_LOCAL_DATA/brainvss/b1/runs]
"""
import os as _os, sys as _sys
_sys.path.insert(0, _os.path.join(_os.path.dirname(_os.path.abspath(__file__)), '../../../lib'))
from local_paths import LOCAL_DATA  # noqa: E402  (lib/local_paths.py: the local data and runs folders)
import json, os, sys
import numpy as np

D = sys.argv[1] if len(sys.argv) > 1 else LOCAL_DATA + '/brainvss/b1/runs'


def load(r):
    f = os.path.join(D, r, 'result.json')
    return json.load(open(f)) if os.path.exists(f) else None


def pc(x): return '%.2f%%' % x['%']


def main_table(names, title):
    print('\n### ' + title + '\n')
    print('| Run | Model | Reading | Keys right | Words | Held wires | Messages all keys right | webmeet | general |')
    print('| --- | --- | --- | ---: | ---: | ---: | ---: | ---: | ---: |')
    for r in names:
        d = load(r)
        if not d: continue
        for model in ('routebook', 'logreg'):
            for mode in ('free', 'tf'):
                k = model + ' ' + mode
                if k not in d: continue
                x = d[k]
                print(f"| {r} | {'route book' if model == 'routebook' else 'logistic (M2a control)'} | {'in order' if mode == 'free' else 'previous keys given'} | "
                      f"{pc(x['all'])} | {pc(x['words'])} | {pc(x['held wires'])} | {pc(x['messages all keys right'])} | {pc(x['by area']['webmeet'])} | {pc(x['by area']['general'])} |")


def seeds(prefix, ns):
    rows = [load(f'{prefix}-s{n}') for n in ns]; rows = [r for r in rows if r]
    if not rows: return
    print(f'\n{prefix}: {len(rows)} seeds')
    for k in ('routebook free', 'routebook tf', 'logreg free', 'logreg tf'):
        v = [r[k]['all']['%'] for r in rows]; m = [r[k]['messages all keys right']['%'] for r in rows]
        print(f'  {k}: keys {np.mean(v):.2f} +- {np.std(v):.2f} {v}; messages {np.mean(m):.2f} {m}')
    for mode in ('free', 'tf'):
        dlt = [r['routebook ' + mode]['all']['%'] - r['logreg ' + mode]['all']['%'] for r in rows]
        print(f'  route book - logistic ({mode}): {np.mean(dlt):+.2f} points {[round(x, 2) for x in dlt]}')


def depth_table():
    print('\n### Depth (keys right by depth of the wire; top wire = 1)\n')
    print('| Run | Model | Reading | 1 | 2 | 3 | 4 | 5+ |')
    print('| --- | --- | --- | ---: | ---: | ---: | ---: | ---: |')
    for r in ('full-s1', 'depth2-s1'):
        d = load(r)
        if not d: continue
        for k in ('routebook free', 'logreg free', 'routebook tf', 'logreg tf'):
            x = d[k]['by depth']
            print(f"| {r} | {k.split()[0]} | {k.split()[1]} | " + ' | '.join(f"{x[j]['%']:.2f}% ({x[j]['of']})" for j in ('1', '2', '3', '4', '5+')) + ' |')


def ablations():
    print('\n### Ablations (60,000 training messages, 2 epochs, seed 1; keys right on fresh f)\n')
    print('| Run | Route book, in order | Route book, previous keys given | Messages all right (route book) | Logistic, in order (same run) | mean per-wire cos |')
    print('| --- | ---: | ---: | ---: | ---: | ---: |')
    for r in ('s60k-base', 's60k-base-s2', 's60k-base-s3', 's60k-no-opener', 's60k-no-pair', 's60k-no-path', 's60k-no-backward', 's60k-no-beacon', 's60k-no-beacon-s2',
              's60k-no-distance', 's60k-M64', 's60k-no-cos', 's60k-beacon-kind', 's60k-beacon-filled', 's60k-beacon-kind-filled', 's60k-beacon-raw'):
        d = load(r)
        if not d: continue
        print(f"| {r} | {pc(d['routebook free']['all'])} | {pc(d['routebook tf']['all'])} | {pc(d['routebook free']['messages all keys right'])} | "
              f"{pc(d['logreg free']['all'])} | {d['routebook tf']['mean per-wire cos']} |")
    d = load('full-s1')
    if d:
        print('\nDrawings removed at reading only (full-s1, in order): ' + ', '.join(f"{k.split(', ')[1].replace(' removed at reading', '')} {v['%']}%" for k, v in d.items() if 'removed at reading' in k))
        print('Each drawing alone (full-s1, previous keys given): ' + ', '.join(f"{k} {v['%']}%" for k, v in d['routebook tf']['drawing alone'].items()))
        print('By margin (full-s1, route book in order): ' + ', '.join(f"{k} {v['%']}% of {v['of']}" for k, v in d['routebook free']['by margin (log-prob best - second)'].items()))
        print('Per key (full-s1, in order, route book / logistic): ' + ', '.join(f"{k} {v['%']} / {d['logreg free']['per key'][k]['%']} ({v['of']})" for k, v in d['routebook free']['per key'].items()))
        print('mean per-wire cos', d['routebook tf']['mean per-wire cos'], '; ms per message', d['routebook free']['ms per message (GPU, batch)'], '; train seconds', d['train seconds'])


main_table(['full-s1', 'full-rollin-s1', 'depth2-s1', 'full-no-beacon-s1', 'full-beacon-raw-s1'], 'Main runs (seed 1)')
seeds('full', (1, 2, 3)); seeds('full-beacon-raw', (1, 2, 3)); seeds('full-rollin', (1, 2, 3))
depth_table(); ablations()


def beacon():
    print('\n### Beacon: keys right per key, route book (previous keys given / in order)\n')
    runs = [r for r in ('s60k-base', 's60k-no-beacon', 's60k-beacon-kind', 's60k-beacon-filled', 's60k-beacon-kind-filled', 's60k-beacon-raw', 'full-s1', 'full-no-beacon-s1', 'full-beacon-raw-s1') if load(r)]
    print('| Key | Stars | ' + ' | '.join(runs) + ' |'); print('| --- | ---: |' + ' ---: |' * len(runs))
    ds = [load(r) for r in runs]
    for k in ('negation', 'dependent', 'modifier', 'discourse', 'auxiliary', 'rel', 'marker', 'head', 'verb', 'subject'):
        print(f"| {k} | {ds[0]['routebook tf']['per key'][k]['of']} | " + ' | '.join(f"{d['routebook tf']['per key'][k]['%']:.1f} / {d['routebook free']['per key'][k]['%']:.1f}" for d in ds) + ' |')


beacon()


def areas():
    print('\n### By area (keys right / messages with every key right)\n')
    print('| Run | Model | Reading | webmeet keys | webmeet messages | general keys | general messages |')
    print('| --- | --- | --- | ---: | ---: | ---: | ---: |')
    for r in ('full-s1', 'full-s2', 'full-s3', 'full-beacon-raw-s1', 'full-beacon-raw-s2', 'full-beacon-raw-s3', 'full-rollin-s1'):
        d = load(r)
        if not d: continue
        for k in ('routebook free', 'routebook tf', 'logreg free', 'logreg tf'):
            x = d[k]; ma = x.get('messages by area')
            print(f"| {r} | {k.split()[0]} | {k.split()[1]} | {pc(x['by area']['webmeet'])} | {pc(ma['webmeet']) if ma else '-'} | {pc(x['by area']['general'])} | {pc(ma['general']) if ma else '-'} |")


areas()
