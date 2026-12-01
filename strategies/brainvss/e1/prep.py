"""brainVSS E1: the decision records of the book's reader, from the oracle's moves (teacher forcing).

Every labelled message's moves (oracle2.mjs, as the rVSS sets) are replayed twice with rVSS's State (imported from
strategies/rvss/model/core.py, not changed): once to get the final tree (wires and rows exactly as B1's prep.py, so that
B1's compile of S* and its kind track apply), once to walk the words as E1's reader walks them and write one record per
decision the reader takes, with the context exactly as it stands at that moment (no later member, no final origin):

  kind      what the reader decides                                           label
  PLACE     the key of the word in the open constellation (B1 route book)     key
  CHILD     where a closed constellation goes in the one below: a key, or     key | aside
            held aside (no beacon for its kind yet)
  CLAIM     after an open: does the new constellation claim a star held       key | aside
            aside, at which key (the book's backward drawing)
  CLOSE     the close gate of the open constellation before the word          1 | 0
  OPEN      the open gate of the word: open nothing, or a constellation of    none | nominal | relation | clause | coordination
            one of four types
  FORM      the close atoms of a clause (form) or a relation (ambiguity)      form
  GATHER    a coordination opens: does it gather this closed star             1 | 0
  CONJ      a gathered star in its coordination (its key is the move's)       conjunct
  ALT       a word placed in a constellation where the gold reading does not   (none: the soft receivers of the cosine)
            put it, with ALTCLOSE / ALTOPEN the gates it would take
The soft receivers: every word has a gold term (its PLACE record) weighted by the probability of the gold gate decisions
taken before it, and terms in the other open constellations where the gates could have dropped it (ALT records),
weighted by the probability of that path; the per-wire cosine then reaches the gates (DESIGN 3.5).

For measured sets (eval, and the dev split of train) every gold move gets the records it needs to be right under
teacher forcing (as rVSS counts decisions), with its family and the distance from the word to the opener of the
constellation it acts on (rVSS's buckets).

  python prep.py train <distill19s.jsonl> <stations.jsonl,...> <out prefix> --exclude fresh-f.jsonl [--workers 3]
  python prep.py eval  <fresh-f.jsonl>    <stations.jsonl,...> <out prefix>
The train set's messages whose sha1(text) is 0 mod 100 are the dev split (msgs column 8 = 1): left out of training,
used to choose settings. Writes <prefix>.npz, .vocab.json, .gaps.json, .count.json, .texts.json.
"""
import argparse, hashlib, json, os, sys
from multiprocessing import Pool
import numpy as np
sys.path.insert(0, '/home/salboaie/work/sopworlds/soplang-nlu/strategies/rvss/model')
from core import State, REFT as CORE_REFT
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from context import live_members, can_close, close_gate, end_asks_open, open_legal, point_ok, set_valid

TYP =['nominal', 'relation', 'coordination', 'clause', 'word']
XT = ['nominal', 'relation', 'coordination', 'clause', 'M']
KEYS = ['head', 'dependent', 'marker', 'negation', 'conjunction', 'verb', 'auxiliary', 'modifier', 'discourse',
        'rel', 'to', 'conjunct', 'subject', 'complement', 'ellipsis', 'top', 'aside']
TOP, ASIDE = 15, 16
DOM = {'nominal': ['head', 'dependent', 'rel'], 'relation': ['marker', 'negation', 'to'],
       'coordination': ['conjunction', 'conjunct', 'rel'],
       'clause': ['verb', 'auxiliary', 'negation', 'modifier', 'discourse', 'subject', 'complement', 'rel', 'ellipsis', 'conjunct', 'to'],
       'M': ['top']}
TFORMS = ['nominal', 'relation', 'coordination', 'clause', 'clause.imperative', 'clause.declarative', 'clause.interrogative',
          'clause.fragment', 'clause.nonfinite']
OPEN_LAB = ['none', 'nominal', 'relation', 'clause', 'coordination']
FORMS = ['none', 'ambiguous', 'imperative', 'declarative', 'interrogative', 'fragment', 'nonfinite']
KINDS = ['PLACE', 'CHILD', 'CLAIM', 'CLOSE', 'OPEN', 'FORM', 'GATHER', 'CONJ', 'ALT', 'ALTCLOSE', 'ALTOPEN', 'REOPEN', 'POINT', 'POINTC']
K = {k: i for i, k in enumerate(KINDS)}
FAM = ['place', 'close', 'open', 'claim', 'coord', 'reopen', 'point']
BUCKETS = ['0', '1', '2-3', '4-7', '8+', 'after the last word, or no wire open']
NST = 25
# record columns
C_MSG, C_KIND, C_X, C_NB, C_STOK, C_SWIRE, C_PS, C_DPOS, C_CUR, C_LAB, C_NHELD, C_ROW, C_XT, C_OPEN, C_RANK = range(15)
# E1c: the holder of X (the open constellation below it on the stack) and the next ancestor, as they stand at the decision
C_H, C_HNB, C_HDPOS, C_HXT, C_HOPEN, C_A, C_ANB, C_AXT, C_AOPEN = range(15, 24)
NCOL = 24
XNONE = 5          # holder / ancestor type when there is none
# --live (ROOT-CAUSE.md, cause 1): one more column, the wire whose rows are X's members as they stand at the decision
# (X itself when they are a prefix of its final rows, else a context wire of depth 0 written for that state); with it,
# C_NB, C_H / C_HNB and C_A / C_ANB also describe the live members (context.py, the function decode.py reads with)
C_CX = 24
# --rp (ROOT-CAUSE.md, cause 2b): rVSS's reopen and point moves. Reopen is a sixth option of the open gate (OPEN label
# REOPEN_LAB), then a choice among the closed wires that hang from the wire on top (REOPEN records, one per candidate,
# label 1 for the one reopened: the context is the candidate, as if open, and the word). Point is asked once after every
# open and its claims (POINT record on the new wire: none or one of POINT_KEYS), then a choice of the wire it points to
# (POINTC records, one per candidate of a type the key takes). Candidates are ranked newest first (rank capped at 7).
REOPEN_LAB = 5
POINT_KEYS = ['ellipsis', 'conjunct', 'subject', 'to']
POINT_T = {'ellipsis': {'clause'}, 'conjunct': {'clause', 'nominal', 'relation'}, 'subject': {'nominal', 'coordination'},
           'to': {'clause', 'nominal', 'coordination'}}
