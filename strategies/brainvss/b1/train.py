"""brainVSS B1: the route book with the grouping given (DESIGN sections 2, 3 and milestone B1; rVSS M2a at full scale).

Every star s (a word, or a closed child wire Y) placed in its wire X gets its key from five drawings inside X:
  opener    d_open = A( T_X (x) k_o (x) rho(k_s) (x) Zs^(p - a_X) )
  pair      d_pair = B( T_X (x) k_prev (x) rho(k_s) (x) Zs^(p - p_prev) ) (x) R_key(prev)    (previous member of X)
  path      d_path = exp(i (th_T[X] + sum_{members j of X up to s} pi_j . th_P))              (a closed child is one step,
                                                                                               with its constellation kind)
  backward  d_back = L( T_X (x) k_o (x) rho(k_s) (x) Zs^(a_Y - a_X) )     only for a child held aside and claimed by X
  beacon    d_beac = phase( sum_{keys of X's type still empty} w_key(T_X, Zs^(p - a_X)) R_key )
A, B, L are key-value memories over the pair codes (M slots each, attention); the distance enters every query by the
smooth position code Zs (sim ~ exp(-(d-e)^2/8)), so near and far differ and what is learned at one distance carries
to the next (the address's own position factor cancels at the cleanup, as in M2a). The vote:
  addr = phase( sum_d g_d(kind(s), type(X), type(s)) d_d ),   key = cleanup of addr against the named key stars R_key of
  X's domain, margin = best - second.
Kinds as rVSS a19b (--k2 64 --hmm): the word's window +-3 (permutation-coded word stars and station-HMM posteriors)
cleaned up against 64 learned kind stars, a second level over the window of kinds. A closed child's kind is the soft
cleanup of its condensed kind-track constellation c_k(Y) = rho(phase(sum R_key (x) Zs^(p - a_Y) (x) k_member)) against
64 learned constellation-kind stars.
Loss: key cross-entropy + per-wire (1 - cos(C~_X, C*_X)), C~_X = sum_s addr_s (x) T(s) (x) Z^(p - a_X) (x) star*(s),
C*_X the compiled circuit (R_key of the label in place of addr; star*(child) = c*(Y), compiled bottom-up). Judged
circuits weigh 3.
Control: the logistic regression of rVSS M2a (strategies/rvss/model/m2a.py LogRegA) on the same rows.
Reading: "free" = keys read in order (deepest wires first, then each wire's members left to right), the pair, beacon
and kind track using the keys already read; "tf" = the previous keys given (as M2a measured).

  python train.py --train <prefix> --eval <prefix> --out <dir> [--epochs 2] [--limit N] [--seed 1] [--drop opener,...]
                  [--max-depth 2] [--no-dist] [--M 256] [--cos 1.0]
"""
import argparse, json, math, os, sys, time, zlib
import numpy as np
import torch, torch.nn as nn
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from stars import seeded, phase

KEYS = ['head', 'dependent', 'marker', 'negation', 'conjunction', 'verb', 'auxiliary', 'modifier', 'discourse',
        'rel', 'to', 'conjunct', 'subject', 'complement', 'ellipsis']
DOM = {'nominal': ['head', 'dependent', 'rel'], 'relation': ['marker', 'negation', 'to'],
       'coordination': ['conjunction', 'conjunct', 'rel'],
       'clause': ['verb', 'auxiliary', 'negation', 'modifier', 'discourse', 'subject', 'complement', 'rel', 'ellipsis', 'conjunct', 'to']}
TYP = ['nominal', 'relation', 'coordination', 'clause', 'word']
TFORMS = ['nominal', 'relation', 'coordination', 'clause', 'clause.imperative', 'clause.declarative', 'clause.interrogative',
          'clause.fragment', 'clause.nonfinite']
DRAW = ['opener', 'pair', 'path', 'backward', 'beacon']
NST = 25


def word_stars(vocab, D):
    """f(w) for every word of the vocabulary (stars.Space.f with a trigram cache)"""
    tri = {}
    out = np.zeros((len(vocab), D), np.complex64)
    for i, w in enumerate(vocab):
        g = '#' + w + '#'; ts = [g[j:j + 3] for j in range(max(1, len(g) - 2))]
        v = seeded('sop-stars-v1:id:' + w, D).copy()
        acc = np.zeros(D, np.complex64)
        for t in ts:
            s = tri.get(t)
            if s is None: s = tri[t] = seeded('sop-stars-v1:tri:' + t, D)
            acc += s
        out[i] = phase(v + acc / np.sqrt(len(ts)))
    return out


