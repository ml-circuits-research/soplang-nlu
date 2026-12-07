"""brainVSS E1c: the per-step comparison (teacher forcing on fresh f and dev, premature / missed closes, free-running dev
and fresh-f measures), next to the held-out rVSS.   python compare.py <run[:result dir]> ...
A run's teacher forcing comes from $SOP_NLU_LOCAL_DATA/brainvss/e1/runs/<run>/result.json (or <result dir>/result.json), its decodes
from $SOP_NLU_LOCAL_DATA/brainvss/e1/decode/<run>-<dev|fresh-f>-<b1|b8n>-measure.json when they exist."""
import os as _os, sys as _sys
_sys.path.insert(0, _os.path.join(_os.path.dirname(_os.path.abspath(__file__)), '../../../lib'))
from local_paths import LOCAL_DATA  # noqa: E402  (lib/local_paths.py: the local data and runs folders)
import json, os, sys
E = LOCAL_DATA + '/brainvss/e1'
rows = []
for arg in sys.argv[1:]:
    run, _, rd = arg.partition(':')
    r = json.load(open(os.path.join(rd or os.path.join(E, 'runs', run), 'result.json')))
    out = {'run': run}
    for sp, key in (('ff', 'fresh f (teacher forcing)'), ('dev', 'dev split (teacher forcing)')):
        mv = r[key]['moves (as rVSS counts decisions)']; rc = r[key]['records']
        out[sp + ' all'] = mv['all | all']['acc']; out[sp + ' close 2-3'] = mv['close | 2-3']['acc']; out[sp + ' open 8+'] = mv['open | 8+']['acc']
        out[sp + ' coord'] = mv['coord | all']['acc']
        for k in ('premature close (gold stays) | nominal', 'missed close (gold closes) | nominal'):
            if k in rc: out[sp + ' ' + k.split(' (')[0] + ' nominal'] = '%d/%d' % (rc[k]['right'], rc[k]['n'])
        pre = sum(v['right'] for k, v in rc.items() if k.startswith('premature')); mis = sum(v['right'] for k, v in rc.items() if k.startswith('missed'))
        if any(k.startswith('premature') for k in rc): out[sp + ' premature / missed (all types)'] = '%d / %d' % (pre, mis)
    for sp in ('dev-b1', 'fresh-f-b1', 'dev-b8n', 'fresh-f-b8n'):
        f = os.path.join(E, 'decode', '%s-%s-measure.json' % (run, sp))
        if os.path.exists(f):
            m = json.load(open(f))
            for a in ('all', 'webmeet', 'general'):
                out['%s %s exact / grouping' % (sp, a)] = '%.1f / %.1f' % (m[a]['exact % (of decoded messages)'], m[a]['grouping exact %'])
            k = 'label coordinations found exactly (conjuncts and holder) %'
            if k in m['all']: out['%s coordinations exact' % sp] = m['all'][k]
    rows.append(out)
keys = []
for o in rows:
    for k in o:
        if k not in keys: keys.append(k)
print('| measure | ' + ' | '.join(o['run'] for o in rows) + ' |'); print('| --- |' + ' ---: |' * len(rows))
for k in keys[1:]: print(f'| {k} | ' + ' | '.join(str(o.get(k, '')) for o in rows) + ' |')