RP_MAX = 12        # at most this many candidates for a reopen or a point (newest first)
# --parity2 (records v6, REVIEW-PACK.md section 4 items 5-12): the records ask exactly what the reader asks, over the
# options it allows (context.py's close_gate / open_legal / end_asks_open, the functions decode.py calls): a stay record
# only where can_close lets the reader ask the close gate; after the last word the close gate where a coordination could
# still open; the open records carry the reader's legal options (column C_OMASK, a bit per option); a closed star's kind
# is compiled from its members as they stood when it closed (a snapshot wire, when they differ from its final rows: a
# reopened wire); the soft receivers of "close one more level" are written on the state with that close applied
C_OMASK = 25
# the key mask of model.py (resolve): a word takes a word key of its holder's domain; a closed star a key of its holder's
# domain whose reference types take its type (model.REFT: the schema's REFT plus 'top'), or 'aside' (CHILD, CLAIM)
MASK_REFT = dict(CORE_REFT, top={'clause', 'nominal', 'relation', 'coordination'})
WKEYS = {'head', 'dependent', 'marker', 'negation', 'conjunction', 'verb', 'auxiliary', 'modifier', 'discourse'}


def key_ok(xt, st, key):
    """does the key mask allow key for a star of type st ('word' for a word) in a holder of type xt (XT name)"""
    if key not in DOM[xt]: return False
    return key in WKEYS if st == 'word' else st in MASK_REFT.get(key, ())


def held_conjuncts(moves):
    """--held-conjuncts (rootcause/v7-forbidden-gold-keys.md fix 1): the late oracle opens a conjunct that a coordination
    gathers later at the coordination's key in its holder; where that key does not take the conjunct's type (a clause or
    relation at complement or subject), the intermediate state is one the reader cannot build (the key mask forbids the
    close there). Such a conjunct is opened held (aside) instead: it closes into the holder's held list and the
    coordination gathers it from there, as the reader does. The final circuit is the same. -> (moves, number rewritten)"""
    gathered = {g for m in moves if m['op'] == 'coord' for g in m['gather']}
    out, k = [], 0
    for m in moves:
        if m['op'] == 'open' and m['h'] in gathered and m['at'] != 'held' and m['t'] not in MASK_REFT.get(m['at'], ()):
            m = dict(m, at='held'); k += 1
        out.append(m)
    return out, k


SNAP_PAR = -2      # wires table: the parent column of a snapshot wire (no star of its own, no cosine)


def reopen_cands(S):
    """the closed wires a reopen can unfold from the wire on top (rVSS's closed_reachable, depth 0), newest first"""
    return sorted([h for h, d, _ in S.closed_reachable() if d == 0], key=lambda h: -h)[:RP_MAX]


def point_cands(S, key):
    """the wires the wire on top may point to with key (a type the key takes), newest first"""
    th = S.top().h
    return sorted([h for h, nd in S.nodes.items() if h != th and nd.t in POINT_T[key] and point_ok(S, key, h)], key=lambda h: -h)[:RP_MAX]


def norm(t):
    return ' '.join(t.lower().split())


def gap_atom(g):
    return g[:3] if g else ''


def form_label(t, atoms):
    d = dict((k, v) for k, v in atoms)
    if t == 'clause': return FORMS.index(d.get('form', 'declarative'))
    if t == 'relation': return 1 if d.get('attachment') == 'ambiguous' else 0
    return 0


def holder_code(S, h):
    """the constellation a closing one goes to, for its close atoms: its type and the type of its last member so far
    (a relation's ambiguity depends on where else it could hang)"""
    nd = S.node(h); last, lc = -1, 5
    for p, _ in nd.words:
        if p > last: last, lc = p, 4
    for c in nd.children:
        a = min([q for q, _ in S.nodes[c].words] + [10 ** 9])
        if a >= last and a < 10 ** 9: last, lc = a, TYP.index(S.nodes[c].t)
    return XT.index(nd.t) * 6 + lc