def polar(ph):
    return torch.polar(torch.ones_like(ph), ph)


class Mem(nn.Module):
    """a key-value memory over pair codes (as m2a.py): attention softmax(beta sim(q, Q_i)), value phase(sum a_i V_i)"""
    def __init__(self, D, M):
        super().__init__(); self.Q = nn.Parameter(torch.rand(M, D) * 6.283); self.V = nn.Parameter(torch.rand(M, D) * 6.283)
        self.beta = nn.Parameter(torch.tensor(20.0)); self.D = D
    def forward(self, q):
        a = torch.softmax(self.beta * (q @ polar(self.Q).conj().T).real / math.sqrt(self.D), -1)
        v = a.to(torch.complex64) @ polar(self.V)
        return v / v.abs().clamp_min(1e-6)


class RouteBook(nn.Module):
    def __init__(self, D, W, C=64, C2=64, CK=64, M=256, drop=(), dist=True, beacon_kind=False, beacon_filled=False, beacon_raw=False):
        super().__init__()
        self.D, self.drop, self.dist = D, set(drop), dist
        self.beacon_kind, self.beacon_filled, self.beacon_raw = beacon_kind, beacon_filled, beacon_raw
        nK = len(KEYS)
        self.register_buffer('W', W)
        rng = np.random.default_rng(20261127); phi_s = rng.normal(0, 0.5, D).astype(np.float32); qperm = rng.permutation(D)
        self.register_buffer('phi_s', torch.as_tensor(phi_s))
        self.register_buffer('phi', torch.as_tensor(np.angle(seeded('sop-stars-v1:position', D)).astype(np.float32)))
        self.register_buffer('qperm', torch.as_tensor(qperm))
        cperm = np.random.default_rng(7).permutation(D); self.register_buffer('cperm', torch.as_tensor(cperm))
        perm = torch.as_tensor(qperm); rp = [torch.arange(D)]
        for _ in range(3): rp.append(perm[rp[-1]])
        inv = torch.argsort(perm); ip = [torch.arange(D)]
        for _ in range(3): ip.append(inv[ip[-1]])
        self.register_buffer('rho', torch.stack([ip[3], ip[2], ip[1], rp[0], rp[1], rp[2], rp[3]]))
        # fixed stars
        self.register_buffer('R', torch.stack([torch.as_tensor(seeded('sop-stars-v1:key:' + k, D)) for k in KEYS]))
        self.register_buffer('T', torch.stack([torch.as_tensor(seeded('sop-stars-v1:type:' + t, D)) for t in TYP]))
        self.register_buffer('TF', torch.stack([torch.as_tensor(seeded('sop-stars-v1:type:' + t, D)) for t in TFORMS]))
        self.register_buffer('AMB', torch.as_tensor(seeded('sop-stars-v1:key:att', D) * seeded('sop-stars-v1:value:ambiguous', D)))
        self.register_buffer('Hs', torch.stack([torch.as_tensor(seeded('rvss-station:%d' % j, D)) for j in range(NST)]))
        dom = torch.zeros(4, nK, dtype=torch.bool)
        for t, ks in DOM.items():
            for k in ks: dom[TYP.index(t), KEYS.index(k)] = True
        self.register_buffer('dom', dom)
        # kinds (a19b: window of word stars and station posteriors, second level)
        self.lam = nn.Parameter(torch.tensor([0.35, 0.6, 1.0, 2.0, 1.0, 0.6, 0.35]))
        self.lamh = nn.Parameter(torch.tensor([0.35, 0.6, 1.0, 2.0, 1.0, 0.6, 0.35]))
        self.K = nn.Parameter(torch.rand(C, D) * 6.283); self.beta_k = nn.Parameter(torch.tensor(30.0))
        self.lam2 = nn.Parameter(torch.tensor([0.5, 0.7, 1.0, 1.0, 1.0, 0.7, 0.5]))
        self.K2 = nn.Parameter(torch.rand(C2, D) * 6.283); self.beta_k2 = nn.Parameter(torch.tensor(30.0)); self.g2 = nn.Parameter(torch.tensor(0.5))
        # constellation kinds
        self.KC = nn.Parameter(torch.rand(CK, D) * 6.283); self.beta_c = nn.Parameter(torch.tensor(30.0))
        # drawings
        self.A, self.B, self.Lm = Mem(D, M), Mem(D, M), Mem(D, M)
        self.thP = nn.Parameter(torch.randn(C, D) * 0.1); self.thPC = nn.Parameter(torch.randn(CK, D) * 0.1)
        self.thT = nn.Parameter(torch.randn(4, D) * 0.1)
        self.b = nn.Parameter(torch.zeros(4, nK))
        self.QB = nn.Parameter(torch.rand(64, D) * 6.283); self.VB = nn.Parameter(torch.zeros(64, nK)); self.beta_b = nn.Parameter(torch.tensor(8.0))
        # beacon, as the book's mark "a star of this kind will come at my place + a key": an expected kind per (type, key),
        # matched against the incoming star's kind (--beacon-kind); a learned weight for a key already filled, in place of
        # the fixed erasure (--beacon-filled: the schema's keys dependent, modifier, rel... hold several stars)
        if beacon_kind:
            self.Eb = nn.Parameter(torch.rand(4, nK, D) * 6.283); self.gb = nn.Parameter(torch.tensor(1.0))
        if beacon_filled:
            self.bf = nn.Parameter(torch.zeros(4, nK))
        self.g = nn.Linear(C + CK + 4 + 5, 5)
        self.beta = nn.Parameter(torch.tensor(10.0))

    def Zs(self, d):
        if not self.dist: return torch.ones(len(d), self.D, dtype=torch.complex64, device=d.device)
        return polar(d.float()[:, None] * self.phi_s[None])

    def Z(self, d):
        return polar(d.float()[:, None] * self.phi[None])

    def kinds(self, b):
        wid, left, right = b['wid'], b['left'], b['right']
        hv = b['post'].to(torch.complex64) @ self.Hs
        n = len(wid); ar = torch.arange(n, device=wid.device)
        x = 0
        for j, d in enumerate(range(-3, 4)):
            ok = ((left >= -d) if d < 0 else (right >= d) if d > 0 else torch.ones_like(left, dtype=torch.bool))[:, None]
            idx = (ar + d).clamp(0, n - 1)
            x = x + self.lam[j] * self.W[wid[idx]][:, self.rho[j]] * ok + self.lamh[j] * hv[idx][:, self.rho[j]] * ok
        x = x / x.abs().clamp_min(1e-6)
        Kc = polar(self.K)
        pi = torch.softmax(self.beta_k * (x @ Kc.conj().T).real / self.D, -1)
        kap = pi.to(torch.complex64) @ Kc
        x2 = 0
        for j, d in enumerate(range(-3, 4)):
            ok = ((left >= -d) if d < 0 else (right >= d) if d > 0 else torch.ones_like(left, dtype=torch.bool))[:, None]
            idx = (ar + d).clamp(0, n - 1)
            x2 = x2 + self.lam2[j] * kap[idx][:, self.rho[j]] * ok
        x2 = x2 / x2.abs().clamp_min(1e-6)
        K2c = polar(self.K2)
        pi2 = torch.softmax(self.beta_k2 * (x2 @ K2c.conj().T).real / self.D, -1)
        return kap + self.g2 * (pi2.to(torch.complex64) @ K2c), pi

    def forward(self, b, keys_in, drop=None, want_cos=False, alone=False, target=None, want_addr=False, want_internals=False):
        """b: a batch (see batch()); keys_in: (NR,) the keys the pair, beacon and kind track read (gold in training)
        -> logits (NR, nK) [, per-wire cosines, wire weights] [, logits of each drawing alone]"""
        dev = keys_in.device; D = self.D
        if not torch.is_grad_enabled() and '_kinds' in b: kap, pi = b['_kinds']      # reading: the kinds do not depend on keys
        else:
            kap, pi = self.kinds(b)
            if not torch.is_grad_enabled(): b['_kinds'] = (kap, pi)
        X, p, st, cw, prev = b['wire'], b['p'], b['st'], b['cw'], b['prev']
        wt = b['wt'][X]; aX = b['wa'][X]; oX = b['wo'][X]
        ischild = cw >= 0; hasprev = prev >= 0
        Rin = self.R[keys_in.clamp_min(0)]
        dpos = p - aX                                     # message-local positions
        KCc = polar(self.KC)
        # kind track, bottom-up: a closed child's constellation kind
        NW = len(b['wt']); piY = torch.zeros(NW, KCc.shape[0], device=dev)
        rdepth = b['wdepth'][X]
        for lvl in range(int(rdepth.max().item()), 0, -1):
            r = torch.nonzero(rdepth == lvl)[:, 0]
            if not len(r): continue
            kw = self.T[4] * kap[b['tok0'][X[r]] + p[r]]
            kc = self.T[st[r].clamp_max(3)] * (piY[cw[r].clamp_min(0)].to(torch.complex64) @ KCc)
            ks = torch.where(ischild[r][:, None], kc, kw)
            term = Rin[r] * self.Zs(dpos[r]) * ks * (keys_in[r] >= 0)[:, None]
            Kx = torch.zeros(NW, D, dtype=torch.complex64, device=dev).index_add(0, X[r], term)
            wl = torch.nonzero(b['wdepth'] == lvl)[:, 0]
            ck = (Kx[wl] / Kx[wl].abs().clamp_min(1e-6))[:, self.cperm]
            piY = piY.index_copy(0, wl, torch.softmax(self.beta_c * (ck @ KCc.conj().T).real / D, -1))
        piYr = piY[cw.clamp_min(0)]
        tok = b['tok0'][X] + p
        ks = torch.where(ischild[:, None], self.T[st.clamp_max(3)] * (piYr.to(torch.complex64) @ KCc), self.T[4] * kap[tok])
        ko = kap[b['tok0'][X] + oX]
        tX = self.T[wt]
        qs = ks[:, self.qperm]
        Dr = []
        # opener
        Dr.append(self.A(tX * ko * qs * self.Zs(dpos)))
        # pair (previous member of X; its key as read so far)
        kprev = torch.where(hasprev[:, None], ks[prev.clamp_min(0)], torch.ones_like(ks))
        Rprev = torch.where(hasprev[:, None], Rin[prev.clamp_min(0)], torch.ones_like(ks))
        dprev = torch.where(hasprev, p - p[prev.clamp_min(0)], torch.zeros_like(p))
        Dr.append(self.B(tX * kprev * qs * self.Zs(dprev)) * Rprev)
        # path over X's members (a closed child is one step)
        step = torch.where(ischild[:, None], piYr @ self.thPC, pi[tok] @ self.thP)
        cs = torch.cumsum(step, 0)
        first = b['rfirst']                               # the row of X's first member
        path = cs - cs[first] + step[first]
        Dr.append(polar(self.thT[wt] + path))
        # backward: a child held aside and claimed by X's opener
        Dr.append(self.Lm(tX * ko * qs * self.Zs(dpos)) * b['claimed'][:, None])
        # beacon: the keys of X's type still empty pull the star
        oh = torch.nn.functional.one_hot(keys_in.clamp_min(0), len(KEYS)).float() * (keys_in >= 0)[:, None]
        co = torch.cumsum(oh, 0)
        filled = (co - oh - co[first] + oh[first]) > 0.5
        empty = self.dom[wt] & ~filled
        att = torch.softmax(self.beta_b * (tX * self.Zs(dpos) @ polar(self.QB).conj().T).real / math.sqrt(D), -1)
        wk = self.b[wt] + att @ self.VB
        if self.beacon_kind:
            Ebc = polar(self.Eb)
            match = sum((wt == t).float()[:, None] * (ks @ Ebc[t].conj().T).real for t in range(4)) / math.sqrt(D)
            wk = wk + self.gb * match
        we = empty.float() * wk
        if self.beacon_filled:
            wf = self.bf[wt] + (self.gb * match if self.beacon_kind else 0)
            we = we + (self.dom[wt] & filled).float() * wf
        bv = we.to(torch.complex64) @ self.R
        # phase() would give the beacon full strength whatever its weights; --beacon-raw keeps the learned size of its pull
        Dr.append(bv if self.beacon_raw else bv / bv.abs().clamp_min(1e-6))
        Dr = torch.stack(Dr, 1)
        gin = torch.cat([torch.where(ischild[:, None], torch.zeros_like(pi[tok]), pi[tok]), torch.where(ischild[:, None], piYr, torch.zeros_like(piYr)),
                         nn.functional.one_hot(wt, 4).float(), nn.functional.one_hot(st, 5).float()], 1)
        g = torch.softmax(self.g(gin), -1)
        off = set(self.drop) | (set(drop) if drop else set())
        if off:
            g = g.clone()
            for d in off: g[:, DRAW.index(d)] = 0
        addr = (g.to(torch.complex64)[:, :, None] * Dr).sum(1)
        addr = addr / addr.abs().clamp_min(1e-6)
        sim = (addr @ self.R.conj().T).real / D * math.sqrt(D)
        logits = (self.beta * sim).masked_fill(~self.dom[wt], -1e9)
        out = [logits]
        if want_cos: out += list(self.wire_cos(b, addr, keys_in if target is None else target))
        if alone:
            sa = (Dr @ self.R.conj().T).real / D * math.sqrt(D)
            out.append((self.beta * sa).masked_fill(~self.dom[wt][:, None, :], -1e9))
        if want_addr: out.append(addr)
        if want_internals: out.append(dict(kap=kap, pi=pi, ks=ks, step=step, cs=cs, oh=oh, co=co, Rin=Rin))
        return out

    def wire_cos(self, b, addr, y):
        """per-wire cosine between the built C~_X (voted addresses) and the compiled C*_X (the label's keys)"""
        dev = addr.device; D = self.D
        X, p, st, cw = b['wire'], b['p'], b['st'], b['cw']
        NW = len(b['wt']); aX = b['wa'][X]; ischild = cw >= 0; ok = (y >= 0)[:, None]
        tok = b['tok0'][X] + p
        with torch.no_grad():
            cstar = torch.zeros(NW, D, dtype=torch.complex64, device=dev)
            Tr = torch.where(ischild[:, None], self.TF[b['wtf'][cw.clamp_min(0)]], self.T[4].expand(len(X), D))
            Zr = self.Z(p - aX)
            rdepth = b['wdepth'][X]
            E = torch.zeros(len(X), D, dtype=torch.complex64, device=dev)
            for lvl in range(int(rdepth.max().item()), 0, -1):
                r = torch.nonzero(rdepth == lvl)[:, 0]
                star = torch.where(ischild[r][:, None], cstar[cw[r].clamp_min(0)], self.W[b['wid'][tok[r]]])
                E[r] = Tr[r] * Zr[r] * star * ok[r]
                C = torch.zeros(NW, D, dtype=torch.complex64, device=dev).index_add(0, X[r], self.R[y[r].clamp_min(0)] * E[r])
                wl = torch.nonzero(b['wdepth'] == lvl)[:, 0]
                C = C[wl] + b['wamb'][wl][:, None] * self.AMB
                cstar[wl] = (C / C.abs().clamp_min(1e-6))[:, self.cperm]
            Cs = torch.zeros(NW, D, dtype=torch.complex64, device=dev).index_add(0, X, self.R[y.clamp_min(0)] * E) + b['wamb'][:, None] * self.AMB
        Ct = torch.zeros(NW, D, dtype=torch.complex64, device=dev).index_add(0, X, addr * E) + b['wamb'][:, None] * self.AMB
        cos = (Ct * Cs.conj()).sum(1).real / (Ct.abs().pow(2).sum(1).sqrt() * Cs.abs().pow(2).sum(1).sqrt()).clamp_min(1e-6)
        return cos, b['wweight']


