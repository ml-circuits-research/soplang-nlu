"""brainVSS E1: the book's reader made recursive. The model (every learned part) and the training batch.

One function, core(), scores every decision of the reader from the context of one record (prep.py): the incoming star
s (a word, or a closed constellation), the constellation X it is tested against (its type, its opener, its members so
far, its distance from s), and the stars held aside. It gives
  - the key of s in X: B1's route book (b1/train.py), five drawings with distances, the vote, the cleanup against the
    named key stars of X's domain; a closed constellation may also be cleaned up to R_aside (held aside: no beacon of
    X wants it yet), and an offered held star is claimed through the backward drawing (DESIGN 2, "held aside");
  - the close gate of X before s, the open gate of s (nothing, or a constellation of one of four types), the gather
    gate of a coordination: one learned number per word kind (the book's gate per category, a linear map of the
    word's kind posterior), plus two key-value memories over the pair codes (opener, incoming) and (previous member,
    incoming), with the distance bound in (DESIGN 2: "a gate on the pair (opener, incoming star)"), plus the beacon state
    of X (which keys of its domain are still empty), the number of stars held aside and the type of X;
and form() gives the close atoms of a clause (form) or a relation (ambiguity) from X's condensed kind star, the next
word's kind and the beacon state. Kinds are B1's (a19b's): the window of word stars and station-HMM posteriors, 64 kind
stars, a second level; added here: the punctuation before and after each word as stars in the window (evidence,
never a rule), and a pseudo-word </s> after the last word, whose kind carries the final punctuation.
"""
import math, os, sys
import numpy as np
import torch, torch.nn as nn
import importlib.util
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.dirname(HERE))
from stars import seeded, phase
_spec = importlib.util.spec_from_file_location('b1train', os.path.join(os.path.dirname(HERE), 'b1', 'train.py'))
b1train = importlib.util.module_from_spec(_spec); _spec.loader.exec_module(b1train)
Mem, polar, word_stars = b1train.Mem, b1train.polar, b1train.word_stars     # B1's key-value memory, polar, word stars (imported)


_DIST_INDEX = {}


def dist_lookup(words, table):
    """--dist-stars: the distributional vector of each word (strategies/brainvss/dist: learned from raw text only), by its
    own form, else its lower-cased form, else zeros (no vector). table = {'words': [...], 'vec': (n, dim) float16}"""
    key = id(table)
    if key not in _DIST_INDEX: _DIST_INDEX[key] = {w: i for i, w in enumerate(table['words'])}
    ix = _DIST_INDEX[key]; vec = np.asarray(table['vec'], dtype=np.float32)
    out = np.zeros((len(words), vec.shape[1]), np.float32)
    for i, w in enumerate(words):
        j = ix.get(w, ix.get(w.lower()))
        if j is not None: out[i] = vec[j]
    return out
sys.path.insert(0, HERE)
from prep import KEYS, DOM, TYP, XT, TFORMS, OPEN_LAB, FORMS, KINDS, K, NST, TOP, ASIDE
from prep import C_MSG, C_KIND, C_X, C_NB, C_STOK, C_SWIRE, C_PS, C_DPOS, C_CUR, C_LAB, C_NHELD, C_ROW, C_XT, C_OPEN, C_RANK
try:
    from prep import C_H, C_HNB, C_HDPOS, C_HXT, C_HOPEN, C_A, C_ANB, C_AXT, C_AOPEN, XNONE
except ImportError: pass
try: from prep import C_CX          # prep.py --live: the wire whose rows are X's members as they stand (a record column)
except ImportError: C_CX = 24

NK = len(KEYS)
DRAW = ['opener', 'pair', 'path', 'backward', 'beacon']
# the schema's constraints on which wire types a reference key takes (core.REFT; declared, not learned)
REFT = {'subject': {'nominal', 'coordination'}, 'complement': {'nominal', 'coordination'}, 'to': {'clause', 'nominal', 'coordination'},
        'conjunct': {'clause', 'nominal', 'relation'}, 'ellipsis': {'clause'}, 'rel': {'relation', 'coordination'},
        'top': {'clause', 'nominal', 'relation', 'coordination'}}
NG = 7          # gate outputs: close, open x 5, gather
# --rp (rVSS's reopen and point): 7 more gate outputs after these: the open gate's reopen option, the reopen choice
# (one candidate), the point gate's four keys (prep.POINT_KEYS; "none" is a fixed 0), the point choice (one candidate)
G_REOPEN, G_RCHOICE, G_POINT, G_PCHOICE = 7, 8, 9, 13
NG_RP = 14


KA_EXACT, KA_NB = 8, 15   # --kind-attn: relative positions up to 8 words exact, then 2 buckets per doubling, 15 buckets each side
# train.py --amp-bf16 (SPEED.md): the real matmuls of re_mm and mix_mm (the --fast-real products, the large ones) take their
# inputs in this dtype and give float32 back; everything else, the losses included, stays float32. None: float32 (default)
LOWP = None


def re_mm(x, Y):
    """Re(x @ Y.conj().T) for complex x (n, D) and Y (M, D), as one real matmul on the interleaved views (SPEED.md: half the
    arithmetic of the complex product, of which the imaginary part was thrown away)"""
    if LOWP is not None: return (torch.view_as_real(x).flatten(-2).to(LOWP) @ torch.view_as_real(Y).flatten(-2).T.to(LOWP)).float()
    return torch.view_as_real(x).flatten(-2) @ torch.view_as_real(Y).flatten(-2).T


def mix_mm(a, Y):
    """a.to(complex) @ Y for real a (n, M) and complex Y (M, D), as one real matmul (SPEED.md)"""
    if LOWP is not None: return torch.view_as_complex((a.to(LOWP) @ torch.view_as_real(Y).flatten(-2).to(LOWP)).float().unflatten(-1, (-1, 2)))
    return torch.view_as_complex((a @ torch.view_as_real(Y).flatten(-2)).unflatten(-1, (-1, 2)))


def gap_stars(gvocab, D):
    out = np.zeros((len(gvocab), D), np.complex64)
    for i, g in enumerate(gvocab):
        if g: out[i] = seeded('e1:gap:' + g, D)
    return out


class GateMem(nn.Module):
    """a key-value memory over pair codes whose values are gate numbers (attention over M learned key stars)"""
    def __init__(self, D, M, nout):
        super().__init__(); self.Q = nn.Parameter(torch.rand(M, D) * 6.283); self.V = nn.Parameter(torch.zeros(M, nout))
        self.beta = nn.Parameter(torch.tensor(20.0)); self.D = D; self.fast = False
    def forward(self, q):
        if self.fast: a = torch.softmax(self.beta * re_mm(q, polar(self.Q)) / math.sqrt(self.D), -1)        # --fast-real
        else: a = torch.softmax(self.beta * (q @ polar(self.Q).conj().T).real / math.sqrt(self.D), -1)
        return a @ self.V