def final_tree(o):
    """B1's message_rows (b1/prep.py), with the maps the second replay needs"""
    S = State(o['words'], o['gaps'])
    claimed = set()
    for m in o['moves']:
        if m['op'] == 'claim': claimed.add(m['item'])
        S.apply(m)
    if not S.done(): raise ValueError('not done')
    nodes = S.nodes
    depth, start = {}, {}
    def st(h):
        if h in start: return start[h]
        nd = nodes[h]; a = min([p for p, _ in nd.words] + [st(c) for c in nd.children] + [10 ** 9])
        start[h] = a if a < 10 ** 9 else min(nd.o, S.n - 1)
        return start[h]
    order = []
    def walk(h, d):
        depth[h] = d; order.append(h)
        for c in nodes[h].children: walk(c, d + 1)
    for h in S.M.children: walk(h, 1)
    wid = {h: i for i, h in enumerate(order)}
    wires, rows, rowof, items_of = [], [], {}, {}
    for h in order:
        nd = nodes[h]
        form = dict((k, v) for k, v in nd.atoms).get('form')
        tf = nd.t + ('.' + form if form else '')
        amb = int(any(k == 'attachment' for k, _ in nd.atoms))
        par = wid[nd.parent] if nd.parent in wid else -1
        wires.append((par, depth[h], TYP.index(nd.t), TFORMS.index(tf) if tf in TFORMS else TFORMS.index(nd.t), st(h), S.opener(nd), amb))
    for h in order:
        nd = nodes[h]; X = wid[h]
        items = [(p, 4, k, -1, 0, ('w', p)) for p, k in nd.words]
        for c in nd.children:
            cn = nodes[c]; items.append((st(c), TYP.index(cn.t), cn.key, wid[c], int(c in claimed), ('c', c)))
        items.sort(key=lambda x: (x[0], x[3]))
        first = len(rows); items_of[h] = []
        for i, (p, styp, k, cw, cl, it) in enumerate(items):
            kk = KEYS.index(k) if k in DOM[nd.t] else -1
            rows.append((X, p, styp, kk, i, first + i - 1 if i else -1, cw, cl))
            rowof[(h, it)] = first + i; items_of[h].append(it)
    return wires, rows, wid, rowof, items_of