class LogRegA(nn.Module):
    """the control of rVSS M2a (m2a.py LogRegA): hashed symbolic features of the same rows"""
    def __init__(self, bits=20):
        super().__init__(); self.E = nn.EmbeddingBag(1 << bits, len(KEYS), mode='sum'); nn.init.zeros_(self.E.weight); self.bits = bits

    def forward(self, b, keys_in, low, dom):
        m = (1 << self.bits) - 1
        X, p, prev = b['wire'], b['p'], b['prev']
        wt = b['wt'][X]; st = b['st']
        tok = b['tok0'][X] + p; Lw = low[b['wid']]
        lw = Lw[tok]; lo = Lw[b['tok0'][X] + b['wo'][X]]
        lp = torch.where(prev >= 0, Lw[tok[prev.clamp_min(0)]], -1)
        pk = torch.where(prev >= 0, keys_in[prev.clamp_min(0)], -1)
        dist = (p - b['wa'][X]).clamp(-8, 8)
        f = [wt * 7 + st, (wt * 7 + st) * 1000003 + lw, wt * 1000033 + lo * 3 + 1, wt * 1000037 + lp * 5 + 2, wt * 1000039 + dist * 11 + 3,
             wt * 1000081 + (pk + 2) * 13 + 4, (wt * 1000099 + lw) * 7 + (pk + 2), wt * 1000117 + b['idx'].clamp_max(8) * 17]
        F = torch.stack([(x * 2654435761 + 97) & m for x in f], 1)
        return self.E(F).masked_fill(~dom[wt], -1e9)


