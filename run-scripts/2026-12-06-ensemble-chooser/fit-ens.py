"""Fit the ensemble chooser: conditional logistic regression over the competing candidates of each text (brainVSS's
pool window plus rVSS's readings), the fit of ../2026-12-06-reranker/fit.py (L2 on standardised features, several right
candidates allowed). Compared with the installed selector (its weights over the pool window alone).

  python fit-ens.py <scored.jsonl> <verdicts.jsonl[,more]> <out.json> [chosen set, default ens] [seg weight, default 1]
scored.jsonl: segscore.py output of features-ens.mjs lines for the fitting texts (dev records: right = gold core; real
segment dev rows: right = accepted by the one judge, unknown when no verdict). Held-out counts: two halves by text hash,
each half chosen with weights fitted on the other. The chosen set's weights, fitted on all texts, are written as
`chooser` (the first-reading-ens.json content)."""
import os as _os, sys as _sys
_sys.path.insert(0, _os.path.join(_os.path.dirname(_os.path.abspath(__file__)), '../../lib'))
from local_paths import LOCAL_DATA  # noqa: E402  (lib/local_paths.py: the local data and runs folders)
import hashlib, json, os, sys
import numpy as np
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '../2026-12-06-reranker'))
from fit import fit as fit_w  # noqa: E402

ACCEPT = {'L8', 'L9', 'L10'}
SEL = ['margin', 'greedy', 'wires', 'clauses', 'cosine', 'coordinations', 'relations', 'fragments', 'parts',
       'segTag', 'segStart', 'segNp', 'segSlot', 'segTie']
RV = ['rvssPick', 'rvssAlt', 'rvssGap', 'rvssOverlap', 'outside', 'forcedMiss', 'greedyAgree']
SETS = {
    'sel-refit': (SEL, 'pool'),                       # the selector's features refitted, pool window only
    'sel+agree': (SEL + ['rvssPick', 'rvssAlt', 'rvssGap', 'rvssOverlap', 'greedyAgree'], 'pool'),   # rVSS as features only
    'ens-pick': (SEL + ['rvssPick', 'rvssOverlap', 'outside', 'forcedMiss', 'greedyAgree'], 'pick'),  # + rVSS's reading
    'ens': (SEL + RV, 'all'),                          # + every rVSS beam reading
    'ens-noforce': ([f for f in SEL + RV if f != 'forcedMiss'], 'all-noforce'),
}


def norm(t): return ' '.join(t.lower().split())
def half(t): return hashlib.sha256(('reranker\0' + norm(t)).encode()).digest()[0] % 2


def load(scored, verdict_files):
    verdicts = {}
    for f in verdict_files:
        for l in open(f):
            if l.strip():
                v = json.loads(l)
                for k in ('form', 'core'):
                    if v.get(k): verdicts.setdefault((v['text'], v[k]), v['grade'])
    rows = []
    for l in open(scored):
        if not l.strip(): continue
        r = json.loads(l)
        for c in r['candidates']:
            if r['set'] == 'seg':
                g = verdicts.get((r['text'], c['core']))
                c['known'] = g is not None; c['ok'] = g in ACCEPT
            else:
                c['known'] = True; c['ok'] = bool(c.get('right'))
        rows.append(r)
    return rows


def members(r, mode):
    """indices of the competing candidates under a candidate mode"""
    out = []
    for i, c in enumerate(r['candidates']):
        if not c['compete']: continue
        if mode == 'pool' and c['outside']: continue
        if mode == 'pick' and not (c['outside'] == 0 and (c['greedy'] or c['margin'] >= -3) or c['rvssPick']): continue
        out.append(i)
    return out


def view(c, mode):
    c = dict(c)
    if mode == 'pick':
        c['rvssAlt'] = 0
    if mode == 'all-noforce' and c['outside']:
        c['margin'] = -20.
    return c


def groups(rows, mode, weight_seg=1.):
    G = []
    for r in rows:
        idx = members(r, mode)
        cs = [view(r['candidates'][i], mode) for i in idx]
        G.append(dict(set=r['set'], text=r['text'], cs=cs, right=[c['ok'] for c in cs], known=[c['known'] for c in cs],
                      w=weight_seg if r['set'] == 'seg' else 1.))
    return G