def walk_records(o, wid, rowof, items_of, want_eval, live=None, rp=False, mwire=False, parity2=False, spy=None):
    """the second replay: one record per decision of E1's reader, the soft-receiver terms, the per-move requirements.
    live = {'wires', 'rows'} (final_tree's lists, extended here): every context is the wire's members as they stand.
    spy (rootcause/parity_check.py): called as spy('rec', index, kind, h, star, rank, S, nopen) at every record,
    spy('apply', move, S) before every move is applied (also the hypothetical closes of --parity2), and
    spy('ctest', op, S, nopen) where the walk tests the close of the wire on top before an oracle move"""
    words, gaps, moves = o['words'], o['gaps'], o['moves']
    n = len(words)
    S = State(words, gaps)
    nopen = 0                 # opens (open, coord, reopen) since the last placed word, as decode.py's Hyp.nopen
    kdone = {}                # --parity2: closed wire -> its kind wire (valid while it stays closed: a closed subtree is frozen)
    hyp = [False]             # --parity2: records written on a hypothetical state (not cached)
    reop = set()              # --parity2: wires reopened so far (they close again at their key, with no CHILD decision)
    R, terms, factors, evals, reqs = [], [], [], [], []
    conflicts = {}
    def conflict(k): conflicts[k] = conflicts.get(k, 0) + 1
    fin, vcache = {}, {}
    if live is not None:
        for (X_, p_, styp_, k_, idx_, prev_, cw_, cl_) in live['rows']: fin.setdefault(X_, []).append((p_, styp_, k_, cw_))
    def ctxwire(h):
        """--live: the wire whose rows are h's members now (context.live_members, as decode.py), and their number"""
        if h == 'M':
            if not mwire: return -1, 0
            # --mwire: the message level described like a wire, its members the top wires it holds now (key top)
            L = [(pos if pos < 10 ** 9 else min(S.nodes[x].o, n - 1), TYP.index(S.nodes[x].t), TOP, kindwire(x) if parity2 else wid.get(x, -1)) for pos, isc, k, x in live_members(S, 'M') if isc]
            if not L: return -1, 0
            key = ('M', tuple(L)); v = vcache.get(key)
            if v is None:
                v = vcache[key] = len(live['wires']); live['wires'].append((-1, 0, TYP.index('clause'), TFORMS.index('clause'), 0, 0, 0))
                first = len(live['rows'])
                for i_, (p_, styp_, k_, cw_) in enumerate(L): live['rows'].append((v, p_, styp_, k_, i_, first + i_ - 1 if i_ else -1, cw_, 0))
                conflict('context wires of the message level')
            return v, len(L)
        X = wid.get(h, -2)
        if X == -2: return -1, 0
        nd = S.node(h); L = []
        for pos, isc, k, x in live_members(S, h):
            kk = KEYS.index(k) if k in DOM[nd.t] else -1
            if isc: cn = S.nodes[x]; L.append((pos if pos < 10 ** 9 else min(cn.o, n - 1), TYP.index(cn.t), kk, kindwire(x) if parity2 else wid.get(x, -1)))
            else: L.append((pos, 4, kk, -1))
        if L == fin.get(X, [])[:len(L)]: return X, len(L)
        key = (X, tuple(L)); v = vcache.get(key)
        if v is None:        # a state the final tree does not have (a conjunct waiting in its holder): its own rows
            v = vcache[key] = len(live['wires']); fw = live['wires'][X]
            live['wires'].append((-1, 0, fw[2], fw[3], fw[4], fw[5], 0))
            first = len(live['rows'])
            for i, (p_, styp_, k_, cw_) in enumerate(L): live['rows'].append((v, p_, styp_, k_, i, first + i - 1 if i else -1, cw_, 0))
            conflict('context wires (members not a prefix of the final rows)')
        return v, len(L)
    def kindwire(h):
        """--parity2: the wire whose rows give h's kind as the reader compiles it when h closes (decode.wire_kind): h's
        members as they stand, a child by its own kind wire; h's final wire when they are its final rows, else a snapshot"""
        if not parity2: return wid[h]
        nd = S.nodes[h]
        if nd.status == 'closed' and not hyp[0] and h in kdone: return kdone[h]
        X = wid[h]; L = []
        for pos, isc, k, x in live_members(S, h):
            kk = KEYS.index(k) if k in DOM[nd.t] else -1
            if isc: cn = S.nodes[x]; L.append((pos if pos < 10 ** 9 else min(cn.o, n - 1), TYP.index(cn.t), kk, kindwire(x)))
            else: L.append((pos, 4, kk, -1))
        v = X
        if L != fin.get(X, []):
            key = ('K', X, tuple(L)); v = vcache.get(key)
            if v is None:
                fw = live['wires'][X]
                d = min([fw[1]] + [live['wires'][c][1] - 1 for _, _, _, c in L if c >= 0])
                if d < 1: conflict('snapshot wire without a depth (final kind used)'); v = X
                else:
                    a0 = min([q for q, _, _, _ in L] + [10 ** 9])
                    v = vcache[key] = len(live['wires']); live['wires'].append((SNAP_PAR, d, fw[2], fw[3], a0 if a0 < 10 ** 9 else fw[4], S.opener(nd), 0))
                    first = len(live['rows'])
                    for i_, (p_, styp_, k_, cw_) in enumerate(L): live['rows'].append((v, p_, styp_, k_, i_, first + i_ - 1 if i_ else -1, cw_, 0))
                    conflict('snapshot wires (a kind compiled from members that are not the final rows)')
        if nd.status == 'closed' and not hyp[0]: kdone[h] = v
        return v
    def member(h, it):
        if it[0] == 'w': return it[1] < S.p
        c = S.nodes.get(it[1]); return c is not None and c.parent == h
    def nb_of(h):
        if h == 'M': return 0
        k = 0
        for it in items_of.get(h, []):
            if not member(h, it): break
            k += 1
        return k
    def sub_min(h):
        nd = S.node(h); a = min([p for p, _ in nd.words] + [10 ** 9])
        for c in nd.children: a = min(a, sub_min(c))
        return a
    def origin_now(h):
        if h == 'M': return 0
        a = sub_min(h)
        return a if a < 10 ** 9 else S.p
    def nheld():
        return sum(len(E.held) for E in S.stack)
    def opener_tok(h):
        return -1 if h == 'M' else S.opener(S.node(h))
    def rec(kind, h, s_tok=-1, s_wire=-1, p_s=None, label=-1, row=-1, rank=0, nb=None, org=None, sh=None, omask=None):
        X = -1 if h == 'M' else wid.get(h, -2)
        if X == -2: conflict('a wire not in the final tree'); X = -1
        if p_s is None: p_s = S.p
        if live is not None and nb is None: CX, nbv = ctxwire(h)
        else: CX, nbv = X, (nb_of(h) if nb is None else nb)
        r = [0, K[kind], X, nbv, s_tok, s_wire, p_s, p_s - (origin_now(h) if org is None else org),
             S.p, label, min(nheld(), 3), row, XT.index(S.node(h).t), opener_tok(h), rank]
        ix = next((i for i, E in enumerate(S.stack) if E.h == h), None)
        for d in (1, 2):
            if ix is not None and ix - d >= 0:
                g = S.stack[ix - d].h
                if live is not None: gw, gnb = ctxwire(g)
                else: gw, gnb = (-1 if g == 'M' else wid.get(g, -1)), nb_of(g)
                r += [gw, gnb] + ([p_s - origin_now(g)] if d == 1 else []) + [XT.index(S.node(g).t), opener_tok(g)]
            else:
                r += [-1, 0] + ([0] if d == 1 else []) + [XNONE, -1]
        if live is not None: r.append(CX)
        if parity2: r.append(omask_of(h, label) if kind in ('OPEN', 'ALTOPEN') else 0)
        R.append(r)
        if spy is not None: spy('rec', len(R) - 1, kind, h, ('c', sh) if sh is not None else ('w', s_tok if s_tok >= 0 else min(S.p, n)), rank, S, nopen)
        return len(R) - 1
    def omask_of(h, label):
        """--parity2: the reader's legal open options at this state as bits (context.open_legal); an oracle option the
        reader does not allow is added (and counted), so that training never sees an impossible label"""
        lg = open_legal(S, nopen, rp, (not last_reopen[0]) and bool(reopen_cands(S)), True)
        if 0 <= label < len(lg) and not lg[label]: conflict('oracle open option the reader does not allow (added to the mask)'); lg[label] = True
        return sum(1 << i for i, x in enumerate(lg) if x)
    last_reopen = [False]
    def closable(E):
        return E.h != 'M' and not E.held
    def apply(m):
        nonlocal nopen
        if spy is not None: spy('apply', m, S)
        if parity2 and m['op'] == 'reopen':
            for x in m['chain']: kdone.pop(x, None); reop.add(x)
        S.apply(m)
        if m['op'] in ('open', 'coord', 'reopen'): nopen += 1
        elif m['op'] == 'place': nopen = 0
        last_reopen[0] = m['op'] == 'reopen'
    def alt_close(h, at):
        """--parity2: the soft receivers' "close h one level more" state: a copy of S with h closed at the key it takes"""
        nonlocal S
        S0 = S; S = S0.clone(); S.top().at = at; hyp[0] = True
        mv = {'op': 'close', 'atoms': []}
        if spy is not None: spy('apply', mv, S)
        S.apply(mv)
        return S0
    def alt_restore(S0):
        nonlocal S
        S = S0; hyp[0] = False
    def bucket():
        E = S.top()
        if S.p >= n or E.h == 'M': return 5
        d = S.p - S.opener(S.node(E.h))
        return 0 if d <= 0 else 1 if d == 1 else 2 if d <= 3 else 3 if d <= 7 else 4
    def ev(fam, need, bk=None):
        if want_eval: evals.append((FAM.index(fam), bucket() if bk is None else bk)); reqs.append(list(need))
    child_rec = {}            # h -> its CHILD record (for the open move's requirement)
    pending_child = []        # (eval index, h): requirements resolved when h closes
    pending = []              # aside CLAIM records: required by the next gold move
    step_gates = []           # (record, outcome) of the gates taken at this word so far
    alts = []                 # (ALT record, factors) waiting for the word's PLACE
    phase = 'C'; last_stay = None
    i = 0
    while i < len(moves):
        m = moves[i]; op = m['op']; E = S.top(); h = E.h; at_end = S.p >= n
        cur = S.p
        cg = close_gate(S, nopen, True) if parity2 else None
        if spy is not None and (op == 'close' or phase == 'C') and not (op == 'claim'): spy('ctest', op, S, nopen)
        if op == 'close':
            if phase == 'O': phase = 'C'
            need = list(pending); pending = []
            if parity2 and cg is None: conflict('oracle close the reader cannot take (can_close)')
            if parity2 and cg == 'gate' and at_end:          # after the last word, where a coordination could still open
                r = rec('CLOSE', h, s_tok=n, label=1); need.append(r); step_gates.append((r, 1))
            elif (not at_end) and (cg == 'gate' or not parity2):
                if not closable(E): conflict('gold close not allowed')
                r = rec('CLOSE', h, s_tok=cur, label=1); need.append(r)
                # soft receivers: the word could have stayed in h (not closed, nothing opened)
                if cur < n:
                    a = rec('ALT', h, s_tok=cur); ao = rec('ALTOPEN', h, s_tok=cur, label=0)
                    alts.append((a, step_gates + [(r, 0), (ao, 0)]))
                step_gates.append((r, 1))
            nd = S.node(h)
            if nd.t in ('clause', 'relation'):
                need.append(rec('FORM', h, s_tok=cur, label=form_label(nd.t, m['atoms']), rank=holder_code(S, S.stack[-2].h), s_wire=kindwire(h) if parity2 else -1))
            below = S.stack[-2].h
            lab = ASIDE if E.at == 'held' else (KEYS.index(E.at) if E.at in KEYS else -1)
            row = rowof.get((below, ('c', h)), -1) if lab != ASIDE else -1
            if parity2 and h in reop:       # a reopened wire closes again at the key it had: the reader asks nothing (decode.py do_close)
                if want_eval: ev('close', need)
                apply(m); i += 1
                continue
            if lab >= 0 and lab != ASIDE and not key_ok(S.node(below).t, nd.t, KEYS[lab]): conflict('gold key the key mask forbids (CHILD)')
            cr = rec('CHILD', below, s_wire=kindwire(h), p_s=sub_min(h) if sub_min(h) < 10 ** 9 else S.p, label=lab, row=row, sh=h)
            child_rec[h] = cr
            for (ei, hh) in [x for x in pending_child if x[1] == h]: reqs[ei].append(cr)
            pending_child = [x for x in pending_child if x[1] != h]
            ev('close', need)
            apply(m); i += 1
            continue
        # any other move: the close test of the reader says "stay" first (when the gate is asked)
        if phase == 'C':
            last_stay = None
            if parity2:
                if cg == 'forced': conflict('oracle move after the last word where the reader forces a close')
                if cg == 'gate':
                    last_stay = rec('CLOSE', h, s_tok=min(cur, n), label=0); step_gates.append((last_stay, 0))
                    below = S.stack[-2] if len(S.stack) > 1 else None
                    if cur < n and below is not None and below.h != 'M':
                        # soft receivers: h closed too (at the key it takes), the word stays in the one below: written on
                        # that state, so the holder holds h and its gates are asked only where the reader asks them
                        S0 = alt_close(h, E.at); f = step_gates[:-1] + [(last_stay, 1)]
                        a = rec('ALT', below.h, s_tok=cur)
                        if close_gate(S, nopen, True) == 'gate': f.append((rec('ALTCLOSE', below.h, s_tok=cur, label=0), 0))
                        f.append((rec('ALTOPEN', below.h, s_tok=cur, label=0), 0))
                        alt_restore(S0)
                        alts.append((a, f))
            elif not at_end and closable(E) and (S.node(h).words or S.node(h).children):
                last_stay = rec('CLOSE', h, s_tok=cur, label=0); step_gates.append((last_stay, 0))
                # soft receivers: the word could have closed h too and stayed in the one below
                below = S.stack[-2] if len(S.stack) > 1 else None
                if cur < n and below is not None and below.h != 'M':
                    a = rec('ALT', below.h, s_tok=cur); f = step_gates[:-1] + [(last_stay, 1)]
                    if closable(below): f.append((rec('ALTCLOSE', below.h, s_tok=cur, label=0), 0))
                    f.append((rec('ALTOPEN', below.h, s_tok=cur, label=0), 0))
                    alts.append((a, f))
            phase = 'O'
        stay = [last_stay] if last_stay is not None else []
        last_stay = None
        need = list(pending); pending = []
        if op in ('open', 'coord'):
            lab = OPEN_LAB.index(m['t']) if op == 'open' else OPEN_LAB.index('coordination')
            if at_end and closable(E): conflict('open after the last word while a constellation can close')
            if parity2 and at_end and S.top().h == 'M' and not S.top().held and not end_asks_open(S, nopen, True): conflict('oracle open after the last word where the reader ends')
            r = rec('OPEN', h, s_tok=cur, label=lab)
            if cur < n and h != 'M':
                a = rec('ALT', h, s_tok=cur); alts.append((a, step_gates + [(r, 0)]))
            step_gates.append((r, lab))
            need += stay + [r]
            bk = bucket()
            if op == 'coord':
                X = S.node(h)
                cands = [c for c in X.children if S.nodes[c].status == 'closed' and not (X.t == 'coordination' and S.nodes[c].key == 'conjunct')]
                cands += list(E.held)
                for g in m['gather']:
                    if g not in cands: conflict('gather from a deeper entry')
                cands.sort(key=lambda c: -sub_min(c))
                for rank, c in enumerate(cands):
                    need.append(rec('GATHER', h, s_wire=kindwire(c), p_s=sub_min(c), label=int(c in m['gather']), rank=min(rank, 7), sh=c))
            apply(m); i += 1
            nh = S.top().h
            if op == 'coord':
                for g in m['gather']:
                    if not key_ok('coordination', S.nodes[g].t, 'conjunct'): conflict('gold key the key mask forbids (CONJ)')
                    rec('CONJ', nh, s_wire=kindwire(g), p_s=sub_min(g), label=KEYS.index('conjunct'), row=rowof.get((nh, ('c', g)), -1), nb=None if parity2 else 0, sh=g)
            # claims: every star held aside below the new constellation is offered to it (the backward drawing)
            claims = {}
            j = i
            while j < len(moves) and moves[j]['op'] == 'claim': claims[moves[j]['item']] = moves[j]['key']; j += 1
            held = [(hh, d) for hh, d, _ in S.held_items() if d > 0]
            cl_recs = {}
            org = origin_now(nh)
            for hh, d in held:
                k = claims.get(hh)
                lab = KEYS.index(k) if k is not None else ASIDE
                if k is not None and not key_ok(S.node(nh).t, S.nodes[hh].t, k): conflict('gold key the key mask forbids (CLAIM)')
                # --live: the new wire as the reader sees it at the offer (a coordination already holds what it gathered;
                # the distance is counted from the current word, as decode.py's ctx does for a claim)
                cl_recs[hh] = rec('CLAIM', nh, s_wire=kindwire(hh), p_s=sub_min(hh), label=lab, row=rowof.get((nh, ('c', hh)), -1) if k else -1,
                                  nb=None if live is not None else 0, org=S.p if live is not None else org, sh=hh)
            for hh in claims:
                if hh not in cl_recs: conflict('claim of a star not held below')
            pending_child.append((len(evals), nh)) if want_eval else None
            ev('coord' if op == 'coord' else 'open', need, bk)
            for jj in range(i, j):
                ev('claim', [cl_recs[moves[jj]['item']]] if moves[jj]['item'] in cl_recs else [-1])
                apply(moves[jj])
            pending = [r for hh, r in cl_recs.items() if hh not in claims]
            if rp:          # --rp: the point gate of the new wire, after its claims
                pm = moves[j] if j < len(moves) and moves[j]['op'] == 'point' and moves[j]['key'] in POINT_KEYS else None
                pr = rec('POINT', nh, s_tok=S.p, label=0 if pm is None else 1 + POINT_KEYS.index(pm['key']))
                if pm is not None:
                    cands = point_cands(S, pm['key'])
                    if pm['target'] not in cands: conflict('point target not a candidate')
                    pcs = [rec('POINTC', c, s_tok=S.p, label=int(c == pm['target']), rank=min(k, 7)) for k, c in enumerate(cands)]
                    ev('point', [pr] + pcs if pm['target'] in cands else [-1])
                    apply(pm); j += 1
            i = j
            phase = 'C'
            continue
        if op == 'claim':
            conflict('claim not right after an open'); ev('claim', [-1]); apply(m); i += 1; continue
        if op == 'reopen' and rp:      # --rp: the open gate's reopen option, then the choice of the wire reopened
            r = rec('OPEN', h, s_tok=cur, label=REOPEN_LAB)
            cands = reopen_cands(S); tg = m['chain'][-1]
            if tg not in cands: conflict('reopen target not a candidate')
            rr = [rec('REOPEN', c, s_tok=cur, label=int(c == tg), rank=min(k, 7)) for k, c in enumerate(cands)]
            ev('reopen', need + stay + [r] + rr if tg in cands else [-1])
            apply(m); i += 1; phase = 'O'; continue      # then the open gate on the wire reopened (no close in between)
        if op in ('reopen', 'point'):
            ev(op, [-1]); apply(m); i += 1; phase = 'C'; continue
        if op == 'place':
            r = rec('OPEN', h, s_tok=cur, label=0); step_gates.append((r, 0))
            row = rowof.get((h, ('w', cur)), -1)
            if m['key'] in KEYS and not key_ok(S.node(h).t, 'word', m['key']): conflict('gold key the key mask forbids (PLACE)')
            pr = rec('PLACE', h, s_tok=cur, label=KEYS.index(m['key']) if m['key'] in KEYS else -1, row=row)
            ev('place', need + stay + [r, pr])
            terms.append((pr, len(factors), len(step_gates)))
            factors.extend(step_gates)
            for a, f in alts:
                terms.append((a, len(factors), len(f))); factors.extend(f)
            step_gates, alts = [], []
            apply(m); i += 1; phase = 'C'
            continue
        raise ValueError(op)
    # after the last move: the reader's open gate at the message level says "none" (the message ends); --parity2: only
    # where the reader asks it (context.end_asks_open, as decode.py --end-open)
    if S.top().h == 'M' and (not parity2 or end_asks_open(S, nopen, True)): rec('OPEN', 'M', s_tok=n, label=0)
    if pending and want_eval and reqs: reqs[-1].extend(pending)
    for ei, hh in pending_child:
        if hh in child_rec: reqs[ei].append(child_rec[hh])
    return R, terms, factors, evals, reqs, conflicts


