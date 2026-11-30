"""brainVSS E1: the reader reads alone (free running), with a small beam; output: the oracle's moves, written as a
circuit by oracle2.mjs replay (write.mjs).

The walk, at every word s (and once after the last word):
  1. close gate of the open constellation X on top (innermost first): close, or stay. A closing constellation gets its
     close atoms (form()) and its place in the one below: the route book's cleanup over that one's domain and R_aside
     (held aside: no beacon wants it yet). Its condensed kind star is built from its members (B1's kind track).
  2. open gate of s in the constellation on top: nothing, or a constellation of one of four types (coordination:
     gathers the closed stars the gather gate picks). A new constellation is offered every star held aside below it
     (claim: the backward drawing, key or aside). Then back to 1 (a constellation that claimed may close at once).
  3. s is placed in the constellation on top at the route book's key.
After the last word every constellation closes (closing is forced; the message level may still open a constellation
for stars held aside, or a coordination). The key of a constellation in its holder is chosen when it closes (the
book's placement of a condensed star), and written back into its open move for replay.

Declared constraints of the syntax schema (core.REFT, can_close, can_place; not learned): reference keys take only the
wire types the schema allows, single-valued keys (subject, to, ellipsis; verb and head unless adjacent) hold one value,
a nominal closes with a head, a relation with a to, a coordination with two conjuncts of one type, a clause without a
verb is a fragment and one with a verb is not. Reopens and points only for a model trained with --rp (rVSS's reopen and
point moves: ROOT-CAUSE.md cause 2b); otherwise never.

  python decode.py <model dir> <inputs.jsonl> <stations.jsonl,...> <out.jsonl> [--beam 4] [--limit N] [--shard i/k]
inputs: lines {text, id?, words, gaps} (rvss io.mjs format); out: lines {id, text, moves, logp, ms, error}
"""
import argparse, json, math, os, sys, time
os.environ.setdefault('OMP_NUM_THREADS', '1')
import numpy as np
import torch
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE)
from model import E1, word_stars, gap_stars, polar, NK, G_REOPEN, G_RCHOICE, G_POINT, G_PCHOICE
from prep import KEYS, DOM, TYP, XT, OPEN_LAB, FORMS, NST, ASIDE, TOP, gap_atom, holder_code, XNONE, REOPEN_LAB, POINT_KEYS, reopen_cands, point_cands
from context import live_members
sys.path.insert(0, '/home/salboaie/work/sopworlds/soplang-nlu/strategies/rvss/model')
from core import State

SINGLE_REF = {'subject', 'ellipsis', 'to'}
SINGLE_WORD = {'verb', 'head'}
KI = {k: i for i, k in enumerate(KEYS)}


class FastMem(torch.nn.Module):
    """B1's Mem / E1's GateMem for reading: the polar tables computed once"""
    def __init__(self, mem, gate):
        super().__init__()
        with torch.no_grad():
            self.Qc = polar(mem.Q).conj().T.contiguous(); self.V = mem.V.detach().clone() if gate else polar(mem.V)
        self.beta = float(mem.beta); self.sq = math.sqrt(mem.D); self.gate = gate
    def forward(self, q):
        a = torch.softmax(self.beta * (q @ self.Qc).real / self.sq, -1)
        if self.gate: return a @ self.V
        v = a.to(torch.complex64) @ self.V
        return v / v.abs().clamp_min(1e-6)


class Hyp:
    __slots__ = ('S', 'moves', 'openidx', 'kind', 'logp', 'nopen', 'done', 'raw', 'klp', 'reop')
    def clone(self):
        h = Hyp(); h.S = self.S.clone(); h.moves = list(self.moves); h.openidx = dict(self.openidx); h.kind = dict(self.kind)
        h.logp, h.nopen, h.done, h.raw = self.logp, self.nopen, self.done, self.raw
        h.klp = dict(self.klp); h.reop = set(self.reop)
        return h


