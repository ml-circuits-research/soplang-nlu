"""Fit a first-reading selector: a weighted sum of candidate features, the highest score is read first.
Conditional logistic regression over the candidates of each text (several right candidates allowed: the loss is
-log of the summed probability of the right ones), L2 penalty 0.5 * |w|^2 on standardised features, no intercept.

Fitting texts: the brainVSS development records (right = the core of the record's moves) and the real-segment dev
rows (right = accepted by the one judge; candidates without a verdict are left out of that text's group).
Only candidates inside the window are ranked: greedy, and every candidate within WINDOW nats of the best.

  python fit.py <scored fit.jsonl> <verdicts.jsonl> <out.json> [feature set, default all]
scored fit.jsonl: segscore.py output for the fitting texts. verdicts.jsonl: {text, core (normalForm core), grade}.
Writes per feature set the held-out counts (two halves by text hash, each fitted on the other) and the weights fitted
on all texts; the chosen set is written as `selector` (the first-reading.json content)."""
import hashlib, json, sys
import numpy as np

WINDOW = 3.0
BASE = ['margin', 'greedy', 'wires', 'clauses', 'cosine']
SHAPE = ['coordinations', 'relations', 'fragments', 'parts']
SEG = ['segTag', 'segStart', 'segNp', 'segSlot', 'segTie']
SETS = {'base': BASE, 'base+shape': BASE + SHAPE, 'base+seg': BASE + SEG, 'all': BASE + SHAPE + SEG}
ACCEPT = {'L8', 'L9', 'L10'}


def inside(cs):
    if not cs: return []
    best = max(c['margin'] for c in cs)
    return [i for i, c in enumerate(cs) if c['greedy'] or c['margin'] >= best - WINDOW]


def groups_of(rows, verdicts):
    out = []
    for r in rows:
        cs = [r['candidates'][i] for i in inside(r['candidates'])]
        if r['set'] == 'dev':
            right = [bool(c['right']) for c in cs]; known = [True] * len(cs)
        else:
            g = [verdicts.get((r['text'], c['core'])) for c in cs]
            known = [x is not None for x in g]; right = [x in ACCEPT for x in g]
        out.append(dict(set=r['set'], text=r['text'], cs=cs, right=right, known=known))
    return out


def X(g, names, mu, sd):
    return (np.array([[c[n] for n in names] for c in g['cs']], float) - mu) / sd


def fit(groups, names, mu, sd, lam=1.0):
    data = []
    for g in groups:
        k = [i for i, ok in enumerate(g['known']) if ok]
        if len(k) < 2: continue
        r = np.array([g['right'][i] for i in k])
        if r.all() or not r.any(): continue
        data.append((X(g, names, mu, sd)[k], r))
    w = np.zeros(len(names))
    def obj(w):
        return 0.5 * lam * w @ w + sum(np.logaddexp.reduce(x @ w) - np.logaddexp.reduce((x @ w)[r]) for x, r in data)
    for _ in range(100):
        grad = lam * w.copy(); hess = lam * np.eye(len(w))
        for x, r in data:
            s = x @ w; p = np.exp(s - s.max()); p /= p.sum()
            q = np.where(r, p, 0); q /= q.sum()
            mp, mq = p @ x, q @ x
            grad += mp - mq
            hess += ((x - mp).T * p) @ (x - mp) - ((x - mq).T * q) @ (x - mq)
        hess += 1e-6 * np.eye(len(w))
        try: step = np.linalg.solve(hess, grad)
        except np.linalg.LinAlgError: step = grad
        cur, sc = obj(w), 1.
        while obj(w - sc * step) > cur and sc > 1e-6: sc *= 0.5
        w -= sc * step
        if np.max(np.abs(sc * step)) < 1e-8: break
    return w


def choose(g, names, mu, sd, w):
    if not g['cs']: return None
    s = X(g, names, mu, sd) @ w
    return int(np.argmax(s))   # first maximum: greedy (index 0) wins a tie


def measure(groups, pick):
    st = {}
    for g in groups:
        S = st.setdefault(g['set'], dict(texts=0, greedyRight=0, right=0, fixed=0, broken=0, changed=0, unknown=0, oracle=0))
        S['texts'] += 1
        if not g['cs']: continue
        i = pick(g)
        S['oracle'] += int(any(r for r, k in zip(g['right'], g['known']) if k))
        old = g['right'][0] if g['known'][0] else None
        new = g['right'][i] if g['known'][i] else None
        S['changed'] += int(i != 0)
        if new is None or old is None: S['unknown'] += int(i != 0); new = old if i == 0 else new
        S['greedyRight'] += int(bool(old)); S['right'] += int(bool(new))
        S['fixed'] += int(bool(new) and old is False); S['broken'] += int(old is True and new is False)
    return st


def unscale(w, names, mu, sd):
    """weights on raw features (the constant part of the scaling only shifts every candidate of a text alike)"""
    return {n: float(wi / s) for n, wi, s in zip(names, w, sd)}


if __name__ == '__main__':
    fit_file, verdict_file, out_file = sys.argv[1:4]
    rows = [json.loads(l) for l in open(fit_file) if l.strip()]
    verdicts = {}
    for l in open(verdict_file):
        if l.strip():
            v = json.loads(l); verdicts[(v['text'], v.get('form') or v['core'])] = v['grade']
    groups = groups_of(rows, verdicts)
    norm = lambda t: ' '.join(t.lower().split())
    h = lambda g: hashlib.sha256(('reranker\0' + norm(g['text'])).encode()).digest()[0] % 2
    halves = [[g for g in groups if h(g) == k] for k in (0, 1)]
    allc = [c for g in groups for c in g['cs']]
    result = {'window': WINDOW, 'texts': {s: sum(1 for g in groups if g['set'] == s) for s in ('dev', 'seg')}, 'sets': {}}
    for name, names in SETS.items():
        A = np.array([[c[n] for n in names] for c in allc], float)
        mu, sd = A.mean(0), A.std(0) + 1e-9
        held = []
        for k in (0, 1):
            w = fit(halves[1 - k], names, mu, sd)
            held += [(g, choose(g, names, mu, sd, w)) for g in halves[k]]
        lut = {id(g): i for g, i in held}
        heldout = measure(groups, lambda g: lut[id(g)])
        w = fit(groups, names, mu, sd)
        result['sets'][name] = dict(heldOut=heldout, all=measure(groups, lambda g: choose(g, names, mu, sd, w)),
                                    weights=unscale(w, names, mu, sd))
        print(name, json.dumps(heldout), file=sys.stderr)
    chosen = sys.argv[4] if len(sys.argv) > 4 else 'all'
    result['chosen'] = chosen
    result['selector'] = dict(weights=result['sets'][chosen]['weights'], window=WINDOW,
                              **({'segmenter': 'segmenter'} if any(n.startswith('seg') for n in SETS[chosen]) else {}))
    json.dump(result, open(out_file, 'w'), indent=2)
