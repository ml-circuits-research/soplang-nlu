"""Conditional logistic regression over all distinct valid candidates of a message."""
import hashlib
import json
import sys
from pathlib import Path

import numpy as np

FEATURES = ['margin', 'greedy', 'wires', 'clauses', 'cosine', 'agreement']


def matrix(row, names):
    return np.array([[cos if name == 'cosine' else c[name] for name in names]
                     for c, cos in zip(row['candidates'], row['cosines'])])


def fit(rows, names):
    groups = []
    for row in rows:
        cs = row['candidates']
        good = next((i for i, c in enumerate(cs) if c['right']), None)
        if good is not None and len(cs) > 1:
            x = matrix(row, names)
            groups.append(x - x[good])
    # Log-sum-exp loss plus 0.5 * ||w||². Center at the gold row to cancel intercepts.
    def objective(w):
        return 0.5 * (w @ w) + sum(np.logaddexp.reduce(x @ w) for x in groups)
    w = np.zeros(len(names))
    for _ in range(50):
        gradient = w.copy()
        hessian = np.eye(len(w))
        for x in groups:
            scores = x @ w
            probs = np.exp(scores - scores.max())
            probs /= probs.sum()
            mean = probs @ x
            gradient += mean
            hessian += ((x - mean).T * probs) @ (x - mean)
        step = np.linalg.solve(hessian, gradient)
        if np.max(np.abs(step)) < 1e-8:
            break
        scale = 1.
        current = objective(w)
        while objective(w - scale * step) > current and scale > 1e-6:
            scale *= 0.5
        w -= scale * step
    return dict(zip(names, w.tolist()))


def measure(rows, weights):
    stats = dict(messages=len(rows), candidates=0, empty=0, greedyFirst=0, rawGreedy=0,
                 oracle=0, publishedOracle=0, first=0, fixed=0, broken=0, changed=0, outside=0)
    for r in rows:
        cs = r['candidates']
        stats['candidates'] += len(cs)
        if not cs:
            stats['empty'] += 1
            continue
        i = int(np.argmax(matrix(r, weights) @ list(weights.values())))
        old, new = cs[0]['right'], cs[i]['right']
        for key, value in dict(greedyFirst=old, rawGreedy=old and cs[0]['greedy'],
                               oracle=any(c['right'] for c in cs), first=new,
                               publishedOracle=any(cs[j]['right'] for j in r['published']),
                               fixed=new and not old, broken=old and not new,
                               changed=i != 0, outside=i not in r['published']).items():
            stats[key] += int(value)
    return stats


if __name__ == '__main__':
    dev_file, allowed_file, output_file = map(Path, sys.argv[1:])
    allowed = set(map(json.loads, allowed_file.open()))
    rows = [r for r in map(json.loads, dev_file.open()) if r['id'] in allowed]
    assert len(rows) == len(allowed) == len({r['id'] for r in rows})
    assert all('right' in c for r in rows for c in r['candidates'])
    norm = lambda t: ' '.join(t.lower().split())
    assert len({norm(r['text']) for r in rows}) == len(rows)
    rows.sort(key=lambda r: hashlib.sha256(('first-reading-dev\0' + norm(r['text'])).encode()).digest())
    cut = len(rows) // 2
    result = {}
    for name, features in [('brain', FEATURES[:-1]), ('withRvss', FEATURES)]:
        half = fit(rows[:cut], features)
        result[name] = dict(halfWeights=half, fit=measure(rows[:cut], half),
                            heldOut=measure(rows[cut:], half))
    for metrics in result.values():
        full = fit(rows, list(metrics['halfWeights']))
        metrics.update(weights=full, all=measure(rows, full))
    output_file.write_text(json.dumps(result, indent=2) + '\n')
