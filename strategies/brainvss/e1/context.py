"""brainVSS E1: the members of an open wire as they stand at a decision. One function for the training records
(prep.py --live) and for the reader (decode.py), so that every gate and every key is trained on the state it reads.

Why (ROOT-CAUSE.md, cause 1): prep.py used to describe a wire by the longest prefix of the rows of the label's FINAL
tree that were already members. A conjunct waits in its holder (at the key its coordination will take) until the
coordination opens and gathers it; in the final tree it belongs to the coordination, so the holder's record did not
show it, while the reader, which builds its context from the live state, does."""


def sub_min(S, h):
    """the first word position of the wire's subtree (10**9: no word yet)"""
    nd = S.node(h); a = min([p for p, _ in nd.words] + [10 ** 9])
    for c in nd.children: a = min(a, sub_min(S, c))
    return a


def live_members(S, h):
    """[(position, 1 for a held wire / 0 for a word, key, the word's position or the held wire's handle)]: the wire's
    own words and the wires it holds now, in the order of the text (a word before a wire that starts at the same place)"""
    nd = S.node(h)
    out = [(p, 0, k, p) for p, k in nd.words] + [(sub_min(S, c), 1, S.nodes[c].key, c) for c in nd.children]
    out.sort(key=lambda x: (x[0], x[1]))
    return out


# ---- the reader's legal moves, shared by the training records (prep.py --parity2) and the reader (decode.py), so that a
# gate is trained exactly where the reader asks it and over the options the reader allows (REVIEW-PACK.md section 4,
# items 6 and 7). Without --parity2 the reader's old rules are the same functions with parity2=False.

SINGLE_REF = {'subject', 'ellipsis', 'to'}       # reference keys that hold one value in a finished circuit

# --valid-rules (job C, E1V2.md; prep.py and decode.py set it, off by default): the reader may not build the states
# behind the invalid circuits seen on records v6. 0: off. 1: a wire holding a repeated subject or ellipsis cannot close
# (the labels never do), nor a non-relation holding a repeated to, nor anything holding a repeat after the last word;
# an ellipsis points only to a clause with a verb; a coordination's conjuncts are of one type. 2: as 1, and a relation
# holding a repeated to cannot close either (the labels do that 20 times on dev, then reopen it: 2 costs those labels).
VALID = [0]


def set_valid(level):
    VALID[0] = int(level or 0)


def dup_keys(S, h):
    """the single-valued reference keys wire h holds more than once now (children and points)"""
    nd = S.node(h)
    ks = [S.nodes[c].key for c in nd.children if S.nodes[c].key in SINGLE_REF] + [k for k, _ in getattr(nd, 'refs', []) if k in SINGLE_REF]
    return {k for k in ks if ks.count(k) > 1}


def close_ok(S, h):
    """--valid-rules: may wire h close with the repeats it holds"""
    if not VALID[0]: return True
    d = dup_keys(S, h)
    if not d: return True
    if S.p >= S.n or d & {'subject', 'ellipsis'} or VALID[0] >= 2: return False
    return S.node(h).t == 'relation'          # the labels' pattern: a relation with two to's, reopened later


def point_ok(S, key, h):
    """--valid-rules: an ellipsis names a clause that has a verb (validateSyntax: ellipsis-of-a-clause-without-verb)"""
    return not (VALID[0] and key == 'ellipsis' and not any(k == 'verb' for _, k in S.nodes[h].words))


def conjunct_type(S, h):
    """the type of coordination h's conjuncts so far (None: none yet)"""
    nd = S.node(h)
    ts = [S.nodes[c].t for c in nd.children if S.nodes[c].key == 'conjunct'] + [S.nodes[t].t for k, t in getattr(nd, 'refs', []) if k == 'conjunct']
    return ts[0] if ts else None


def conjunct_ok(S, coord, star):
    """--valid-rules: may star join coordination coord as a conjunct (validateSyntax: mixed-conjuncts)"""
    if not VALID[0] or S.node(coord).t != 'coordination': return True
    t = conjunct_type(S, coord)
    return t is None or S.nodes[star].t == t