class E1(nn.Module):
    def __init__(self, D, W, G, C=64, C2=64, CK=64, M=256, beacon_raw=True, dist=True, holder=False, stack=False, coord=False, gm=0, pairlin=False, rp=False, starread=0,
                 fast_real=False, fast_votes=False, starread_lin=False, look_lex=False, lex_rows=0, kind_rows=0, no_stations=False, dist_dim=0, dist_scale=2.0,
                 msg_star=False, msg_decay=0.8, msg_max=0, kind_attn=0, kind_attn_dk=16, kind_attn_passes=1, ctx_roles=0):
        super().__init__()
        # SPEED.md, exact speed-ups (the same numbers up to float rounding; off by default): fast_real computes every Re(x @ Y^H)
        # and real-weighted mix of complex stars as real matmuls; fast_votes computes stack_gates' eight route-book votes
        # in one pass, sharing the terms that do not depend on the type tried
        self.fast_real, self.fast_votes = fast_real, fast_votes
        # decode.py --fast sets batch_votes: stack_gates' eight route() calls as one call on the eight copies stacked (every
        # operation of route() is per record), the same features up to float rounding; off: the loop as written
        self.batch_votes = False
        self.rp = rp; NG = NG_RP if rp else globals()['NG']; self.ng = NG
        self.D, self.beacon_raw, self.dist = D, beacon_raw, dist
        self.register_buffer('W', W); self.register_buffer('G', G)
        rng = np.random.default_rng(20261127); phi_s = rng.normal(0, 0.5, D).astype(np.float32); qperm = rng.permutation(D)
        self.register_buffer('phi_s', torch.as_tensor(phi_s))
        self.register_buffer('phi', torch.as_tensor(np.angle(seeded('sop-stars-v1:position', D)).astype(np.float32)))
        self.register_buffer('qperm', torch.as_tensor(qperm))
        self.register_buffer('cperm', torch.as_tensor(np.random.default_rng(7).permutation(D)))
        perm = torch.as_tensor(qperm); rp = [torch.arange(D)]
        for _ in range(3): rp.append(perm[rp[-1]])
        inv = torch.argsort(perm); ip = [torch.arange(D)]
        for _ in range(3): ip.append(inv[ip[-1]])
        self.register_buffer('rho', torch.stack([ip[3], ip[2], ip[1], rp[0], rp[1], rp[2], rp[3]]))
        self.register_buffer('R', torch.stack([torch.as_tensor(seeded('sop-stars-v1:key:' + k, D)) for k in KEYS]))
        self.register_buffer('T', torch.stack([torch.as_tensor(seeded('sop-stars-v1:type:' + t, D)) for t in TYP]))       # star types
        self.register_buffer('TX', torch.stack([torch.as_tensor(seeded('sop-stars-v1:type:' + t, D)) for t in XT]))       # X types (with M)
        self.register_buffer('TF', torch.stack([torch.as_tensor(seeded('sop-stars-v1:type:' + t, D)) for t in TFORMS]))
        self.register_buffer('AMB', torch.as_tensor(seeded('sop-stars-v1:key:att', D) * seeded('sop-stars-v1:value:ambiguous', D)))
        self.register_buffer('Hs', torch.stack([torch.as_tensor(seeded('rvss-station:%d' % j, D)) for j in range(NST)]))
        dom = torch.zeros(5, NK, dtype=torch.bool)
        for t, ks in DOM.items():
            for k in ks: dom[XT.index(t), KEYS.index(k)] = True
        self.register_buffer('dom', dom)
        comp = torch.zeros(4, NK, dtype=torch.bool)          # comp[t, k]: a wire of type t may sit at key k
        for k, ts in REFT.items():
            for t in ts: comp[TYP.index(t), KEYS.index(k)] = True
        self.register_buffer('comp', comp)
        wkey = torch.zeros(NK, dtype=torch.bool)
        for k in ('head', 'dependent', 'marker', 'negation', 'conjunction', 'verb', 'auxiliary', 'modifier', 'discourse'): wkey[KEYS.index(k)] = True
        self.register_buffer('wkey', wkey)
        fmask = torch.zeros(5, len(FORMS), dtype=torch.bool); fmask[XT.index('relation'), :2] = True; fmask[XT.index('clause'), 2:] = True
        fmask[0, 0] = fmask[2, 0] = fmask[4, 0] = True
        self.register_buffer('fmask', fmask)
        # kinds (B1 / a19b), with the punctuation before and after each word added to the window
        self.lam = nn.Parameter(torch.tensor([0.35, 0.6, 1.0, 2.0, 1.0, 0.6, 0.35]))
        self.lamh = nn.Parameter(torch.tensor([0.35, 0.6, 1.0, 2.0, 1.0, 0.6, 0.35]))
        self.lamg = nn.Parameter(torch.tensor([0.7, 0.7]))
        self.K = nn.Parameter(torch.rand(C, D) * 6.283); self.beta_k = nn.Parameter(torch.tensor(30.0))
        self.lam2 = nn.Parameter(torch.tensor([0.5, 0.7, 1.0, 1.0, 1.0, 0.7, 0.5]))
        self.K2 = nn.Parameter(torch.rand(C2, D) * 6.283); self.beta_k2 = nn.Parameter(torch.tensor(30.0)); self.g2 = nn.Parameter(torch.tensor(0.5))
        self.KC = nn.Parameter(torch.rand(CK, D) * 6.283); self.beta_c = nn.Parameter(torch.tensor(30.0))
        # the route book (B1)
        self.A, self.B, self.Lm = Mem(D, M), Mem(D, M), Mem(D, M)
        self.thP = nn.Parameter(torch.randn(C, D) * 0.1); self.thPC = nn.Parameter(torch.randn(CK, D) * 0.1)
        self.thT = nn.Parameter(torch.randn(5, D) * 0.1)
        self.b = nn.Parameter(torch.zeros(5, NK))
        self.QB = nn.Parameter(torch.rand(64, D) * 6.283); self.VB = nn.Parameter(torch.zeros(64, NK)); self.beta_b = nn.Parameter(torch.tensor(8.0))
        self.g = nn.Linear(C + CK + 5 + 5, 5)
        self.beta = nn.Parameter(torch.tensor(10.0))
        # the gates
        # gm: slots of the pair memories G1, G2 (0: M, as first built). pairlin: the two pair codes also read by a linear map
        # (zero at the start), beside the slot lookup (rootcause-opus: close errors sit where G1/G2's attention is diffuse)
        self.G1, self.G2 = GateMem(D, gm or M, NG), GateMem(D, gm or M, NG)
        self.pairlin = pairlin
        if pairlin:
            self.pl = nn.Linear(4 * D, NG); nn.init.zeros_(self.pl.weight); nn.init.zeros_(self.pl.bias)
        self.gl = nn.Linear(C + CK + C + 5 + 5 + NK + 4 + 8 + 2, NG)
        # the close atoms
        self.fl = nn.Linear(CK + C + C + NK + 5 + (30 if holder else 0), len(FORMS)); self.holder = holder
        # E1c (--stack): the gates also see the holder and the next ancestor (bound role stars, depth stars), the route
        # book's votes for the incoming word (as itself, or as the opener of a nominal / relation / clause) in the top and
        # in the holder, and the next two words' kinds
        self.stack = stack
        if stack:
            self.register_buffer('ROLE', torch.stack([torch.as_tensor(seeded('e1c:role:' + r, D)) for r in ('type', 'opener', 'last', 'child', 'beacon')]))
            self.register_buffer('DEPTH', torch.stack([torch.as_tensor(seeded('e1c:depth:%d' % j, D)) for j in range(3)]))
            self.register_buffer('TX6', torch.cat([self.TX, torch.zeros(1, D, dtype=torch.complex64)]))
            dom6 = torch.cat([dom, torch.zeros(1, NK, dtype=torch.bool)]); self.register_buffer('dom6', dom6)
            self.G3, self.G4, self.G5 = GateMem(D, M, NG), GateMem(D, M, NG), GateMem(D, M, NG)
            self.gs = nn.Linear(8 * 7, NG); nn.init.zeros_(self.gs.weight); nn.init.zeros_(self.gs.bias)
        # E1c rank 3 (--coord): a drawing that compares candidate conjuncts: the latest closed child of the top (or, for a
        # gather decision, the candidate itself) bound with the incoming (or coordinating) word and the next word
        self.coord = coord
        if coord: self.G6 = GateMem(D, M, NG)
        # E1S S1 (--starread P): the gates also read wire stars, bundles read linearly (rVSS's way of reading a view): the
        # open wire's kind-track star so far (sum over its members of R_key (x) Zs(p_s - p_member) (x) kind, / sqrt(n)),
        # bound with its type, alone and bound with the incoming word's kind; the holder's star the same way, bound with the
        # incoming kind; the last closed wire's condensed star (bound with its key) bound with the incoming kind. Each part
        # is scored against P learned prototype stars per gate output (log-sum-exp, rVSS DESIGN 8.5); the part weights start
        # at 0, so the init reads as before. A star is a sum: similar wires share terms, so the evidence generalises.
        # --starread-lin (E1S, the repair): each part read by a complex linear map that starts at zero, score_o = sum_j
        # Re(V_j . conj(W_o,j)) / sqrt(D), in place of the prototypes: step 0 reads as the init, and the gradient of W is the
        # bundle V_j itself (never zero), so the module learns from the first step
        self.starread_lin = starread_lin
        self.starread = starread or (1 if starread_lin else 0)
        if starread_lin:
            self.SW = nn.Parameter(torch.zeros(NG, 4, D, 2))         # W as real and imaginary parts
        elif starread:
            self.SPr = nn.Parameter(torch.rand(NG, 4, starread, D) * 6.283)
            self.su = nn.Parameter(torch.zeros(4)); self.sbeta = nn.Parameter(torch.full((4,), 8.0))
        # --look-lex (PLATEAU.md, "Word keys and close atoms: the lookahead"): the route book's sixth drawing, the lexical
        # lookahead drawing. A word's key also hears the word itself and the word after it, by their fixed word stars (not
        # their kinds: the kind of a word is already made from the window p-3..p+3, and a frozen probe found no gain in the
        # next words' kinds, but a clear one in the two words' identities). Each star is bound to a learned star of X's type
        # (U[0] for the word, U[1] for the next word, permuted by rho5) and the sum joins the vote: addr += U0[xt] (x) W_p +
        # U1[xt] (x) rho5(W_next). U starts at zero, so step 0 reads as the init; its gradient is the word stars (never zero).
        # For a closed constellation (no word of its own) only the next word's part: the word the reader stands on.
        # Made last, so the other parameters draw the same random numbers with or without it.
        self.look_lex = look_lex
        if look_lex: self.UL = nn.Parameter(torch.zeros(2, 5, D, 2))
        # --lex N (PLATEAU.md, the owner's form (b)): learned evidence per word for the key vote. Two tables over the 9 word keys,
        # one read by the incoming word, one by the word after it (the next word, or the word the reader stands on after a
        # closed constellation), added to the route book's key logits: the evidence combines with the vote from the kinds and
        # the drawings, it does not replace it. Words seen fewer than N times in the training split share one row ("unseen":
        # they fall back to the kinds); lexrow maps a vocabulary index to its row (saved with the model; decode.py maps by
        # the word's text). Zero at the start, so step 0 reads as the init. Made last (no random draws).
        self.lex_rows = lex_rows
        if lex_rows:
            self.register_buffer('lexrow', torch.full((W.shape[0],), lex_rows, dtype=torch.long))     # set by train.py
            self.TL = nn.Parameter(torch.zeros(2, lex_rows + 1, 9))                                 # row lex_rows: unseen
            self.register_buffer('wkidx', torch.tensor([KEYS.index(k) for k in ('head', 'dependent', 'marker', 'negation', 'conjunction', 'verb', 'auxiliary', 'modifier', 'discourse')]), persistent=False)
        # --kind-lex N (docs/brainvss/book-changes.md, "a learned index of words and their roles"; the owner's form, 2026-11-30): the
        # word kinds also hear the word itself through a learned table, one row of C numbers per word, added to the kind
        # scores before the softmax: pi = softmax(beta_k * cos(window, K) + TK[word]). The window (word stars, stations, gaps)
        # still votes, so a word with several roles keeps them and the context picks; the table lets a word's roles be
        # sharp, which the cleanup against K alone cannot be (a kind star close to n random word stars has cosine about
        # 1 / sqrt(n) with each). Words seen fewer than N times in the training split share one row ("unseen": they fall
        # back to the window); kindrow maps a vocabulary index to its row (saved with the model; decode.py maps by the
        # word's text). Zero at the start, so step 0 reads as the init. Made last (no random draws).
        # --no-stations (docs/brainvss/book-changes.md, "Where word categories come from"): the kinds without the station model:
        # the stations' probabilities are read as zero, so a word's kind comes from the word stars and the punctuation of its
        # window only (the form closer to the book). A measurement of what the stations are worth; from scratch only.
        self.no_stations = no_stations
        self.kind_rows = kind_rows
        if kind_rows:
            self.register_buffer('kindrow', torch.full((W.shape[0],), kind_rows, dtype=torch.long))   # set by train.py
            self.TK = nn.Parameter(torch.zeros(kind_rows + 1, C))                                     # row kind_rows: unseen
        # --dist-stars (strategies/brainvss/dist/README.md): word stars made from distributional vectors learned from raw text
        # (no label, no dictionary). A word's vector v (unit length, dist_dim numbers) becomes a star by a fixed random phase
        # projection, exp(i * s * R v) with R Gaussian (D, dist_dim): a fractional power encoding (Frady, Kleyko and Sommer),
        # whose stars' similarity is about exp(-s^2 |v - u|^2 / 2), so similar words get similar stars. These stars join the
        # kind window beside the identity stars and the stations, with their own weights per offset (lamd). A word with no
        # vector adds nothing. DV holds the vectors of the vocabulary (set by train.py; decode.py sets it per message from the
        # table saved with the model). Made last (no torch random draws: R comes from a seeded numpy generator).
        self.dist_dim, self.dist_scale = dist_dim, dist_scale
        if dist_dim:
            self.register_buffer('DV', torch.zeros(W.shape[0], dist_dim))
            self.register_buffer('RP', torch.as_tensor(np.random.default_rng(20261130).normal(0, 1, (D, dist_dim)).astype(np.float32)), persistent=False)
            self.lamd = nn.Parameter(torch.tensor([0.35, 0.6, 1.0, 2.0, 1.0, 0.6, 0.35]))
        # --msg-star (RUNS.md, "Whole-message context"; docs/brainvss/book-changes.md): every word's kind also hears the whole
        # message, not only the window p-3..p+3. Three fixed stars per token, made from the message's own word stars (and the
        # punctuation after each word, permuted) by msg_context(), the one function both training (train.forward) and
        # reading (decode.Reader.prepare) call through kinds(): the right context, sum over the following words of
        # decay^(j-1) Zs(j) (x) X_{p+j} (Zs: the smooth relative-position phases); the left context, the same over the
        # preceding words with Zs(-j); the message star, the bundle of every token. Each is normalised to a star. Learned:
        # a complex linear read of each star per word kind, added to the kind scores of the first level (UM, C kinds) and
        # of the second level (UM2, C2 kinds) before their softmax. UM and UM2 start at zero, so a model started from an
        # init reads exactly as the init at step 0; their gradient is the context stars themselves (never zero). The stars
        # are computed from the word ids on the fly: no new records. Made last (no torch random draws).
        self.msg_star, self.msg_decay, self.msg_max = msg_star, msg_decay, msg_max
        if msg_star:
            self.register_buffer('mperm', torch.as_tensor(np.random.default_rng(20261201).permutation(D)), persistent=False)
            self.UM = nn.Parameter(torch.zeros(3, C, D, 2)); self.UM2 = nn.Parameter(torch.zeros(3, C2, D, 2))
        # --kind-attn N (RUNS.md, "Learned whole-message context"; docs/brainvss/book-changes.md): after the first-level kind
        # distribution pi of every token is made (window, --msg-star, --kind-lex), kind_attend() lets every token look at all
        # tokens of its message: N heads, queries and keys pi @ KAq, pi @ KAk (kind_attn_dk numbers per head) plus a learned
        # bias per head and signed relative-position bucket (exact up to 8 words, then logarithmic up to 15 buckets each
        # side), values the kind distributions pi themselves; the heads' outputs (N x C) go through KAo (N C x C) into the
        # first-level kind logits before their softmax. kind_attn_passes passes, each with its own tables, each re-reading
        # the updated distributions. KAo starts at zero, so a model started from an init reads exactly as the init at step 0
        # (KAo's gradient is the attention output, never zero; KAq, KAk, KAr learn once KAo moves). Inside kinds(), the
        # function training and reading share, on the messages padded to (messages, longest, C): no loop over words.
        # Made last, from a seeded numpy generator (no torch random draws).
        self.kind_attn, self.ka_dk, self.ka_passes = kind_attn, kind_attn_dk, kind_attn_passes if kind_attn else 0
        if kind_attn:
            H, dk, P_ = kind_attn, kind_attn_dk, self.ka_passes; rng_ = np.random.default_rng(20261202)
            self.KAq = nn.Parameter(torch.as_tensor(rng_.normal(0, 1, (P_, C, H * dk)).astype(np.float32)))
            self.KAk = nn.Parameter(torch.as_tensor(rng_.normal(0, 1, (P_, C, H * dk)).astype(np.float32)))
            self.KAr = nn.Parameter(torch.zeros(P_, H, 2 * KA_NB + 1))
            self.KAo = nn.Parameter(torch.zeros(P_, H * C, C))
        # --ctx-role (eval-results/2026-12-05-c19-ctx-role): a contextual word-role channel from a small tagger
        # (strategies/brainvss/ctxrole/tagger.py) that reads the whole message: per token, the distribution over the word's
        # roles in the circuit (wire type and key, the clause form of a verb) and the probability that it starts a value
        # (ctx_roles numbers; zeros for </s>). It is added beside the static tables, which stay: (a) to the first-level kind
        # scores before their softmax, crole @ TRC (ctx_roles x C), so a word's kind hears its role in this place and not only
        # its per-word row and its window; (b) to the route book's key logits of the word keys, as --lex adds its rows, for
        # the incoming word (zero for a constellation) and the next word: cr0 @ TRK[0] + cr1 @ TRK[1]. Both start at zero, so
        # a model started from an init reads exactly as the init at step 0. The channel comes in with the batch (b['crole'],
        # train.py from the records' .ctxrole.npy) or from the tagger at read time (decode.py prepare). Made last (no random draws).
        self.ctx_roles = ctx_roles
        if ctx_roles:
            self.TRC = nn.Parameter(torch.zeros(ctx_roles, C)); self.TRK = nn.Parameter(torch.zeros(2, ctx_roles, 9))
            if not lex_rows: self.register_buffer('wkidx', torch.tensor([KEYS.index(k) for k in ('head', 'dependent', 'marker', 'negation', 'conjunction', 'verb', 'auxiliary', 'modifier', 'discourse')]), persistent=False)
        for m_ in self.modules():
            if isinstance(m_, GateMem): m_.fast = fast_real

    # ---- parameter groups (train.py --lr-phase / --lr-scalar, as rVSS's net.py phase_params / scalar_params)
    def phase_names(self):
        """the parameters that are tables of phases (angles read through polar()): kind stars K, K2, KC, the path keys
        thP, thPC, thT, the beacon keys QB, every memory's keys Q, B1's memory values V (phases: A, B, Lm) and the star
        read's prototypes SPr. GateMem's V (real gate numbers) is not a phase table"""
        names = [n for n in ('K', 'K2', 'KC', 'thP', 'thPC', 'thT', 'QB', 'SPr') if isinstance(getattr(self, n, None), nn.Parameter)]
        for mn, m in self.named_modules():
            if isinstance(m, Mem): names += [mn + '.Q', mn + '.V']
            elif isinstance(m, GateMem): names.append(mn + '.Q')
        return names

    def phase_params(self):
        ph = set(self.phase_names()); return [p for n, p in self.named_parameters() if n in ph]

    def scalar_params(self):
        """everything else: temperatures beta, mixing weights lam, the linear layers, GateMem values V, biases b, SW, ..."""
        ph = set(self.phase_names()); return [p for n, p in self.named_parameters() if n not in ph]

    # ---- helpers
    def _re(self, x, Y):
        """Re(x @ Y^H)"""
        return re_mm(x, Y) if self.fast_real else (x @ Y.conj().T).real

    def _mix(self, a, Y):
        """real weights a (n, M) mixing complex stars Y (M, D)"""
        return mix_mm(a, Y) if self.fast_real else a.to(torch.complex64) @ Y

    def _mem(self, m, q):
        """B1's key-value memory m (b1 Mem) on q; with fast_real its two products as real matmuls"""
        if not self.fast_real or not hasattr(m, 'Q'): return m(q)          # (decode.py's FastMem: its own frozen tables)
        a = torch.softmax(m.beta * re_mm(q, polar(m.Q)) / math.sqrt(m.D), -1)
        v = mix_mm(a, polar(m.V))
        return v / v.abs().clamp_min(1e-6)

    def _pol(self, name):
        """polar() of a learned phase table; cached once frozen for reading (decode.py)"""
        c = getattr(self, '_frozen', None)
        if c is not None: return c[name]
        return polar(getattr(self, name))

    def freeze(self):
        with torch.no_grad():
            self._frozen = {n: polar(getattr(self, n)) for n in ('QB', 'KC', 'K', 'K2')}

    def Zs(self, d):
        if not self.dist: return torch.ones(len(d), self.D, dtype=torch.complex64, device=d.device)
        return polar(d.float()[:, None] * self.phi_s[None])

    def Z(self, d):
        return polar(d.float()[:, None] * self.phi[None])

    def msg_context(self, wid, left, right, ga):
        """--msg-star: the whole-message context of every token of a run of messages (left/right: tokens to the message's
        start/end; the same run kinds() gets, in training a batch, in reading one message) -> (3, n, D): the right context,
        the left context and the message star, each normalised to unit phases (zero where there is nothing: the last token
        has no right context). msg_max > 0 caps the offsets (a local control; 0: the whole message)"""
        n = len(wid); D = self.D; dev = wid.device; ar = torch.arange(n, device=dev)
        X = self.W[wid] + self.G[ga][:, self.mperm]
        J = int(torch.maximum(left.max(), right.max()).item()) if n else 0
        if self.msg_max: J = min(J, self.msg_max)
        Fr = torch.zeros(n, D, dtype=torch.complex64, device=dev); Fl = torch.zeros_like(Fr)
        for j in range(1, J + 1):
            z = polar(j * self.phi_s)[None]; w = self.msg_decay ** (j - 1)
            Fr = Fr + (w * z) * X[(ar + j).clamp(max=n - 1)] * (right >= j)[:, None]
            Fl = Fl + (w * z.conj()) * X[(ar - j).clamp(min=0)] * (left >= j)[:, None]
        seg = torch.cumsum((left == 0).long(), 0) - 1
        Bm = torch.zeros(int(seg.max().item()) + 1 if n else 0, D, dtype=torch.complex64, device=dev).index_add(0, seg, X)[seg]
        F = torch.stack([Fr, Fl, Bm])
        return F / F.abs().clamp_min(1e-6)

    def msg_scores(self, F, U):
        """the learned read of the three context stars F (3, n, D) by U (3, C, D, 2) -> (n, C) kind scores"""
        Uc = torch.view_as_complex(U)
        return sum(self._re(F[k], Uc[k]) for k in range(3)) / math.sqrt(self.D)

    def kind_attend(self, pi, left, right, p):
        """--kind-attn, pass p: every token's attention over all tokens of its message (left/right: tokens to the message's
        start/end, as kinds() gets them; a run of whole messages) on the kind distributions pi (n, C) -> (n, C) logits to add"""
        n, C = pi.shape; dev = pi.device; H, dk = self.kind_attn, self.ka_dk
        if n == 0: return torch.zeros_like(pi)
        seg = torch.cumsum((left == 0).long(), 0) - 1
        B = int(seg[-1].item()) + 1; L = int((left + right).max().item()) + 1
        Pd = pi.new_zeros(B, L, C); Pd[seg, left] = pi
        valid = torch.zeros(B, L, dtype=torch.bool, device=dev); valid[seg, left] = True
        q = (Pd @ self.KAq[p]).view(B, L, H, dk).transpose(1, 2)
        k = (Pd @ self.KAk[p]).view(B, L, H, dk).transpose(1, 2)
        ar = torch.arange(L, device=dev); d = ar[None, :] - ar[:, None]              # key position - query position
        a_ = d.abs()
        bk = torch.where(a_ <= KA_EXACT, a_, (KA_EXACT + 1 + (torch.log2(a_.clamp(min=1).float() / KA_EXACT) * 2).long()).clamp(max=KA_NB))
        rel = self.KAr[p][:, torch.sign(d) * bk + KA_NB]                              # (H, L, L)
        s = (q @ k.transpose(-1, -2)) / math.sqrt(dk) + rel[None]
        s = s.masked_fill(~valid[:, None, None, :], float('-inf'))
        o = torch.softmax(s, -1) @ Pd[:, None]                                       # (B, H, L, C)
        o = o.transpose(1, 2).reshape(B, L, H * C)[seg, left]
        return o @ self.KAo[p]

    def kinds(self, wid, left, right, post, gb, ga, krow=None, crole=None):
        """kinds of a run of messages' tokens (left/right: tokens to the message's start/end); krow: with --kind-lex, each
        token's row of TK when wid does not index the model's vocabulary (decode.py: by the word's text); crole: with
        --ctx-role, each token's role channel (n, ctx_roles)"""
        if self.no_stations: post = torch.zeros_like(post)
        hv = self._mix(post, self.Hs)
        n = len(wid); ar = torch.arange(n, device=wid.device)
        x = self.lamg[0] * self.G[gb][:, self.rho[2]] + self.lamg[1] * self.G[ga][:, self.rho[4]]
        if self.dist_dim:       # --dist-stars: the distributional stars of the run's tokens (zero for a word with no vector)
            dv = self.DV[wid]; dstar = polar(self.dist_scale * (dv @ self.RP.T)) * (dv.abs().sum(-1) > 0)[:, None]
        for j, d in enumerate(range(-3, 4)):
            ok = ((left >= -d) if d < 0 else (right >= d) if d > 0 else torch.ones_like(left, dtype=torch.bool))[:, None]
            idx = (ar + d).clamp(0, n - 1)
            x = x + self.lam[j] * self.W[wid[idx]][:, self.rho[j]] * ok + self.lamh[j] * hv[idx][:, self.rho[j]] * ok
            if self.dist_dim: x = x + self.lamd[j] * dstar[idx][:, self.rho[j]] * ok
        x = x / x.abs().clamp_min(1e-6)
        Kc = polar(self.K)
        sc = self.beta_k * self._re(x, Kc) / self.D
        if self.msg_star:       # --msg-star: the whole message's context joins the kind scores (zero at the start)
            F = self.msg_context(wid, left, right, ga); sc = sc + self.msg_scores(F, self.UM)
        if self.ctx_roles:      # --ctx-role: the contextual role channel joins the kind scores (zero at the start)
            sc = sc + crole @ self.TRC
        if self.kind_rows:      # --kind-lex: the word's own row joins the window's scores
            if krow is None:
                V_ = len(self.kindrow); krow = torch.where(wid < V_, self.kindrow[wid.clamp(max=V_ - 1)], torch.full_like(wid, self.kind_rows))
            pi = torch.softmax(sc + self.TK[krow], -1)
        else: pi = torch.softmax(sc, -1)
        if self.kind_attn:      # --kind-attn: the kind distributions of the whole message, attended, join the logits (zero at the start)
            z = sc + self.TK[krow] if self.kind_rows else sc
            for p_ in range(self.ka_passes):
                z = z + self.kind_attend(pi, left, right, p_); pi = torch.softmax(z, -1)
        kap = self._mix(pi, Kc)
        x2 = 0
        for j, d in enumerate(range(-3, 4)):
            ok = ((left >= -d) if d < 0 else (right >= d) if d > 0 else torch.ones_like(left, dtype=torch.bool))[:, None]
            idx = (ar + d).clamp(0, n - 1)
            x2 = x2 + self.lam2[j] * kap[idx][:, self.rho[j]] * ok
        x2 = x2 / x2.abs().clamp_min(1e-6)
        K2c = polar(self.K2)
        sc2 = self.beta_k2 * self._re(x2, K2c) / self.D
        if self.msg_star: sc2 = sc2 + self.msg_scores(F, self.UM2)
        pi2 = torch.softmax(sc2, -1)
        return kap + self.g2 * self._mix(pi2, K2c), pi

    def const_kind(self, terms):
        """terms: (n, D) the members' R_key (x) Zs(p - a_Y) (x) kind, summed per constellation by the caller -> pi over the
        64 constellation kinds"""
        ck = (terms / terms.abs().clamp_min(1e-6))[:, self.cperm]
        return torch.softmax(self.beta_c * self._re(ck, self._pol('KC')) / self.D, -1)

    # ---- every decision from its context
    def core(self, c):
        """c: dict of per-record tensors (see resolve() and decode.py):
        ks (N,D) incoming star kind; pis (N,C), piYs (N,CK) its word / constellation kind posterior; st (N) star type;
        xt (N) X type (4 = message); ko (N,D) X's opener kind; kprev, Rprev (N,D) previous member's kind and key star;
        dpos, dprev (N); pathpre (N,D) th_T + steps of X's members so far; empty (N,NK); claimed (N); picur (N,C) the
        current word's kind; nheld, rank (N); allowed (N,NK)
        -> key logits (N,NK), addr (N,D), gate outputs (N,NG)"""
        D = self.D
        logits, addr, Dr, g, q1, q2, tX, qs = self.route(c)
        oh_x = nn.functional.one_hot(c['xt'], 5).float(); oh_s = nn.functional.one_hot(c['st'], 5).float()
        gin = torch.cat([c['pis'], c['piYs'], c['picur'], oh_x, oh_s, c['empty'].float(), nn.functional.one_hot(c['nheld'].clamp(0, 3), 4).float(),
                         nn.functional.one_hot(c['rank'].clamp(0, 7), 8).float(), (c['dpos'].float().clamp(-12, 12) / 12)[:, None],
                         (c['dprev'].float().clamp(-12, 12) / 12)[:, None]], 1)
        gates = self.G1(q1) + self.G2(q2) + self.gl(gin)
        if self.pairlin: gates = gates + self.pl(torch.cat([q1.real, q1.imag, q2.real, q2.imag], 1))
        if self.stack and 'gate' in c: gates = gates + self.stack_gates(c, tX, qs)
        if self.coord and 'coordrec' in c: gates = gates + self.coord_gates(c)
        return logits, addr, gates, Dr, g

    def route(self, c):
        """B1's route book on the contexts c -> key logits, addr, the drawings, the vote weights, the two pair codes"""
        D = self.D
        tX = self.TX[c['xt']]
        qs = c['ks'][:, self.qperm]
        q1 = tX * c['ko'] * qs * self.Zs(c['dpos'])
        q2 = tX * c['kprev'] * qs * self.Zs(c['dprev'])
        Dr = [self._mem(self.A, q1), self._mem(self.B, q2) * c['Rprev']]
        step = c['pis'] @ self.thP + c['piYs'] @ self.thPC
        Dr.append(polar(c['pathpre'] + step))
        back = torch.zeros_like(q1); cl = torch.nonzero(c['claimed'] > 0)[:, 0]
        if len(cl): back = back.index_copy(0, cl, self._mem(self.Lm, q1[cl]))
        Dr.append(back)
        att = torch.softmax(self.beta_b * self._re(tX * self.Zs(c['dpos']), self._pol('QB')) / math.sqrt(D), -1)
        wk = self.b[c['xt']] + att @ self.VB
        bv = self._mix(c['empty'].float() * wk, self.R)
        Dr.append(bv if self.beacon_raw else bv / bv.abs().clamp_min(1e-6))
        Dr = torch.stack(Dr, 1)
        oh_x = nn.functional.one_hot(c['xt'], 5).float(); oh_s = nn.functional.one_hot(c['st'], 5).float()
        g = torch.softmax(self.g(torch.cat([c['pis'], c['piYs'], oh_x, oh_s], 1)), -1)
        addr = (g.to(torch.complex64)[:, :, None] * Dr).sum(1)
        if self.look_lex and 'wl0' in c:        # --look-lex: the lexical lookahead drawing (zero at the start)
            U = torch.view_as_complex(self.UL)
            addr = addr + U[0][c['xt']] * c['wl0'] + U[1][c['xt']] * c['wl1'][:, self.rho[5]]
        addr = addr / addr.abs().clamp_min(1e-6)
        sim = self._re(addr, self.R) / math.sqrt(D)
        lg = self.beta * sim
        if self.lex_rows and 'lw0' in c:        # --lex: the per-word evidence on the word keys (none from a constellation's own row)
            ev = self.TL[0][c['lw0'].clamp(max=self.lex_rows)] * (c['lw0'] <= self.lex_rows)[:, None] + self.TL[1][c['lw1']]
            lg = lg.index_add(1, self.wkidx, ev)
        if self.ctx_roles and 'cr0' in c:       # --ctx-role: the role channel of the incoming word (zero for a constellation) and of the next word
            lg = lg.index_add(1, self.wkidx, c['cr0'] @ self.TRK[0] + c['cr1'] @ self.TRK[1])
        logits = lg.masked_fill(~c['allowed'], -1e9)
        return logits, addr, Dr, g, q1, q2, tX, qs

    def summary(self, xt, ko, last, child, empty, j):
        """a wire's state as one star: role stars bound to its type, opener kind, last member, last condensed child (bound
        to its key) and beacon (its empty keys), normalised, bound to the depth star j; zero when there is no wire"""
        bv = self._mix(empty.float(), self.R)
        bv = torch.where(empty.any(1)[:, None], bv / bv.abs().clamp_min(1e-6), torch.zeros_like(bv))
        s = self.ROLE[0] * self.TX6[xt] + self.ROLE[1] * ko + self.ROLE[2] * last + self.ROLE[3] * child + self.ROLE[4] * bv
        s = s / s.abs().clamp_min(1e-6) * self.DEPTH[j]
        return s * (xt != XNONE)[:, None]

    def coord_gates(self, c):
        ci = torch.nonzero(c['coordrec'])[:, 0]
        out = torch.zeros(len(c['xt']), self.ng, device=c['ks'].device)
        if not len(ci): return out
        ig = c['isgather'][ci][:, None]
        A = torch.where(ig, c['ks'][ci], c['lcks_X'][ci])
        Bk = torch.where(ig, c['kcur'][ci], c['ks'][ci] * self.T[4].conj())
        return out.index_copy(0, ci, self.G6(A * Bk[:, self.qperm] * c['kn1'][ci][:, self.rho[5]]))

    def stack_gates(self, c, tX, qs):
        D = self.D; gi = torch.nonzero(c['gate'])[:, 0]
        out = torch.zeros(len(c['xt']), self.ng, device=qs.device)
        if not len(gi): return out
        sel = lambda d: {k: v[gi] for k, v in d.items() if torch.is_tensor(v) and v.dim() >= 1 and len(v) == len(c['xt'])}
        cc = sel(c)
        SX = self.summary(cc['xt'], cc['ko'], cc['kprev'], cc['child_X'], cc['empty'], 0)
        SH = self.summary(cc['xt_H'], cc['ko_H'], cc['kprev_H'], cc['child_H'], cc['empty_H'], 1)
        SA = self.summary(cc['xt_A'], cc['ko_A'], cc['last_A'], cc['child_A'], cc['empty_A'], 2)
        qst = SX + SH + SA; qst = qst / qst.abs().clamp_min(1e-6)
        q = qs[gi]; t = tX[gi]
        g = self.G3(qst * q) + self.G4(t * q * cc['kn1'][:, self.rho[5]]) + self.G5(t * q * cc['kn2'][:, self.rho[6]])
        # the route book's votes for the incoming word in the top and in the holder, as a word or as an opener of a type
        kap_s = cc['ks'] * self.T[4].conj()
        feats = []
        Rc = self.R.conj().T / math.sqrt(D)
        ds_ = []
        for dest in (() if self.fast_votes else ('X', 'H')):
            sfx = '' if dest == 'X' else '_H'
            xt = cc['xt' + sfx]; ok = xt != XNONE; xtc = torch.where(ok, xt, torch.full_like(xt, 4))
            base = dict(ko=cc['ko' + sfx], kprev=cc['kprev' + sfx], Rprev=cc['Rprev' + sfx], dpos=cc['dpos' + sfx], dprev=cc['dprev' + sfx],
                        pathpre=cc['pathpre' + sfx], empty=cc['empty' + sfx] & ok[:, None], pis=cc['pis'], piYs=torch.zeros_like(cc['piYs']),
                        claimed=torch.zeros_like(cc['claimed']), xt=xtc)
            for tau in (4, 0, 1, 3):
                al = (self.dom[xtc] & (self.wkey[None] if tau == 4 else self.comp[tau][None])) & ok[:, None]
                d = dict(base, ks=self.T[tau] * kap_s, st=torch.full_like(xtc, tau), allowed=al)
                if self.batch_votes: ds_.append(d); continue
                lg, _, Dr, _, _, _, _, _ = self.route(d)
                valid = al.any(1)
                lsm = torch.log_softmax(lg, -1); top = lsm.topk(2, -1).values
                best = top[:, 0]; marg = (top[:, 0] - top[:, 1]).clamp(max=10)
                ds = ((Dr @ Rc).real.masked_fill(~al[:, None, :], -10)).max(-1).values.clamp(min=-1)
                f = torch.cat([best[:, None] / 5, marg[:, None] / 5, ds], 1) * valid[:, None]
                feats.append(f)
        if ds_:             # batch_votes: the same eight calls, stacked, in the loop's order
            d = {k: torch.cat([x[k] for x in ds_]) for k in ds_[0]}; al = d['allowed']
            lg, _, Dr, _, _, _, _, _ = self.route(d)
            valid = al.any(1)
            lsm = torch.log_softmax(lg, -1); top = lsm.topk(2, -1).values
            best = top[:, 0]; marg = (top[:, 0] - top[:, 1]).clamp(max=10)
            ds = ((Dr @ Rc).real.masked_fill(~al[:, None, :], -10)).max(-1).values.clamp(min=-1)
            f = torch.cat([best[:, None] / 5, marg[:, None] / 5, ds], 1) * valid[:, None]
            feats = list(f.split(len(gi)))
        if self.fast_votes: feats = self.votes(cc, kap_s)
        g = g + self.gs(torch.cat(feats, 1))
        if self.starread: g = g + self.star_gates(cc, t, q)
        return out.index_copy(0, gi, g)

    def votes(self, cc, kap_s):
        """--fast-votes: the same features as the loop in stack_gates (eight route() calls: the incoming word tried as a word
        and as the opener of a nominal, relation, clause, in the top and in the holder) in one pass per destination. Shared by
        the four types tried: the distance stars, the path drawing, the beacon drawing, the vote weights' inputs but the type;
        the opener and pair drawings of the four types come from one product each, the type moved from the query onto the
        memory's keys (Re(u (x) T_tau . conj(Q)) = Re(u . conj(Q (x) conj(T_tau)))). The backward drawing is zero (no claim).
        -> eight (n, 7) features in the loop's order"""
        D = self.D; sq = math.sqrt(D); taus = (4, 0, 1, 3); n4 = len(taus)
        Tq = self.T[list(taus)][:, self.qperm]                       # (4, D): qs = (T_tau * kap_s)[:, qperm] = Tq[tau] * kq
        kq = kap_s[:, self.qperm]
        mems = []
        for m in (self.A, self.B):
            Qp = polar(m.Q)
            mems.append(((Qp[None] * Tq[:, None].conj()).reshape(-1, D), polar(m.V), m))
        Rn = self.R / sq                                             # as stack_gates' Rc = R^H / sqrt(D)
        feats = []
        for dest in ('X', 'H'):
            sfx = '' if dest == 'X' else '_H'
            xt = cc['xt' + sfx]; ok = xt != XNONE; xtc = torch.where(ok, xt, torch.full_like(xt, 4)); n = len(xt)
            tX = self.TX[xtc]; Zp = self.Zs(cc['dpos' + sfx])
            u = [tX * cc['ko' + sfx] * kq * Zp, tX * cc['kprev' + sfx] * kq * self.Zs(cc['dprev' + sfx])]
            Dm = []
            for (Kt, Vp, m), uj in zip(mems, u):
                a = torch.softmax(m.beta * self._re(uj, Kt).view(n, n4, -1) / math.sqrt(m.D), -1)
                v = self._mix(a.reshape(n * n4, -1), Vp).view(n, n4, D)
                Dm.append(v / v.abs().clamp_min(1e-6))
            Dm[1] = Dm[1] * cc['Rprev' + sfx][:, None]
            # shared: the path drawing, the beacon drawing (piYs and claimed are zero for every type tried)
            path = polar(cc['pathpre' + sfx] + cc['pis'] @ self.thP)
            att = torch.softmax(self.beta_b * self._re(tX * Zp, self._pol('QB')) / sq, -1)
            wk = self.b[xtc] + att @ self.VB
            empty = cc['empty' + sfx] & ok[:, None]
            bv = self._mix(empty.float() * wk, self.R)
            bv = bv if self.beacon_raw else bv / bv.abs().clamp_min(1e-6)
            oh_x = nn.functional.one_hot(xtc, 5).float(); pz = torch.zeros_like(cc['piYs'])
            gin = torch.cat([torch.cat([cc['pis'], pz, oh_x, nn.functional.one_hot(torch.full_like(xtc, tau), 5).float()], 1) for tau in taus])
            g = torch.softmax(self.g(gin), -1).view(n4, n, 5).transpose(0, 1).to(torch.complex64)      # (n, 4, 5)
            addr = g[:, :, 0, None] * Dm[0] + g[:, :, 1, None] * Dm[1] + g[:, :, 2, None] * path[:, None] + g[:, :, 4, None] * bv[:, None]
            addr = addr / addr.abs().clamp_min(1e-6)
            sim = self._re(addr.reshape(n * n4, D), self.R).view(n, n4, -1) / sq
            dsm = [self._re(x.reshape(-1, D), Rn).view(n, -1, self.R.shape[0]) for x in (Dm[0], Dm[1])]
            dss = self._re(torch.stack([path, bv], 1).reshape(-1, D), Rn).view(n, 2, -1)
            zero = torch.zeros_like(dss[:, 0])
            for j, tau in enumerate(taus):
                al = (self.dom[xtc] & (self.wkey[None] if tau == 4 else self.comp[tau][None])) & ok[:, None]
                lg = (self.beta * sim[:, j]).masked_fill(~al, -1e9)
                valid = al.any(1)
                lsm = torch.log_softmax(lg, -1); top = lsm.topk(2, -1).values
                best = top[:, 0]; marg = (top[:, 0] - top[:, 1]).clamp(max=10)
                dr = torch.stack([dsm[0][:, j], dsm[1][:, j], dss[:, 0], zero, dss[:, 1]], 1)
                ds = dr.masked_fill(~al[:, None, :], -10).max(-1).values.clamp(min=-1)
                feats.append(torch.cat([best[:, None] / 5, marg[:, None] / 5, ds], 1) * valid[:, None])
        return feats

    def star_gates(self, cc, t, q):
        """E1S S1: the wire stars read by prototypes (see __init__) -> (n, NG)"""
        D = self.D; sx = cc['star_X'] * t
        V = torch.stack([sx, sx * q, cc['star_H'] * self.TX6[cc['xt_H']] * q, cc['child_X'] * q], 1)
        if self.starread_lin:
            Wc = torch.view_as_complex(self.SW)                       # (NG, 4, D)
            return sum((V[:, j] @ Wc[:, j].conj().T).real for j in range(4)) / math.sqrt(D)
        Pc = polar(self.SPr)                                      # (NG, 4, P, D)
        out = 0
        for j in range(4):
            s = (V[:, j] @ Pc[:, j].reshape(-1, D).conj().T).real / math.sqrt(D)
            s = s.view(len(V), Pc.shape[0], -1)
            out = out + self.su[j] * torch.logsumexp(self.sbeta[j] * s, -1) / self.sbeta[j]
        return out

    def star_of(self, tsum, n, p_s):
        """a wire's kind-track star seen from the incoming position: Zs(p_s) (x) sum_m R_key (x) conj Zs(p_m) (x) kind_m, / sqrt(n)"""
        n = torch.as_tensor(n, device=tsum.device)
        return self.Zs(torch.as_tensor(p_s, device=tsum.device).reshape(-1)) * tsum / n.float().clamp_min(1).sqrt().reshape(-1, 1)

    def form(self, piX, pinext, piopen, empty, xt, hold=None):
        x = [piX, pinext, piopen, empty.float(), nn.functional.one_hot(xt, 5).float()]
        if self.holder: x.append(nn.functional.one_hot(hold.clamp(0, 29), 30).float())
        lg = self.fl(torch.cat(x, 1))
        return lg.masked_fill(~self.fmask[xt], -1e9)

    # ---- training: a batch of messages (Data.batch) -> every record's context
    def child_kinds(self, b, kap):
        """B1's kind track, bottom-up with the label's keys: every wire's constellation kind (NW, CK)"""
        dev = kap.device; D = self.D
        X, p, st, cw, y = b['wire'], b['p'], b['st'], b['cw'], b['y']
        NW = len(b['wt']); KCc = polar(self.KC)
        piY = torch.zeros(NW, KCc.shape[0], device=dev)
        rdepth = b['wdepth'][X]; ischild = cw >= 0; dpos = p - b['wa'][X]
        lv = b.get('levels')            # train.py --fast-levels: the levels' indices made on the host (Data.batch), no device sync
        for lvl in (range(int(rdepth.max().item()), 0, -1) if lv is None else lv['lvls']):
            r = torch.nonzero(rdepth == lvl)[:, 0] if lv is None else lv['r'][lvl]
            if (len(r) if lv is None else lv['nr'][lvl]) == 0: continue
            kw = self.T[4] * kap[b['tok0'][X[r]] + p[r]]
            kc = self.T[st[r].clamp_max(3)] * self._mix(piY[cw[r].clamp_min(0)], KCc)
            ks = torch.where(ischild[r][:, None], kc, kw)
            term = self.R[y[r].clamp_min(0)] * self.Zs(dpos[r]) * ks * (y[r] >= 0)[:, None]
            Kx = torch.zeros(NW, D, dtype=torch.complex64, device=dev).index_add(0, X[r], term)
            wl = torch.nonzero(b['wdepth'] == lvl)[:, 0] if lv is None else lv['w'][lvl]
            piY = piY.index_copy(0, wl, self.const_kind(Kx[wl]))
        return piY

    def resolve(self, b, kap, pi, piY):
        """the per-record context tensors of a batch (teacher forcing: the label's keys and members)"""
        rec = b['rec']; dev = rec.device; D = self.D
        X = rec[:, C_CX] if rec.shape[1] > C_CX else rec[:, C_X]      # live records: the context wire (X's members as they stand)
        isM = X < 0; Xc = X.clamp_min(0)
        xt = rec[:, C_XT]; kind = rec[:, C_KIND]
        stok, swire = rec[:, C_STOK], rec[:, C_SWIRE]; isword = swire < 0
        KCc = polar(self.KC); CK = KCc.shape[0]
        piYc = piY[swire.clamp_min(0)]
        st = torch.where(isword, torch.full_like(xt, 4), b['wt'][swire.clamp_min(0)])
        ks = torch.where(isword[:, None], self.T[4] * kap[stok.clamp_min(0)], self.T[st.clamp_max(3)] * self._mix(piYc, KCc))
        pis = pi[stok.clamp_min(0)] * isword[:, None]
        piYs = piYc * (~isword)[:, None]
        op = rec[:, C_OPEN]
        ko = torch.where((op >= 0)[:, None], kap[op.clamp_min(0)], torch.ones(1, D, dtype=torch.complex64, device=dev))
        # rows: star kinds, steps, keys
        rch = b['cw'] >= 0; rtok = b['tok0'][b['wire']] + b['p']
        piYr = piY[b['cw'].clamp_min(0)]
        ks_row = torch.where(rch[:, None], self.T[b['st'].clamp_max(3)] * self._mix(piYr, KCc), self.T[4] * kap[rtok])
        step_row = torch.where(rch[:, None], piYr @ self.thPC, pi[rtok] @ self.thP)
        cs = torch.cumsum(step_row, 0)
        y = b['y']; oh = nn.functional.one_hot(y.clamp_min(0), NK).float() * (y >= 0)[:, None]; co = torch.cumsum(oh, 0)
        nb = rec[:, C_NB]; has = (nb > 0) & ~isM
        wf = b['wfirst'][Xc]; prow = (wf + nb - 1).clamp_min(0)
        hp = has[:, None]
        kprev = torch.where(hp, ks_row[prow], torch.ones(1, D, dtype=torch.complex64, device=dev))
        Rprev = torch.where(hp, self.R[y[prow].clamp_min(0)], torch.ones(1, D, dtype=torch.complex64, device=dev))
        dprev = torch.where(has, rec[:, C_PS] - b['p'][prow], torch.zeros_like(nb))
        pre = torch.where(hp, cs[prow] - cs[wf] + step_row[wf], torch.zeros(1, D, device=dev))
        filled = torch.where(hp, (co[prow] - co[wf] + oh[wf]) > 0.5, torch.zeros(1, NK, dtype=torch.bool, device=dev))
        empty = self.dom[xt] & ~filled
        # the keys each record may choose
        child = (kind == K['CHILD']) | (kind == K['CLAIM']) | (kind == K['CONJ'])
        allowed = self.dom[xt] & self.wkey[None]
        callow = self.dom[xt] & self.comp[st.clamp_max(3)]
        allowed = torch.where(child[:, None], callow, allowed)
        asd = (kind == K['CHILD']) | (kind == K['CLAIM'])
        allowed[:, ASIDE] = asd
        out = dict(ks=ks, pis=pis, piYs=piYs, st=st, xt=xt, ko=ko, kprev=kprev, Rprev=Rprev, dpos=rec[:, C_DPOS], dprev=dprev,
                   pathpre=self.thT[xt] + pre, empty=empty, claimed=(kind == K['CLAIM']).float(), picur=pi[rec[:, C_CUR]],
                   nheld=rec[:, C_NHELD].long(), rank=rec[:, C_RANK].long(), allowed=allowed)
        if self.look_lex:   # --look-lex: the word's own star (zero for a constellation) and the next word's star
            wid = b['wid']; sw_ = stok.clamp_min(0)
            nxt = torch.where(isword, torch.where(b['right'][sw_] >= 1, sw_ + 1, sw_), rec[:, C_CUR])
            out.update(wl0=self.W[wid[sw_]] * isword[:, None], wl1=self.W[wid[nxt]])
        if self.lex_rows:   # --lex: the rows of the incoming word (lex_rows + 1: a constellation, no row) and of the next word
            wid = b['wid']; sw_ = stok.clamp_min(0); V_ = len(self.lexrow)
            row = lambda t: torch.where(wid[t] < V_, self.lexrow[wid[t].clamp(max=V_ - 1)], torch.full_like(t, self.lex_rows))
            nxt = torch.where(isword, torch.where(b['right'][sw_] >= 1, sw_ + 1, sw_), rec[:, C_CUR])
            out.update(lw0=torch.where(isword, row(sw_), torch.full_like(sw_, self.lex_rows + 1)), lw1=row(nxt))
        if self.ctx_roles:  # --ctx-role: the channel of the incoming word (zero for a constellation) and of the next word, as --lex
            cr = b['crole']; sw_ = stok.clamp_min(0)
            nxt = torch.where(isword, torch.where(b['right'][sw_] >= 1, sw_ + 1, sw_), rec[:, C_CUR])
            out.update(cr0=cr[sw_] * isword[:, None], cr1=cr[nxt])
        if self.stack:
            ones = torch.ones(1, D, dtype=torch.complex64, device=dev)
            lc = b['lastchild']
            if self.starread:       # E1S S1: each row's term of its wire's star (positions bound in negatively; see star_of)
                trow = self.R[y.clamp_min(0)] * self.Zs(b['p']).conj() * ks_row * (y >= 0)[:, None]
                cst = torch.cumsum(trow, 0)
            def view(W, nb, xtw, opw, p_s):
                isw = (W >= 0) & (nb > 0); Wc = W.clamp_min(0); wf_ = b['wfirst'][Wc]; pr = (wf_ + nb - 1).clamp_min(0); h_ = isw[:, None]
                last = torch.where(h_, ks_row[pr], ones)
                l = torch.where(isw, lc[pr], torch.full_like(pr, -1)); hl = (l >= 0)[:, None]
                child = torch.where(hl, ks_row[l.clamp_min(0)] * self.R[y[l.clamp_min(0)].clamp_min(0)], ones)
                fil = torch.where(h_, (co[pr] - co[wf_] + oh[wf_]) > 0.5, torch.zeros(1, NK, dtype=torch.bool, device=dev))
                emp = self.dom6[xtw] & ~fil
                ko_ = torch.where((opw >= 0)[:, None], kap[opw.clamp_min(0)], ones)
                v_ = dict(ko=ko_, last=last, Rprev=torch.where(h_, self.R[y[pr].clamp_min(0)], ones), dprev=torch.where(isw, p_s - b['p'][pr], torch.zeros_like(nb)),
                          pathpre=self.thT[xtw.clamp_max(4)] + torch.where(h_, cs[pr] - cs[wf_] + step_row[wf_], torch.zeros(1, D, device=dev)), empty=emp, child=child)
                if self.starread:
                    v_['star'] = self.star_of(torch.where(h_, cst[pr] - cst[wf_] + trow[wf_], torch.zeros_like(ones)), torch.where(isw, nb, torch.zeros_like(nb)), p_s)
                return v_
            p_s = rec[:, C_PS]
            vX = view(X, nb, xt, op, p_s); vH = view(rec[:, C_H], rec[:, C_HNB], rec[:, C_HXT], rec[:, C_HOPEN], p_s)
            vA = view(rec[:, C_A], rec[:, C_ANB], rec[:, C_AXT], rec[:, C_AOPEN], p_s)
            cur = rec[:, C_CUR]; n1 = torch.where(b['right'][cur] >= 1, cur + 1, cur); n2 = torch.where(b['right'][n1] >= 1, n1 + 1, n1)
            gate = (kind == K['CLOSE']) | (kind == K['OPEN']) | (kind == K['ALTCLOSE']) | (kind == K['ALTOPEN'])
            if self.rp: gate = gate | (kind == K['REOPEN']) | (kind == K['POINT']) | (kind == K['POINTC'])
            out.update(child_X=vX['child'], xt_H=rec[:, C_HXT], ko_H=vH['ko'], kprev_H=vH['last'], Rprev_H=vH['Rprev'], dprev_H=vH['dprev'],
                       dpos_H=rec[:, C_HDPOS], pathpre_H=vH['pathpre'], empty_H=vH['empty'], child_H=vH['child'],
                       xt_A=rec[:, C_AXT], ko_A=vA['ko'], last_A=vA['last'], empty_A=vA['empty'], child_A=vA['child'],
                       kn1=kap[n1], kn2=kap[n2], gate=gate)
            if self.starread: out.update(star_X=vX['star'], star_H=vH['star'])
            if self.coord:
                lcr = torch.where(has, lc[prow], torch.full_like(prow, -1))
                isg = kind == K['GATHER']
                out.update(lcks_X=torch.where((lcr >= 0)[:, None], ks_row[lcr.clamp_min(0)], ones), kcur=kap[cur], isgather=isg, coordrec=gate | isg)
        return out


