"""brainVSS B3c: the stars of a candidate group (constellation) and of its context, built from B1's fixed stars.

The word stars f(w) (lowercased, letters' trigrams), the type star T_word, the exact positions Z^d and condensing
c = rho(phase(C)) are those of ../stars.py (B0, B1), D = 1024. What a candidate group cannot have at decoding time is
left out: its type and its keys (they are chosen after the group, by the route book), so the group star binds every
member to its place, not to a key:
  own word p        T_word  (x) Z^(p - a) (x) f(w_p)        (+ V_cap (x) T_word (x) Z^(p - a) when w_p starts in capitals)
  child group Y     T_group (x) Z^(a_Y - a) (x) c(Y)        (c(Y) its own group star, recursively)
  mark inside       T_mark  (x) Z^(g - 1/2 - a) (x) f(mark) (the non-space characters between two words of the group
                                                           that are not inside one child)
  c(X) = rho(phase(sum))
The context star is the rest of the message seen from the group's edges:
  word left of a    T_word (x) Z^(p - a) (x) f(w)      word right of e   T_word (x) Z^(p - e) (x) f(w)
  word in a hole    T_hole (x) Z^(p - a) (x) f(w)      (inside the group's span, not in it)
  marks outside     T_mark (x) Z^(g - 1/2 - a or e) (x) f(mark)   (left of a, right of e; inside the span:
                                                                  T_hole (x) T_mark (x) Z^(g - 1/2 - a) (x) f(mark))
  capitals          V_cap (x) T_word (or T_hole) (x) Z^(..)
The control (bag of word stars, DESIGN B3c): no keys, no order, no binding:
  group  phase(sum of f(w) over the group's words + f(mark) for its marks + V_cap per capitalised word)
  context the same over the rest of the message.
Size features (both): log(1 + x) of group words, own words, children, height, words left, words right, holes, message
words. Punctuation and capitals are evidence the classifier weighs, never a rule.
"""
import os, sys
import numpy as np
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from stars import Space, seeded

D = 1024
NSIZE = 8


class Stars:
    def __init__(self, D=D):
        self.S = Space(D); self.D = D
        ang = lambda v: np.angle(v).astype(np.float32)
        self.tw = ang(self.S.TW)
        self.tg = ang(seeded('sop-stars-v1:type:group', D))
        self.tm = ang(seeded('sop-stars-v1:type:mark', D))
        self.th = ang(seeded('sop-stars-v1:type:hole', D))
        self.cap = ang(seeded('sop-stars-v1:value:capital', D))
        self.phi = self.S.phi.astype(np.float32)
        self.perm = self.S.perm
        self.fcache = {}

    def fa(self, w):
        v = self.fcache.get(w)
        if v is None: v = self.fcache[w] = np.angle(self.S.f(w)).astype(np.float32)
        return v

    def bundle(self, angles):
        """phase(sum exp(i angles)), angles k x D"""
        if not len(angles): return np.ones(self.D, np.complex64)
        C = np.exp(1j * np.stack(angles)).sum(0)
        a = np.abs(C)
        return np.where(a > 1e-6, C / np.maximum(a, 1e-6), 1).astype(np.complex64)


class Message:
    """one message's words, marks and capitals, with a cache of group stars (a group = (own positions, children))"""
    def __init__(self, st, words, gaps):
        self.st = st; self.n = len(words)
        self.f = [st.fa(w.lower()) for w in words]
        self.capital = [bool(w[:1].isupper()) for w in words]
        self.mark = [st.fa(g) if g else None for g in gaps]       # gaps[g]: before word g (g = 0..n)
        self.cache = {}

    def yield_of(self, node):
        own, kids = node
        y = set(own)
        for k in kids: y |= self.yield_of(k)
        return y

    def star(self, node):
        """the condensed group star of node = (tuple own positions, tuple of child nodes), as angles (D,)"""
        c = self.cache.get(node)
        if c is not None: return c
        st = self.st; own, kids = node
        ys = [self.yield_of(k) for k in kids]
        Y = set(own).union(*ys) if ys else set(own)
        a = min(Y); terms = []
        for p in own:
            terms.append(st.tw + (p - a) * st.phi + self.f[p])
            if self.capital[p]: terms.append(st.cap + st.tw + (p - a) * st.phi)
        for k, yk in zip(kids, ys):
            terms.append(st.tg + (min(yk) - a) * st.phi + self.star(k))
        for g in range(1, self.n):
            if self.mark[g] is None or (g - 1) not in Y or g not in Y: continue
            if any((g - 1) in yk and g in yk for yk in ys): continue
            terms.append(st.tm + (g - 0.5 - a) * st.phi + self.mark[g])
        c = np.angle(st.bundle(terms))[st.perm].astype(np.float32)
        self.cache[node] = c
        return c

    def context(self, Y):
        st = self.st; a, e = min(Y), max(Y); terms = []
        for p in range(self.n):
            if p in Y: continue
            if p < a: base = st.tw + (p - a) * st.phi
            elif p > e: base = st.tw + (p - e) * st.phi
            else: base = st.th + (p - a) * st.phi
            terms.append(base + self.f[p])
            if self.capital[p]: terms.append(base + st.cap)
        for g in range(self.n + 1):
            if self.mark[g] is None: continue
            x = g - 0.5
            if x < a: terms.append(st.tm + (x - a) * st.phi + self.mark[g])
            elif x > e: terms.append(st.tm + (x - e) * st.phi + self.mark[g])
            elif not ((g - 1) in Y and g in Y): terms.append(st.th + st.tm + (x - a) * st.phi + self.mark[g])
        return np.angle(st.bundle(terms)).astype(np.float32)

    def bow(self, Y):
        """control: (group, context) bags of word stars, no binding"""
        st = self.st; tin, tout = [], []
        for p in range(self.n):
            (tin if p in Y else tout).append(self.f[p])
            if self.capital[p]: (tin if p in Y else tout).append(st.cap)
        for g in range(self.n + 1):
            if self.mark[g] is None: continue
            ((tin if (g - 1) in Y and g in Y else tout)).append(self.mark[g])
        return np.angle(st.bundle(tin)).astype(np.float32), np.angle(st.bundle(tout)).astype(np.float32)

    def height(self, node):
        return 1 + max([self.height(k) for k in node[1]], default=0)

    def sizes(self, node, Y):
        a, e = min(Y), max(Y)
        x = [len(Y), len(node[0]), len(node[1]), self.height(node), a, self.n - 1 - e, e - a + 1 - len(Y), self.n]
        return np.log1p(np.array(x, np.float32))


def q8(angles):
    """angles in (-pi, pi] -> uint8 (2 pi / 256 steps)"""
    return (np.round((angles + np.pi) * (256 / (2 * np.pi))).astype(np.int64) % 256).astype(np.uint8)