def dup_single(S, h):
    """a single-valued reference key of wire h holds more than one star now (conjuncts waiting for their coordination:
    the late oracle leaves each finished conjunct at the key its coordination will take)"""
    ks = [S.nodes[c].key for c in S.node(h).children if S.nodes[c].key in SINGLE_REF]
    return len(ks) != len(set(ks))


def can_close(S, h):
    """the schema's declared close conditions (not learned): a nominal closes with a head, a relation with a to, a
    coordination with two conjuncts of one type, any other wire when it holds something"""
    nd = S.node(h)
    if nd.t == 'nominal': return any(k == 'head' for _, k in nd.words)
    if nd.t == 'relation': return any(S.nodes[c].key == 'to' for c in nd.children)
    if nd.t == 'coordination':
        cj = [S.nodes[c].t for c in nd.children if S.nodes[c].key == 'conjunct']
        return len(cj) >= 2 and len(set(cj)) == 1
    return bool(nd.words or nd.children)


def closable(S):
    """the wire on top can be closed at all: not the message level, nothing held aside, not empty"""
    E = S.top()
    return E.h != 'M' and not E.held and bool(S.node(E.h).words or S.node(E.h).children)


def gather_cands(S):
    """the closed stars a coordination opened on top may gather: the top's closed children (not a coordination's own
    conjuncts) and the stars held aside at the top, newest first"""
    E = S.top(); X = S.node(E.h)
    c = [x for x in X.children if S.nodes[x].status == 'closed' and not (X.t == 'coordination' and S.nodes[x].key == 'conjunct')] + list(E.held)
    c.sort(key=lambda x: -sub_min(S, x))
    return c


def close_gate(S, nopen, parity2=False):
    """how the reader treats the close of the wire on top: 'gate' (the close gate is asked), 'forced' (it closes without
    a gate), None (it cannot close). Inside the text: the gate when the wire is closable and can_close. After the last
    word: forced; with parity2 the gate is asked when a coordination could still open there (the oracle's unmarked
    coordination at the end, inside a still-open clause)"""
    if not closable(S): return None
    h = S.top().h
    if not close_ok(S, h): return None
    # parity2: a single-valued key may hold several stars during reading (conjuncts waiting for their coordination, which
    # may open later or after a reopen of the wire: the late oracle's convention); the reader's old rule refused the
    # second star instead, which made 57 dev labels unreadable. After the last word a wire with such a key must let a
    # coordination gather them before it closes, when one can open there
    if S.p < S.n: return 'gate' if can_close(S, h) else None
    if parity2 and nopen < 3 and gather_cands(S):
        if dup_single(S, h): return None          # a coordination must gather them first
        if can_close(S, h): return 'gate'
    return 'forced'


def end_asks_open(S, nopen, end_open):
    """after the last word, with nothing closable on top: is the open gate asked (else the message ends here)"""
    E = S.top()
    return not (E.h == 'M' and not E.held and not (end_open and nopen < 3 and S.node('M').children))


def open_legal(S, nopen, rp=False, can_reopen=False, parity2=False):
    """the open gate's legal options [none, nominal, relation, clause, coordination(, reopen with rp)] as the reader
    allows them; when none is legal the reader keeps 'none'"""
    at_end = S.p >= S.n; E = S.top(); h = E.h
    ok = [True] * 5
    if h == 'M' and not at_end: ok[0] = False
    if at_end and E.held: ok[0] = False
    if at_end and h != 'M' and not E.held:
        ok[1:] = [False] * 4
        if parity2: ok = [False, False, False, False, True]     # after a stay at the end: only a coordination
    if at_end and h == 'M' and not E.held: ok[1:4] = [False] * 3
    if not gather_cands(S): ok[4] = False
    if rp: ok.append(bool(can_reopen) and not at_end)
    if nopen >= 3: ok[1:] = [False] * (len(ok) - 1)
    if not any(ok): ok[0] = True
    return ok