class Data:
    """a prep.py set; batch(ms) gathers whole messages with every index made local"""
    def __init__(self, prefix, vocab_index=None, gap_index=None):
        z = np.load(prefix + '.npz')
        for k in ('msgs', 'wires', 'rows', 'toks', 'gb', 'ga', 'post', 'rec', 'terms', 'fact', 'evals', 'req'): setattr(self, k, z[k])
        import json
        self.vocab = json.load(open(prefix + '.vocab.json')); self.gvocab = json.load(open(prefix + '.gaps.json'))
        self.n = len(self.msgs)
        if vocab_index is not None: self.toks = np.array([vocab_index[self.vocab[t]] for t in self.toks], np.int64)
        if gap_index is not None:
            gm = np.array([gap_index[g] for g in self.gvocab], np.int64); self.gb = gm[self.gb]; self.ga = gm[self.ga]
        r = self.rows; first = np.arange(len(r)); first[1:][r[1:, 1] == r[:-1, 1]] = -1
        idx = np.where(first >= 0, first, 0); np.maximum.accumulate(idx, out=idx); self.rfirst = idx
        self.wfirst = np.searchsorted(r[:, 1], np.arange(len(self.wires)))
        # the latest child row up to each row, within its wire (-1: none yet)
        lc = np.where(r[:, 7] >= 0, np.arange(len(r)), -1)
        start = np.zeros(len(r), bool); start[0:1] = True; start[1:] = r[1:, 1] != r[:-1, 1]
        cur = -1
        for i in range(len(r)):           # one pass (vectorised forms are error-prone with resets)
            if start[i]: cur = -1
            if lc[i] >= 0: cur = i
            lc[i] = cur
        self.lastchild = lc
        tm = self.rec[self.terms[:, 0], C_MSG] if len(self.terms) else np.zeros(0, np.int64)
        self.tstart = np.searchsorted(tm, np.arange(self.n + 1))
        em = self.evals[:, 0] if len(self.evals) else np.zeros(0, np.int64)
        self.estart = np.searchsorted(em, np.arange(self.n + 1))
        self._stay = None
        # --ctx-role: the role channel of every token (tagger.py annotate), when the records have one
        self.crole = np.load(prefix + '.ctxrole.npy', mmap_mode='r') if os.path.exists(prefix + '.ctxrole.npy') else None

    def stay_pairs(self):
        """--one-softmax (variant b): for every OPEN record, the index of the CLOSE record that said "stay" for the same
        wire before the same word (the same state: close competed with this open decision), else -1"""
        if self._stay is None:
            rec = self.rec; kind = rec[:, C_KIND]
            idx = np.nonzero(((kind == K['CLOSE']) & (rec[:, C_LAB] == 0)) | (kind == K['OPEN']))[0]
            o = np.lexsort((idx, rec[idx, C_CUR], rec[idx, C_X], rec[idx, C_MSG])); s = idx[o]
            same = np.zeros(len(s), bool)
            same[1:] = (rec[s[1:], C_MSG] == rec[s[:-1], C_MSG]) & (rec[s[1:], C_X] == rec[s[:-1], C_X]) & (rec[s[1:], C_CUR] == rec[s[:-1], C_CUR])
            pair = np.full(len(rec), -1, np.int64)
            ok = np.zeros(len(s), bool); ok[1:] = same[1:] & (kind[s[1:]] == K['OPEN']) & (kind[s[:-1]] == K['CLOSE'])
            pair[s[ok]] = s[np.nonzero(ok)[0] - 1]
            self._stay = pair
        return self._stay

    def batch(self, ms, dev, evals=False):
        ms = np.sort(np.asarray(ms)); M = self.msgs[ms]; nm = len(ms)
        t0, nt, w0, nw, r0, nr, c0, nc = M[:, 0], M[:, 1], M[:, 2], M[:, 3], M[:, 4], M[:, 5], M[:, 9], M[:, 10]
        ex = lambda n: np.concatenate([[0], np.cumsum(n)[:-1]])
        tb, wb, rb, cb = ex(nt), ex(nw), ex(nr), ex(nc)
        ar = lambda a, n: np.concatenate([np.arange(x, x + y) for x, y in zip(a, n)]) if len(a) else np.zeros(0, np.int64)
        tidx, widx, ridx, cidx = ar(t0, nt), ar(w0, nw), ar(r0, nr), ar(c0, nc)
        tsh, wsh, rsh, csh = tb - t0, wb - w0, rb - r0, cb - c0
        Wr = self.wires[widx]; Rw = self.rows[ridx]
        wloc = np.repeat(np.arange(nm), nw); rloc = np.repeat(np.arange(nm), nr); cloc = np.repeat(np.arange(nm), nc)
        left = np.concatenate([np.arange(n) for n in nt]); right = np.concatenate([np.arange(n)[::-1] for n in nt])
        rec = self.rec[cidx].astype(np.int64)
        cols = [(C_STOK, tsh), (C_CUR, tsh), (C_OPEN, tsh), (C_X, wsh), (C_SWIRE, wsh), (C_ROW, rsh)]
        if rec.shape[1] > 15: cols += [(C_H, wsh), (C_HOPEN, tsh), (C_A, wsh), (C_AOPEN, tsh)]
        if rec.shape[1] > C_CX: cols += [(C_CX, wsh)]
        for col, sh in cols:
            v = rec[:, col]; rec[:, col] = np.where(v >= 0, v + sh[cloc], v)
        # soft-receiver terms and their factors
        ts = self.tstart[ms]; te = self.tstart[ms + 1]
        tid = ar(ts, te - ts); tml = np.repeat(np.arange(nm), te - ts)
        T = self.terms[tid]
        f_idx = ar(T[:, 1], T[:, 2]); f_term = np.repeat(np.arange(len(T)), T[:, 2]); f_msg = tml[f_term]
        F = self.fact[f_idx]
        g = lambda x: torch.as_tensor(np.ascontiguousarray(x)).to(dev)
        wire = Rw[:, 1] + wsh[rloc]
        out = dict(wid=g(self.toks[tidx]), left=g(left), right=g(right), post=g(self.post[tidx].astype(np.float32)), gb=g(self.gb[tidx]), ga=g(self.ga[tidx]),
                   tok0=g(tb[wloc]), wt=g(Wr[:, 3]), wtf=g(Wr[:, 4]), wdepth=g(Wr[:, 2]), wa=g(Wr[:, 5]), wamb=g(Wr[:, 7].astype(np.float32)),
                   wweight=g((M[wloc, 6] * (Wr[:, 2] > 0) * (Wr[:, 1] != -2)).astype(np.float32)),       # a context wire (depth 0, prep.py --live) or a snapshot wire (parent -2, --parity2) has no star of its own: no cosine
                   wfirst=g(self.wfirst[widx] + rsh[wloc]),
                   lastchild=g(np.where(self.lastchild[ridx] >= 0, self.lastchild[ridx] + rsh[rloc], -1)),
                   wire=g(wire), p=g(Rw[:, 2]), st=g(Rw[:, 3]), y=g(Rw[:, 4]), cw=g(np.where(Rw[:, 7] >= 0, Rw[:, 7] + wsh[rloc], -1)),
                   rec=g(rec), rweight=g(M[cloc, 6].astype(np.float32)), rarea=g(M[cloc, 7]), rmsg=g(cloc),
                   term_rec=g(T[:, 0] + csh[tml]), f_rec=g(F[:, 0] + csh[f_msg]), f_out=g(F[:, 1]), f_term=g(f_term), nmsg=nm,
                   marea=g(M[:, 7]))
        if self.crole is not None: out['crole'] = g(np.asarray(self.crole[tidx], np.float32))
        if getattr(self, 'levels', False):   # train.py --fast-levels: each depth level's rows and wires (as torch.nonzero gives them), one copy
            rdep = Wr[:, 2][wire]; mx = int(rdep.max()) if len(rdep) else 0; lvls = list(range(mx, 0, -1))
            rs = [np.nonzero(rdep == l)[0] for l in lvls]; ws = [np.nonzero(Wr[:, 2] == l)[0] for l in lvls]
            cat = g(np.concatenate(rs + ws + [np.zeros(0, np.int64)]).astype(np.int64)); o = 0; lr, lw = {}, {}
            for l, x in zip(lvls, rs): lr[l] = cat[o:o + len(x)]; o += len(x)
            for l, x in zip(lvls, ws): lw[l] = cat[o:o + len(x)]; o += len(x)
            out['levels'] = {'lvls': lvls, 'r': lr, 'w': lw, 'nr': {l: len(x) for l, x in zip(lvls, rs)}}
        if self._stay is not None:          # --one-softmax: the paired stay record of each OPEN record, local to the batch
            sp = self._stay[cidx]; out['stay_pair'] = g(np.where(sp >= 0, sp + csh[cloc], -1))
        if evals:
            es = self.estart[ms]; ee = self.estart[ms + 1]
            eid = ar(es, ee - es); eml = np.repeat(np.arange(nm), ee - es)
            E = self.evals[eid]
            q_idx = ar(E[:, 3], E[:, 4]); q_ev = np.repeat(np.arange(len(E)), E[:, 4])
            Q = self.req[q_idx]; Q = np.where(Q >= 0, Q + csh[eml[q_ev]], -1)
            out.update(ev_fam=g(E[:, 1]), ev_bucket=g(E[:, 2]), ev_msg=g(eml), q_rec=g(Q), q_ev=g(q_ev), nev=len(E))
        return out
