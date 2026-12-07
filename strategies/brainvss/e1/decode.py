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
import argparse, collections, hashlib, json, math, os, sys, time
os.environ.setdefault('OMP_NUM_THREADS', '1')
import numpy as np
import torch
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE)
from model import E1, word_stars, gap_stars, dist_lookup, polar, NK, G_REOPEN, G_RCHOICE, G_POINT, G_PCHOICE
from prep import KEYS, DOM, TYP, XT, OPEN_LAB, FORMS, NST, ASIDE, TOP, gap_atom, holder_code, XNONE, REOPEN_LAB, POINT_KEYS, reopen_cands, point_cands
from context import live_members, can_close as ctx_can_close, closable as ctx_closable, close_gate, end_asks_open, open_legal, conjunct_ok, set_valid
sys.path.insert(0, '/home/salboaie/work/sopworlds/soplang-nlu/strategies/rvss/model')
from core import State

SINGLE_REF = {'subject', 'ellipsis', 'to'}
SINGLE_WORD = {'verb', 'head'}
KI = {k: i for i, k in enumerate(KEYS)}


class FastMem(torch.nn.Module):
    """B1's Mem / E1's GateMem for reading: the polar tables computed once"""
    def __init__(self, mem, gate, fast=False):
        super().__init__()
        with torch.no_grad():
            self.Qc = polar(mem.Q).conj().T.contiguous(); self.V = mem.V.detach().clone() if gate else polar(mem.V)
            if fast:      # --fast: the two products as real matmuls on the interleaved real/imaginary views (as model.re_mm, mix_mm),
                          # tables laid out for the CPU's matrix-vector path (a complex or transposed product is several times slower)
                self.Kr = torch.view_as_real(polar(mem.Q)).flatten(-2).T.contiguous()             # (2D, M)
                if not gate: self.Vr = torch.view_as_real(self.V).flatten(-2).contiguous()        # (M, 2D)
        self.beta = float(mem.beta); self.sq = math.sqrt(mem.D); self.gate = gate; self.fast = fast
    def forward(self, q):
        if self.fast:        # numpy's matrix products: two to three times faster here than torch's for a few rows (SPEED.md "Reading")
            x = torch.view_as_real(q.detach()).flatten(-2).contiguous().numpy()
            a = torch.softmax(self.beta * torch.from_numpy(x @ self.Kr.numpy()) / self.sq, -1)
            if self.gate: return a @ self.V
            v = torch.view_as_complex(torch.from_numpy(a.numpy() @ self.Vr.numpy()).unflatten(-1, (-1, 2)))
            return v / v.abs().clamp_min(1e-6)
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
    def __init__(self, model_dir, threads=1, fast=False):
        torch.set_num_threads(threads)
        ck = torch.load(os.path.join(model_dir, 'model.pt'), map_location='cpu', weights_only=False)
        a = ck['args']; self.D = D = a['D']
        st = ck['state']
        # a slim model file (strategies/brainvss/export-slim.py) leaves out the fixed tables W (word stars) and G (gap stars):
        # prepare() makes both per message from the words' text (model.word_stars, gap_stars), so the saved ones are never
        # read here. Their shapes are kept in ck['slim'] and they stand as zero views that take no memory.
        slim = ck.get('slim') or {}
        fixed = lambda k: torch.zeros(st[k].shape, dtype=torch.complex64) if k in st else torch.zeros(1, slim[k][1], dtype=torch.complex64).expand(*slim[k])
        self.m = E1(D, fixed('W'), fixed('G'), M=a['M'],
                    beacon_raw=not a.get('beacon_phase', False), holder=a.get('holder', False), stack=a.get('stack', False), coord=a.get('coord', False),
                    gm=a.get('gm', 0), pairlin=a.get('pairlin', False), rp=a.get('rp', False), starread=a.get('starread', 0),
                    starread_lin=a.get('starread_lin', False), look_lex=a.get('look_lex', False),
                    C=a.get('C', 64), C2=a.get('C2', 64), CK=a.get('CK', 64), lex_rows=a.get('lex_rows', 0), kind_rows=a.get('kind_rows', 0), no_stations=a.get('no_stations', False),
                    dist_dim=a.get('dist_dim', 64) if a.get('dist_stars') else 0, dist_scale=a.get('dist_scale', 2.0),
                    msg_star=a.get('msg_star', False), msg_decay=a.get('msg_star_decay', 0.8), msg_max=a.get('msg_star_max', 0),
                    kind_attn=a.get('kind_attn', 0), kind_attn_dk=a.get('kind_attn_dk', 16), kind_attn_passes=a.get('kind_attn_passes', 1),
                    ctx_roles=a.get('ctx_roles', 0))
        # --ctx-role: the word-role tagger saved in model.pt (strategies/brainvss/ctxrole/tagger.py), run on every message read
        self.ctagger = None
        if a.get('ctx_roles', 0):
            sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'ctxrole'))
            import tagger as CT
            self.ctagger = CT.from_ck(ck['ctx_role'], 'cpu'); self.CT = CT
        # the semantic-goal hint heads of syntacticSegmenter (strategies/syntactic-segmenter/hints.py), opt-in by
        # SOP_NLU_SEGMENTER_HINTS=<hints.pt>: read from the same encoder pass as the channel, so the reading is unchanged
        self.hints_model = None; self.hints = None
        hp = os.environ.get('SOP_NLU_SEGMENTER_HINTS')
        if hp and self.ctagger is not None and getattr(self.ctagger[0], 'heads', None):
            sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'syntactic-segmenter'))
            import hints as HN
            self.HN = HN; self.hints_model = HN.load_hints(hp, ck['ctx_role'])
        # --fast (SPEED.md "Reading": the same readings up to float rounding): FastMem's real products by numpy, the eight
        # votes in one route() call (model.batch_votes), the beam's hypotheses side by side with one run() per round
        # (drive_many) and the message's context cache (answer); off: the reading as before, bit for bit
        self.fast = fast; self.cache = {}
        self.last = None    # read(reuse=True): the message last prepared (eval-results/2026-12-06-speed)
        self.end_gather = False                          # decode.py --end-gather (dup_gather)
        self.dtab = ck.get('dist')                     # --dist-stars: the vectors table saved with the model
        self.widx = {w: i for i, w in enumerate(ck.get('words', []))}       # --lex: the model's vocabulary (word text -> index)
        self.mwire = bool(a.get('mwire', False))
        self.one = bool(a.get('one_softmax', False))  # train.py --one-softmax (variant b): close, place, opens as one decision       # prep.py --mwire: the message level has members (its top wires)
        if slim:
            r = self.m.load_state_dict(st, strict=False)
            if set(r.missing_keys) - set(slim) or r.unexpected_keys: raise RuntimeError('slim model: unexpected state keys %s %s' % (r.missing_keys, r.unexpected_keys))
        else: self.m.load_state_dict(st)
        self.m.eval(); self.joint = bool(a.get('joint', False)); self.jnorm = bool(a.get('joint_norm', False)); self.branch_atoms = False; self.relax_head = False; self.rekey_head = False
        set_valid(a.get('valid_rules', 0))               # job C (context.VALID): from the model's records, or decode.py --valid-rules
        self.parity2 = bool(a.get('parity2', False))     # records v6 (prep.py --parity2): the end-of-message close gate and coordination
        # forced reading (rootcause/parity_check.py --forced): the label's moves; at every decision the loop takes the label's
        # option when it is among the options it generates, and every hypothesis that leaves the label is dropped
        self.oracle = None; self.onorm = None
        self.cuts = collections.Counter()               # silent cuts of free reading (the 200-step guard), counted
        m = self.m
        m.A, m.B, m.Lm = FastMem(m.A, False, fast), FastMem(m.B, False, fast), FastMem(m.Lm, False, fast)
        m.G1, m.G2 = FastMem(m.G1, True, fast), FastMem(m.G2, True, fast)
        if m.stack: m.G3, m.G4, m.G5 = FastMem(m.G3, True, fast), FastMem(m.G4, True, fast), FastMem(m.G5, True, fast)
        if m.coord: m.G6 = FastMem(m.G6, True, fast)
        m.freeze()
        m.batch_votes = fast
        with torch.no_grad():
            self.KC = polar(m.KC); self.thT = m.thT.detach()
        self.ones = torch.ones(D, dtype=torch.complex64)

    # ---- per message
    def prepare(self, words, gaps, post):
        m = self.m; n = len(words)
        toks = list(words) + ['</s>']
        m.W = torch.as_tensor(word_stars(toks, self.D))
        if m.dist_dim: m.DV = torch.as_tensor(dist_lookup(toks, self.dtab))     # --dist-stars: the message's vectors by text
        if m.lex_rows:       # --lex: each token's row by its text (unknown or rare words: the unseen row)
            self.lexr = [int(m.lexrow[self.widx[w]]) if w in self.widx else m.lex_rows for w in toks]
        # --kind-lex: each token's row of the kind table by its text (unknown or rare words: the unseen row)
        krow = torch.as_tensor([int(m.kindrow[self.widx[w]]) if w in self.widx else m.kind_rows for w in toks]) if m.kind_rows else None
        # --ctx-role: the tagger's channel from the words and the gap atoms, as tagger.py annotate gives the records (float16)
        crole = None
        self.hints = None
        if m.ctx_roles and self.hints_model is not None:     # one encoder pass: the channel (as tagger.py channel) and the hints
            ch, self.hints = self.HN.channel_and_hints(*self.ctagger, self.hints_model, list(words), [gap_atom(gaps[q]) for q in range(n + 1)])
            crole = torch.as_tensor(ch.astype(np.float32))
        elif m.ctx_roles:
            crole = torch.as_tensor(self.CT.channel(*self.ctagger, [(list(words), [gap_atom(gaps[q]) for q in range(n + 1)])])[0].astype(np.float32))
        # evaluation only: a channel given from outside for this message (worker.py SOP_NLU_BRAINVSS_CHANNELS, e.g. one
        # computed from a gold circuit for a ceiling measurement), else the segmenter's
        if crole is not None and getattr(self, 'channel_override', None) is not None:
            ch = self.channel_override(list(words))
            if ch is not None and ch.shape == tuple(crole.shape):
                crole = torch.as_tensor(ch)
        self.crole = crole
        gv = {'': 0}; gb, ga = [], []
        for q in range(n + 1):
            gb.append(gv.setdefault(gap_atom(gaps[q]), len(gv))); ga.append(gv.setdefault(gap_atom(gaps[q + 1]) if q + 1 <= n else '', len(gv)))
        m.G = torch.as_tensor(gap_stars(list(gv), self.D))
        P = np.zeros((n + 1, NST), np.float32)
        if post is not None and len(post) == n:
            for q, lst in enumerate(post):
                for j, v in lst: P[q, j] = v
        P = P.astype(np.float16).astype(np.float32)     # as the training records store them (prep.py: float16); found by rootcause/parity_check.py
        L = torch.arange(n + 1)
        with torch.no_grad():
            kap, pi = m.kinds(torch.arange(n + 1), L, n - L, torch.as_tensor(P), torch.as_tensor(gb), torch.as_tensor(ga), krow=krow, crole=crole)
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
        # the keys a record may choose, as model.resolve gives them to the training records (REVIEW-PACK item 8: a gather
        # record had every key here); only the key records (PLACE, CHILD, CLAIM) read them
        if kind in ('CHILD', 'CLAIM', 'CONJ'):
            allowed = (m.dom[xt] & m.comp[min(st, 3)]).clone(); allowed[ASIDE] = kind in ('CHILD', 'CLAIM')
        else: allowed = (m.dom[xt] & m.wkey).clone(); allowed[ASIDE] = False
        cur = min(S.p, self.n)
        out = dict(ks=ks, pis=pis, piYs=piYs, st=st, xt=xt, ko=ko, kprev=kprev, Rprev=Rprev, dpos=dpos, dprev=dprev,
                   pathpre=self.thT[xt] + pre, empty=m.dom[xt] & ~filled, claimed=1.0 if kind == 'CLAIM' else 0.0,
                   picur=self.pi[cur], nheld=min(sum(len(E.held) for E in S.stack), 3), rank=rank, allowed=allowed)
        if m.look_lex:      # --look-lex: as model.resolve (the word's star, zero for a constellation; the next word's, or the current one)
            out.update(wl0=m.W[s[1]] if s[0] == 'w' else torch.zeros(D, dtype=torch.complex64), wl1=m.W[min(s[1] + 1, self.n) if s[0] == 'w' else cur])
        if m.lex_rows:
            out.update(lw0=self.lexr[s[1]] if s[0] == 'w' else m.lex_rows + 1, lw1=self.lexr[min(s[1] + 1, self.n) if s[0] == 'w' else cur])
        if m.ctx_roles:     # --ctx-role: as model.resolve (the incoming word's channel, zero for a constellation; the next word's, or the current one)
            out.update(cr0=self.crole[s[1]] if s[0] == 'w' else torch.zeros(m.ctx_roles), cr1=self.crole[min(s[1] + 1, self.n) if s[0] == 'w' else cur])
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
                out.update(lcks_X=ch[-1][3] if ch else self.ones, kcur=self.kap[cur], isgather=kind == 'GATHER', coordrec=kind in ('PLACE', 'GATHER', 'REOPEN', 'POINT', 'POINTC'))
        return out

    def view(self, H, g, p_s, mem=None):
        """the state of an open constellation g ('M', a node, or None) for the E1c gates"""
        m = self.m; S = H.S; D = self.D
        if g is None:
            # no wire: pathpre as model.resolve's view gives it (th_T of the message type, no members); unread, as no key is allowed there
            return dict(xt=XNONE, ko=self.ones, last=self.ones, Rprev=self.ones, dprev=0, dpos=0, pathpre=self.thT[4].clone(),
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
        if self.m.look_lex: c['wl0'] = st('wl0'); c['wl1'] = st('wl1')
        if self.m.lex_rows: c['lw0'] = tn('lw0'); c['lw1'] = tn('lw1')
        if self.m.ctx_roles: c['cr0'] = st('cr0'); c['cr1'] = st('cr1')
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

    # ---- forced reading
    @staticmethod
    def norm_moves(moves):
        """moves without the parts the reader writes later (the key of an open wire) or in another order (a run of claims,
        the gathered stars), so that a reading can be compared with the label move by move"""
        out = []
        for m in moves:
            op = m['op']
            if op == 'open': out.append(('open', m['t'], m['h']))
            elif op == 'coord': out.append(('coord', m['h'], tuple(sorted(m['gather']))))
            elif op == 'place': out.append(('place', m['key']))
            elif op == 'close': out.append(('close', tuple(sorted(tuple(a) for a in m['atoms']))))
            elif op == 'claim': out.append(('claim', m['item'], m['key']))
            elif op == 'reopen': out.append(('reopen', tuple(m['chain'])))
            elif op == 'point': out.append(('point', m['key'], m['target']))
            else: out.append((op,))
        i = 0
        while i < len(out):          # a run of claims as a set
            j = i
            while j < len(out) and out[j][0] == 'claim': j += 1
            if j > i + 1: out[i:j] = sorted(out[i:j])
            i = max(j, i + 1)
        return out

    def oracle_ok(self, H):
        k = len(H.moves)
        return k <= len(self.onorm) and self.norm_moves(H.moves) == self.onorm[:k]

    def oracle_next(self, H):
        k = len(H.moves)
        return self.oracle[k] if self.oracle is not None and k < len(self.oracle) else None

    # ---- the schema's declared constraints
    def can_close(self, S, h):          # context.py: the same rules as the training records (prep.py --parity2)
        return ctx_can_close(S, h)

    def closable(self, S):
        return ctx_closable(S)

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

    def wire_kind(self, H, h, mem=None):
        """the condensed kind of wire h from its members as they stand (B1's kind track): (piY, kind star, step)"""
        m = self.m; S = H.S
        if mem is None: mem = self.members(H, h)
        aY = self.sub_min(S, h)
        with torch.no_grad():
            terms = torch.stack([m.R[KI[x[2]]] * m.Zs(torch.tensor([x[0] - aY]))[0] * x[3] for x in mem]).sum(0, keepdim=True)
            piY = m.const_kind(terms)[0]
        return piY, m.T[TYP.index(S.node(h).t)] * (piY.to(torch.complex64) @ self.KC), piY @ m.thPC

    def do_close(self, H, branch):
        return self.drive1(self.g_close(H, branch))

    def do_open(self, H, t, force_claim, alt=None):
        return self.drive1(self.g_open(H, t, force_claim, alt))

    def do_point(self, G, nh):
        return self.drive1(self.g_point(G, nh))

    def do_reopen(self, H, branch_lim):
        return self.drive1(self.g_reopen(H, branch_lim))

    def step_word(self, H0, beam):
        return self.drive1(self.g_step_word(H0, beam))

    def drive1(self, gen):
        """run a reading generator (g_*): each model request it yields (a list of contexts) is answered by run()"""
        try:
            req = next(gen)
            while True: req = gen.send(self.answer(req))
        except StopIteration as e:
            return e.value

    def answer(self, cs):
        """run(cs); with --fast through the message's cache: a context equal (field by field, bit by bit: its SHA-256) to one
        already scored in this message takes that row's numbers, and only the new contexts go to run(), in one call"""
        if not self.fast or not cs: return self.run(cs)
        keys = [self.ctx_key(c) for c in cs]
        new = {}
        for k, c in zip(keys, cs):
            if k not in self.cache and k not in new: new[k] = c
        if new:
            lp, gates = self.run(list(new.values()))
            for j, k in enumerate(new): self.cache[k] = (lp[j], gates[j])
        return torch.stack([self.cache[k][0] for k in keys]), torch.stack([self.cache[k][1] for k in keys])

    @staticmethod
    def ctx_key(c):
        """a context's SHA-256: every field's name, dtype, shape and bytes (tensors) or repr (numbers)"""
        parts = []
        for k, v in c.items():
            if torch.is_tensor(v): parts.append((k + str(v.dtype) + str(tuple(v.shape))).encode()); parts.append(v.detach().contiguous().numpy().tobytes())
            else: parts.append((k + repr(v)).encode())
        return hashlib.sha256(b'|'.join(parts)).digest()

    def drive_many(self, gens):
        """run several reading generators side by side (None: nothing to run); each round, the requests of all the generators
        still running go to one run() and each gets its own rows back (every row of run() is computed alone: the same
        numbers up to float rounding). Returns each generator's result, in order"""
        res = [None] * len(gens); pend = {}
        def step(i, ans=None, err=None):
            try: pend[i] = gens[i].throw(err) if err is not None else (gens[i].send(ans) if ans is not None else next(gens[i]))
            except StopIteration as e: res[i] = e.value
        for i, g in enumerate(gens):
            if g is not None: step(i)
        while pend:
            cur = list(pend.items()); pend.clear()
            full = [(i, cs) for i, cs in cur if cs]
            for i, cs in cur:
                if not cs:            # an empty request fails in run() as it did alone
                    try: ans = self.answer(cs)
                    except Exception as e: step(i, err=e); continue
                    step(i, ans)
            if not full: continue
            lp, gates = self.answer([c for _, cs in full for c in cs]); k = 0
            for i, cs in full:
                step(i, (lp[k:k + len(cs)], gates[k:k + len(cs)])); k += len(cs)
        return res

    # the moves as generators: every model call is `yield <contexts>`, answered with run()'s (key log-probs, gates); drive1 runs
    # one alone (the same calls in the same order as before), read() with --fast runs a beam's hypotheses side by side and
    # answers their requests in one run() per round
    def g_close(self, H, branch):
        """close the top: its form, its kind star, its place below (key or aside). Returns successor hyps."""
        S = H.S; E = S.top(); h = E.h; nd = S.node(h); m = self.m
        mem = self.members(H, h)
        piY, ksY, stepY = self.wire_kind(H, h, mem)
        t = nd.t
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
        if self.oracle is not None and t in ('clause', 'relation'):    # forced: the label's close atoms, when the reader can write them
            nm = self.oracle_next(H)
            if nm is not None and nm['op'] == 'close':
                if t == 'clause':
                    f = dict((k, v) for k, v in nm['atoms']).get('form')
                    if f in FORMS and FORMS.index(f) in opts: atoms_opts = [([['form', f]], float(lf[FORMS.index(f)]))]
                else:
                    amb = any(k == 'attachment' for k, _ in nm['atoms'])
                    atoms_opts = [([['attachment', 'ambiguous']] if amb else [], float(lf[int(amb)]))]
        if h in H.reop:                  # --rp: a reopened wire closes again at the key it had (as rVSS's replay)
            out = []
            for atoms, alp in atoms_opts:
                G = H.clone(); mv2 = {'op': 'close', 'atoms': atoms}; G.S.apply(mv2); G.moves.append(mv2); G.logp += alp; out.append(G)
            return out
        below = S.stack[-2].h
        lp, _ = yield [self.ctx(H, below, ('c', h), 'CHILD')]
        lp = lp[0].clone()
        if below != 'M' and not self.parity2:          # --parity2: a second star at a single-valued key waits for its coordination (context.close_gate)
            for k in self.filled_refs(S, below) & SINGLE_REF: lp[KI[k]] = -1e9
        if below != 'M' and not conjunct_ok(S, below, h): lp[KI['conjunct']] = -1e9      # --valid-rules: conjuncts of one type
        opts = torch.argsort(lp, descending=True)[:2 if branch else 1].tolist()
        if self.oracle is not None:          # forced: the label's key (its open move's at), if the reader allows it
            oat = self.oracle[H.openidx[h]].get('at') if H.openidx.get(h, len(self.oracle)) < len(self.oracle) else None
            ki = ASIDE if oat == 'held' else KI.get(oat, -1)
            opts = [ki] if ki >= 0 and lp[ki] > -1e8 else []
            nm = self.oracle_next(H)
            want = tuple(sorted(tuple(a) for a in nm['atoms'])) if nm is not None and nm['op'] == 'close' else None
            atoms_opts = [x for x in atoms_opts if tuple(sorted(tuple(a) for a in x[0])) == want] or atoms_opts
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

    def g_open(self, H, t, force_claim, alt=None):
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
            _, gates = yield [self.ctx(G, h0, ('c', c), 'GATHER', rank=min(i, 7)) for i, c in enumerate(cands)]
            gl = gates[:, 6]
            pick = [c for c, v in zip(cands, gl.tolist()) if v > 0]
            if not pick: pick = [cands[int(gl.argmax())]]
            pick = self.one_type(S, pick, cands, gl)          # --valid-rules (context.VALID): the gathered stars are of one type
            if self.end_gather and S.p >= self.n: pick = self.dup_gather(S, h0, pick, cands)
            nm = self.oracle_next(G)
            if nm is not None:                # forced: the label's gathered stars, when they are candidates
                if nm['op'] != 'coord' or any(g not in cands for g in nm['gather']): return []
                pick = list(nm['gather'])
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
            lp, _ = yield [self.ctx(G, nh, ('c', hh), 'CLAIM') for hh, d in held]
            choice = {}
            used = set()
            order = sorted(range(len(held)), key=lambda i: -float(lp[i].max()))
            for i in order:
                l = lp[i].clone()
                if not conjunct_ok(S, nh, held[i][0]): l[KI['conjunct']] = -1e9      # --valid-rules: conjuncts of one type
                if not self.parity2:
                    for k in used & SINGLE_REF: l[KI[k]] = -1e9
                top2 = torch.argsort(l, descending=True)[:2].tolist()
                ki = top2[0]
                if self.oracle is not None:      # forced: the label's claim of this star (or aside), when the reader allows it
                    run_ = []
                    for mv in self.oracle[len(G.moves):]:          # the run of claims right after this open
                        if mv['op'] != 'claim': break
                        run_.append(mv)
                    ok_ = [mv for mv in run_ if mv['item'] == held[i][0]]
                    ki = KI[ok_[0]['key']] if ok_ and ok_[0]['key'] in KI else ASIDE
                    if l[ki] < -1e8: return []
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
        if self.m.rp: yield from self.g_point(G, nh)
        G.nopen += 1
        out = [G]
        if second:
            best = min(second, key=lambda x: x[0])
            if best[0] < self.branch_lim:
                try: out += (yield from self.g_open(H, t, force_claim, alt=best[1:]))
                except Exception: pass
        return out

    def dup_gather(self, S, h0, pick, cands):
        """--end-gather: after the last word, a wire whose single-valued key holds several stars cannot close until a
        coordination gathers them (context.close_gate); the coordination opened there gathers them: the stars of the
        first such key, with the gate's own picks of their type. Without it the gather gate may pick other stars, and
        after three coordinations nothing is legal (a dead end: 'no finished reading')"""
        for k in [S.nodes[c].key for c in S.node(h0).children]:
            dup = [c for c in S.node(h0).children if S.nodes[c].key == k]
            if k in SINGLE_REF and len(dup) > 1 and all(c in cands for c in dup) and len({S.nodes[c].t for c in dup}) == 1:
                t0 = S.nodes[dup[0]].t
                return [c for c in cands if c in dup or (c in pick and S.nodes[c].t == t0)]
        return pick

    def one_type(self, S, pick, cands, gl):
        """--valid-rules: a coordination gathers stars of one type, the type of its best-scored pick"""
        from context import VALID
        if not VALID[0] or len({S.nodes[c].t for c in pick}) < 2: return pick
        best = max(pick, key=lambda c: float(gl[cands.index(c)]))
        return [c for c in pick if S.nodes[c].t == S.nodes[best].t]

    def g_point(self, G, nh):
        """--rp: the point gate of the new wire nh after its claims (none, or a key of POINT_KEYS), then the wire it points
        to (greedy; the choice among candidates is a softmax over their choice scores)"""
        S = G.S; nd = S.node(nh)
        _, gates = yield [self.ctx(G, nh, ('w', min(S.p, self.n)), 'POINT')]
        ol = torch.cat([torch.zeros(1), gates[0, G_POINT:G_POINT + 4]])
        filled = self.filled_refs(S, nh) | {k for k, _ in nd.refs}
        cands = {}
        for j, k in enumerate(POINT_KEYS):
            ok = k in DOM.get(nd.t, []) and not (k in SINGLE_REF and k in filled)
            cands[k] = [c for c in point_cands(S, k) if k != 'conjunct' or conjunct_ok(S, nh, c)] if ok else []
            if not cands[k]: ol[1 + j] = -1e9
        lo = torch.log_softmax(ol, -1); i = int(lo.argmax())
        nm = self.oracle_next(G)
        if self.oracle is not None:          # forced: the label's point (or none), when the reader allows it
            i = 1 + POINT_KEYS.index(nm['key']) if nm is not None and nm['op'] == 'point' and nm['key'] in POINT_KEYS else 0
            if lo[i] < -1e8: i = int(lo.argmax())
        G.logp += float(lo[i])
        if i == 0: return
        k = POINT_KEYS[i - 1]; cs = cands[k]
        _, g2 = yield [self.ctx(G, c, ('w', min(S.p, self.n)), 'POINTC', rank=min(r, 7)) for r, c in enumerate(cs)]
        lc = torch.log_softmax(g2[:, G_PCHOICE], -1); b = int(lc.argmax())
        if self.oracle is not None and nm is not None and nm['op'] == 'point' and nm['target'] in cs: b = cs.index(nm['target'])
        G.logp += float(lc[b])
        mv = {'op': 'point', 'key': k, 'target': cs[b]}; S.apply(mv); G.moves.append(mv)

    def g_reopen(self, H, branch_lim):
        """--rp: reopen a closed wire hanging from the wire on top (the chain down to it goes back onto the stack); returns
        hyps (the best candidate, and the second when within the branching limit)"""
        S = H.S; cs = reopen_cands(S)
        _, g = yield [self.ctx(H, c, ('w', S.p), 'REOPEN', rank=min(r, 7)) for r, c in enumerate(cs)]
        lc = torch.log_softmax(g[:, G_RCHOICE], -1); out = []
        order = torch.argsort(lc, descending=True)[:2].tolist()
        nm = self.oracle_next(H)
        if self.oracle is not None:          # forced: the label's reopened wire, when it is a candidate
            if nm is None or nm['op'] != 'reopen' or nm['chain'][-1] not in cs: return []
            order = [cs.index(nm['chain'][-1])]
        for j, b in enumerate(order):
            if j > 0 and float(lc[b]) < float(lc.max()) - branch_lim: break
            G = H.clone(); chain = G.S.chain_to(cs[b])
            if chain is None: continue
            mv = {'op': 'reopen', 'chain': chain}; G.S.apply(mv); G.moves.append(mv); G.reop |= set(chain); G.logp += float(lc[b]); G.nopen += 1
            out.append(G)
        return out

    def g_step_word(self, H0, beam):
        branch_lim = self.branch_lim
        """every way the reader can go from H0 to the next placed word (or the end); returns hyps"""
        out = []; todo = [(H0, 'C')]; n = self.n; guard = 0
        while todo:
            guard += 1
            if guard > 200: self.cuts['the 200-step guard of a word'] += 1; break
            H, phase = todo.pop()
            if self.oracle is not None and not self.oracle_ok(H): continue      # forced: the hypothesis left the label
            S = H.S; at_end = S.p >= n; E = S.top(); h = E.h
            if phase == 'C':
                # context.close_gate: the same rule as the training records (inside the text: the gate when closable and
                # can_close; after the last word forced, or with --parity2 the gate when a coordination could still open)
                cg = close_gate(S, H.nopen, self.parity2)
                if cg == 'forced': r_ = yield from self.g_close(H, False); todo += [(G, 'C') for G in r_]; continue
                if at_end and cg is None:
                    # --end-open (ROOT-CAUSE.md, cause 2): the message level may still open a coordination over its closed
                    # wires (the open gate is asked there, as in the training records); else the message ends here
                    if not end_asks_open(S, H.nopen, getattr(self, 'end_open', False)): H.done = True; out.append(H); continue
                    todo.append((H, 'O')); continue
                if self.one and cg == 'gate':
                    todo.append((H, 'J')); continue          # --one-softmax: close competes with place and the opens
                if cg == 'gate':
                    lp, gates = yield [self.ctx(H, h, ('w', min(S.p, n)), 'PLACE')]
                    # stable log-sigmoids, as train.py (REVIEW-PACK item 12: log1p(exp(g)) overflows for a large g)
                    g = float(gates[0, 0]); lc, ls = float(torch.nn.functional.logsigmoid(torch.tensor(g))), float(torch.nn.functional.logsigmoid(torch.tensor(-g)))
                    J = self.joint
                    if lc > ls - branch_lim:
                        G = H.clone()
                        if J: G.raw += lc if self.jnorm else g
                        else: G.logp += lc
                        r_ = yield from self.g_close(G, True); todo += [(K, 'C') for K in r_]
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
                        lp, gates = yield [self.ctx(R_, h, ('w', S.p), 'PLACE')]
                        g = float(gates[0, 0]); lc, ls = float(torch.nn.functional.logsigmoid(torch.tensor(g))), float(torch.nn.functional.logsigmoid(torch.tensor(-g)))
                        if lc + rep[0] > ls - branch_lim:
                            G = R_.clone() if self.rekey_head else H.clone()
                            if not self.rekey_head: self.apply_repair(G, h, rep)
                            G.logp += lc + rep[0]
                            r_ = yield from self.g_close(G, True); todo += [(K, 'C') for K in r_]
                        G = H.clone(); G.logp += ls; todo.append((G, 'O')); continue
                todo.append((H, 'O')); continue
            # phase O: the open gate of the word (or of the end) in the constellation on top, then place
            s = ('w', min(S.p, n))
            lp, gates = yield [self.ctx(H, h, s, 'PLACE')]
            ol = gates[0, 1:6].clone()
            if self.m.rp: ol = torch.cat([ol, gates[0, G_REOPEN:G_REOPEN + 1].clone()])     # --rp: the sixth option, reopen
            # context.open_legal: the options the reader allows (the same function writes the training records' masks with
            # --parity2): at the message level no "none" before the end; after the last word with stars held aside no "none";
            # with nothing held only "end" or a coordination; a coordination needs candidates; reopen not after the last word,
            # not twice in a row; at most 3 opens before a word; when nothing is left, "none"
            legal = open_legal(S, H.nopen, self.m.rp, not (H.moves and H.moves[-1]['op'] == 'reopen') and bool(reopen_cands(S)), self.parity2)
            ol = ol.masked_fill(~torch.tensor(legal), -1e9)
            lo = torch.log_softmax(ol, -1)
            best = float(lo.max())
            if phase == 'J':             # --one-softmax (variant b): one softmax over close, place and the open types
                lf = torch.log_softmax(torch.cat([gates[0, :1], ol]), -1); lo = lf[1:]; best = float(lf.max())
                if float(lf[0]) >= best - branch_lim:
                    G = H.clone(); G.logp += float(lf[0]); r_ = yield from self.g_close(G, True); todo += [(K, 'C') for K in r_]
            onext = None
            if self.oracle is not None:          # forced: only the label's option of the open gate
                nm = self.oracle_next(H)
                if nm is not None: onext = {'place': 0, 'coord': 4, 'reopen': REOPEN_LAB}.get(nm['op'], OPEN_LAB.index(nm['t']) if nm['op'] == 'open' else -1)
                if nm is None and at_end: onext = 0
            for i in torch.argsort(lo, descending=True).tolist():
                if onext is not None and i != onext: continue
                if lo[i] < -1e8 or (onext is None and lo[i] < best - branch_lim): break
                if i == 0:
                    if at_end:          # the message ends (never with stars still held aside: State.done())
                        if h == 'M' and not E.held: G = H.clone(); G.logp += float(lo[0]); G.done = True; out.append(G)
                        continue
                    # place the word
                    l = lp[0].clone()
                    for k in SINGLE_WORD:
                        if not self.place_ok(S, h, k): l[KI[k]] = -1e9
                    kb = torch.argsort(l, descending=True)[:2].tolist()
                    nm = self.oracle_next(H)
                    if self.oracle is not None:      # forced: the label's key, when the reader allows it
                        kb = [KI[nm['key']]] if nm is not None and nm['op'] == 'place' and nm['key'] in KI and l[KI[nm['key']]] > -1e8 else []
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
                    r_ = yield from self.g_reopen(G, branch_lim); todo += [(K, 'O') for K in r_]
                else:
                    G = H.clone()
                    if self.joint and not at_end: G.raw += float(lo[i]) if self.jnorm else float(ol[i])
                    else: G.logp += float(lo[i])
                    r_ = yield from self.g_open(G, OPEN_LAB[i], at_end); todo += [(K, 'C') for K in r_]
            if len(todo) > 4 * beam:
                todo.sort(key=lambda x: x[0].logp + x[0].raw); todo = todo[-4 * beam:]
        if self.oracle is not None: out = [G for G in out if self.oracle_ok(G)]
        if self.joint and out and H0.S.p < self.n:          # the word's local softmax over the alternatives reached (E1c step 2, --joint)
            mx = max(G.raw for G in out); lse = mx + math.log(sum(math.exp(G.raw - mx) for G in out))
            for G in out: G.logp += G.raw - lse; G.raw = 0.0
        return out

    def read(self, words, gaps, post, beam=4, reuse=False):
        """reuse=True: when the message is the one read last, keep its tables (prepare) and its context cache, so a second
        reading of it (the worker's greedy after the beam) scores only the contexts the first did not; only which call
        scored a context changes (float rounding, eval-results/2026-12-06-speed)"""
        msg = (words, gaps, post)
        if not (reuse and self.fast and self.last == msg):
            self.prepare(words, gaps, post); self.cache = {}; self.last = msg
        H = Hyp(); H.S = State(words, gaps); H.moves = []; H.openidx = {}; H.kind = {}; H.logp = 0.0; H.nopen = 0; H.done = False; H.raw = 0.0; H.klp = {}; H.reop = set()
        beamset = [H]
        for _ in range(self.n + 1):
            nxt = []
            if self.fast:          # --fast: the hypotheses' steps side by side, their model requests answered in one run() per round
                res = self.drive_many([None if B.done else self.g_step_word(B, beam) for B in beamset])
                for B, r in zip(beamset, res): nxt += [B] if B.done else r
            else:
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
    ap.add_argument('--fast', action='store_true', help='SPEED.md "Reading": real products by numpy, the votes in one call, the beam\'s hypotheses side by '
                    'side (one model call per round), a per-message cache of scored contexts (the same readings up to float rounding)')
    ap.add_argument('--end-gather', action='store_true', help='after the last word, a coordination opened on a wire whose single-valued key holds several stars '
                    'gathers those stars (Reader.dup_gather; without it such a reading can reach a dead end)')
    ap.add_argument('--branch', type=float, default=3.0, help='a decision branches when its second option is within this many nats of the best')
    ap.add_argument('--nbest', type=int, default=1, help='also write up to this many distinct finished readings with their scores')
    ap.add_argument('--branch-atoms', action='store_true', help='E7b: close atoms (clause form, relation ambiguity) branch like the keys')
    ap.add_argument('--relax-head', action='store_true', help='rootcause-opus: a nominal with no head may close when the close gate wants it, its most head-like word becoming the head at the cost of that key change')
    ap.add_argument('--rekey-head', action='store_true', help='E1S S2 (with --relax-head): the close gate of a nominal with no head is asked on the state where its most '
                    'head-like word is already re-keyed as the head, so the gate decides on the wire, not on "head still empty"')
    ap.add_argument('--end-open', action='store_true', help='ROOT-CAUSE.md cause 2: after the last word the open gate is asked at the message level even when '
                    'nothing is held aside, so a coordination can open over the closed top wires (the training records hold this decision)')
    ap.add_argument('--valid-rules', type=int, default=0, help='job C (context.VALID): the reader cannot build the states behind invalid circuits (repeated single-valued keys, '
                    'an ellipsis of a clause without a verb, mixed conjuncts); 0: as the model\'s records')
    ap.add_argument('--parity2', action='store_true', help='REVIEW-PACK items 6-7 (records v6, prep.py --parity2): after the last word the close gate is asked '
                    'where a coordination could still open (else forced), and after a stay only a coordination; implies --end-open (also on when the model was trained with --parity2)')
    a = ap.parse_args()
    post = {}
    for f in a.stations.split(','):
        for l in open(f):
            o = json.loads(l); post[o['key']] = o['post']
    R = Reader(a.model, a.threads, fast=a.fast); R.branch_lim = a.branch; R.branch_atoms = a.branch_atoms; R.relax_head = a.relax_head; R.rekey_head = a.rekey_head; R.end_open = a.end_open
    if a.parity2: R.parity2 = True
    R.end_gather = a.end_gather
    if a.valid_rules: set_valid(a.valid_rules)
    if R.parity2: R.end_open = True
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