class Data:
    def __init__(self, prefix, vocab_index=None):
        z = np.load(prefix + '.npz')
        self.msgs, self.wires, self.rows, self.toks, self.post = z['msgs'], z['wires'], z['rows'], z['toks'], z['post']
        self.vocab = json.load(open(prefix + '.vocab.json'))
        self.n = len(self.msgs)
        if vocab_index is not None:       # map this set's word ids into the shared vocabulary
            self.toks = np.array([vocab_index[self.vocab[t]] for t in self.toks], np.int64)
        # the row of each row's wire's first member (rows of a wire are contiguous, in order)
        r = self.rows; first = np.arange(len(r)); first[1:][r[1:, 1] == r[:-1, 1]] = -1
        idx = np.where(first >= 0, first, 0); np.maximum.accumulate(idx, out=idx); self.rfirst = idx

    def batch(self, ms, dev):
        ms = np.sort(ms); M = self.msgs[ms]
        t0, nt, w0, nw, r0, nr = M[:, 0], M[:, 1], M[:, 2], M[:, 3], M[:, 4], M[:, 5]
        tb = np.concatenate([[0], np.cumsum(nt)[:-1]]); wb = np.concatenate([[0], np.cumsum(nw)[:-1]]); rb = np.concatenate([[0], np.cumsum(nr)[:-1]])
        tidx = np.concatenate([np.arange(a, a + n) for a, n in zip(t0, nt)])
        widx = np.concatenate([np.arange(a, a + n) for a, n in zip(w0, nw)])
        ridx = np.concatenate([np.arange(a, a + n) for a, n in zip(r0, nr)])
        Wr = self.wires[widx]; R = self.rows[ridx]
        wloc = np.repeat(np.arange(len(ms)), nw); rloc = np.repeat(np.arange(len(ms)), nr)
        wshift = (wb - w0); rshift = (rb - r0)
        left = np.concatenate([np.arange(n) for n in nt]); right = np.concatenate([np.arange(n)[::-1] for n in nt])
        g = lambda c: torch.as_tensor(np.ascontiguousarray(c)).to(dev)
        wire = R[:, 1] + wshift[rloc]
        return dict(wid=g(self.toks[tidx]), left=g(left), right=g(right), post=g(self.post[tidx].astype(np.float32)),
                    tok0=g(tb[wloc]), wt=g(Wr[:, 3]), wtf=g(Wr[:, 4]), wdepth=g(Wr[:, 2]), wa=g(Wr[:, 5]), wo=g(Wr[:, 6]),
                    wamb=g(Wr[:, 7].astype(np.float32)), wweight=g(self.msgs[ms][wloc, 6].astype(np.float32)), wmsg=g(wloc),
                    wire=g(wire), p=g(R[:, 2]), st=g(R[:, 3]), y=g(R[:, 4]), idx=g(R[:, 5]),
                    prev=g(np.where(R[:, 6] >= 0, R[:, 6] + rshift[rloc], -1)), cw=g(np.where(R[:, 7] >= 0, R[:, 7] + wshift[rloc], -1)),
                    claimed=g(R[:, 8].astype(np.float32)), rfirst=g(self.rfirst[ridx] + rshift[rloc]), msg=g(rloc),
                    weight=g(self.msgs[ms][rloc, 6].astype(np.float32)), area=g(self.msgs[ms][rloc, 7]))