def proc(args):
    line, want_eval, live, rp, mwire = args[:5]; parity2 = args[5] if len(args) > 5 else False; held = args[6] if len(args) > 6 else False
    o = json.loads(line); nheld_ = 0
    if held: o['moves'], nheld_ = held_conjuncts(o['moves'])
    try:
        wires, rows, wid, rowof, items_of = final_tree(o)
        R, terms, factors, evals, reqs, conf = walk_records(o, wid, rowof, items_of, want_eval, dict(wires=wires, rows=rows) if live else None, rp, mwire, parity2)
        if nheld_: conf['conjunct opened held, not at a key that does not take its type (--held-conjuncts)'] = nheld_
    except Exception as e:
        return {'error': type(e).__name__ + ': ' + str(e)[:80], 'text': o['text']}
    return dict(o=o, wires=wires, rows=rows, R=R, terms=terms, factors=factors, evals=evals, reqs=reqs, conflicts=conf)


class Buf:
    """a growing table kept as numpy chunks (Python lists of the 26 M training records took 20+ GB): append rows, len,
    array() at the end"""
    def __init__(self, dtype=np.int64):
        self.dtype, self.chunks, self.buf, self.n = dtype, [], [], 0
    def append(self, x):
        self.buf.append(x); self.n += 1
        if len(self.buf) >= 200000: self.flush()
    def extend(self, xs):
        for x in xs: self.append(x)
    def flush(self):
        if self.buf: self.chunks.append(np.array(self.buf, self.dtype)); self.buf = []
    def __len__(self):
        return self.n
    def array(self, w=None):
        self.flush()
        a = np.concatenate(self.chunks) if self.chunks else np.zeros(0, self.dtype)
        self.chunks = []
        return a.reshape(-1, w) if w else a