class Reader:
    def __init__(self, model_dir, threads=1):
        torch.set_num_threads(threads)
        ck = torch.load(os.path.join(model_dir, 'model.pt'), map_location='cpu', weights_only=False)
        a = ck['args']; self.D = D = a['D']
        st = ck['state']
        self.m = E1(D, torch.zeros(st['W'].shape, dtype=torch.complex64), torch.zeros(st['G'].shape, dtype=torch.complex64), M=a['M'],
                    beacon_raw=not a.get('beacon_phase', False), holder=a.get('holder', False), stack=a.get('stack', False), coord=a.get('coord', False),
                    gm=a.get('gm', 0), pairlin=a.get('pairlin', False), rp=a.get('rp', False), starread=a.get('starread', 0))
        self.mwire = bool(a.get('mwire', False))
        self.one = bool(a.get('one_softmax', False))  # train.py --one-softmax (variant b): close, place, opens as one decision       # prep.py --mwire: the message level has members (its top wires)
        self.m.load_state_dict(st); self.m.eval(); self.joint = bool(a.get('joint', False)); self.jnorm = bool(a.get('joint_norm', False)); self.branch_atoms = False; self.relax_head = False; self.rekey_head = False
        m = self.m
        m.A, m.B, m.Lm = FastMem(m.A, False), FastMem(m.B, False), FastMem(m.Lm, False)
        m.G1, m.G2 = FastMem(m.G1, True), FastMem(m.G2, True)
        if m.stack: m.G3, m.G4, m.G5 = FastMem(m.G3, True), FastMem(m.G4, True), FastMem(m.G5, True)
        if m.coord: m.G6 = FastMem(m.G6, True)
        m.freeze()
        with torch.no_grad():
            self.KC = polar(m.KC); self.thT = m.thT.detach()
        self.ones = torch.ones(D, dtype=torch.complex64)

    # ---- per message
    def prepare(self, words, gaps, post):
        m = self.m; n = len(words)
        toks = list(words) + ['</s>']
        m.W = torch.as_tensor(word_stars(toks, self.D))
        gv = {'': 0}; gb, ga = [], []
        for q in range(n + 1):
            gb.append(gv.setdefault(gap_atom(gaps[q]), len(gv))); ga.append(gv.setdefault(gap_atom(gaps[q + 1]) if q + 1 <= n else '', len(gv)))
        m.G = torch.as_tensor(gap_stars(list(gv), self.D))
        P = np.zeros((n + 1, NST), np.float32)
        if post is not None and len(post) == n:
            for q, lst in enumerate(post):
                for j, v in lst: P[q, j] = v
        L = torch.arange(n + 1)
        with torch.no_grad():
            kap, pi = m.kinds(torch.arange(n + 1), L, n - L, torch.as_tensor(P), torch.as_tensor(gb), torch.as_tensor(ga))
            self.kap, self.pi = kap, pi
            self.ksw = m.T[4] * kap; self.stepw = pi @ m.thP
        self.n = n

    # ---- contexts
    def sub_min(self, S, h):
        nd = S.node(h); a = min([p for p, _ in nd.words] + [10 ** 9])
        for c in nd.children: a = min(a, self.sub_min(S, c))
        return a

    def origin(self, S, h):
        if h == 'M': return 0
        a = self.sub_min(S, h)
        return a if a < 10 ** 9 else S.p

    def members(self, H, h):
        out = []          # the same members, in the same order, as the training records of prep.py --live (context.py)
        for pos, isc, k, x in live_members(H.S, h):
            if isc: kc = H.kind[x]; out.append((pos, 1, k, kc[1], kc[2]))
            else: out.append((pos, 0, k, self.ksw[x], self.stepw[x]))
        return out

    def ctx(self, H, h, s, kind, rank=0):
        """one record's context: h the constellation tested ('M' or a node), s ('w', position) or ('c', node)"""
        m = self.m; S = H.S; D = self.D
        xt = XT.index(S.node(h).t)
        if s[0] == 'w':
            ks = self.ksw[s[1]]; pis = self.pi[s[1]]; piYs = torch.zeros(m.KC.shape[0]); st = 4; p_s = s[1]
        else:
            piY, ks, _ = H.kind[s[1]]; pis = torch.zeros(self.pi.shape[1]); piYs = piY; st = TYP.index(S.nodes[s[1]].t); p_s = self.sub_min(S, s[1])
        mem = self.members(H, h) if (h != 'M' or self.mwire) else []
        if mem:
            last = mem[-1]; kprev, Rprev, dprev = last[3], m.R[KI[last[2]]], p_s - last[0]
            pre = torch.stack([x[4] for x in mem]).sum(0)
            filled = torch.zeros(NK, dtype=torch.bool)
            for x in mem: filled[KI[x[2]]] = True
        else:
            kprev, Rprev, dprev, pre, filled = self.ones, self.ones, 0, torch.zeros(D), torch.zeros(NK, dtype=torch.bool)
        ko = self.kap[S.opener(S.node(h))] if h != 'M' else self.ones
        dpos = p_s - (self.origin(S, h) if kind != 'CLAIM' else S.p)
        if kind == 'PLACE': allowed = m.dom[xt] & m.wkey
        else:
            allowed = (m.dom[xt] & m.comp[min(st, 3)]).clone(); allowed[ASIDE] = kind in ('CHILD', 'CLAIM')
            if kind == 'GATHER': allowed = m.dom[xt] | True
        cur = min(S.p, self.n)
        out = dict(ks=ks, pis=pis, piYs=piYs, st=st, xt=xt, ko=ko, kprev=kprev, Rprev=Rprev, dpos=dpos, dprev=dprev,
                   pathpre=self.thT[xt] + pre, empty=m.dom[xt] & ~filled, claimed=1.0 if kind == 'CLAIM' else 0.0,
                   picur=self.pi[cur], nheld=min(sum(len(E.held) for E in S.stack), 3), rank=rank, allowed=allowed)
        if m.stack:
            vx = self.view(H, h, p_s, mem); out['child_X'] = vx['child']
            if m.starread: out['star_X'] = vx['star']
            ix = next((i for i, E in enumerate(S.stack) if E.h == h), None)
            for d_, sfx in ((1, '_H'), (2, '_A')):
                g = S.stack[ix - d_].h if ix is not None and ix - d_ >= 0 else None
                v = self.view(H, g, p_s)
                out.update({'xt' + sfx: v['xt'], 'ko' + sfx: v['ko'], 'empty' + sfx: v['empty'], 'child' + sfx: v['child']})
                if m.starread and sfx == '_H': out['star_H'] = v['star']
                if sfx == '_H': out.update(kprev_H=v['last'], Rprev_H=v['Rprev'], dprev_H=v['dprev'], dpos_H=v['dpos'], pathpre_H=v['pathpre'])
                else: out['last_A'] = v['last']
            out.update(kn1=self.kap[min(cur + 1, self.n)], kn2=self.kap[min(cur + 2, self.n)], gate=kind in ('PLACE', 'REOPEN', 'POINT', 'POINTC'))
            if m.coord:
                ch = [x for x in mem if x[1] == 1]
                out.update(lcks_X=ch[-1][3] if ch else self.ones, kcur=self.kap[cur], isgather=kind == 'GATHER', coordrec=kind in ('PLACE', 'GATHER'))
        return out

    def view(self, H, g, p_s, mem=None):
        """the state of an open constellation g ('M', a node, or None) for the E1c gates"""
        m = self.m; S = H.S; D = self.D
        if g is None:
            return dict(xt=XNONE, ko=self.ones, last=self.ones, Rprev=self.ones, dprev=0, dpos=0, pathpre=torch.zeros(D),
                        empty=torch.zeros(NK, dtype=torch.bool), child=self.ones, star=torch.zeros(D, dtype=torch.complex64))
        xt = XT.index(S.node(g).t)
        if mem is None: mem = self.members(H, g) if (g != 'M' or self.mwire) else []
        filled = torch.zeros(NK, dtype=torch.bool)
        for x in mem: filled[KI[x[2]]] = True
        ch = [x for x in mem if x[1] == 1]
        star = torch.zeros(D, dtype=torch.complex64)
        if m.starread and mem:        # E1S S1: the wire's kind-track star seen from p_s (model.star_of; the same terms as the records)
            dom = DOM[S.node(g).t]; tm = [m.R[KI[x[2]]] * m.Zs(torch.tensor([x[0]]))[0].conj() * x[3] for x in mem if x[2] in dom]
            if tm: star = m.star_of(torch.stack(tm).sum(0, keepdim=True), len(mem), p_s)[0]
        return dict(star=star, xt=xt, ko=self.kap[S.opener(S.node(g))] if g != 'M' else self.ones,
                    last=mem[-1][3] if mem else self.ones, Rprev=m.R[KI[mem[-1][2]]] if mem else self.ones,
                    dprev=p_s - mem[-1][0] if mem else 0, dpos=p_s - self.origin(S, g),
                    pathpre=self.thT[min(xt, 4)] + (torch.stack([x[4] for x in mem]).sum(0) if mem else torch.zeros(D)),
                    empty=m.dom6[xt] & ~filled, child=ch[-1][3] * m.R[KI[ch[-1][2]]] if ch else self.ones)

    def run(self, cs):
        """score a list of contexts in one call -> key log-probs (N, NK), gates (N, 7)"""
        st = lambda k: torch.stack([c[k] for c in cs])
        tn = lambda k, dt=torch.long: torch.tensor([c[k] for c in cs], dtype=dt)
        c = dict(ks=st('ks'), pis=st('pis'), piYs=st('piYs'), st=tn('st'), xt=tn('xt'), ko=st('ko'), kprev=st('kprev'), Rprev=st('Rprev'),
                 dpos=tn('dpos'), dprev=tn('dprev'), pathpre=st('pathpre'), empty=st('empty'), claimed=tn('claimed', torch.float32),
                 picur=st('picur'), nheld=tn('nheld'), rank=tn('rank'), allowed=st('allowed'))
        if self.m.stack:
            if self.m.starread: c['star_X'] = st('star_X'); c['star_H'] = st('star_H')
            for k in ('child_X', 'ko_H', 'kprev_H', 'Rprev_H', 'pathpre_H', 'empty_H', 'child_H', 'ko_A', 'last_A', 'empty_A', 'child_A', 'kn1', 'kn2'): c[k] = st(k)
            for k in ('xt_H', 'dprev_H', 'dpos_H', 'xt_A'): c[k] = tn(k)
            c['gate'] = tn('gate', torch.bool)
            if self.m.coord:
                c['lcks_X'] = st('lcks_X'); c['kcur'] = st('kcur'); c['isgather'] = tn('isgather', torch.bool); c['coordrec'] = tn('coordrec', torch.bool)
        with torch.no_grad():
            logits, addr, gates, _, _ = self.m.core(c)
        return torch.log_softmax(logits, -1), gates

    # ---- the schema's declared constraints
    def can_close(self, S, h):
        nd = S.node(h)
        if nd.t == 'nominal': return any(k == 'head' for _, k in nd.words)
        if nd.t == 'relation': return any(S.nodes[c].key == 'to' for c in nd.children)
        if nd.t == 'coordination':
            cj = [S.nodes[c].t for c in nd.children if S.nodes[c].key == 'conjunct']
            return len(cj) >= 2 and len(set(cj)) == 1
        return bool(nd.words or nd.children)

    def closable(self, S):
        E = S.top()
        return E.h != 'M' and not E.held and bool(S.node(E.h).words or S.node(E.h).children)

    def filled_refs(self, S, h):
        return {S.nodes[c].key for c in S.node(h).children}

    def place_ok(self, S, h, k):
        nd = S.node(h)
        if k not in SINGLE_WORD: return True
        have = [q for q, kk in nd.words if kk == k]
        return not have or (have[-1] == S.p - 1 and nd.words[-1][0] == S.p - 1)

    # ---- the moves, applied to a hypothesis
    def head_repair(self, H, h):
        """(cost in nats, position, move index) of making a word of nominal h its head, or None"""
        best = None
        for p, k in H.S.node(h).words:
            if p not in H.klp: continue
            mi, l = H.klp[p]; c = float(l[KI['head']] - l[KI[k]])
            if l[KI['head']] > -1e8 and (best is None or c > best[0]): best = (c, p, mi)
        return best

    def apply_repair(self, G, h, rep):
        _, p, mi = rep; nd = G.S.node(h)
        nd.words = [(q, 'head' if q == p else k) for q, k in nd.words]
        mv = dict(G.moves[mi]); mv['key'] = 'head'; G.moves[mi] = mv

    def do_close(self, H, branch):
        """close the top: its form, its kind star, its place below (key or aside). Returns successor hyps."""
        S = H.S; E = S.top(); h = E.h; nd = S.node(h); m = self.m
        mem = self.members(H, h); aY = self.sub_min(S, h)
        with torch.no_grad():
            terms = torch.stack([m.R[KI[x[2]]] * m.Zs(torch.tensor([x[0] - aY]))[0] * x[3] for x in mem]).sum(0, keepdim=True)
            piY = m.const_kind(terms)[0]
        t = nd.t
        ksY = m.T[TYP.index(t)] * (piY.to(torch.complex64) @ self.KC); stepY = piY @ m.thPC
        # form
        atoms_opts = [([], 0.0)]
        if t in ('clause', 'relation'):
            emp = m.dom[XT.index(t)].clone()
            for x in mem: emp[KI[x[2]]] = False
            op = S.opener(nd); cur = min(S.p, self.n)
            with torch.no_grad():
                lf = torch.log_softmax(m.form(piY[None], self.pi[cur][None], self.pi[op][None], m.dom[XT.index(t)][None] & emp[None],
                                               torch.tensor([XT.index(t)]), torch.tensor([holder_code(S, S.stack[-2].h)]))[0], -1)
            if t == 'clause':
                verb = any(k == 'verb' for _, k in nd.words)
                opts = [i for i in range(2, 7) if (FORMS[i] == 'fragment') != verb]
                best = max(opts, key=lambda i: lf[i])
                atoms_opts = [([['form', FORMS[best]]], float(lf[best]))]
                if self.branch_atoms:      # E7b: the second clause form too (also in the closes after the last word), within the branching limit
                    sec = sorted(opts, key=lambda i: -float(lf[i]))[1:2]
                    atoms_opts += [([['form', FORMS[i]]], float(lf[i])) for i in sec if float(lf[i]) > float(lf[best]) - self.branch_lim]
            else:
                best = int(lf[:2].argmax())
                atoms_opts = [([['attachment', 'ambiguous']] if best == 1 else [], float(lf[best]))]
                if self.branch_atoms and float(lf[1 - best]) > float(lf[best]) - self.branch_lim:   # E7b: both ambiguity marks
                    atoms_opts.append(([['attachment', 'ambiguous']] if best == 0 else [], float(lf[1 - best])))
        H.kind[h] = (piY, ksY, stepY)
        if h in H.reop:                  # --rp: a reopened wire closes again at the key it had (as rVSS's replay)
            out = []
            for atoms, alp in atoms_opts:
                G = H.clone(); mv2 = {'op': 'close', 'atoms': atoms}; G.S.apply(mv2); G.moves.append(mv2); G.logp += alp; out.append(G)
            return out
        below = S.stack[-2].h
        lp, _ = self.run([self.ctx(H, below, ('c', h), 'CHILD')])
        lp = lp[0].clone()
        if below != 'M':
            for k in self.filled_refs(S, below) & SINGLE_REF: lp[KI[k]] = -1e9
        opts = torch.argsort(lp, descending=True)[:2 if branch else 1].tolist()
        out = []
        for j, ki in enumerate(opts):
            if lp[ki] < -1e8 or (j > 0 and lp[ki] < lp[opts[0]] - self.branch_lim): continue
            for atoms, alp in atoms_opts:
                G = H.clone()
                at = 'held' if ki == ASIDE else KEYS[ki]
                G.S.top().at = at
                oi = G.openidx[h]; mv = dict(G.moves[oi]); mv['at'] = at; G.moves[oi] = mv
                mv2 = {'op': 'close', 'atoms': atoms}
                G.S.apply(mv2); G.moves.append(mv2)
                G.logp += float(lp[ki]) + alp
                out.append(G)
        if not out:                      # no allowed place: hold it aside
            G = H.clone(); G.S.top().at = 'held'; oi = G.openidx[h]; mv = dict(G.moves[oi]); mv['at'] = 'held'; G.moves[oi] = mv
            mv2 = {'op': 'close', 'atoms': atoms_opts[0][0]}; G.S.apply(mv2); G.moves.append(mv2); out.append(G)
        return out

    def do_open(self, H, t, force_claim, alt=None):
        """open a constellation of type t (or a coordination) on top; claims; returns a list of hyps: one (greedy inside),
        or with branch_atoms (E7b) also the hyp where the most uncertain gather or claim decision takes its second
        option, when that is within the branching limit"""
        G = H.clone(); S = G.S; h0 = S.top().h
        nh = (max([hh for hh in S.nodes] + [-1]) + 1)
        second = []          # (cost in nats, kind, index, option)
        if t == 'coordination':
            X = S.node(h0); E = S.top()
            cands = [c for c in X.children if S.nodes[c].status == 'closed' and not (X.t == 'coordination' and S.nodes[c].key == 'conjunct')] + list(E.held)
            cands.sort(key=lambda c: -self.sub_min(S, c))
            _, gates = self.run([self.ctx(G, h0, ('c', c), 'GATHER', rank=min(i, 7)) for i, c in enumerate(cands)])
            gl = gates[:, 6]
            pick = [c for c, v in zip(cands, gl.tolist()) if v > 0]
            if not pick: pick = [cands[int(gl.argmax())]]
            if alt is not None and alt[0] == 'gather':
                c = cands[alt[1]]; pick = [x for x in pick if x != c] if c in pick else pick + [c]
                if not pick: return []
            elif alt is None and self.branch_atoms and len(cands) > 1:
                i = int(gl.abs().argmin()); second.append((float(gl[i].abs()), 'gather', i))
            G.logp += float(torch.nn.functional.logsigmoid(torch.where(torch.tensor([c in pick for c in cands]), gl, -gl)).sum())
            mv = {'op': 'coord', 'h': nh, 'at': 'top', 'gather': sorted(pick, key=lambda c: self.sub_min(S, c))}
        else:
            mv = {'op': 'open', 't': t, 'at': 'top', 'h': nh}
        S.apply(mv); G.openidx[nh] = len(G.moves); G.moves.append(mv)
        held = [(hh, d) for hh, d, _ in S.held_items() if d > 0]
        if held:
            lp, _ = self.run([self.ctx(G, nh, ('c', hh), 'CLAIM') for hh, d in held])
            choice = {}
            used = set()
            order = sorted(range(len(held)), key=lambda i: -float(lp[i].max()))
            for i in order:
                l = lp[i].clone()
                for k in used & SINGLE_REF: l[KI[k]] = -1e9
                top2 = torch.argsort(l, descending=True)[:2].tolist()
                ki = top2[0]
                if alt is not None and alt[0] == 'claim' and alt[1] == i: ki = alt[2]
                elif alt is None and self.branch_atoms and len(top2) > 1 and float(l[top2[1]]) > -1e8:
                    second.append((float(l[top2[0]] - l[top2[1]]), 'claim', i, top2[1]))
                choice[i] = ki; G.logp += float(l[ki])
                if ki != ASIDE: used.add(KEYS[ki])
            if force_claim and all(choice[i] == ASIDE for i in choice):
                i = max(range(len(held)), key=lambda i: self.sub_min(S, held[i][0]))
                l = lp[i].clone(); l[ASIDE] = -1e9; ki = int(l.argmax())
                if l[ki] > -1e8: choice[i] = ki
            for i in sorted(choice, key=lambda i: self.sub_min(S, held[i][0])):
                if choice[i] != ASIDE:
                    cm = {'op': 'claim', 'item': held[i][0], 'key': KEYS[choice[i]]}; S.apply(cm); G.moves.append(cm)
        if self.m.rp: self.do_point(G, nh)
        G.nopen += 1
        out = [G]
        if second:
            best = min(second, key=lambda x: x[0])
            if best[0] < self.branch_lim:
                try: out += self.do_open(H, t, force_claim, alt=best[1:])
                except Exception: pass
        return out

    def do_point(self, G, nh):
        """--rp: the point gate of the new wire nh after its claims (none, or a key of POINT_KEYS), then the wire it points
        to (greedy; the choice among candidates is a softmax over their choice scores)"""
        S = G.S; nd = S.node(nh)
        _, gates = self.run([self.ctx(G, nh, ('w', min(S.p, self.n)), 'POINT')])
        ol = torch.cat([torch.zeros(1), gates[0, G_POINT:G_POINT + 4]])
        filled = self.filled_refs(S, nh) | {k for k, _ in nd.refs}
        cands = {}
        for j, k in enumerate(POINT_KEYS):
            ok = k in DOM.get(nd.t, []) and not (k in SINGLE_REF and k in filled)
            cands[k] = point_cands(S, k) if ok else []
            if not cands[k]: ol[1 + j] = -1e9
        lo = torch.log_softmax(ol, -1); i = int(lo.argmax()); G.logp += float(lo[i])
        if i == 0: return
        k = POINT_KEYS[i - 1]; cs = cands[k]
        _, g2 = self.run([self.ctx(G, c, ('w', min(S.p, self.n)), 'POINTC', rank=min(r, 7)) for r, c in enumerate(cs)])
        lc = torch.log_softmax(g2[:, G_PCHOICE], -1); b = int(lc.argmax()); G.logp += float(lc[b])
        mv = {'op': 'point', 'key': k, 'target': cs[b]}; S.apply(mv); G.moves.append(mv)

    def do_reopen(self, H, branch_lim):
        """--rp: reopen a closed wire hanging from the wire on top (the chain down to it goes back onto the stack); returns
        hyps (the best candidate, and the second when within the branching limit)"""
        S = H.S; cs = reopen_cands(S)
        _, g = self.run([self.ctx(H, c, ('w', S.p), 'REOPEN', rank=min(r, 7)) for r, c in enumerate(cs)])
        lc = torch.log_softmax(g[:, G_RCHOICE], -1); out = []
        for j, b in enumerate(torch.argsort(lc, descending=True)[:2].tolist()):
            if j > 0 and float(lc[b]) < float(lc.max()) - branch_lim: break
            G = H.clone(); chain = G.S.chain_to(cs[b])
            if chain is None: continue
            mv = {'op': 'reopen', 'chain': chain}; G.S.apply(mv); G.moves.append(mv); G.reop |= set(chain); G.logp += float(lc[b]); G.nopen += 1
            out.append(G)
        return out

    def step_word(self, H0, beam):
        branch_lim = self.branch_lim
        """every way the reader can go from H0 to the next placed word (or the end); returns hyps"""
        out = []; todo = [(H0, 'C')]; n = self.n; guard = 0
        while todo:
            guard += 1
            if guard > 200: break
            H, phase = todo.pop()
            S = H.S; at_end = S.p >= n; E = S.top(); h = E.h
            if phase == 'C':
                if at_end:
                    if self.closable(S): todo += [(G, 'C') for G in self.do_close(H, branch=False)]; continue
                    # --end-open (ROOT-CAUSE.md, cause 2): the message level may still open a coordination over its closed
                    # wires (the open gate is asked there, as in the training records); else the message ends here
                    if h == 'M' and not E.held and not (getattr(self, 'end_open', False) and H.nopen < 3 and S.node(h).children): H.done = True; out.append(H); continue
                    todo.append((H, 'O')); continue
                if self.one and self.closable(S) and self.can_close(S, h):
                    todo.append((H, 'J')); continue          # --one-softmax: close competes with place and the opens
                if self.closable(S) and self.can_close(S, h):
                    lp, gates = self.run([self.ctx(H, h, ('w', S.p), 'PLACE')])
                    g = float(gates[0, 0]); lc, ls = -math.log1p(math.exp(-g)), -math.log1p(math.exp(g))
                    J = self.joint
                    if lc > ls - branch_lim:
                        G = H.clone()
                        if J: G.raw += lc if self.jnorm else g
                        else: G.logp += lc
                        todo += [(K, 'C') for K in self.do_close(G, branch=True)]
                    if ls > lc - branch_lim:
                        G = H.clone()
                        if not J: G.logp += ls
                        elif self.jnorm: G.raw += ls
                        todo.append((G, 'O'))
                    continue
                if self.relax_head and self.closable(S) and S.node(h).t == 'nominal' and not self.can_close(S, h) and not at_end:
                    # --relax-head (rootcause-opus): a nominal with no head may still close when the gate says so; its
                    # word with the best head log-probability (relative to its own key) becomes the head, at that cost
                    rep = self.head_repair(H, h)
                    if rep is not None:
                        R_ = H
                        if self.rekey_head:   # E1S S2: the close gate asked on the state with the head re-keyed (its beacon no longer says "head empty")
                            R_ = H.clone(); self.apply_repair(R_, h, rep)
                        lp, gates = self.run([self.ctx(R_, h, ('w', S.p), 'PLACE')])
                        g = float(gates[0, 0]); lc, ls = -math.log1p(math.exp(-g)), -math.log1p(math.exp(g))
                        if lc + rep[0] > ls - branch_lim:
                            G = R_.clone() if self.rekey_head else H.clone()
                            if not self.rekey_head: self.apply_repair(G, h, rep)
                            G.logp += lc + rep[0]
                            todo += [(K, 'C') for K in self.do_close(G, branch=True)]
                        G = H.clone(); G.logp += ls; todo.append((G, 'O')); continue
                todo.append((H, 'O')); continue
            # phase O: the open gate of the word (or of the end) in the constellation on top, then place
            s = ('w', min(S.p, n))
            lp, gates = self.run([self.ctx(H, h, s, 'PLACE')])
            ol = gates[0, 1:6].clone()
            if h == 'M' and not at_end: ol[0] = -1e9
            if at_end and E.held: ol[0] = -1e9
            if at_end and h != 'M' and not E.held: ol[1:] = -1e9
            if at_end and h == 'M' and not E.held: ol[1:4] = -1e9          # --end-open: nothing held, so only "end" or a coordination
            X = S.node(h)
            cands = [c for c in X.children if S.nodes[c].status == 'closed' and not (X.t == 'coordination' and S.nodes[c].key == 'conjunct')] + list(E.held)
            if not cands: ol[4] = -1e9
            if self.m.rp:            # --rp: the sixth option, reopen (not after the last word, not twice in a row)
                ro = gates[0, G_REOPEN:G_REOPEN + 1].clone()
                if at_end or (H.moves and H.moves[-1]['op'] == 'reopen') or not reopen_cands(S): ro[0] = -1e9
                ol = torch.cat([ol, ro])
            if H.nopen >= 3: ol[1:] = -1e9
            if ol.max() < -1e8: ol[0] = 0.0
            lo = torch.log_softmax(ol, -1)
            best = float(lo.max())
            if phase == 'J':             # --one-softmax (variant b): one softmax over close, place and the open types
                lf = torch.log_softmax(torch.cat([gates[0, :1], ol]), -1); lo = lf[1:]; best = float(lf.max())
                if float(lf[0]) >= best - branch_lim:
                    G = H.clone(); G.logp += float(lf[0]); todo += [(K, 'C') for K in self.do_close(G, branch=True)]
            for i in torch.argsort(lo, descending=True).tolist():
                if lo[i] < -1e8 or lo[i] < best - branch_lim: break
                if i == 0:
                    if at_end:
                        if h == 'M': G = H.clone(); G.logp += float(lo[0]); G.done = True; out.append(G)
                        continue
                    # place the word
                    l = lp[0].clone()
                    for k in SINGLE_WORD:
                        if not self.place_ok(S, h, k): l[KI[k]] = -1e9
                    kb = torch.argsort(l, descending=True)[:2].tolist()
                    for j, ki in enumerate(kb):
                        if l[ki] < -1e8 or (j > 0 and l[ki] < l[kb[0]] - branch_lim): continue
                        G = H.clone()
                        if self.joint: G.raw += (float(lo[0]) if self.jnorm else float(ol[0])) + float(l[ki])
                        else: G.logp += float(lo[0]) + float(l[ki])
                        G.klp[S.p] = (len(G.moves), l)       # the word's key log-probabilities (for --relax-head)
                        mv = {'op': 'place', 'key': KEYS[ki]}; G.S.apply(mv); G.moves.append(mv); G.nopen = 0
                        out.append(G)
                elif i == REOPEN_LAB:
                    G = H.clone(); G.logp += float(lo[i])
                    todo += [(K, 'O') for K in self.do_reopen(G, branch_lim)]
                else:
                    G = H.clone()
                    if self.joint and not at_end: G.raw += float(lo[i]) if self.jnorm else float(ol[i])
                    else: G.logp += float(lo[i])
                    todo += [(K, 'C') for K in self.do_open(G, OPEN_LAB[i], force_claim=at_end)]
            if len(todo) > 4 * beam:
                todo.sort(key=lambda x: x[0].logp + x[0].raw); todo = todo[-4 * beam:]
        if self.joint and out and H0.S.p < self.n:          # the word's local softmax over the alternatives reached (E1c step 2, --joint)
            mx = max(G.raw for G in out); lse = mx + math.log(sum(math.exp(G.raw - mx) for G in out))
            for G in out: G.logp += G.raw - lse; G.raw = 0.0
        return out

    def read(self, words, gaps, post, beam=4):
        self.prepare(words, gaps, post)
        H = Hyp(); H.S = State(words, gaps); H.moves = []; H.openidx = {}; H.kind = {}; H.logp = 0.0; H.nopen = 0; H.done = False; H.raw = 0.0; H.klp = {}; H.reop = set()
        beamset = [H]
        for _ in range(self.n + 1):
            nxt = []
            for B in beamset:
                if B.done: nxt.append(B); continue
                nxt += self.step_word(B, beam)
            if not nxt: break
            nxt.sort(key=lambda x: -x.logp); beamset = nxt[:beam]
            if all(B.done for B in beamset): break
        fin = [B for B in beamset if B.done and B.S.done()]
        if not fin: raise RuntimeError('no finished reading')
        return fin

    @staticmethod
    def signature(S):
        """the circuit a reading writes, independent of node numbering: per wire its type, words, key, atoms, holder's words"""
        span = {}
        def sub(h):
            if h not in span:
                nd = S.nodes[h]; s = {p for p, _ in nd.words}
                for c in nd.children: s |= sub(c)
                span[h] = frozenset(s)
            return span[h]
        return frozenset((nd.t, tuple(sorted(nd.words)), nd.key, tuple(tuple(a) for a in nd.atoms), sub(h),
                          sub(nd.parent) if nd.parent not in (None, 'M') else None) for h, nd in S.nodes.items())


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('model'); ap.add_argument('inputs'); ap.add_argument('stations'); ap.add_argument('out')
    ap.add_argument('--beam', type=int, default=4); ap.add_argument('--limit', type=int, default=0); ap.add_argument('--shard', default='0/1')
    ap.add_argument('--threads', type=int, default=1)
    ap.add_argument('--branch', type=float, default=3.0, help='a decision branches when its second option is within this many nats of the best')
    ap.add_argument('--nbest', type=int, default=1, help='also write up to this many distinct finished readings with their scores')
    ap.add_argument('--branch-atoms', action='store_true', help='E7b: close atoms (clause form, relation ambiguity) branch like the keys')
    ap.add_argument('--relax-head', action='store_true', help='rootcause-opus: a nominal with no head may close when the close gate wants it, its most head-like word becoming the head at the cost of that key change')
    ap.add_argument('--rekey-head', action='store_true', help='E1S S2 (with --relax-head): the close gate of a nominal with no head is asked on the state where its most '
                    'head-like word is already re-keyed as the head, so the gate decides on the wire, not on "head still empty"')
    ap.add_argument('--end-open', action='store_true', help='ROOT-CAUSE.md cause 2: after the last word the open gate is asked at the message level even when '
                    'nothing is held aside, so a coordination can open over the closed top wires (the training records hold this decision)')
    a = ap.parse_args()
    post = {}
    for f in a.stations.split(','):
        for l in open(f):
            o = json.loads(l); post[o['key']] = o['post']
    R = Reader(a.model, a.threads); R.branch_lim = a.branch; R.branch_atoms = a.branch_atoms; R.relax_head = a.relax_head; R.rekey_head = a.rekey_head; R.end_open = a.end_open
    si, sk = map(int, a.shard.split('/'))
    rows = [json.loads(l) for l in open(a.inputs)]
    if a.limit: rows = rows[:a.limit]
    rows = rows[si::sk]
    with open(a.out, 'w') as f:
        for k, o in enumerate(rows):
            t = time.time(); res = {'id': o.get('id'), 'text': o['text']}
            try:
                fin = R.read(o['words'], o['gaps'], post.get('\u0001'.join(o['words'])), a.beam)
                H = fin[0]
                res.update(moves=H.moves, logp=round(H.logp, 3), error=None)
                if a.nbest > 1:
                    seen, nb = set(), []
                    for F in fin:
                        sg = R.signature(F.S)
                        if sg in seen: continue
                        seen.add(sg); nb.append({'moves': F.moves, 'logp': round(F.logp, 3)})
                        if len(nb) >= a.nbest: break
                    res['nbest'] = nb
            except Exception as e:
                res.update(moves=None, error=type(e).__name__ + ': ' + str(e)[:200])
            res['ms'] = round((time.time() - t) * 1000, 1)
            f.write(json.dumps(res) + '\n')
            if k % 200 == 0: print(k, len(rows), res['ms'], res['error'], flush=True)


if __name__ == '__main__':
    main()
