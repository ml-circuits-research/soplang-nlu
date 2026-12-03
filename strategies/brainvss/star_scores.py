"""Cosine to the probability-weighted mixture of c7's validated beam stars."""
from pathlib import Path
import sys

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parent / 'e7'))
from sstar import Space, compile_tree


def star_scores(inputs, space):
    if len(inputs) <= 1:
        return [1.] * len(inputs)
    space.cache.clear()  # Bound the persistent worker's word-star cache to one message.

    def compiled(item):
        if item['tree']:
            try:
                return compile_tree(space, item['tree'])[0]
            except RecursionError:
                pass
        return np.zeros(space.D, np.complex64)

    stars = np.array([compiled(item) for item in inputs])
    best = max((p for c in inputs for p in c['beamScores']), default=0.)
    weights = [sum(np.exp(p - best) for p in c['beamScores']) for c in inputs]
    mixture = np.asarray(weights) @ stars
    denom = np.linalg.norm(mixture) * np.sqrt(space.D)
    if denom == 0:
        return [0.] * len(inputs)
    return ((stars.conj() @ mixture).real / denom).tolist()


if __name__ == '__main__':
    import json
    space = Space()
    for line in sys.stdin:
        row = json.loads(line)
        row['cosines'] = star_scores(row.pop('stars'), space)
        print(json.dumps(row, separators=(',', ':')))
