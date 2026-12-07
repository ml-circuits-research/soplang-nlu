"""brainVSS B3c: the README's tables from the critic runs and the grouping searches.
  python summarize.py [$SOP_NLU_LOCAL_DATA/brainvss/b3c]
"""
import os as _os, sys as _sys
_sys.path.insert(0, _os.path.join(_os.path.dirname(_os.path.abspath(__file__)), '../../../lib'))
from local_paths import LOCAL_DATA  # noqa: E402  (lib/local_paths.py: the local data and runs folders)
import glob, json, os, sys
import numpy as np

B = sys.argv[1] if len(sys.argv) > 1 else LOCAL_DATA + '/brainvss/b3c'
runs = {}
for f in sorted(glob.glob(os.path.join(B, 'runs', '*', 'result.json'))):
    r = json.load(open(f)); runs.setdefault(r['variant'], []).append(r)
ORDER = [v for v in ('vsa-mlp', 'bow-mlp', 'size-mlp', 'vsa-lr', 'bow-lr') if v in runs]


def cell(vals):
    vals = [v for v in vals if v is not None]
    if not vals: return '-'
    if len(vals) == 1: return '%.3f' % vals[0]
    return '%.3f ± %.3f' % (np.mean(vals), np.std(vals))


print('| Variant | Weights | Seeds | Epoch (dev) |')
print('| --- | ---: | ---: | --- |')
for v in ORDER:
    rs = runs[v]
    ep = [min(r['log'], key=lambda x: x['dev loss'])['epoch'] for r in rs]
    print('| %s | %s | %d | %s |' % (v, format(rs[0]['parameters'], ','), len(rs), ','.join(map(str, ep))))
r0 = runs[ORDER[0]][0]['fresh f']
kinds = list(r0['auc by kind'].keys())
print('\nAUC on fresh f, real against each kind of negative (mean ± sd over seeds)\n')
print('| Negatives | n | ' + ' | '.join(ORDER) + ' |')
print('| --- | ---: |' + ' ---: |' * len(ORDER))
print('| all | %d | ' % (r0['groups'] - r0['positives']) + ' | '.join(cell([r['fresh f']['auc all'] for r in runs[v]]) for v in ORDER) + ' |')
print('| all but random | %d | ' % (r0['groups'] - r0['positives'] - r0['auc by kind']['random']['negatives']) + ' | '.join(cell([r['fresh f']['auc all but random'] for r in runs[v]]) for v in ORDER) + ' |')
for k in kinds:
    print('| %s | %d | ' % (k, r0['auc by kind'][k]['negatives']) + ' | '.join(cell([r['fresh f']['auc by kind'][k]['auc'] for r in runs[v]]) for v in ORDER) + ' |')
print('\nAUC by depth (random spans have no depth and are left out)\n')
print('| Depth | positives / negatives | ' + ' | '.join(ORDER) + ' |')
print('| --- | --- |' + ' ---: |' * len(ORDER))
for d, e in r0['auc by depth'].items():
    print('| %s | %d / %d | ' % (d, e['positives'], e['negatives']) + ' | '.join(cell([r['fresh f']['auc by depth'][d]['auc'] for r in runs[v]]) for v in ORDER) + ' |')
print('\nAUC by area\n')
print('| Area | ' + ' | '.join(ORDER) + ' |')
print('| --- |' + ' ---: |' * len(ORDER))
for a in ('webmeet', 'general'):
    print('| %s | ' % a + ' | '.join(cell([r['fresh f']['auc by area'][a] for r in runs[v]]) for v in ORDER) + ' |')
for v in ORDER[:2]:
    r = runs[v][0]['fresh f']
    print('\nCalibration, %s seed %d (ECE %.4f, Brier %.4f)\n' % (v, runs[v][0]['seed'], r['ece'], r['brier']))
    print('| Predicted P | Groups | Mean P | Observed real |')
    print('| --- | ---: | ---: | ---: |')
    for c in r['calibration']: print('| %s | %d | %.3f | %.3f |' % (c['bin'], c['groups'], c['mean P'], c['observed real']))
for f in sorted(glob.glob(os.path.join(B, 'search-*.json'))):
    s = json.load(open(f))
    print('\nGrouping search with %s\n' % os.path.basename(s['run']))
    print('| Area | Messages | Label all contiguous | Reader | Exact grouping | Precision | Recall | F1 |')
    print('| --- | ---: | ---: | --- | ---: | ---: | ---: | ---: |')
    for area in ('webmeet', 'general', 'all'):
        if area not in s: continue
        A = s[area]
        for name in ('critic', 'rvss', 'spacy'):
            e = A[name]
            print('| %s | %d | %d | %s | %d (%.1f%%) | %.3f | %.3f | %.3f |' % (area, A['messages'], A['label groups all contiguous'], name, e['exact'], e['exact %'], e['precision'], e['recall'], e['F1']))
