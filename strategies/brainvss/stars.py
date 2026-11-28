"""brainVSS: the fixed stars, shared by B0 (compile and read back) and B1 (targets of the route book).

FHRR phasors, D = 1024. Copied from strategies/rvss/hierarchy-checks/v2/m1star.py (word track, exact positions) and
strategies/rvss/model/core.py (smooth positions Z_s, word stars), so that rVSS is not changed:
  word star        f(w) = phase(id(w) + sum trigram(w) / sqrt(#trigrams))          (fixed, never learned)
  named key stars  R_key = seeded('sop-stars-v1:key:' + key)                       (the legend, never learned)
  type stars       T_t   = seeded('sop-stars-v1:type:' + t);  T_word; T_block:<level> for the blocks of long texts
  exact position   Z^d   = exp(i d phi), phi from seeded('sop-stars-v1:position')  (word track: S*, read-back)
  smooth position  Z_s^d = exp(i d phi_s), phi_s ~ N(0, 0.5)  ->  sim(Z_s^d, Z_s^e) ~ exp(-(d-e)^2 / 8)   (drawings)
  condensing       c(X)  = rho(phase(C_X)), rho a fixed permutation
"""
import hashlib
import numpy as np

WORD_KEYS = {'nominal': ['head', 'dependent'], 'relation': ['marker', 'negation'], 'coordination': ['conjunction'],
             'clause': ['verb', 'auxiliary', 'negation', 'modifier', 'discourse']}
REF_KEYS = {'nominal': ['rel'], 'relation': ['to'], 'coordination': ['conjunct', 'rel'],
            'clause': ['subject', 'complement', 'rel', 'ellipsis', 'conjunct', 'to'], 'M': ['top'], 'block': ['top']}
TYPES = ['nominal', 'relation', 'coordination', 'clause.imperative', 'clause.declarative', 'clause.interrogative',
         'clause.fragment', 'clause.nonfinite']
ALLKEYS = sorted({k for v in WORD_KEYS.values() for k in v} | {k for v in REF_KEYS.values() for k in v} | {'att'})


def seeded(s, D):
    seed = int.from_bytes(hashlib.sha256(s.encode()).digest()[:8], 'little')
    return np.exp(1j * np.random.default_rng(seed).uniform(-np.pi, np.pi, D)).astype(np.complex64)


def phase(x):
    a = np.abs(x)
    return np.where(a > 1e-9, x / np.maximum(a, 1e-9), 1).astype(np.complex64)


class Space:
    def __init__(self, D=1024):
        self.D = D
        self.R = {k: seeded('sop-stars-v1:key:' + k, D) for k in ALLKEYS}
        self.T = {t: seeded('sop-stars-v1:type:' + t, D) for t in TYPES}
        self.TW = seeded('sop-stars-v1:type:word', D)
        self.amb = seeded('sop-stars-v1:value:ambiguous', D)
        self.phi = np.angle(seeded('sop-stars-v1:position', D))
        rng = np.random.default_rng(7)
        self.perm = rng.permutation(D); self.inv = np.argsort(self.perm)
        self.phi_s = np.random.default_rng(20261127).normal(0, 0.5, D).astype(np.float32)
        self.cache, self.blocks = {}, {}

    def Tblock(self, level):
        v = self.blocks.get(level)
        if v is None: v = self.blocks[level] = seeded('sop-stars-v1:type:block:%d' % level, self.D)
        return v

    def Z(self, d):
        return np.exp(1j * d * self.phi).astype(np.complex64)

    def Zs(self, d):
        return np.exp(1j * d * self.phi_s).astype(np.complex64)

    def f(self, w):
        v = self.cache.get(w)
        if v is not None: return v
        g = '#' + w + '#'
        tri = [g[i:i + 3] for i in range(max(1, len(g) - 2))]
        v = seeded('sop-stars-v1:id:' + w, self.D) + sum(seeded('sop-stars-v1:tri:' + t, self.D) for t in tri) / np.sqrt(len(tri))
        v = self.cache[w] = phase(v)
        return v

    def condense(self, C):
        return phase(C)[self.perm]

    def expand(self, s):
        return s[self.inv]