def score_pick(g, names, w, mu, sd):
    if not g['cs']: return None
    X = (np.array([[c.get(n, 0.) for n in names] for c in g['cs']], float) - mu) / sd
    return int(np.argmax(X @ w))


def installed_pick(r, weights):
    best, bs = None, -1e18
    for i in members(r, 'pool'):
        c = r['candidates'][i]
        s = sum(wt * c.get(n, 0.) for n, wt in weights.items())
        if s > bs: bs, best = s, i
    return best


def tally(rows, picks, base):
    """picks / base: per row index into r['candidates'] (or None) -> counts per set against the installed selector"""
    st = {}
    for r, p, b in zip(rows, picks, base):
        S = st.setdefault(r['set'], dict(texts=0, base=0, right=0, fixed=0, broken=0, changed=0, unknown=0, outside=0, oracle=0))
        S['texts'] += 1
        cs = r['candidates']
        S['oracle'] += int(any(c['ok'] for c in cs if c['compete']))
        if p is None: continue
        old = cs[b]['ok'] if b is not None and cs[b]['known'] else None
        new = cs[p]['ok'] if cs[p]['known'] else None
        if p != b:
            S['changed'] += 1; S['outside'] += cs[p]['outside']
            if new is None: S['unknown'] += 1
        S['base'] += int(bool(old)); S['right'] += int(bool(new))
        S['fixed'] += int(bool(new) and old is False); S['broken'] += int(old is True and new is False)
    return st


def run_set(rows, names, mode, seg_w, base):
    allc = [view(r['candidates'][i], mode) for r in rows for i in members(r, mode)]
    A = np.array([[c.get(n, 0.) for n in names] for c in allc], float)
    mu, sd = A.mean(0), A.std(0) + 1e-9
    G = groups(rows, mode, seg_w)
    hs = [half(r['text']) for r in rows]
    picks = [None] * len(rows)
    for k in (0, 1):
        train = [g for g, h in zip(G, hs) if h != k]
        w = fit_weighted(train, names, mu, sd)
        for j, (r, g, h) in enumerate(zip(rows, G, hs)):
            if h == k:
                q = score_pick(g, names, w, mu, sd)
                picks[j] = None if q is None else members(r, mode)[q]
    held = tally(rows, picks, base)
    w = fit_weighted(G, names, mu, sd)
    allp = []
    for r, g in zip(rows, G):
        q = score_pick(g, names, w, mu, sd)
        allp.append(None if q is None else members(r, mode)[q])
    return dict(heldOut=held, all=tally(rows, allp, base), weights={n: float(wi / s) for n, wi, s in zip(names, w, sd)}), picks


def fit_weighted(G, names, mu, sd):
    # the seg weight: a seg group counted w times (integer replication keeps fit.py's objective)
    out = []
    for g in G:
        out += [g] * max(1, int(round(g['w'])))
    return fit_w(out, names, mu, sd)


if __name__ == '__main__':
    scored, vfiles, out_file = sys.argv[1], sys.argv[2].split(','), sys.argv[3]
    chosen = sys.argv[4] if len(sys.argv) > 4 else 'ens'
    seg_w = float(sys.argv[5]) if len(sys.argv) > 5 else 1.
    rows = load(scored, vfiles)
    # the selector compared against: INSTALLED_SELECTOR (a first-reading.json), default c21's
    inst = json.load(open(os.environ.get('INSTALLED_SELECTOR') or os.path.join(LOCAL_DATA, 'brainvss/model/v20-ka-c21-slim/first-reading.json')))['weights']
    base = [installed_pick(r, inst) for r in rows]
    res = {'texts': {s: sum(1 for r in rows if r['set'] == s) for s in ('dev', 'seg')}, 'segWeight': seg_w,
           'installed': tally(rows, base, base), 'sets': {}}
    print('installed', json.dumps(res['installed']), file=sys.stderr)
    for name, (names, mode) in SETS.items():
        res['sets'][name], _ = run_set(rows, names, mode, seg_w, base)
        print(name, json.dumps(res['sets'][name]['heldOut']), file=sys.stderr)
    names, mode = SETS[chosen]
    res['chosen'] = chosen
    res['chooser'] = dict(weights=res['sets'][chosen]['weights'], window=3.0, mode=mode, segmenter='.')
    json.dump(res, open(out_file, 'w'), indent=2)
