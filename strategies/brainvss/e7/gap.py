"""brainVSS E7, step 1 (Astra's cheap test before any training): how far apart the fixed circuit stars S* of a
message's accepted readings and its near misses are. If a text star landed exactly on an accepted S*, the chooser's
gap to a near miss n would be 1 - cos(S*_p, S*_n); a zero gap means the pair cannot be told apart by cosine.
Per accepted-rejected pair of one message (and per accepted-variant pair), by edit type and by the judge's grade;
between the accepted readings of one message; and, for messages with 2-3 accepted readings, the normalised mean of
their stars as an oracle query: how often a near miss outranks the lowest accepted reading.
  python gap.py <groups.jsonl,...> <out.json> [--workers 3] [--limit N]
"""
import argparse, json, os, sys
for _v in ('OMP_NUM_THREADS', 'OPENBLAS_NUM_THREADS', 'MKL_NUM_THREADS'): os.environ.setdefault(_v, '1')
from multiprocessing import Pool
import numpy as np
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE); sys.path.insert(0, os.path.dirname(HERE))
from sstar import compile_tree
from stars import Space

S = None


def eclass(e):
    if not e: return 'other'
    for k in ('boundary', 'merge', 'split', 'attach'):
        if e.startswith(k): return k
    return 'other'


def proc(line):
    g = json.loads(line)
    A = [compile_tree(S, a['tree'])[0] for a in g['acc']]
    N = [compile_tree(S, n['tree'])[0] for n in g['neg']]
    D = S.D
    c = lambda x, y: float(np.real(np.vdot(y, x))) / D
    out = {'na': len(A), 'pairs': [], 'aa': [], 'oracle': None}
    for i, n in enumerate(g['neg']):
        gaps = [1 - c(a, N[i]) for a in A]
        out['pairs'].append((n['kind'], eclass(n.get('edit')), n.get('grade'), min(gaps), float(np.mean(gaps))))
    for i in range(len(A)):
        for j in range(i + 1, len(A)): out['aa'].append(1 - c(A[i], A[j]))
    if len(A) >= 2:
        q = np.mean(A, 0); q = q / (np.linalg.norm(q) / np.sqrt(D))
        sa = [c(q, a) for a in A]; low = min(sa)
        rej = [c(q, N[i]) for i, n in enumerate(g['neg']) if n['kind'] == 'rejected']
        var = [c(q, N[i]) for i, n in enumerate(g['neg']) if n['kind'] == 'variant']
        out['oracle'] = dict(na=len(A), low=low, high=max(sa), rej_above_low=sum(r >= low for r in rej), nrej=len(rej),
                             var_above_low=sum(v >= low for v in var), nvar=len(var),
                             top1_acc=bool(max(sa) > max(rej + var + [-9])))
    return out


def stats(v):
    v = np.asarray(v)
    if not len(v): return {'n': 0}
    return {'n': int(len(v)), 'mean': round(float(v.mean()), 4), 'p10': round(float(np.quantile(v, .1)), 4),
            'median': round(float(np.median(v)), 4), 'p90': round(float(np.quantile(v, .9)), 4),
            'share_below_0.01': round(float((v < 0.01).mean()), 4), 'share_below_0.03': round(float((v < 0.03).mean()), 4),
            'share_zero': round(float((v < 1e-6).mean()), 4)}


def init():
    global S
    S = Space(1024)


if __name__ == '__main__':
    ap = argparse.ArgumentParser(); ap.add_argument('groups'); ap.add_argument('out'); ap.add_argument('--workers', type=int, default=3)
    ap.add_argument('--limit', type=int, default=0)
    a = ap.parse_args()
    lines = []
    for f in a.groups.split(','):
        for l in open(f):
            lines.append(l)
            if a.limit and len(lines) >= a.limit: break
    res = {}
    by = {}
    aa, orc = [], []
    with Pool(a.workers, initializer=init) as pool:
        for o in pool.imap_unordered(proc, lines, chunksize=64):
            for kind, ec, grade, gmin, gmean in o['pairs']:
                for key in (kind, f'{kind} / {ec}') + ((f'{kind} / grade {grade}',) if kind == 'rejected' else ()):
                    by.setdefault(key, []).append(gmin)
            aa += o['aa']
            if o['oracle']: orc.append(o['oracle'])
    res['messages'] = len(lines)
    res['gap 1 - cos(S*_accepted nearest, S*_near miss)'] = {k: stats(v) for k, v in sorted(by.items())}
    res['gap between accepted readings of one message'] = stats(aa)
    if orc:
        res['oracle query: normalised mean of 2-3 accepted readings'] = {
            'messages': len(orc), 'by readings': {str(k): sum(o['na'] == k for o in orc) for k in (2, 3, 4, 5)},
            'mean cos to its lowest / highest accepted reading': [round(float(np.mean([o['low'] for o in orc])), 4), round(float(np.mean([o['high'] for o in orc])), 4)],
            'rejections outranking the lowest accepted reading': [int(sum(o['rej_above_low'] for o in orc)), int(sum(o['nrej'] for o in orc))],
            'variants outranking the lowest accepted reading': [int(sum(o['var_above_low'] for o in orc)), int(sum(o['nvar'] for o in orc))],
            'messages where an accepted reading ranks first': round(float(np.mean([o['top1_acc'] for o in orc])), 4)}
    json.dump(res, open(a.out, 'w'), indent=1)
    print(json.dumps(res, indent=1))