def read_free(fn, b):
    """keys read in order: deepest wires first, then each wire's members left to right; each group uses the keys
    already read for the earlier ones (fn(keys_in) -> logits)"""
    y = b['y']; keys = torch.zeros_like(y)
    depth = b['wdepth'][b['wire']]; idx = b['idx']
    out = None
    for lvl in range(int(depth.max().item()), 0, -1):
        for i in range(int(idx[depth == lvl].max().item()) + 1 if (depth == lvl).any() else 0):
            sel = (depth == lvl) & (idx == i)
            if not sel.any(): continue
            lg = fn(keys)
            keys = torch.where(sel, lg.argmax(1), keys)
            out = lg if out is None else torch.where(sel[:, None], lg, out)
    return out, keys


def scores(pred, b, nmsg, logits=None):
    y = b['y']; m = y >= 0; ok = (pred == y) & m
    w = b['st'] == 4
    depth = b['wdepth'][b['wire']]
    r = lambda sel: [int(ok[sel & m].sum()), int((sel & m).sum())]
    wrong = torch.zeros(nmsg, device=y.device).index_add_(0, b['msg'], ((~ok) & m).float())
    out = {'all': r(torch.ones_like(m)), 'words': r(w), 'held wires': r(~w),
           'messages all keys right': [int((wrong == 0).sum()), nmsg],
           'by depth': {str(d): r(depth == d) for d in range(1, 5)}, }
    out['by depth']['5+'] = r(depth >= 5)
    out['by area'] = {'webmeet': r(b['area'] == 0), 'general': r(b['area'] == 1)}
    marea = torch.zeros(nmsg, dtype=torch.long, device=y.device).index_copy_(0, b['msg'], b['area'])
    out['messages by area'] = {a: [int(((wrong == 0) & (marea == i)).sum()), int((marea == i).sum())] for i, a in enumerate(('webmeet', 'general'))}
    out['per key'] = {KEYS[k]: r(y == k) for k in range(len(KEYS)) if (y == k).any()}
    if logits is not None:
        lp = torch.log_softmax(logits, -1); top2 = lp.topk(2, -1).values; marg = (top2[:, 0] - top2[:, 1])
        out['by margin (log-prob best - second)'] = {lab: r((marg >= lo) & (marg < hi)) for lab, lo, hi in
                                                     (('<0.5', 0, 0.5), ('0.5-2', 0.5, 2), ('2-5', 2, 5), ('>=5', 5, 1e9))}
    def share(v): return round(100 * v[0] / max(1, v[1]), 2)
    def walk(o):
        return {k: walk(v) if isinstance(v, dict) else {'right': v[0], 'of': v[1], '%': share(v)} for k, v in o.items()}
    return walk(out)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--train', required=True); ap.add_argument('--eval', required=True); ap.add_argument('--out', required=True)
    ap.add_argument('--epochs', type=float, default=2); ap.add_argument('--limit', type=int, default=0); ap.add_argument('--seed', type=int, default=1)
    ap.add_argument('--D', type=int, default=1024); ap.add_argument('--M', type=int, default=256); ap.add_argument('--bs', type=int, default=256)
    ap.add_argument('--drop', default=''); ap.add_argument('--no-dist', action='store_true'); ap.add_argument('--max-depth', type=int, default=0)
    ap.add_argument('--cos', type=float, default=1.0); ap.add_argument('--lr', type=float, default=0.01); ap.add_argument('--no-logreg', action='store_true')
    ap.add_argument('--beacon-kind', action='store_true'); ap.add_argument('--beacon-filled', action='store_true'); ap.add_argument('--beacon-raw', action='store_true')
    ap.add_argument('--rollin', type=float, default=0, help='share of batches whose pair/beacon/kind-track keys are the model\'s own reading (no gradient), not the label')
    a = ap.parse_args(); os.makedirs(a.out, exist_ok=True)
    dev = torch.device('cuda'); torch.manual_seed(a.seed); np.random.seed(a.seed)
    t0 = time.time()
    TR = Data(a.train)
    vocab = {w: i for i, w in enumerate(TR.vocab)}
    EV0 = json.load(open(a.eval + '.vocab.json'))
    for w in EV0: vocab.setdefault(w, len(vocab))
    EV = Data(a.eval, vocab)
    words = list(vocab)
    W = torch.as_tensor(word_stars(words, a.D)).to(dev)
    low = torch.as_tensor(np.array([zlib.crc32(w.lower().encode()) & 0x7fffffff for w in words])).to(dev)
    print(f'data: train {TR.n} messages {len(TR.rows)} stars; eval {EV.n} messages {len(EV.rows)} stars; vocab {len(words)}; {time.time()-t0:.0f}s', flush=True)
    drop = [d for d in a.drop.split(',') if d]
    rb = RouteBook(a.D, W, M=a.M, drop=drop, dist=not a.no_dist, beacon_kind=a.beacon_kind, beacon_filled=a.beacon_filled, beacon_raw=a.beacon_raw).to(dev)
    lr = LogRegA().to(dev)
    o1 = torch.optim.Adam(rb.parameters(), lr=a.lr); o2 = torch.optim.Adam(lr.parameters(), lr=0.003)
    order = np.arange(TR.n)
    if a.limit: order = np.random.permutation(TR.n)[:a.limit]
    steps_total = int(math.ceil(len(order) / a.bs) * a.epochs)
    sched1 = torch.optim.lr_scheduler.OneCycleLR(o1, max_lr=a.lr, total_steps=steps_total, pct_start=max(0.05, 3 / steps_total))
    step = 0; t1 = time.time(); log = []
    while step < steps_total:
        np.random.shuffle(order)
        for s in range(0, len(order), a.bs):
            if step >= steps_total: break
            b = TR.batch(order[s:s + a.bs], dev)
            y = b['y']; m = y >= 0
            if a.max_depth: m = m & (b['wdepth'][b['wire']] <= a.max_depth)
            w = b['weight'] * m
            kin, kin2 = y, y
            if a.rollin and np.random.rand() < a.rollin:      # roll-in: the keys read so far are the model's own
                with torch.no_grad():
                    kin = torch.where(y >= 0, rb(b, y)[0].argmax(1), y)
                    kin2 = torch.where(y >= 0, lr(b, y, low, rb.dom).argmax(1), y)
            if a.cos > 0: logits, cos, ww = rb(b, kin, want_cos=True, target=y)
            else: (logits,) = rb(b, kin); cos = torch.ones(len(b['wt']), device=dev); ww = b['wweight']
            ce = (nn.functional.cross_entropy(logits, y.clamp_min(0), reduction='none') * w).sum() / w.sum()
            wm = ww * ((b['wdepth'] <= a.max_depth).float() if a.max_depth else 1)
            lcos = ((1 - cos) * wm).sum() / wm.sum()
            l1 = ce + a.cos * lcos
            o1.zero_grad(); l1.backward(); o1.step(); sched1.step()
            if not a.no_logreg:
                l2 = (nn.functional.cross_entropy(lr(b, kin2, low, rb.dom), y.clamp_min(0), reduction='none') * w).sum() / w.sum()
                o2.zero_grad(); l2.backward(); o2.step()
            step += 1
            if step % 100 == 0:
                acc = float(((logits.argmax(1) == y) & m).sum() / m.sum())
                line = f'step {step}/{steps_total} ce {ce.item():.4f} 1-cos {lcos.item():.4f} acc {acc:.4f}' + ('' if a.no_logreg else f' lr {l2.item():.4f}') + f' {time.time()-t1:.0f}s'
                print(line, flush=True); log.append(line)
    train_s = time.time() - t1
    torch.save({'rb': rb.state_dict(), 'lr': lr.state_dict(), 'args': vars(a), 'words': words}, a.out + '/model.pt')
    rb.eval(); lr.eval()
    res = {'args': vars(a), 'train messages': int(len(order)), 'train stars': int(len(TR.rows)), 'steps': step, 'train seconds': round(train_s),
           'eval messages': EV.n, 'eval stars': int((EV.rows[:, 4] >= 0).sum())}
    with torch.no_grad():
        b = EV.batch(np.arange(EV.n), dev); y = b['y']
        t2 = time.time()
        lg_tf, cos, _, alone = rb(b, y, want_cos=True, alone=True)
        res['routebook tf'] = scores(lg_tf.argmax(1), b, EV.n, lg_tf)
        res['routebook tf']['mean per-wire cos'] = round(float(cos.mean()), 4)
        res['routebook tf']['drawing alone'] = {d: scores(alone[:, i].argmax(1), b, EV.n)['all'] for i, d in enumerate(DRAW)}
        cl = (b['claimed'] > 0) & (y >= 0); okb = (alone[:, DRAW.index('backward')].argmax(1) == y) & cl
        res['routebook tf']['drawing alone']['backward, claimed stars only'] = {'right': int(okb.sum()), 'of': int(cl.sum()), '%': round(100 * float(okb.sum()) / max(1, int(cl.sum())), 2)}
        lg_fr, keys = read_free(lambda k: rb(b, k)[0], b)
        res['routebook free'] = scores(lg_fr.argmax(1), b, EV.n, lg_fr)
        res['routebook free']['ms per message (GPU, batch)'] = round((time.time() - t2) * 1000 / EV.n, 3)
        for d in DRAW:
            if d in drop: continue
            lgd, _ = read_free(lambda k: rb(b, k, drop=[d])[0], b)
            res['routebook free, ' + d + ' removed at reading'] = scores(lgd.argmax(1), b, EV.n)['all']
        if not a.no_logreg:
            res['logreg tf'] = scores(lr(b, y, low, rb.dom).argmax(1), b, EV.n)
            lg2, _ = read_free(lambda k: lr(b, k, low, rb.dom), b)
            res['logreg free'] = scores(lg2.argmax(1), b, EV.n)
    res['log'] = log[-5:]
    print(json.dumps(res, indent=1)); json.dump(res, open(a.out + '/result.json', 'w'), indent=1)


if __name__ == '__main__':
    main()