def main():
    ap = argparse.ArgumentParser(); ap.add_argument('kind'); ap.add_argument('src'); ap.add_argument('stations'); ap.add_argument('out')
    ap.add_argument('--exclude', default=None); ap.add_argument('--workers', type=int, default=3); ap.add_argument('--limit', type=int, default=0)
    ap.add_argument('--live', action='store_true', help='contexts from the members as they stand at each decision (context.py, shared with decode.py), not '
                    'from the prefix of the final rows: a conjunct waiting in its holder is shown (ROOT-CAUSE.md, cause 1); records get the column C_CX')
    ap.add_argument('--mwire', action='store_true', help='with --live: the message level described like a wire (its top wires as members), so that the open '
                    'gate after the last word can see what a coordination would gather (decode.py --end-open)')
    ap.add_argument('--rp', action='store_true', help='records for rVSS\'s reopen and point moves (OPEN label REOPEN_LAB, REOPEN, POINT, POINTC records)')
    ap.add_argument('--valid-rules', type=int, default=0, help='job C (context.py VALID): the reader cannot build the states behind invalid circuits; '
                    'the records follow (no close record where a repeat forbids the close, no ellipsis point candidate without a verb). 0: off')
    ap.add_argument('--parity2', action='store_true', help='records v6 (with --live --rp --mwire): the records ask what decode.py asks over the options it allows '
                    '(context.py legality: can_close, the end-of-message close gate, the open options as column C_OMASK), closed stars\' kinds as they stood when '
                    'they closed (snapshot wires), soft receivers of "close one more level" on that state (REVIEW-PACK.md section 4, items 5-12)')
    ap.add_argument('--held-conjuncts', action='store_true', help='rootcause/v7-forbidden-gold-keys.md fix 1 (prep.held_conjuncts): a conjunct the late oracle opens at '
                    'a key that does not take its type, gathered later by a coordination, is opened held (aside) instead, as the reader can build it')
    a = ap.parse_args()
    if a.parity2: assert a.live, '--parity2 needs --live'
    set_valid(a.valid_rules)
    post = {}
    for f in a.stations.split(','):
        for l in open(f):
            o = json.loads(l); post[o['key']] = o['post']
    excl, exclN = set(), set()
    if a.exclude:
        for l in open(a.exclude):
            t = json.loads(l)['text']; excl.add(t); exclN.add(norm(t))
    count = {'lines': 0, 'kept': 0, 'excluded (fresh f text)': 0, 'excluded (same text up to case and spaces)': 0, 'replay error': 0,
             'no stations': 0, 'dev split': 0, 'conflicts': {}, 'records by kind': {}, 'errors': {}}
    lines = []
    for l in open(a.src):
        count['lines'] += 1
        t = json.loads(l)['text']
        if t in excl: count['excluded (fresh f text)'] += 1; continue
        if norm(t) in exclN: count['excluded (same text up to case and spaces)'] += 1; continue
        lines.append(l)
        if a.limit and len(lines) >= a.limit: break
    is_train = a.kind == 'train'
    dev_of = lambda t: int(hashlib.sha1(t.encode()).hexdigest()[:8], 16) % 100 == 0
    vocab, gvocab = {}, {'': 0}
    toks, gb, ga, msgs, W, RW, TERMS, FACT, EVALS, REQ = (Buf() for _ in range(10)); REC = Buf(np.int32); posts, texts = [], []
    with Pool(a.workers) as pool:
        it = pool.imap(proc, ((l, (not is_train) or dev_of(json.loads(l)['text']), a.live, a.rp, a.mwire, a.parity2, a.held_conjuncts) for l in lines), chunksize=64)
        for res in it:
            if 'error' in res:
                count['replay error'] += 1; count['errors'][res['error'][:40]] = count['errors'].get(res['error'][:40], 0) + 1; continue
            o = res['o']; n = len(o['words'])
            mi = len(msgs); w0 = len(W); t0 = len(toks); r0 = len(RW); c0 = len(REC); f0 = len(FACT); e0 = len(EVALS)
            for kk, v in res['conflicts'].items(): count['conflicts'][kk] = count['conflicts'].get(kk, 0) + v
            key = '\u0001'.join(o['words']); pp = post.get(key)
            P = np.zeros((n + 1, NST), np.float16)
            if pp is None or len(pp) != n: count['no stations'] += 1
            else:
                for q, lst in enumerate(pp):
                    for j, v in lst: P[q, j] = v
            posts.append(P)
            for w in o['words'] + ['</s>']: toks.append(vocab.setdefault(w, len(vocab)))
            g = o['gaps']
            for q in range(n + 1):
                gb.append(gvocab.setdefault(gap_atom(g[q]), len(gvocab)))
                ga.append(gvocab.setdefault(gap_atom(g[q + 1]) if q + 1 <= n else '', len(gvocab)))
            weight = 3 if o.get('origin') in ('judge', 'written') else 1
            area = 1 if (o.get('origin') == 'general' or o.get('area') == 'general') else 0
            dev = int(is_train and dev_of(o['text'])); count['dev split'] += dev
            msgs.append((t0, n + 1, w0, len(res['wires']), r0, len(res['rows']), weight, area, dev, c0, len(res['R']), e0, len(res['evals'])))
            texts.append(o['text'])
            for par, d, t, tf, s, op, amb in res['wires']: W.append((mi, par if par < 0 else w0 + par, d, t, tf, s, op, amb))     # -1 none, SNAP_PAR a snapshot
            for X, p, styp, k, idx, prev, cw, cl in res['rows']:
                RW.append((mi, w0 + X, p, styp, k, idx, -1 if prev < 0 else r0 + prev, -1 if cw < 0 else w0 + cw, cl))
            for r in res['R']:
                r = list(r); r[C_MSG] = mi
                if r[C_X] >= 0: r[C_X] += w0
                if r[C_STOK] >= 0: r[C_STOK] += t0
                if r[C_SWIRE] >= 0: r[C_SWIRE] += w0
                r[C_CUR] += t0
                if r[C_ROW] >= 0: r[C_ROW] += r0
                if r[C_OPEN] >= 0: r[C_OPEN] += t0
                for cw_, co_ in ((C_H, C_HOPEN), (C_A, C_AOPEN)):
                    if r[cw_] >= 0: r[cw_] += w0
                    if r[co_] >= 0: r[co_] += t0
                if len(r) > C_CX and r[C_CX] >= 0: r[C_CX] += w0
                REC.append(r); kn = KINDS[r[C_KIND]]; count['records by kind'][kn] = count['records by kind'].get(kn, 0) + 1
            for (rc, fs, fn) in res['terms']: TERMS.append((rc + c0, fs + f0, fn))
            for (rc, oc) in res['factors']: FACT.append((rc + c0, oc))
            for (fam, bk), need in zip(res['evals'], res['reqs']):
                EVALS.append((mi, fam, bk, len(REQ), len(need)))
                REQ.extend([(x + c0) if x >= 0 else -1 for x in need])
            count['kept'] += 1
    count.update(wires=len(W), rows=len(RW), tokens=len(toks), records=len(REC), terms=len(TERMS), factors=len(FACT), evals=len(EVALS))
    np.savez(a.out + '.npz', msgs=msgs.array(13), wires=W.array(8), rows=RW.array(9), toks=toks.array(), gb=gb.array(), ga=ga.array(),
             post=np.concatenate(posts), rec=REC.array(NCOL + int(a.live) + int(a.parity2)), terms=TERMS.array(3), fact=FACT.array(2),
             evals=EVALS.array(5), req=REQ.array())
    json.dump(list(vocab), open(a.out + '.vocab.json', 'w'))
    json.dump(list(gvocab), open(a.out + '.gaps.json', 'w'))
    json.dump(texts, open(a.out + '.texts.json', 'w'))
    json.dump(count, open(a.out + '.count.json', 'w'), indent=1)
    print(json.dumps(count))


if __name__ == '__main__':
    main()
