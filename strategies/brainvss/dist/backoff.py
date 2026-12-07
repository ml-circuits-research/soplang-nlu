"""brainVSS dist: a vector for a word that has none, from its letter trigrams (unsupervised; a cheap stand-in for
learned subword vectors as in fastText, Bojanowski et al. 2017).

The trigrams of a word are those of '#' + word + '#', as in E1's word stars (word_stars, b1/train.py). The vector of
a trigram is the sum of the vectors of the vocabulary words that contain it (each word once), and the vector of a word
without one is the sum of its trigrams' vectors, each scaled to length 1, scaled to length 1 (zeros when none of its
trigrams is known).

  CUDA_VISIBLE_DEVICES= python strategies/brainvss/dist/backoff.py $SOP_NLU_LOCAL_DATA/brainvss/dist 64
prints a check on vocabulary words: the cosine between a word's own vector and the one made from its trigrams with the
word itself left out, by how often the word occurs in the corpus, next to the mean cosine of random pairs.
"""
import json, os, sys
import numpy as np


def trigrams(w):
    g = '#' + w + '#'
    return [g[j:j + 3] for j in range(max(1, len(g) - 2))]


class Backoff:
    def __init__(self, vocab, vec):
        self.vec = vec.astype(np.float32); self.tix = {}
        pairs = []
        for i, w in enumerate(vocab):
            for t in set(trigrams(w)): pairs.append((self.tix.setdefault(t, len(self.tix)), i))
        pairs = np.array(pairs)
        self.T = np.zeros((len(self.tix), vec.shape[1]), np.float32)
        np.add.at(self.T, pairs[:, 0], self.vec[pairs[:, 1]])

    def of(self, w, leave=None):
        """the vector of w from its trigrams; leave: the index of a vocabulary word to take out of them (for the check)"""
        acc = np.zeros(self.vec.shape[1], np.float32)
        for t in set(trigrams(w)):
            j = self.tix.get(t)
            if j is None: continue
            v = self.T[j] - (self.vec[leave] if leave is not None else 0)
            n = np.linalg.norm(v)
            if n > 1e-6: acc += v / n
        n = np.linalg.norm(acc)
        return acc / n if n > 1e-6 else acc


if __name__ == '__main__':
    d, dim = sys.argv[1], int(sys.argv[2])
    vocab = json.load(open(os.path.join(d, 'vocab.json'))); vec = np.load(os.path.join(d, 'vec%d.f16.npy' % dim)).astype(np.float32)
    counts = np.load(os.path.join(d, 'counts.npy')); B = Backoff(vocab, vec); rng = np.random.default_rng(1)
    print('trigrams', len(B.tix))
    a, b = rng.integers(0, len(vocab), 20000), rng.integers(0, len(vocab), 20000)
    print('mean cosine of random pairs of words %.3f' % float(np.mean(np.sum(vec[a] * vec[b], 1))))
    for lo, hi in ((3, 5), (5, 20), (20, 100), (100, 1000), (1000, 10 ** 9)):
        ids = np.nonzero((counts >= lo) & (counts < hi))[0]; ids = rng.choice(ids, min(2000, len(ids)), replace=False)
        cs = [float(B.of(vocab[i], leave=i) @ vec[i]) for i in ids]
        print('words seen %d to %s times: %d sampled, mean cosine of own vector and trigram vector (word left out) %.3f' % (lo, hi - 1 if hi < 10 ** 9 else 'more', len(ids), np.mean(cs)))
    for w in ['pictrue', 'direcctions', '2114', 'Shanice', 'deployed', 'coldy', 'Highest', 'sotre']:
        v = B.of(w); sim = vec @ v; nn = np.argsort(-sim)[:8]
        print(w, '(in vocabulary)' if w in set(vocab) else '', ':', ', '.join('%s %.2f' % (vocab[j], sim[j]) for j in nn))
