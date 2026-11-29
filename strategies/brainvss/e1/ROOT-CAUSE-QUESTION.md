You are an expert in vector-symbolic architectures (VSA / HRR / FHRR phasors: binding, bundling, cleanup, capacity),
in transition-based and span-based parsing, and in debugging learned systems. You cannot read files or run commands
here: everything you need is in this message. Answer in prose, in English, with exact references to the code excerpts
and the counts below. Be critical: say what the data supports, what it does not, and what further measurement would
settle an open point.

# 1. What is asked

brainVSS E1c is a syntax reader built on a VSA. It reads a message word by word and writes a "circuit": typed wires
(clause, nominal, relation, coordination) with keyed slots; wires hold other wires. On held-out messages it groups words
into wires much worse than another reader, rVSS, which uses the same stars (vectors), the same moves and the same
explicit stack. We want the FUNDAMENTAL CAUSE of E1c's grouping errors (not a list of correlations), and a fix. The
design follows a book ("Meaning as a Path": a route book of drawings that vote, cleanup, a beacon, condensing a closed
wire into a star, gates for open and close, stars held aside). The book is the owner's own and may change; a change to
the design must be stated as a proposal.

Please give:
1. The fundamental cause or causes of the grouping gap between E1c and rVSS, each with the evidence from the counts and
   the code below, and your estimate of how many of the lost messages each one explains.
2. For each of the owner's three hypotheses (section 2): CONFIRMED, REFUTED or UNDECIDED, with the argument and the counts
   or code lines that decide it; if undecided, the exact measurement that would decide it.
3. Anything in the code excerpts that is a defect (a mismatch between what is trained and what is read, a wrong
   normalisation, a leak, an unsupported case), with the lines.
4. One or two concrete fixes, in order of expected gain per effort, with what to measure to know they worked. Say for
   each whether it stays inside the book's design or changes it.

# 2. The owner's hypotheses (to confirm or refute, one by one)

- **H1. Vector cleanup or normalisation may be wrong in reading.** This would make the stack and gate signals noisy.
- **H2. Reading may compose more by bundling than the star compile used for validation does.** The text star compiled
  from the formalisation (the label's circuit) lands close to the correct circuit, which suggests the compile is right.
  So some constellation drawing in reading may add an extra bundle that hurts.
- **H3. Multiple opens or closes at one word may be discovered badly.** Why does rVSS do better: what is different in
  its mechanism (its view, its stack representation, its action set)?

# 3. The setting

Vectors are FHRR phasors, D = 1024: binding is the elementwise product, bundling the sum, `phase` (written
`x / |x|` in the code) brings a sum back to unit modulus, similarity is Re<x, y> / D, cleanup is the nearest item of a
list. "Star" = vector; "constellation" = one wire's bundle; "kind" = a learned soft category of a word (64 kind stars).

**The moves** (shared by both readers; the label's moves come from a static oracle that turns a circuit into moves):
`open` (a wire of a type, with `at` = the key it will take in its holder, or `held` = held aside), `coord` (open a
coordination and gather stars already built as its conjuncts), `claim` (a newly opened wire takes a star held aside,
at a key), `place` (the current word at a key of the wire on top), `close` (the wire on top, with its close atoms:
clause form, relation ambiguity), `reopen` and `point` (rVSS only; E1 does not have them; 114 of 2,581 labels need one).
A stack of open wires is kept explicitly (a Python list) by both readers; the message level is `M`.

The oracle's conventions ("late": every wire opens at its own first evidence):
`strategies/rvss/hierarchy-checks/v2/oracle2.mjs`, lines 6-20:
```js
// Two sets of opening conventions:
//   base (as ../oracle.mjs): relation opens at min(first own word, start of its `to`); coordination at
//        min(first own word, start of conjunct 2), taking only its FIRST conjunct; claims only from the held
//        list of the constellation it opens in.
//   late ("decide late, move the stars"): every wire opens at its own evidence:
//        nominal / clause at its first own word (a verbless fragment wraps at the token after its words);
//        relation at its first own word (marker or negation), else (no marker) at the opener of its `to`;
//        coordination at its first own word (the conjunction), else at the token after its last conjunct.
//        Before a coordination opens, every conjunct takes the coordination's place (key) in its holder;
//        COORD then gathers all conjuncts already built (closed siblings or held items) and moves them in.
//        A relation that opens after its `to` claims it like any held item. Claims come from any held list
//        on the stack.
// Moves (with arguments; h = the star's index in the atlas, in opening order):
//   {op:'open', t, at: key|'held', h}  {op:'coord', h, at, gather:[h...]}  {op:'claim', item:h, key}
//   {op:'place', key}  {op:'close', atoms:[[key, value]...]}  {op:'reopen', chain:[h...]}  {op:'point', key, target:h}
```
The executor of the moves (both readers use this `State`):
`strategies/rvss/model/core.py`, lines 60-72:
```python
class Node:
    __slots__ = ('h', 't', 'o', 'words', 'atoms', 'refs', 'parent', 'key', 'status', 'children', 'first')
    def __init__(self, h, t, o):
        self.h, self.t, self.o = h, t, o
        self.words, self.atoms, self.refs, self.children = [], [], [], []
        self.parent, self.key, self.status, self.first = None, None, 'open', None


class Entry:
    __slots__ = ('h', 'held', 'at')
    def __init__(self, h, at):
        self.h, self.held, self.at = h, [], at

```
`strategies/rvss/model/core.py`, lines 107-163:
```python
    def node(self, h):
        return self.M if h == 'M' else self.nodes[h]

    def top(self):
        return self.stack[-1]

    def opener(self, nd):
        """the token that shows a constellation: its first own word, else its first child's, else where it opened"""
        if nd.first is not None: return nd.first
        best = None
        for c in nd.children:
            q = self.opener(self.nodes[c])
            if q is not None and (best is None or q < best): best = q
        return best if best is not None else min(nd.o, self.n - 1)

    def detach(self, h):
        nd = self.nodes[h]
        if nd.parent is not None:
            self.node(nd.parent).children.remove(h); nd.parent = None; nd.key = None; return
        for E in self.stack:
            if h in E.held: E.held.remove(h); return
        raise ValueError('star %s not found' % h)

    def attach(self, h, parent, key):
        nd = self.nodes[h]; nd.parent = parent; nd.key = key; self.node(parent).children.append(h)

    # ---- the moves (as replay in oracle2.mjs)
    def apply(self, m):
        op = m['op']
        if op == 'open':
            h = m['h']; self.nodes[h] = Node(h, m['t'], self.p); self.stack.append(Entry(h, m['at']))
        elif op == 'coord':
            h = m['h']; self.nodes[h] = Node(h, 'coordination', self.p); self.stack.append(Entry(h, m['at']))
            for g in m['gather']: self.detach(g); self.attach(g, h, 'conjunct')
        elif op == 'claim':
            self.detach(m['item']); self.attach(m['item'], self.top().h, m['key'])
        elif op == 'place':
            nd = self.node(self.top().h); nd.words.append((self.p, m['key']))
            if nd.first is None: nd.first = self.p
            self.p += 1; self.since_place = -1; self.closed_now = set()
        elif op == 'close':
            e = self.stack.pop()
            if e.held: raise ValueError('closed with held items')
            nd = self.nodes[e.h]; nd.atoms = [list(a) for a in m['atoms']]; nd.status = 'closed'; self.last_closed = e.h; self.closed_now.add(e.h)
            if e.at == 'held': self.top().held.append(e.h)
            else: self.attach(e.h, self.top().h, e.at)
        elif op == 'reopen':
            for h in m['chain']:
                nd = self.nodes[h]; key = nd.key; self.detach(h); nd.status = 'open'; self.stack.append(Entry(h, key))
        elif op == 'point':
            self.node(self.top().h).refs.append((m['key'], m['target']))
        self.hist.append(label_of(m))
        self.since_place += 1

    def done(self):
        return self.p == self.n and len(self.stack) == 1 and not self.stack[0].held

```
Per word, the label's moves are: some closes, then opens (with claims), then the place. Counts on the 2,581 held-out
messages ("fresh f", 27,232 words), written C = close, O = open, K = coord, c = claim, P = place, R = reopen, p = point:
`OP` 11,866 words (43.6%), `P` 8,768 (32.2%), `COcP` 1,193, `COP` 1,089, `CP` 1,031, `OOP` 641, `CCOP` 396, `CCCOP` 295,
`CKP` 188, `COOcP` 171, `CCCCOP` 160, `CCOOP` 151, `CCCCCOP` 122, `COOP` 99, `CCCKP` 98, `CCP` 84, `CCCP` 79, `OcP` 79,
`CCCCCKP` 58, ... (110 patterns). By (leading closes, opens) at a word: 0 closes: 8,769 with 0 opens, 12,001 with 1,
650 with 2; 1 close: 1,031 / 2,513 / 336; 2 closes: 85 / 473 / 169; 3+ closes: 130 / 959 / 115.

# 4. rVSS (the reader that works better): its view, its scoring, its action set

One softmax over ALL moves at every step (45 labels: `place:<key>`, `close:<atoms>`, `open:<type>:<at>`, `coord:<at>`,
`claim:<key>`, `reopen`, `point:<key>`; the key a new wire takes in its holder is part of the open label, chosen when
it opens). One close per step; several closes at a word are several steps. Scoring, from its model file:
`strategies/rvss/model/net.py`, lines 3-13:
```python
VSA model (rvss): kinds are a soft cleanup of a permutation-coded window of fixed word stars against C
learned kind stars (DESIGN 5.7); every term of a view is atom (x) Z_s^offset (x) kind(token); the terms of
each part are bundled; three parts are bound with the kind of the incoming word (cur x word, parent x word,
aside x word); every decision is scored by parts against P learned prototypes per outcome
(score = sum_part u_part (1/beta) log sum_j exp(beta sim(V_part, P_m,part,j)), DESIGN 8.5); a choice
among stars scores each candidate's bundle, bound with the kind of the deciding constellation's opener and
of the incoming word, against learned choice stars (DESIGN 8.6). Phases are the parameters.

Control (logreg): a logistic regression over the same terms as symbolic features (atom, offset, the
lowercased word form and its last three letters), and the same conjunctions with the incoming word.
"""
```
Its view of the state (terms = atom, offset, token; the held-out rVSS uses view version 2, so no condensed stars):
`strategies/rvss/model/core.py`, lines 205-252:
```python
    def view(self):
        T = []; p, n = self.p, self.n
        add = T.append
        def off(q):
            return max(-OFFCLIP, min(OFFCLIP, p - q))
        for d in ((-2, -1, 0, 1, 2) if VIEW['version'] == 1 else (-3, -2, -1, 0, 1, 2, 3, 4)):
            q = p + d
            if 0 <= q < n: add((P_WORD, 'w%d' % d, NOFF, q))
            else: add((P_WORD, 'w%d:none' % d, NOFF, -1))
        if p < n:
            add((P_WORD, 'gap-before:' + gap_atom(self.gaps[p]), NOFF, -1))
            add((P_WORD, 'gap-after:' + gap_atom(self.gaps[p + 1]), NOFF, -1))
            add((P_WORD, 'pos:%d' % min(p, 6), NOFF, -1))
            add((P_WORD, 'left:%d' % min(n - p, 6), NOFF, -1))
        else:
            add((P_WORD, 'end', NOFF, -1)); add((P_WORD, 'gap-end:' + gap_atom(self.gaps[n]), NOFF, -1))
        E = self.top(); X = self.node(E.h)
        self._wire(T, P_CUR, E, X, off, full=True)
        if len(self.stack) > 1:
            E2 = self.stack[-2]; self._wire(T, P_PAR, E2, self.node(E2.h), off, full=False)
        else: add((P_PAR, 'none', NOFF, -1))
        held = self.held_items()
        for h, d, _ in held[:6]:
            nd = self.nodes[h]; add((P_ASIDE, 'held:%s:%d' % (nd.t, min(d, 3)), off(self.opener(nd)), self.opener(nd)))
        add((P_ASIDE, 'nheld:%d' % min(len(held), 4), NOFF, -1))
        if self.last_closed is not None:
            nd = self.nodes[self.last_closed]
            where = 'held' if nd.parent is None else nd.key
            add((P_LAST, 'last:%s:%s' % (nd.t, where), off(self.opener(nd)), self.opener(nd)))
            add((P_LAST, 'last-status:%s' % nd.status, NOFF, -1))
        else: add((P_LAST, 'last:none', NOFF, -1))
        h = self.hist
        add((P_HIST, 'h1:' + (h[-1] if h else '^'), NOFF, -1))
        add((P_HIST, 'h12:' + '|'.join(h[-2:]), NOFF, -1))
        add((P_HIST, 'since:%d' % min(self.since_place, 5), NOFF, -1))
        add((P_STACK, 'depth:%d' % min(len(self.stack), 8), NOFF, -1))
        add((P_STACK, 'stack:' + '/'.join(self.node(e.h).t for e in self.stack[-3:]), NOFF, -1))
        if VIEW['version'] >= 2 and len(self.stack) > 2:
            G = self.node(self.stack[-3].h)
            if G.t != 'M':
                og = self.opener(G); add((P_STACK, 'grand:' + G.t, off(og), og))
                for q, k in G.words[-2:]: add((P_STACK, 'grand-word:' + k, off(q), q))
        if VIEW['version'] >= 3:
            if X.t != 'M': self._star(T, P_CSTAR, X)
            else: add((P_CSTAR, 'star:none', NOFF, -1))
            if self.last_closed is not None: self._star(T, P_LSTAR, self.nodes[self.last_closed])
            else: add((P_LSTAR, 'star:none', NOFF, -1))
        return T
```
`strategies/rvss/model/core.py`, lines 261-280:
```python
    def _wire(self, T, part, E, X, off, full):
        add = T.append
        add((part, 'type:' + X.t, NOFF, -1))
        if X.t == 'M':
            add((part, 'mtops:%d' % min(len(X.children), 3), NOFF, -1)); return
        o = self.opener(X)
        add((part, 'opener:' + X.t, off(o), o))
        add((part, 'at:%s:%s' % (X.t, E.at), NOFF, -1))
        filled = set()
        for q, k in X.words[-6:] if full else X.words[-3:]:
            add((part, 'word:' + k, off(q), q)); filled.add(k)
        for _, k in X.words: filled.add(k)
        for c in X.children[-5:] if full else X.children[-2:]:
            nd = self.nodes[c]; oc = self.opener(nd)
            add((part, 'child:%s:%s' % (nd.key, nd.t), off(oc), oc))
        for c in X.children: filled.add(self.nodes[c].key)
        for k, _ in X.refs: filled.add('ref-' + k)
        for k in sorted(filled): add((part, 'filled:%s:%s' % (X.t, k), NOFF, -1))
        add((part, 'size:%d' % min(len(X.words) + len(X.children), 5), NOFF, -1))
        if E.held: add((part, 'has-held:%d' % min(len(E.held), 3), NOFF, -1))
```
Trained by cross-entropy on the oracle's moves (teacher forcing, then roll-in), 8 epochs, kinds from the same window
mechanism as E1 (64 kind stars, a second level, station-HMM posteriors). No lexical identity beyond the kinds.

# 5. brainVSS E1c: how it reads (the decoder)

At every word s, and once after the last word: (1) the close gate of the wire X on top: close, or stay (a binary
decision; if it closes, the wire below becomes the top and its close gate is asked for the same word, and so on);
a closing wire gets its close atoms and its place in the wire below (a key, or held aside) by the route book's cleanup
of its condensed kind star; (2) the open gate of s in the wire on top: nothing, or open a nominal / relation / clause /
coordination (a new wire is offered the stars held aside; a coordination gathers closed stars by a gather gate), then
back to (1); (3) s is placed in the wire on top at the route book's key. The key a wire takes in its holder is chosen
when it CLOSES (rVSS: when it opens). At most 3 opens per word.
`strategies/brainvss/e1/decode.py`, lines 101-175:
```python
    def sub_min(self, S, h):
        nd = S.node(h); a = min([p for p, _ in nd.words] + [10 ** 9])
        for c in nd.children: a = min(a, self.sub_min(S, c))
        return a

    def origin(self, S, h):
        if h == 'M': return 0
        a = self.sub_min(S, h)
        return a if a < 10 ** 9 else S.p

    def members(self, H, h):
        S = H.S; nd = S.node(h); out = []
        for p, k in nd.words: out.append((p, 0, k, self.ksw[p], self.stepw[p]))
        for c in nd.children:
            kc = H.kind[c]; out.append((self.sub_min(S, c), 1, S.nodes[c].key, kc[1], kc[2]))
        out.sort(key=lambda x: (x[0], x[1]))
        return out

    def ctx(self, H, h, s, kind, rank=0):
        """one record's context: h the constellation tested ('M' or a node), s ('w', position) or ('c', node)"""
        m = self.m; S = H.S; D = self.D
        xt = XT.index(S.node(h).t)
        if s[0] == 'w':
            ks = self.ksw[s[1]]; pis = self.pi[s[1]]; piYs = torch.zeros(m.KC.shape[0]); st = 4; p_s = s[1]
        else:
            piY, ks, _ = H.kind[s[1]]; pis = torch.zeros(self.pi.shape[1]); piYs = piY; st = TYP.index(S.nodes[s[1]].t); p_s = self.sub_min(S, s[1])
        mem = self.members(H, h) if h != 'M' else []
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
            out['child_X'] = self.view(H, h, p_s, mem)['child']
            ix = next((i for i, E in enumerate(S.stack) if E.h == h), None)
            for d_, sfx in ((1, '_H'), (2, '_A')):
                g = S.stack[ix - d_].h if ix is not None and ix - d_ >= 0 else None
                v = self.view(H, g, p_s)
                out.update({'xt' + sfx: v['xt'], 'ko' + sfx: v['ko'], 'empty' + sfx: v['empty'], 'child' + sfx: v['child']})
                if sfx == '_H': out.update(kprev_H=v['last'], Rprev_H=v['Rprev'], dprev_H=v['dprev'], dpos_H=v['dpos'], pathpre_H=v['pathpre'])
                else: out['last_A'] = v['last']
            out.update(kn1=self.kap[min(cur + 1, self.n)], kn2=self.kap[min(cur + 2, self.n)], gate=kind == 'PLACE')
            if m.coord:
                ch = [x for x in mem if x[1] == 1]
                out.update(lcks_X=ch[-1][3] if ch else self.ones, kcur=self.kap[cur], isgather=kind == 'GATHER', coordrec=kind in ('PLACE', 'GATHER'))
        return out

    def view(self, H, g, p_s, mem=None):
        """the state of an open constellation g ('M', a node, or None) for the E1c gates"""
        m = self.m; S = H.S; D = self.D
        if g is None:
            return dict(xt=XNONE, ko=self.ones, last=self.ones, Rprev=self.ones, dprev=0, dpos=0, pathpre=torch.zeros(D),
                        empty=torch.zeros(NK, dtype=torch.bool), child=self.ones)
        xt = XT.index(S.node(g).t)
        if mem is None: mem = self.members(H, g) if g != 'M' else []
        filled = torch.zeros(NK, dtype=torch.bool)
        for x in mem: filled[KI[x[2]]] = True
        ch = [x for x in mem if x[1] == 1]
        return dict(xt=xt, ko=self.kap[S.opener(S.node(g))] if g != 'M' else self.ones,
                    last=mem[-1][3] if mem else self.ones, Rprev=m.R[KI[mem[-1][2]]] if mem else self.ones,
                    dprev=p_s - mem[-1][0] if mem else 0, dpos=p_s - self.origin(S, g),
                    pathpre=self.thT[min(xt, 4)] + (torch.stack([x[4] for x in mem]).sum(0) if mem else torch.zeros(D)),
                    empty=m.dom6[xt] & ~filled, child=ch[-1][3] * m.R[KI[ch[-1][2]]] if ch else self.ones)
```
`strategies/brainvss/e1/decode.py`, lines 195-206:
```python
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
```
`do_close` (the closing wire's condensed kind star, its close atoms, its place in the wire below):
`strategies/brainvss/e1/decode.py`, lines 218-226:
```python
    def do_close(self, H, branch):
        """close the top: its form, its kind star, its place below (key or aside). Returns successor hyps."""
        S = H.S; E = S.top(); h = E.h; nd = S.node(h); m = self.m
        mem = self.members(H, h); aY = self.sub_min(S, h)
        with torch.no_grad():
            terms = torch.stack([m.R[KI[x[2]]] * m.Zs(torch.tensor([x[0] - aY]))[0] * x[3] for x in mem]).sum(0, keepdim=True)
            piY = m.const_kind(terms)[0]
        t = nd.t
        ksY = m.T[TYP.index(t)] * (piY.to(torch.complex64) @ self.KC); stepY = piY @ m.thPC
```
`strategies/brainvss/e1/decode.py`, lines 249-271:
```python
        H.kind[h] = (piY, ksY, stepY)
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
```
`do_open` (trimmed to the plain path: `alt` and `branch_atoms` belong to another experiment):
`strategies/brainvss/e1/decode.py`, lines 273-291:
```python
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
```
`strategies/brainvss/e1/decode.py`, lines 295-300:
```python
        else:
            mv = {'op': 'open', 't': t, 'at': 'top', 'h': nh}
        S.apply(mv); G.openidx[nh] = len(G.moves); G.moves.append(mv)
        held = [(hh, d) for hh, d, _ in S.held_items() if d > 0]
        if held:
            lp, _ = self.run([self.ctx(G, nh, ('c', hh), 'CLAIM') for hh, d in held])
```
The walk over one word:
`strategies/brainvss/e1/decode.py`, lines 330-398:
```python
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
                    if h == 'M' and not E.held: H.done = True; out.append(H); continue
                    todo.append((H, 'O')); continue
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
                todo.append((H, 'O')); continue
            # phase O: the open gate of the word (or of the end) in the constellation on top, then place
            s = ('w', min(S.p, n))
            lp, gates = self.run([self.ctx(H, h, s, 'PLACE')])
            ol = gates[0, 1:6].clone()
            if h == 'M' and not at_end: ol[0] = -1e9
            if at_end and E.held: ol[0] = -1e9
            if at_end and h != 'M' and not E.held: ol[1:] = -1e9
            X = S.node(h)
            cands = [c for c in X.children if S.nodes[c].status == 'closed' and not (X.t == 'coordination' and S.nodes[c].key == 'conjunct')] + list(E.held)
            if not cands: ol[4] = -1e9
            if H.nopen >= 3: ol[1:] = -1e9
            if ol.max() < -1e8: ol[0] = 0.0
            lo = torch.log_softmax(ol, -1)
            best = float(lo.max())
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
                        mv = {'op': 'place', 'key': KEYS[ki]}; G.S.apply(mv); G.moves.append(mv); G.nopen = 0
                        out.append(G)
                else:
                    G = H.clone()
                    if self.joint and not at_end: G.raw += float(lo[i]) if self.jnorm else float(ol[i])
                    else: G.logp += float(lo[i])
                    todo += [(K, 'C') for K in self.do_open(G, OPEN_LAB[i], force_claim=at_end)]
            if len(todo) > 4 * beam:
                todo.sort(key=lambda x: x[0].logp + x[0].raw); todo = todo[-4 * beam:]
```
# 6. brainVSS E1c: the model (what every gate and every key sees)

`core()` scores one context (X = the wire tested, s = the incoming star). `gates` is one vector of 7 numbers read three
ways: [0] close X before s; [1:6] open gate (none, nominal, relation, clause, coordination); [6] gather.
`strategies/brainvss/e1/model.py`, lines 52-60:
```python
class GateMem(nn.Module):
    """a key-value memory over pair codes whose values are gate numbers (attention over M learned key stars)"""
    def __init__(self, D, M, nout):
        super().__init__(); self.Q = nn.Parameter(torch.rand(M, D) * 6.283); self.V = nn.Parameter(torch.zeros(M, nout))
        self.beta = nn.Parameter(torch.tensor(20.0)); self.D = D
    def forward(self, q):
        a = torch.softmax(self.beta * (q @ polar(self.Q).conj().T).real / math.sqrt(self.D), -1)
        return a @ self.V

```
Kinds (soft cleanup of the word's window against 64 learned kind stars; `kap` is the kind star used everywhere, `pi` its posterior):
`strategies/brainvss/e1/model.py`, lines 152-180:
```python
    def kinds(self, wid, left, right, post, gb, ga):
        """kinds of a run of messages' tokens (left/right: tokens to the message's start/end)"""
        hv = post.to(torch.complex64) @ self.Hs
        n = len(wid); ar = torch.arange(n, device=wid.device)
        x = self.lamg[0] * self.G[gb][:, self.rho[2]] + self.lamg[1] * self.G[ga][:, self.rho[4]]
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

    def const_kind(self, terms):
        """terms: (n, D) the members' R_key (x) Zs(p - a_Y) (x) kind, summed per constellation by the caller -> pi over the
        64 constellation kinds"""
        ck = (terms / terms.abs().clamp_min(1e-6))[:, self.cperm]
        return torch.softmax(self.beta_c * (ck @ self._pol('KC').conj().T).real / self.D, -1)

```
`strategies/brainvss/e1/model.py`, lines 182-277:
```python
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
        Dr = [self.A(q1), self.B(q2) * c['Rprev']]
        step = c['pis'] @ self.thP + c['piYs'] @ self.thPC
        Dr.append(polar(c['pathpre'] + step))
        back = torch.zeros_like(q1); cl = torch.nonzero(c['claimed'] > 0)[:, 0]
        if len(cl): back = back.index_copy(0, cl, self.Lm(q1[cl]))
        Dr.append(back)
        att = torch.softmax(self.beta_b * (tX * self.Zs(c['dpos']) @ self._pol('QB').conj().T).real / math.sqrt(D), -1)
        wk = self.b[c['xt']] + att @ self.VB
        bv = (c['empty'].float() * wk).to(torch.complex64) @ self.R
        Dr.append(bv if self.beacon_raw else bv / bv.abs().clamp_min(1e-6))
        Dr = torch.stack(Dr, 1)
        oh_x = nn.functional.one_hot(c['xt'], 5).float(); oh_s = nn.functional.one_hot(c['st'], 5).float()
        g = torch.softmax(self.g(torch.cat([c['pis'], c['piYs'], oh_x, oh_s], 1)), -1)
        addr = (g.to(torch.complex64)[:, :, None] * Dr).sum(1)
        addr = addr / addr.abs().clamp_min(1e-6)
        sim = (addr @ self.R.conj().T).real / math.sqrt(D)
        logits = (self.beta * sim).masked_fill(~c['allowed'], -1e9)
        return logits, addr, Dr, g, q1, q2, tX, qs

    def summary(self, xt, ko, last, child, empty, j):
        """a wire's state as one star: role stars bound to its type, opener kind, last member, last condensed child (bound
        to its key) and beacon (its empty keys), normalised, bound to the depth star j; zero when there is no wire"""
        bv = empty.float().to(torch.complex64) @ self.R
        bv = torch.where(empty.any(1)[:, None], bv / bv.abs().clamp_min(1e-6), torch.zeros_like(bv))
        s = self.ROLE[0] * self.TX6[xt] + self.ROLE[1] * ko + self.ROLE[2] * last + self.ROLE[3] * child + self.ROLE[4] * bv
        s = s / s.abs().clamp_min(1e-6) * self.DEPTH[j]
        return s * (xt != XNONE)[:, None]

    def coord_gates(self, c):
        ci = torch.nonzero(c['coordrec'])[:, 0]
        out = torch.zeros(len(c['xt']), NG, device=c['ks'].device)
        if not len(ci): return out
        ig = c['isgather'][ci][:, None]
        A = torch.where(ig, c['ks'][ci], c['lcks_X'][ci])
        Bk = torch.where(ig, c['kcur'][ci], c['ks'][ci] * self.T[4].conj())
        return out.index_copy(0, ci, self.G6(A * Bk[:, self.qperm] * c['kn1'][ci][:, self.rho[5]]))

    def stack_gates(self, c, tX, qs):
        D = self.D; gi = torch.nonzero(c['gate'])[:, 0]
        out = torch.zeros(len(c['xt']), NG, device=qs.device)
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
        for dest in ('X', 'H'):
            sfx = '' if dest == 'X' else '_H'
            xt = cc['xt' + sfx]; ok = xt != XNONE; xtc = torch.where(ok, xt, torch.full_like(xt, 4))
            base = dict(ko=cc['ko' + sfx], kprev=cc['kprev' + sfx], Rprev=cc['Rprev' + sfx], dpos=cc['dpos' + sfx], dprev=cc['dprev' + sfx],
                        pathpre=cc['pathpre' + sfx], empty=cc['empty' + sfx] & ok[:, None], pis=cc['pis'], piYs=torch.zeros_like(cc['piYs']),
                        claimed=torch.zeros_like(cc['claimed']), xt=xtc)
            for tau in (4, 0, 1, 3):
                al = (self.dom[xtc] & (self.wkey[None] if tau == 4 else self.comp[tau][None])) & ok[:, None]
                d = dict(base, ks=self.T[tau] * kap_s, st=torch.full_like(xtc, tau), allowed=al)
                lg, _, Dr, _, _, _, _, _ = self.route(d)
                valid = al.any(1)
                lsm = torch.log_softmax(lg, -1); top = lsm.topk(2, -1).values
                best = top[:, 0]; marg = (top[:, 0] - top[:, 1]).clamp(max=10)
                ds = ((Dr @ Rc).real.masked_fill(~al[:, None, :], -10)).max(-1).values.clamp(min=-1)
                f = torch.cat([best[:, None] / 5, marg[:, None] / 5, ds], 1) * valid[:, None]
                feats.append(f)
        g = g + self.gs(torch.cat(feats, 1))
        return out.index_copy(0, gi, g)
```
# 7. brainVSS E1c: how it is trained (the records)

Teacher forcing on the oracle's moves: every decision of the reader along the label's path is one record with its
context; losses: gate cross-entropies (close: binary; open: 5-way; gather: binary), key cross-entropy of every
placement, close-atom cross-entropy, and the per-wire cosine 1 - cos(C~_X, C*_X) with soft receivers. E1 README, on
the contexts: "contexts as they stand at each decision: members are the longest prefix of the constellation's final
rows already members (B3's leak fix), origins and openers from the state at that moment". The records are written by
`prep.py`: first the label's FINAL tree (wires and their rows = members in order), then a second replay that walks the
words as the reader does:
`strategies/brainvss/e1/prep.py`, lines 94-135:
```python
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

```
`strategies/brainvss/e1/prep.py`, lines 137-182:
```python
def walk_records(o, wid, rowof, items_of, want_eval):
    """the second replay: one record per decision of E1's reader, the soft-receiver terms, the per-move requirements"""
    words, gaps, moves = o['words'], o['gaps'], o['moves']
    n = len(words)
    S = State(words, gaps)
    R, terms, factors, evals, reqs = [], [], [], [], []
    conflicts = {}
    def conflict(k): conflicts[k] = conflicts.get(k, 0) + 1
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
    def rec(kind, h, s_tok=-1, s_wire=-1, p_s=None, label=-1, row=-1, rank=0, nb=None, org=None):
        X = -1 if h == 'M' else wid.get(h, -2)
        if X == -2: conflict('a wire not in the final tree'); X = -1
        if p_s is None: p_s = S.p
        r = [0, K[kind], X, nb_of(h) if nb is None else nb, s_tok, s_wire, p_s, p_s - (origin_now(h) if org is None else org),
             S.p, label, min(nheld(), 3), row, XT.index(S.node(h).t), opener_tok(h), rank]
        ix = next((i for i, E in enumerate(S.stack) if E.h == h), None)
        for d in (1, 2):
            if ix is not None and ix - d >= 0:
                g = S.stack[ix - d].h; gw = -1 if g == 'M' else wid.get(g, -1)
                r += [gw, nb_of(g)] + ([p_s - origin_now(g)] if d == 1 else []) + [XT.index(S.node(g).t), opener_tok(g)]
            else:
                r += [-1, 0] + ([0] if d == 1 else []) + [XNONE, -1]
        R.append(r); return len(R) - 1
    def closable(E):
        return E.h != 'M' and not E.held
```
`strategies/brainvss/e1/prep.py`, lines 195-298:
```python
    phase = 'C'; last_stay = None
    i = 0
    while i < len(moves):
        m = moves[i]; op = m['op']; E = S.top(); h = E.h; at_end = S.p >= n
        cur = S.p
        if op == 'close':
            if phase == 'O': phase = 'C'
            need = list(pending); pending = []
            if not at_end:
                if not closable(E): conflict('gold close not allowed')
                r = rec('CLOSE', h, s_tok=cur, label=1); need.append(r)
                # soft receivers: the word could have stayed in h (not closed, nothing opened)
                if cur < n:
                    a = rec('ALT', h, s_tok=cur); ao = rec('ALTOPEN', h, s_tok=cur, label=0)
                    alts.append((a, step_gates + [(r, 0), (ao, 0)]))
                step_gates.append((r, 1))
            nd = S.node(h)
            if nd.t in ('clause', 'relation'):
                need.append(rec('FORM', h, s_tok=cur, label=form_label(nd.t, m['atoms']), rank=holder_code(S, S.stack[-2].h)))
            below = S.stack[-2].h
            lab = ASIDE if E.at == 'held' else (KEYS.index(E.at) if E.at in KEYS else -1)
            row = rowof.get((below, ('c', h)), -1) if lab != ASIDE else -1
            cr = rec('CHILD', below, s_wire=wid[h], p_s=sub_min(h) if sub_min(h) < 10 ** 9 else S.p, label=lab, row=row)
            child_rec[h] = cr
            for (ei, hh) in [x for x in pending_child if x[1] == h]: reqs[ei].append(cr)
            pending_child = [x for x in pending_child if x[1] != h]
            ev('close', need)
            S.apply(m); i += 1
            continue
        # any other move: the close test of the reader says "stay" first (when the gate is asked)
        if phase == 'C':
            last_stay = None
            if not at_end and closable(E) and (S.node(h).words or S.node(h).children):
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
                    need.append(rec('GATHER', h, s_wire=wid[c], p_s=sub_min(c), label=int(c in m['gather']), rank=min(rank, 7)))
            S.apply(m); i += 1
            nh = S.top().h
            if op == 'coord':
                for g in m['gather']:
                    rec('CONJ', nh, s_wire=wid[g], p_s=sub_min(g), label=KEYS.index('conjunct'), row=rowof.get((nh, ('c', g)), -1), nb=0)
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
                cl_recs[hh] = rec('CLAIM', nh, s_wire=wid[hh], p_s=sub_min(hh), label=lab, row=rowof.get((nh, ('c', hh)), -1) if k else -1, nb=0, org=org)
            for hh in claims:
                if hh not in cl_recs: conflict('claim of a star not held below')
            pending_child.append((len(evals), nh)) if want_eval else None
            ev('coord' if op == 'coord' else 'open', need, bk)
            for jj in range(i, j):
                ev('claim', [cl_recs[moves[jj]['item']]] if moves[jj]['item'] in cl_recs else [-1])
                S.apply(moves[jj])
            pending = [r for hh, r in cl_recs.items() if hh not in claims]
            i = j
            phase = 'C'
            continue
        if op == 'claim':
            conflict('claim not right after an open'); ev('claim', [-1]); S.apply(m); i += 1; continue
        if op in ('reopen', 'point'):
            ev(op, [-1]); S.apply(m); i += 1; phase = 'C'; continue
        if op == 'place':
            r = rec('OPEN', h, s_tok=cur, label=0); step_gates.append((r, 0))
            row = rowof.get((h, ('w', cur)), -1)
            pr = rec('PLACE', h, s_tok=cur, label=KEYS.index(m['key']) if m['key'] in KEYS else -1, row=row)
            ev('place', need + stay + [r, pr])
            terms.append((pr, len(factors), len(step_gates)))
            factors.extend(step_gates)
            for a, f in alts:
                terms.append((a, len(factors), len(f))); factors.extend(f)
            step_gates, alts = [], []
```
How a batch of records becomes the context tensors of `core()` (training; `b['wfirst']` = first row of a wire, rows = the final tree's members in order, `nb` = the record's member count):
`strategies/brainvss/e1/model.py`, lines 286-371:
```python
    def child_kinds(self, b, kap):
        """B1's kind track, bottom-up with the label's keys: every wire's constellation kind (NW, CK)"""
        dev = kap.device; D = self.D
        X, p, st, cw, y = b['wire'], b['p'], b['st'], b['cw'], b['y']
        NW = len(b['wt']); KCc = polar(self.KC)
        piY = torch.zeros(NW, KCc.shape[0], device=dev)
        rdepth = b['wdepth'][X]; ischild = cw >= 0; dpos = p - b['wa'][X]
        for lvl in range(int(rdepth.max().item()), 0, -1):
            r = torch.nonzero(rdepth == lvl)[:, 0]
            if not len(r): continue
            kw = self.T[4] * kap[b['tok0'][X[r]] + p[r]]
            kc = self.T[st[r].clamp_max(3)] * (piY[cw[r].clamp_min(0)].to(torch.complex64) @ KCc)
            ks = torch.where(ischild[r][:, None], kc, kw)
            term = self.R[y[r].clamp_min(0)] * self.Zs(dpos[r]) * ks * (y[r] >= 0)[:, None]
            Kx = torch.zeros(NW, D, dtype=torch.complex64, device=dev).index_add(0, X[r], term)
            wl = torch.nonzero(b['wdepth'] == lvl)[:, 0]
            piY = piY.index_copy(0, wl, self.const_kind(Kx[wl]))
        return piY

    def resolve(self, b, kap, pi, piY):
        """the per-record context tensors of a batch (teacher forcing: the label's keys and members)"""
        rec = b['rec']; dev = rec.device; D = self.D
        X = rec[:, C_X]; isM = X < 0; Xc = X.clamp_min(0)
        xt = rec[:, C_XT]; kind = rec[:, C_KIND]
        stok, swire = rec[:, C_STOK], rec[:, C_SWIRE]; isword = swire < 0
        KCc = polar(self.KC); CK = KCc.shape[0]
        piYc = piY[swire.clamp_min(0)]
        st = torch.where(isword, torch.full_like(xt, 4), b['wt'][swire.clamp_min(0)])
        ks = torch.where(isword[:, None], self.T[4] * kap[stok.clamp_min(0)], self.T[st.clamp_max(3)] * (piYc.to(torch.complex64) @ KCc))
        pis = pi[stok.clamp_min(0)] * isword[:, None]
        piYs = piYc * (~isword)[:, None]
        op = rec[:, C_OPEN]
        ko = torch.where((op >= 0)[:, None], kap[op.clamp_min(0)], torch.ones(1, D, dtype=torch.complex64, device=dev))
        # rows: star kinds, steps, keys
        rch = b['cw'] >= 0; rtok = b['tok0'][b['wire']] + b['p']
        piYr = piY[b['cw'].clamp_min(0)]
        ks_row = torch.where(rch[:, None], self.T[b['st'].clamp_max(3)] * (piYr.to(torch.complex64) @ KCc), self.T[4] * kap[rtok])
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
        if self.stack:
            ones = torch.ones(1, D, dtype=torch.complex64, device=dev)
            lc = b['lastchild']
            def view(W, nb, xtw, opw, p_s):
                isw = (W >= 0) & (nb > 0); Wc = W.clamp_min(0); wf_ = b['wfirst'][Wc]; pr = (wf_ + nb - 1).clamp_min(0); h_ = isw[:, None]
                last = torch.where(h_, ks_row[pr], ones)
                l = torch.where(isw, lc[pr], torch.full_like(pr, -1)); hl = (l >= 0)[:, None]
                child = torch.where(hl, ks_row[l.clamp_min(0)] * self.R[y[l.clamp_min(0)].clamp_min(0)], ones)
                fil = torch.where(h_, (co[pr] - co[wf_] + oh[wf_]) > 0.5, torch.zeros(1, NK, dtype=torch.bool, device=dev))
                emp = self.dom6[xtw] & ~fil
                ko_ = torch.where((opw >= 0)[:, None], kap[opw.clamp_min(0)], ones)
                return dict(ko=ko_, last=last, Rprev=torch.where(h_, self.R[y[pr].clamp_min(0)], ones), dprev=torch.where(isw, p_s - b['p'][pr], torch.zeros_like(nb)),
                            pathpre=self.thT[xtw.clamp_max(4)] + torch.where(h_, cs[pr] - cs[wf_] + step_row[wf_], torch.zeros(1, D, device=dev)), empty=emp, child=child)
            p_s = rec[:, C_PS]
            vX = view(X, nb, xt, op, p_s); vH = view(rec[:, C_H], rec[:, C_HNB], rec[:, C_HXT], rec[:, C_HOPEN], p_s)
            vA = view(rec[:, C_A], rec[:, C_ANB], rec[:, C_AXT], rec[:, C_AOPEN], p_s)
            cur = rec[:, C_CUR]; n1 = torch.where(b['right'][cur] >= 1, cur + 1, cur); n2 = torch.where(b['right'][n1] >= 1, n1 + 1, n1)
            gate = (kind == K['CLOSE']) | (kind == K['OPEN']) | (kind == K['ALTCLOSE']) | (kind == K['ALTOPEN'])
            out.update(child_X=vX['child'], xt_H=rec[:, C_HXT], ko_H=vH['ko'], kprev_H=vH['last'], Rprev_H=vH['Rprev'], dprev_H=vH['dprev'],
                       dpos_H=rec[:, C_HDPOS], pathpre_H=vH['pathpre'], empty_H=vH['empty'], child_H=vH['child'],
                       xt_A=rec[:, C_AXT], ko_A=vA['ko'], last_A=vA['last'], empty_A=vA['empty'], child_A=vA['child'],
                       kn1=kap[n1], kn2=kap[n2], gate=gate)
            if self.coord:
                lcr = torch.where(has, lc[prow], torch.full_like(prow, -1))
                isg = kind == K['GATHER']
                out.update(lcks_X=torch.where((lcr >= 0)[:, None], ks_row[lcr.clamp_min(0)], ones), kcur=kap[cur], isgather=isg, coordrec=gate | isg)
        return out
```
The training forward (gates, soft receivers, the reading's constellation C~_X against the compiled C*_X):
`strategies/brainvss/e1/train.py`, lines 33-55:
```python
def compile_star(model, b):
    """B1's compile of the label, bottom-up: every wire's condensed star c*(Y) and C*_X (no gradient)"""
    D = model.D; dev = b['y'].device
    X, p, cw, y = b['wire'], b['p'], b['cw'], b['y']
    NW = len(b['wt']); ischild = cw >= 0; ok = (y >= 0)[:, None]
    tok = b['tok0'][X] + p
    with torch.no_grad():
        cstar = torch.zeros(NW, D, dtype=torch.complex64, device=dev)
        Tr = torch.where(ischild[:, None], model.TF[b['wtf'][cw.clamp_min(0)]], model.T[4].expand(len(X), D))
        Zr = model.Z(p - b['wa'][X])
        rdepth = b['wdepth'][X]
        E = torch.zeros(len(X), D, dtype=torch.complex64, device=dev)
        for lvl in range(int(rdepth.max().item()), 0, -1):
            r = torch.nonzero(rdepth == lvl)[:, 0]
            star = torch.where(ischild[r][:, None], cstar[cw[r].clamp_min(0)], model.W[b['wid'][tok[r]]])
            E[r] = Tr[r] * Zr[r] * star * ok[r]
            C = torch.zeros(NW, D, dtype=torch.complex64, device=dev).index_add(0, X[r], model.R[y[r].clamp_min(0)] * E[r])
            wl = torch.nonzero(b['wdepth'] == lvl)[:, 0]
            C = C[wl] + b['wamb'][wl][:, None] * model.AMB
            cstar[wl] = (C / C.abs().clamp_min(1e-6))[:, model.cperm]
        Cs = torch.zeros(NW, D, dtype=torch.complex64, device=dev).index_add(0, X, model.R[y.clamp_min(0)] * E) + b['wamb'][:, None] * model.AMB
    return cstar, Cs

```
`strategies/brainvss/e1/train.py`, lines 65-103:
```python
def forward(model, b, want_cos=True):
    kap, pi = model.kinds(b['wid'], b['left'], b['right'], b['post'], b['gb'], b['ga'])
    piY = model.child_kinds(b, kap)
    c = model.resolve(b, kap, pi, piY)
    logits, addr, gates, Dr, g = model.core(c)
    rec = b['rec']; kind = rec[:, C_KIND]
    out = dict(kap=kap, pi=pi, piY=piY, c=c, logits=logits, addr=addr, gates=gates)
    ol = gates[:, 1:6].masked_fill(~open_mask(b), -1e9); out['open'] = ol
    fr = torch.nonzero(kind == K['FORM'])[:, 0]
    X = rec[fr, C_X].clamp_min(0); op = rec[fr, C_OPEN]
    out['form_idx'] = fr
    out['form'] = model.form(piY[X], pi[rec[fr, C_CUR]], pi[op.clamp_min(0)] * (op >= 0)[:, None], c['empty'][fr], rec[fr, C_XT], rec[fr, C_RANK].long())
    # soft receivers: log-probability of each term's gate path
    cl = gates[:, 0]
    fo, frec = b['f_out'], b['f_rec']
    isclose = (kind[frec] == K['CLOSE']) | (kind[frec] == K['ALTCLOSE'])
    lp_close = torch.where(fo == 1, nn.functional.logsigmoid(cl[frec]), nn.functional.logsigmoid(-cl[frec]))
    lp_open = torch.log_softmax(ol[frec], -1).gather(1, fo.clamp(0, 4)[:, None])[:, 0]
    lpf = torch.where(isclose, lp_close, lp_open)
    tlw = torch.zeros(len(b['term_rec']), device=cl.device).index_add(0, b['f_term'], lpf)
    out['term_w'] = tlw.exp()
    if want_cos:
        cstar, Cs = compile_star(model, b)
        NW = len(b['wt'])
        wrec = torch.zeros(len(rec), device=cl.device)
        gold = ((kind == K['CHILD']) | (kind == K['CLAIM']) | (kind == K['CONJ'])) & (rec[:, C_ROW] >= 0)
        wrec = wrec + gold.float()
        wrec = wrec.index_put((b['term_rec'],), out['term_w'], accumulate=True)
        sel = torch.nonzero((wrec > 0) & (rec[:, C_X] >= 0))[:, 0]
        Xs = rec[sel, C_X]; sw = rec[sel, C_SWIRE]; isw = sw < 0
        star = torch.where(isw[:, None], model.W[b['wid'][rec[sel, C_STOK].clamp_min(0)]], cstar[sw.clamp_min(0)])
        Ty = torch.where(isw[:, None], model.T[4].expand(len(sel), -1), model.TF[b['wtf'][sw.clamp_min(0)]])
        E = Ty * model.Z(rec[sel, C_PS] - b['wa'][Xs]) * star
        Ct = torch.zeros(NW, model.D, dtype=torch.complex64, device=cl.device).index_add(0, Xs, wrec[sel].to(torch.complex64)[:, None] * addr[sel] * E)
        Ct = Ct + b['wamb'][:, None] * model.AMB
        cos = (Ct * Cs.conj()).sum(1).real / (Ct.abs().pow(2).sum(1).sqrt() * Cs.abs().pow(2).sum(1).sqrt()).clamp_min(1e-6)
        out['cos'] = cos
    return out

```
E1c = E1 (2 epochs) + 2 epochs fine-tuning (`e1b`) + 1 epoch with the stack parts (`--stack`: G3, G4, G5, `gs`).
3.3 M learned parameters. `consistency.py` checked that the decoder's open-gate scores equal the training forward's on the
label's moves of 5 messages, at the words that are placed (max difference 0.0012). Mean per-wire cosine of the reading's
C~_X to the compiled C*_X under teacher forcing: 0.897 (E1c), 0.77 (e1b), 0.55 (E1, 2 epochs); B1 (keys only, grouping
given) 0.63.

# 8. The measured gap (fresh f: 2,581 messages never trained on by either reader)

Each message at its first failing level (E1c decoded with beam 8; rVSS with beam 4; rVSS's circuits turned into moves by
the same oracle):

| First failing level | held-out rVSS | E1c |
| --- | ---: | ---: |
| wire count wrong | 13.7% (too many 5.7, too few 8.0) | 23.9% (too many 10.0, too few 13.9) |
| same count, boundaries wrong | 12.1% | 15.5% |
| grouping right, a wire type wrong | 0.1% | 0.2% |
| grouping and types right, a key wrong | 0.5% | 2.3% |
| all right | 73.1% | 58.1% |

Other facts: with the label's grouping given, E1's keys reach the goal in 90.6% of messages (rVSS 86.6%). Under teacher
forcing E1c has every move of a message right in 53.4% of messages; free running (greedy) it is exact in 52.1%.

**Teacher forcing, moves right, by family** (a move is right when every record it needs is right; fresh f; the bucket is
the distance in words from the current word to the opener of the wire on top; "end/M" = after the last word, or no wire
open):

| move | bucket | n | E1c | held-out rVSS |
| --- | --- | ---: | ---: | ---: |
| all | all | 66,844 | 0.963 | 0.980 |
| place | all | 27,232 | 0.9735 | 0.9901 |
| close | all | 18,822 | 0.9589 | 0.9752 |
| close | 1 | 3,108 | 0.9768 | 0.9900 |
| close | 2-3 | 4,222 | 0.9408 | 0.9555 |
| close | 4-7 | 2,370 | 0.9371 | 0.9603 |
| close | 8+ | 710 | 0.8803 | 0.9352 |
| close | end/M | 8,412 | 0.9741 | 0.9873 |
| open | all | 18,164 | 0.9606 | 0.9713 |
| open | 2-3 | 3,598 | 0.9405 | 0.9647 |
| open | 4-7 | 1,234 | 0.889 | 0.9084 |
| open | 8+ | 566 | 0.9081 | 0.8887 |
| claim | all | 1,932 | 0.986 | 0.9943 |
| coord | all | 562 | 0.8238 | 0.9235 |
| coord | 1 | 8 | 0.75 | 0.75 |
| coord | 2-3 | 93 | 0.9462 | 0.828 |
| coord | 4-7 | 67 | 0.9104 | 0.791 |
| coord | 8+ | 34 | 0.8529 | 0.8824 |
| coord | end/M | 360 | 0.775 | 0.9806 |
| reopen, point | all | 132 | 0 (not built) | 0.79 |

E1c's own records under teacher forcing: close gate right 97.61% of 34,636 (96.46% where the label closes, 98.10% where
it stays); open gate 99.09% of 48,539 (99.69% where nothing opens, 98.11% where something opens, type included); a closed
wire's place or aside 99.48%; claims 97.88%; close atoms 95.58%; gather 98.49%; word keys 97.87%.

# 9. Where the free-running readings first leave the label (our measurement for this question)

Method: every message's moves are cut per word. The reader is compared with the label word by word on the "skeleton"
(the operations, the types of what opens, which stars are claimed or gathered, whether a closed star is held aside; not
the keys, close atoms or holder key). The first word whose skeleton differs is the first grouping divergence. "Reached"
= words the reader reached with the skeleton still right; hazard = first divergences / reached.

Messages with the whole skeleton right: E1c 1,550 of 2,581 (60.1%), rVSS 1,898 (73.5%). First divergences: E1c 1,031,
rVSS 683.

**By kind of first divergence** (messages):

| Kind | E1c | rVSS |
| --- | ---: | ---: |
| closes too few (stays in a wire the label closes), then the same opens as the label | 224 | 169 |
| closes too many (closes a wire the label keeps open), then the same opens as the label | 212 | 102 |
| closes too many (closes a wire the label keeps open), and other opens | 139 | 85 |
| opens too few (places where the label opens) | 126 | 105 |
| closes too few (stays in a wire the label closes), and other opens | 97 | 51 |
| type of what opens | 79 | 46 |
| opens too many (opens where the label places) | 77 | 63 |
| label needs reopen or point | 39 | 16 |
| closed star held aside vs placed (same closes) | 24 | 11 |
| claims, gathers or closes after an open | 14 | 24 |
| no reading | 0 | 11 |

("closes too few" = at this word the reader closes fewer wires than the label; "then the same opens" = after its closes
it opens the same types as the label, so the same material is attached at another level.)

**Hazard by what the label does at the word** (first divergences / words reached, in the words of the message; the
moves after the last word are apart: E1c 29 / 1,579, rVSS 32 / 1,930):

| Label at the word | E1c | rVSS | ratio |
| --- | ---: | ---: | ---: |
| all words | 1002 / 20145 = 4.97% | 651 / 22475 = 2.90% | 1.71 |
| closes 0 wires | 420 / 15885 = 2.64% | 280 / 17718 = 1.58% | 1.67 |
| closes 1 wires | 344 / 3147 = 10.93% | 176 / 3388 = 5.19% | 2.11 |
| closes 2 wires | 103 / 427 = 24.12% | 94 / 518 = 18.15% | 1.33 |
| closes 3+ wires | 135 / 686 = 19.68% | 101 / 851 = 11.87% | 1.66 |
| opens 0 wires | 204 / 7148 = 2.85% | 103 / 8156 = 1.26% | 2.26 |
| opens 1 wires | 615 / 12097 = 5.08% | 413 / 13316 = 3.10% | 1.64 |
| opens 2 wires | 183 / 900 = 20.33% | 135 / 1003 = 13.46% | 1.51 |
| 0 closes, 0 opens | 140 / 6177 = 2.27% | 71 / 7081 = 1.00% | 2.27 |
| 0 closes, 1 opens | 179 / 9226 = 1.94% | 150 / 10101 = 1.49% | 1.30 |
| 0 closes, 2 opens | 101 / 482 = 20.95% | 59 / 536 = 11.01% | 1.90 |
| 1 closes, 0 opens | 50 / 858 = 5.83% | 17 / 922 = 1.84% | 3.17 |
| 1 closes, 1 opens | 261 / 2030 = 12.86% | 140 / 2184 = 6.41% | 2.01 |
| 1 closes, 2 opens | 33 / 259 = 12.74% | 19 / 282 = 6.74% | 1.89 |
| 2 closes, 0 opens | 5 / 44 = 11.36% | 7 / 69 = 10.14% | 1.12 |
| 2 closes, 1 opens | 70 / 285 = 24.56% | 59 / 338 = 17.46% | 1.41 |
| 2 closes, 2 opens | 28 / 98 = 28.57% | 28 / 111 = 25.23% | 1.13 |
| 3+ closes, 0 opens | 9 / 69 = 13.04% | 8 / 84 = 9.52% | 1.37 |
| 3+ closes, 1 opens | 105 / 556 = 18.88% | 64 / 693 = 9.24% | 2.04 |
| 3+ closes, 2 opens | 21 / 61 = 34.43% | 29 / 74 = 39.19% | 0.88 |

| Stack depth before the word | E1c | rVSS | ratio |
| --- | ---: | ---: | ---: |
| 0 open wires | 56 / 2581 = 2.17% | 44 / 2581 = 1.70% | 1.28 |
| 1 open wires | 153 / 5769 = 2.65% | 105 / 6096 = 1.72% | 1.54 |
| 2 open wires | 349 / 5839 = 5.98% | 177 / 6305 = 2.81% | 2.13 |
| 3 open wires | 128 / 2562 = 5.00% | 77 / 3108 = 2.48% | 2.02 |
| 4 open wires | 163 / 2006 = 8.13% | 109 / 2466 = 4.42% | 1.84 |
| 5 open wires | 69 / 809 = 8.53% | 68 / 1065 = 6.38% | 1.34 |
| 6+ open wires | 84 / 579 = 14.51% | 71 / 854 = 8.31% | 1.75 |

| Type of the wire on top | E1c | rVSS | ratio |
| --- | ---: | ---: | ---: |
| M | 56 / 2581 = 2.17% | 44 / 2581 = 1.70% | 1.28 |
| clause | 139 / 5154 = 2.70% | 120 / 5592 = 2.15% | 1.26 |
| coordination | 1 / 179 = 0.56% | 0 / 324 = 0.00% | 56.00 |
| nominal | 797 / 10152 = 7.85% | 480 / 11490 = 4.18% | 1.88 |
| relation | 9 / 2079 = 0.43% | 7 / 2488 = 0.28% | 1.54 |

**Leading closes at the first divergence, label -> reader** (messages; in the words):

| label -> reader | E1c | rVSS |
| --- | ---: | ---: |
| 0 -> 0 | 246 | 157 |
| 0 -> 1 | 132 | 78 |
| 0 -> 2 | 18 | 19 |
| 0 -> 3 | 21 | 13 |
| 0 -> 4 | 2 | 1 |
| 0 -> 5+ | 1 | 1 |
| 1 -> 0 | 187 | 116 |
| 1 -> 1 | 63 | 35 |
| 1 -> 2 | 48 | 10 |
| 1 -> 3 | 19 | 11 |
| 1 -> 4 | 16 | 3 |
| 1 -> 5+ | 11 | 1 |
| 2 -> 0 | 35 | 36 |
| 2 -> 1 | 7 | 3 |
| 2 -> 2 | 8 | 16 |
| 2 -> 3 | 27 | 18 |
| 2 -> 4 | 13 | 11 |
| 2 -> 5+ | 13 | 10 |
| 3 -> 0 | 43 | 25 |
| 3 -> 1 | 1 | 3 |
| 3 -> 2 | 15 | 4 |
| 3 -> 3 | 8 | 13 |
| 3 -> 4 | 8 | 3 |
| 3 -> 5+ | 8 | 0 |
| 4 -> 0 | 6 | 2 |
| 4 -> 1 | 1 | 1 |
| 4 -> 2 | 2 | 15 |
| 4 -> 3 | 4 | 2 |
| 4 -> 4 | 4 | 7 |
| 4 -> 5+ | 6 | 4 |
| 5+ -> 0 | 3 | 1 |
| 5+ -> 2 | 0 | 2 |
| 5+ -> 3 | 0 | 4 |
| 5+ -> 4 | 17 | 5 |
| 5+ -> 5+ | 9 | 10 |

**The close decisions one by one along the label's path.** At a word where the label closes k wires, a reader that closes
one wire at a time takes k + 1 close decisions: "close" for the wires 0..k-1 from the top, then "stay" for wire k. For
every word reached with the skeleton right, each decision is right or wrong for the reader (wrong / asked):

| Decision index at the word, label | E1c | rVSS | ratio |
| --- | ---: | ---: | ---: |
| 0 | close | 274 / 4260 = 6.43% | 180 / 4757 = 3.78% | 1.70 |
| 0 | stay | 174 / 13304 = 1.31% | 112 / 15137 = 0.74% | 1.77 |
| 1 | close | 9 / 1026 = 0.88% | 7 / 1305 = 0.54% | 1.63 |
| 1 | stay | 94 / 1895 = 4.96% | 25 / 2147 = 1.16% | 4.28 |
| 2 | close | 17 / 632 = 2.69% | 21 / 819 = 2.56% | 1.05 |
| 2 | stay | 53 / 296 = 17.91% | 39 / 372 = 10.48% | 1.71 |
| 3 | close | 4 / 320 = 1.25% | 6 / 382 = 1.57% | 0.80 |
| 3 | stay | 16 / 126 = 12.70% | 3 / 203 = 1.48% | 8.58 |
| 4+ | close | 20 / 313 = 6.39% | 9 / 368 = 2.45% | 2.61 |
| 4+ | stay | 9 / 107 = 8.41% | 9 / 146 = 6.16% | 1.37 |

| Index, label, type of the wire asked | E1c | rVSS | ratio |
| --- | ---: | ---: | ---: |
| 0 | close | clause | 24 / 339 = 7.08% | 21 / 370 = 5.68% | 1.25 |
| 0 | close | nominal | 250 / 3911 = 6.39% | 159 / 4367 = 3.64% | 1.76 |
| 0 | stay | clause | 12 / 4815 = 0.25% | 16 / 5222 = 0.31% | 0.81 |
| 0 | stay | coordination | 0 / 179 = 0.00% | 0 / 323 = 0.00% | 0.00 |
| 0 | stay | nominal | 162 / 6241 = 2.60% | 96 / 7123 = 1.35% | 1.93 |
| 0 | stay | relation | 0 / 2069 = 0.00% | 0 / 2469 = 0.00% | 0.00 |
| 1 | close | clause | 6 / 165 = 3.64% | 3 / 184 = 1.63% | 2.23 |
| 1 | close | coordination | 1 / 6 = 16.67% | 1 / 67 = 1.49% | 11.19 |
| 1 | close | relation | 2 / 855 = 0.23% | 3 / 1054 = 0.28% | 0.82 |
| 1 | stay | clause | 46 / 1664 = 2.76% | 9 / 1849 = 0.49% | 5.63 |
| 1 | stay | coordination | 0 / 37 = 0.00% | 2 / 45 = 4.44% | 0.00 |
| 1 | stay | relation | 48 / 161 = 29.81% | 14 / 217 = 6.45% | 4.62 |
| 2 | close | clause | 2 / 217 = 0.92% | 4 / 257 = 1.56% | 0.59 |
| 2 | close | nominal | 15 / 312 = 4.81% | 17 / 420 = 4.05% | 1.19 |
| 2 | close | relation | 0 / 103 = 0.00% | 0 / 140 = 0.00% | 0.00 |
| 2 | stay | clause | 12 / 180 = 6.67% | 7 / 245 = 2.86% | 2.33 |
| 2 | stay | nominal | 39 / 109 = 35.78% | 31 / 116 = 26.72% | 1.34 |
| 3+ | close | clause | 2 / 221 = 0.90% | 2 / 253 = 0.79% | 1.14 |
| 3+ | close | nominal | 21 / 154 = 13.64% | 11 / 191 = 5.76% | 2.37 |
| 3+ | close | relation | 0 / 243 = 0.00% | 2 / 286 = 0.70% | 0.00 |
| 3+ | stay | clause | 10 / 172 = 5.81% | 3 / 260 = 1.15% | 5.05 |

| "Stay" decisions: index, and what the word then does | E1c | rVSS | ratio |
| --- | ---: | ---: | ---: |
| 0 | opens clause | 0 / 373 = 0.00% | 0 / 431 = 0.00% | 0.00 |
| 0 | opens nominal | 5 / 4848 = 0.10% | 6 / 5454 = 0.11% | 0.91 |
| 0 | opens relation | 46 / 1428 = 3.22% | 45 / 1641 = 2.74% | 1.18 |
| 0 | opens relation+clause | 20 / 216 = 9.26% | 16 / 243 = 6.58% | 1.41 |
| 0 | opens relation+nominal | 23 / 260 = 8.85% | 15 / 287 = 5.23% | 1.69 |
| 0 | places the word | 80 / 6177 = 1.30% | 30 / 7081 = 0.42% | 3.10 |
| 1 | coordination opens | 81 / 87 = 93.10% | 13 / 117 = 11.11% | 8.38 |
| 1 | opens clause | 2 / 143 = 1.40% | 2 / 177 = 1.13% | 1.24 |
| 1 | opens nominal | 3 / 250 = 1.20% | 2 / 272 = 0.74% | 1.62 |
| 1 | opens relation | 1 / 378 = 0.26% | 2 / 440 = 0.45% | 0.58 |
| 1 | opens relation+clause | 3 / 218 = 1.38% | 0 / 227 = 0.00% | 138.00 |
| 1 | places the word | 3 / 818 = 0.37% | 4 / 912 = 0.44% | 0.84 |
| 2 | coordination opens | 8 / 8 = 100.00% | 4 / 10 = 40.00% | 2.50 |
| 2 | opens nominal | 1 / 12 = 8.33% | 0 / 19 = 0.00% | 833.00 |
| 2 | opens relation | 20 / 137 = 14.60% | 14 / 170 = 8.24% | 1.77 |
| 2 | opens relation+clause | 3 / 29 = 10.34% | 1 / 40 = 2.50% | 4.14 |
| 2 | opens relation+nominal | 18 / 64 = 28.12% | 17 / 64 = 26.56% | 1.06 |
| 2 | places the word | 3 / 42 = 7.14% | 3 / 65 = 4.62% | 1.55 |
| 3+ | coordination opens | 11 / 12 = 91.67% | 0 / 17 = 0.00% | 9167.00 |
| 3+ | opens clause | 0 / 6 = 0.00% | 0 / 14 = 0.00% | 0.00 |
| 3+ | opens nominal | 5 / 25 = 20.00% | 0 / 47 = 0.00% | 2000.00 |
| 3+ | opens relation | 1 / 92 = 1.09% | 5 / 154 = 3.25% | 0.34 |
| 3+ | opens relation+clause | 0 / 12 = 0.00% | 0 / 19 = 0.00% | 0.00 |
| 3+ | opens relation+nominal | 6 / 22 = 27.27% | 4 / 15 = 26.67% | 1.02 |
| 3+ | places the word | 2 / 64 = 3.12% | 3 / 83 = 3.61% | 0.86 |

**The label's exact event at the word, sorted by E1c's excess of first divergences over rVSS** (rVSS scaled to E1c's
reach; the 30 largest, then the 6 where rVSS is worse):

| Label's event at the word | E1c | rVSS | excess |
| --- | ---: | ---: | ---: |
| 0 closes from nominal, lands in nominal: place | 118 / 4974 = 2.4% | 52 / 5713 = 0.9% | 72.7 |
| 0 closes from nominal, lands in nominal: open relation, open nominal | 62 / 257 = 24.1% | 28 / 283 = 9.9% | 36.6 |
| 1 closes from nominal, lands in clause: place | 49 / 855 = 5.7% | 16 / 918 = 1.7% | 34.1 |
| 1 closes from nominal, lands in clause: coordination | 40 / 40 = 100.0% | 9 / 52 = 17.3% | 33.1 |
| 1 closes from nominal, lands in relation: coordination | 40 / 43 = 93.0% | 11 / 58 = 19.0% | 31.8 |
| 1 closes from nominal, lands in clause: open relation | 81 / 442 = 18.3% | 55 / 480 = 11.5% | 30.4 |
| 3+ closes from nominal, lands in clause: open relation | 53 / 131 = 40.5% | 36 / 168 = 21.4% | 24.9 |
| 0 closes from M, lands in M: open nominal | 34 / 805 = 4.2% | 14 / 803 = 1.7% | 20.0 |
| 0 closes from clause, lands in clause: reopen, open relation | 17 / 17 = 100.0% | 6 / 29 = 20.7% | 13.5 |
| 1 closes from nominal, lands in clause: open relation, open clause, claim | 18 / 94 = 19.1% | 5 / 97 = 5.2% | 13.2 |
| 1 closes from nominal, lands in M: open clause, claim | 16 / 802 = 2.0% | 6 / 817 = 0.7% | 10.1 |
| 1 closes from nominal, lands in M: open clause | 11 / 14 = 78.6% | 1 / 14 = 7.1% | 10.0 |
| 1 closes from nominal, lands in clause: open nominal | 26 / 256 = 10.2% | 18 / 263 = 6.8% | 8.5 |
| 0 closes from nominal, lands in nominal: open relation | 45 / 782 = 5.8% | 42 / 874 = 4.8% | 7.4 |
| 0 closes from clause, lands in clause: open nominal | 31 / 3032 = 1.0% | 25 / 3185 = 0.8% | 7.2 |
| 3+ closes from nominal, lands in relation: coordination | 7 / 7 = 100.0% | 1 / 12 = 8.3% | 6.4 |
| 0 closes from nominal, lands in nominal: open relation, open clause | 24 / 192 = 12.5% | 20 / 214 = 9.3% | 6.1 |
| 2 closes from nominal, lands in M: open clause | 6 / 19 = 31.6% | 0 / 22 = 0.0% | 6.0 |
| 3+ closes from nominal, lands in M: open relation | 13 / 15 = 86.7% | 7 / 14 = 50.0% | 5.5 |
| 0 closes from clause, lands in clause: open relation, point | 9 / 9 = 100.0% | 4 / 10 = 40.0% | 5.4 |
| 3+ closes from nominal, lands in M: open nominal | 7 / 89 = 7.9% | 2 / 94 = 2.1% | 5.1 |
| 1 closes from clause, lands in relation: coordination | 5 / 5 = 100.0% | 0 / 7 = 0.0% | 5.0 |
| 0 closes from clause, lands in clause: place | 22 / 1111 = 2.0% | 19 / 1240 = 1.5% | 5.0 |
| 2 closes from nominal, lands in clause: open relation | 18 / 113 = 15.9% | 16 / 138 = 11.6% | 4.9 |
| 1 closes from nominal, lands in relation: open nominal | 7 / 7 = 100.0% | 4 / 13 = 30.8% | 4.8 |
| 1 closes from nominal, lands in M: open relation | 4 / 9 = 44.4% | 0 / 9 = 0.0% | 4.0 |
| 3+ closes from nominal, lands in clause: place | 8 / 58 = 13.8% | 5 / 70 = 7.1% | 3.9 |
| 3+ closes from nominal, lands in clause: coordination | 4 / 4 = 100.0% | 1 / 6 = 16.7% | 3.3 |
| 2 closes from nominal, lands in nominal: open relation | 23 / 37 = 62.2% | 23 / 43 = 53.5% | 3.2 |
| 1 closes from clause, lands in M: open clause | 6 / 90 = 6.7% | 3 / 96 = 3.1% | 3.2 |
| 3+ closes from nominal, lands in M: coordination | 1 / 96 = 1.0% | 5 / 123 = 4.1% | -2.9 |
| 3+ closes from nominal, lands in nominal: open relation | 1 / 12 = 8.3% | 5 / 15 = 33.3% | -3.0 |
| 2 closes from clause, lands in clause: open relation | 3 / 10 = 30.0% | 6 / 10 = 60.0% | -3.0 |
| 1 closes from clause, lands in M: open nominal | 7 / 93 = 7.5% | 12 / 95 = 12.6% | -4.7 |
| 0 closes from clause, lands in clause: open relation | 14 / 616 = 2.3% | 24 / 711 = 3.4% | -6.8 |
| 3+ closes from nominal, lands in nominal: open relation, open nominal | 5 / 21 = 23.8% | 13 / 21 = 61.9% | -8.0 |

**Words where the label opens a coordination, reached with the skeleton right, by where the coordination opens:**

| The coordination opens in | E1c: skeleton of the word right | rVSS |
| --- | ---: | ---: |
| the message level (after 1-10 closes) | 167 of 173 | 191 of 204 |
| a clause | 0 of 52 | 52 of 66 |
| a relation | 3 of 59 | 68 of 82 |

What E1c does at the 108 failures inside a clause or a relation: in 88 it closes more wires than the label and opens the
coordination higher (mostly at the message level, `coord@top`, gathering a clause); in 12 it closes more wires and opens
no coordination (places the word as conjunction or discourse); in 8 other. rVSS's 28 failures there: 16 close more wires
and open the coordination higher, 12 other. The greedy decode of E1c gives the same picture (3 of 112 right); so do E1cc
(E1c + a coordination drawing: 87% wrong at the "stay" decision before such a coordination) and e1b (no stack parts: 95%).
All label coordinations by where they open: message level 347, inside a clause 95, inside a relation 113, inside a
coordination 1.

**By class of message** (the whole skeleton of the message right):

| Messages | n | E1c | rVSS |
| --- | ---: | ---: | ---: |
| all | 2,581 | 1,550 (60.1%) | 1,898 (73.5%) |
| the label has a coordination opening inside a clause or relation | 199 | 1 (0.5%) | 88 (44.2%) |
| the label needs reopen or point (E1 has no such move) | 114 | 0 | 35 (30.7%) |
| neither of the two | 2,300 | 1,549 (67.3%) | 1,785 (77.6%) |
| neither, and some word closes 2+ wires or opens 2+ wires | 1,260 | 709 (56.3%) | 875 (69.4%) |
| neither, and no such word | 1,040 | 840 (80.8%) | 910 (87.5%) |

**Messages whose skeleton is right but a label is wrong** (first wrong label): E1c 193 (close atoms or holder key 133,
word key 57, claim key 3); rVSS 119 (102, 12, 5).

# 10. Twenty failing messages of E1c (sampled over the kinds of first divergence in proportion to their counts)

For each: the text; the word of the first grouping divergence; the stack before it (bottom to top); the label's moves
and E1c's moves, cut per word (`open T@K` = open a wire of type T that will sit at key K of its holder; `#n` = the n-th
wire opened).

**Example 1** (closes too few (stays in a wire the label closes), then the same opens as the label). Text: "draw a tall tree beside the little lake, on the dry grass, not in the lake.". First divergence at word 5: "beside". Stack before: clause > nominal.
- label: draw: open clause@top ; place:verb | a: open nominal@complement ; place:dependent | tall: place:dependent | tree: place:head | beside: close ; open relation@rel ; place:marker | the: open nominal@to ; place:dependent | little: place:dependent | lake: place:head | on: close ; close{attachment=ambiguous} ; open relation@rel ; place:marker | the: open nominal@to ; place:dependent | dry: place:dependent | grass: place:head | not: close ; close ; open relation@rel ; place:negation | in: place:marker | the: open nominal@to ; place:dependent | lake: place:head | <end>: close ; close ; close{form=imperative}
- E1c:   draw: open clause@top ; place:verb | a: open nominal@complement ; place:dependent | tall: place:dependent | tree: place:head | beside: open relation@rel ; place:marker | the: open nominal@to ; place:dependent | little: place:dependent | lake: place:head | on: close ; close ; close ; open relation@rel ; place:marker | the: open nominal@to ; place:dependent | dry: place:dependent | grass: place:head | not: close ; close ; open relation@rel ; place:negation | in: place:marker | the: open nominal@to ; place:dependent | lake: place:head | <end>: close ; close ; close{form=imperative}

**Example 2** (closes too few (stays in a wire the label closes), then the same opens as the label). Text: "make a pie chart of the dorms by gender with a slice for male and female". First divergence at word 8: "by". Stack before: clause > nominal > relation > nominal.
- label: make: open clause@top ; place:verb | a: open nominal@complement ; place:dependent | pie: place:dependent | chart: place:head | of: open relation@rel ; place:marker | the: open nominal@to ; place:dependent | dorms: place:head | by: close ; close ; close ; open relation@rel ; place:marker | gender: open nominal@to ; place:head | with: close ; close{attachment=ambiguous} ; reopen[1] ; open relation@rel ; place:marker | a: open nominal@to ; place:dependent | slice: place:head | for: open relation@rel ; place:marker | male: open nominal@to ; place:head | and: close ; coord@to gather[9] ; place:conjunction | female: open nominal@conjunct ; place:head | <end>: close ; close ; close ; close ; close ; close ; close{form=imperative}
- E1c:   make: open clause@top ; place:verb | a: open nominal@complement ; place:dependent | pie: place:dependent | chart: place:head | of: open relation@rel ; place:marker | the: open nominal@to ; place:dependent | dorms: place:head | by: open relation@rel ; place:marker | gender: open nominal@to ; place:head | with: close ; close ; close ; close ; close ; open relation@rel ; place:marker | a: open nominal@to ; place:dependent | slice: place:head | for: open relation@rel ; place:marker | male: open nominal@to ; place:head | and: close ; close ; close ; close{attachment=ambiguous} ; place:discourse | female: place:modifier | <end>: close{form=imperative}

**Example 3** (closes too few (stays in a wire the label closes), then the same opens as the label). Text: "draw me a pie chart showing how the dorms split by gender". First divergence at word 10: "split". Stack before: clause > nominal > relation > clause > relation > clause > nominal.
- label: draw: open clause@top ; place:verb | me: open nominal@complement ; place:head | a: close ; open nominal@complement ; place:dependent | pie: place:dependent | chart: place:head | showing: open relation@rel ; open clause@to ; place:verb | how: open relation@rel ; open clause@to ; place:modifier | the: open nominal@subject ; place:dependent | dorms: place:head | split: close ; place:verb | by: open relation@rel ; place:marker | gender: open nominal@to ; place:head | <end>: close ; close ; close{form=declarative} ; close ; close{form=nonfinite} ; close ; close ; close{form=imperative}
- E1c:   draw: open clause@top ; place:verb | me: open nominal@complement ; place:head | a: close ; open nominal@complement ; place:dependent | pie: place:dependent | chart: place:head | showing: open relation@rel ; open clause@to ; place:verb | how: open relation@rel ; open clause@to ; place:modifier | the: open nominal@complement ; place:dependent | dorms: place:dependent | split: place:head | by: open relation@rel ; place:marker | gender: open nominal@to ; place:head | <end>: close ; close ; close ; close{form=fragment} ; close ; close{form=nonfinite} ; close ; close ; close{form=imperative}

**Example 4** (closes too few (stays in a wire the label closes), then the same opens as the label). Text: "give me a pie chart that counts the customers per status please". First divergence at word 10: "per". Stack before: clause > nominal > relation > clause > nominal.
- label: give: open clause@top ; place:verb | me: open nominal@complement ; place:head | a: close ; open nominal@complement ; place:dependent | pie: place:dependent | chart: place:head | that: open relation@rel ; place:marker | counts: open clause@to ; place:verb | the: open nominal@complement ; place:dependent | customers: place:head | per: close ; open relation@rel ; place:marker | status: open nominal@to ; place:head | please: close ; close{attachment=ambiguous} ; close{form=declarative} ; close ; close ; place:discourse | <end>: close{form=imperative}
- E1c:   give: open clause@top ; place:verb | me: open nominal@complement ; place:head | a: close ; open nominal@complement ; place:dependent | pie: place:dependent | chart: place:head | that: open relation@rel ; place:marker | counts: open clause@to ; place:verb | the: open nominal@complement ; place:dependent | customers: place:head | per: open relation@rel ; place:marker | status: open nominal@to ; place:head | please: close ; close ; close ; close{form=declarative} ; close ; close ; place:discourse | <end>: close{form=imperative}

**Example 5** (closes too many (closes a wire the label keeps open), then the same opens as the label). Text: "there's nothing behind the house — fix that with a hill or two". First divergence at word 4: "behind". Stack before: clause > nominal.
- label: there: open nominal@held ; place:head | 's: close ; open clause@top ; claim #0 as subject ; place:verb | nothing: open nominal@complement ; place:head | behind: open relation@rel ; place:marker | the: open nominal@to ; place:dependent | house: place:head | fix: close ; close ; close ; close{form=declarative} ; open clause@top ; place:verb | that: open nominal@complement ; place:head | with: close ; open relation@rel ; place:marker | a: open nominal@to ; place:dependent | hill: place:head | or: close ; coord@to gather[8] ; place:conjunction | two: open nominal@conjunct ; place:head | <end>: close ; close ; close ; close{form=imperative}
- E1c:   there: open nominal@held ; place:head | 's: close ; open clause@top ; claim #0 as subject ; place:verb | nothing: open nominal@complement ; place:head | behind: close ; open relation@rel ; place:marker | the: open nominal@to ; place:dependent | house: place:head | fix: close ; close ; close{form=declarative} ; open clause@top ; place:verb | that: open nominal@complement ; place:head | with: open relation@rel ; place:marker | a: open nominal@to ; place:dependent | hill: place:head | or: close ; close ; close ; place:modifier | two: open nominal@complement ; place:head | <end>: close ; close{form=imperative}

**Example 6** (closes too many (closes a wire the label keeps open), then the same opens as the label). Text: "add a table with header Name and rows Alpha and Beta". First divergence at word 7: "and". Stack before: clause > nominal > relation > nominal.
- label: add: open clause@top ; place:verb | a: open nominal@complement ; place:dependent | table: place:head | with: open relation@rel ; place:marker | header: open nominal@to ; place:dependent | Name: place:head | and: close ; coord@to gather[3] ; place:conjunction | rows: open nominal@conjunct ; place:head | Alpha: place:dependent | and: close ; place:conjunction | Beta: open nominal@conjunct ; place:head | <end>: close ; close ; close ; close ; close{form=imperative}
- E1c:   add: open clause@top ; place:verb | a: open nominal@complement ; place:dependent | table: place:head | with: open relation@rel ; place:marker | header: open nominal@to ; place:dependent | Name: place:head | and: close ; close ; close ; close{form=imperative} ; coord@top gather[0] ; place:conjunction | rows: open nominal@conjunct ; place:head | Alpha: open relation@rel ; open nominal@to ; place:head | and: close ; close ; close ; place:conjunction | Beta: open nominal@held ; place:head | <end>: close ; open clause@conjunct ; claim #8 as complement ; close{form=fragment} ; close

**Example 7** (closes too many (closes a wire the label keeps open), then the same opens as the label). Text: "Try a bar chart of COUNT(orders) and AVG(order value) by region". First divergence at word 7: "orders". Stack before: clause > nominal > relation > nominal.
- label: Try: open clause@top ; place:verb | a: open nominal@complement ; place:dependent | bar: place:dependent | chart: place:head | of: open relation@rel ; place:marker | COUNT: open nominal@to ; place:head | orders: place:head | and: close ; coord@to gather[3] ; place:conjunction | AVG: open nominal@conjunct ; place:dependent | order: place:dependent | value: place:head | by: close ; open relation@rel ; place:marker | region: open nominal@to ; place:head | <end>: close ; close ; close ; close ; close ; close{form=imperative}
- E1c:   Try: open clause@top ; place:verb | a: open nominal@complement ; place:dependent | bar: place:dependent | chart: place:head | of: open relation@rel ; place:marker | COUNT: open nominal@to ; place:head | orders: close ; close ; close ; place:modifier | and: place:discourse | AVG: open nominal@complement ; place:head | order: close ; place:modifier | value: place:modifier | by: open relation@rel ; place:marker | region: open nominal@to ; place:head | <end>: close ; close ; close{form=imperative}

**Example 8** (closes too many (closes a wire the label keeps open), then the same opens as the label). Text: "I prefer Sunnyvale area please. 3 bedrooms and two bathrooms should be sufficient.". First divergence at word 4: "area". Stack before: clause > nominal.
- label: I: open nominal@held ; place:head | prefer: close ; open clause@top ; claim #0 as subject ; place:verb | Sunnyvale: open nominal@complement ; place:dependent | area: place:head | please: close ; place:discourse | 3: close{form=declarative} ; open nominal@held ; place:dependent | bedrooms: place:head | and: close ; coord@held gather[3] ; place:conjunction | two: open nominal@conjunct ; place:dependent | bathrooms: place:head | should: close ; close ; open clause@top ; claim #4 as subject ; place:auxiliary | be: place:verb | sufficient: place:modifier | <end>: close{form=declarative}
- E1c:   I: open nominal@held ; place:head | prefer: close ; open clause@top ; claim #0 as subject ; place:verb | Sunnyvale: open nominal@complement ; place:head | area: close ; place:modifier | please: place:discourse | 3: close{form=declarative} ; open nominal@held ; place:dependent | bedrooms: place:head | and: close ; coord@held gather[3] ; place:conjunction | two: open nominal@conjunct ; place:dependent | bathrooms: place:head | should: close ; close ; open clause@top ; claim #4 as subject ; place:auxiliary | be: place:verb | sufficient: place:modifier | <end>: close{form=declarative}

**Example 9** (closes too many (closes a wire the label keeps open), and other opens). Text: "Please, make Supplier A blue. Thanks!". First divergence at word 4: "A". Stack before: clause > nominal.
- label: Please: open clause@top ; place:discourse | make: place:verb | Supplier: open nominal@complement ; place:dependent | A: place:head | blue: close ; place:modifier | Thanks: close{form=imperative} ; open clause@top ; place:discourse | <end>: close{form=fragment}
- E1c:   Please: open clause@top ; place:discourse | make: place:verb | Supplier: open nominal@complement ; place:head | A: close ; open nominal@complement ; place:dependent | blue: place:head | Thanks: close ; close{form=imperative} ; open clause@top ; place:discourse | <end>: close{form=fragment}

**Example 10** (closes too many (closes a wire the label keeps open), and other opens). Text: "Could you make Bar A yellow. Thanks!". First divergence at word 5: "A". Stack before: clause > nominal.
- label: Could: open clause@top ; place:auxiliary | you: open nominal@subject ; place:head | make: close ; place:verb | Bar: open nominal@complement ; place:dependent | A: place:head | yellow: close ; place:modifier | Thanks: close{form=interrogative} ; open clause@top ; place:discourse | <end>: close{form=fragment}
- E1c:   Could: open clause@top ; place:auxiliary | you: open nominal@subject ; place:head | make: close ; place:verb | Bar: open nominal@complement ; place:head | A: close ; open nominal@complement ; place:dependent | yellow: place:head | Thanks: close ; close{form=interrogative} ; open clause@top ; place:discourse | <end>: close{form=fragment}

**Example 11** (closes too many (closes a wire the label keeps open), and other opens). Text: "put up a scatter plot counting the customers, one point per gender". First divergence at word 13: after the last word. Stack before: clause > nominal > relation > nominal.
- label: put: open clause@top ; place:verb | up: place:modifier | a: open nominal@complement ; place:dependent | scatter: place:dependent | plot: place:head | counting: open relation@rel ; open clause@to ; place:verb | the: open nominal@complement ; place:dependent | customers: place:head | one: close ; close{form=nonfinite} ; close ; close ; open nominal@complement ; place:dependent | point: place:head | per: open relation@rel ; place:marker | gender: open nominal@to ; place:head | <end>: close ; close ; close ; coord@complement gather[1, 5] ; close ; close{form=imperative}
- E1c:   put: open clause@top ; place:verb | up: place:modifier | a: open nominal@complement ; place:dependent | scatter: place:dependent | plot: place:head | counting: open relation@rel ; open clause@to ; place:verb | the: open nominal@complement ; place:dependent | customers: place:head | one: close ; close{form=nonfinite} ; close ; close ; open nominal@complement ; place:dependent | point: place:head | per: open relation@rel ; place:marker | gender: open nominal@to ; place:head | <end>: close ; close ; close ; close{form=imperative}

**Example 12** (closes too few (stays in a wire the label closes), and other opens). Text: "make Retro 45 minutes and put Retro in Cedar". First divergence at word 3: "45". Stack before: clause > nominal.
- label: make: open clause@top ; place:verb | Retro: open nominal@complement ; place:head | 45: close ; open nominal@complement ; place:dependent | minutes: place:head | and: close ; close{form=imperative} ; coord@top gather[0] ; place:conjunction | put: open clause@conjunct ; place:verb | Retro: open nominal@complement ; place:head | in: close ; open relation@rel ; place:marker | Cedar: open nominal@to ; place:head | <end>: close ; close ; close{form=imperative} ; close
- E1c:   make: open clause@top ; place:verb | Retro: open nominal@complement ; place:head | 45: open relation@rel ; open nominal@to ; place:dependent | minutes: place:head | and: close ; close ; close ; close{form=imperative} ; coord@top gather[0] ; place:conjunction | put: open clause@conjunct ; place:verb | Retro: open nominal@complement ; place:head | in: close ; open relation@rel ; place:marker | Cedar: open nominal@to ; place:head | <end>: close ; close{attachment=ambiguous} ; close{form=imperative} ; close

**Example 13** (closes too few (stays in a wire the label closes), and other opens). Text: "one pass over the template: n3 reads Cheap, n4 Quality, n5 Effective, then the right-aligned set for everyone". First divergence at word 6: "n3". Stack before: nominal > relation > nominal.
- label: one: open nominal@held ; place:dependent | pass: place:head | over: open relation@rel ; place:marker | the: open nominal@to ; place:dependent | template: place:head | n3: close ; close ; close ; open clause@top ; claim #0 as complement ; close{form=fragment} ; open nominal@held ; place:head | reads: close ; open clause@top ; claim #4 as subject ; place:verb | Cheap: open nominal@complement ; place:head | n4: close ; close{form=declarative} ; open nominal@held ; place:head | Quality: close ; open nominal@held ; place:head | n5: close ; open clause@top ; claim #7 as complement ; claim #8 as complement ; point ellipsis->#5 ; close{form=fragment} ; open nominal@held ; place:head | Effective: close ; open nominal@held ; place:head | then: close ; open clause@top ; claim #10 as complement ; claim #11 as complement ; point ellipsis->#5 ; close{form=fragment} ; open clause@top ; place:modifier | the: open nominal@complement ; place:dependent | right: place:dependent | aligned: place:dependent | set: place:head | for: open relation@rel ; place:marker | everyone: open nominal@to ; place:head | <end>: close ; close ; close ; close{form=fragment}
- E1c:   one: open nominal@held ; place:dependent | pass: place:head | over: open relation@rel ; place:marker | the: open nominal@to ; place:dependent | template: place:head | n3: open relation@rel ; open nominal@to ; place:head | reads: close ; close ; close ; close ; close ; open clause@top ; claim #0 as subject ; place:verb | Cheap: open nominal@complement ; place:head | n4: open relation@rel ; open nominal@to ; place:dependent | Quality: place:head | n5: close ; close ; open relation@rel ; open nominal@to ; place:dependent | Effective: place:head | then: close ; close ; close ; close{form=declarative} ; coord@top gather[5] ; place:conjunction | the: open nominal@held ; place:dependent | right: place:dependent | aligned: place:dependent | set: place:head | for: open relation@rel ; place:marker | everyone: open nominal@to ; place:head | <end>: close ; close ; close ; open clause@conjunct ; claim #12 as complement ; close{form=fragment} ; close

**Example 14** (type of what opens). Text: "Goal — add a dog, please". First divergence at word 1: "Goal". Stack before: (empty).
- label: Goal: open nominal@held ; place:head | add: close ; open clause@top ; claim #0 as complement ; close{form=fragment} ; open clause@top ; place:verb | a: open nominal@complement ; place:dependent | dog: place:head | please: close ; place:discourse | <end>: close{form=imperative}
- E1c:   Goal: open clause@top ; place:discourse | add: place:verb | a: open nominal@complement ; place:dependent | dog: place:head | please: close ; place:discourse | <end>: close{form=imperative}

**Example 15** (type of what opens). Text: "Follow-up Roadmap Rough — add a heading, please". First divergence at word 1: "Follow". Stack before: (empty).
- label: Follow: open nominal@held ; place:dependent | up: place:dependent | Roadmap: place:dependent | Rough: place:head | add: close ; open clause@top ; claim #0 as complement ; close{form=fragment} ; open clause@top ; place:verb | a: open nominal@complement ; place:dependent | heading: place:head | please: close ; place:discourse | <end>: close{form=imperative}
- E1c:   Follow: open clause@top ; place:verb | up: place:modifier | Roadmap: open nominal@complement ; place:head | Rough: place:head | add: close ; close{form=imperative} ; open clause@top ; place:verb | a: open nominal@complement ; place:dependent | heading: place:head | please: close ; place:discourse | <end>: close{form=imperative}

**Example 16** (opens too many (opens where the label places)). Text: "Can you find me an apartment in Pittsburg, that allows pets?". First divergence at word 9: "that". Stack before: clause > nominal > relation > nominal.
- label: Can: open clause@top ; place:auxiliary | you: open nominal@subject ; place:head | find: close ; place:verb | me: open nominal@complement ; place:head | an: close ; open nominal@complement ; place:dependent | apartment: place:head | in: open relation@rel ; place:marker | Pittsburg: open nominal@to ; place:head | that: close ; close ; open relation@rel ; place:marker | allows: open clause@to ; place:verb | pets: open nominal@complement ; place:head | <end>: close ; close{form=declarative} ; close ; close ; close{form=interrogative}
- E1c:   Can: open clause@top ; place:auxiliary | you: open nominal@subject ; place:head | find: close ; place:verb | me: open nominal@complement ; place:head | an: close ; open nominal@complement ; place:dependent | apartment: place:head | in: open relation@rel ; place:marker | Pittsburg: open nominal@to ; place:head | that: close ; close ; open relation@rel ; open nominal@to ; place:dependent | allows: place:dependent | pets: place:head | <end>: close ; close ; close ; close{form=interrogative}

**Example 17** (opens too many (opens where the label places)). Text: "I need you to transfer one thousand seven hundred and thirty bucks to Amir.". First divergence at word 8: "seven". Stack before: clause > relation > clause > nominal.
- label: I: open nominal@held ; place:head | need: close ; open clause@top ; claim #0 as subject ; place:verb | you: open nominal@held ; place:head | to: close ; open relation@rel ; place:marker | transfer: open clause@to ; claim #2 as subject ; place:verb | one: open nominal@complement ; place:dependent | thousand: place:dependent | seven: place:dependent | hundred: place:dependent | and: place:dependent | thirty: place:dependent | bucks: place:head | to: close ; open relation@rel ; place:marker | Amir: open nominal@to ; place:head | <end>: close ; close ; close{form=nonfinite} ; close ; close{form=declarative}
- E1c:   I: open nominal@held ; place:head | need: close ; open clause@top ; claim #0 as subject ; place:verb | you: open nominal@held ; place:head | to: close ; open relation@rel ; place:marker | transfer: open clause@to ; claim #2 as subject ; place:verb | one: open nominal@complement ; place:dependent | thousand: place:head | seven: open relation@rel ; open nominal@to ; place:head | hundred: close ; close ; close ; place:modifier | and: place:discourse | thirty: open nominal@complement ; place:dependent | bucks: place:head | to: open relation@rel ; place:marker | Amir: open nominal@to ; place:head | <end>: close ; close ; close ; close{form=nonfinite} ; close ; close{form=declarative}

**Example 18** (opens too few (places where the label opens)). Text: "okay, now I want to see a bar chart with the dorms split by gender". First divergence at word 13: "split". Stack before: clause > relation > clause > nominal > relation > nominal.
- label: okay: open clause@top ; place:discourse | now: place:modifier | I: open nominal@subject ; place:head | want: close ; place:verb | to: open relation@rel ; place:marker | see: open clause@to ; place:verb | a: open nominal@complement ; place:dependent | bar: place:dependent | chart: place:head | with: open relation@rel ; place:marker | the: open nominal@to ; place:dependent | dorms: place:head | split: open relation@rel ; open clause@to ; place:verb | by: open relation@rel ; place:marker | gender: open nominal@to ; place:head | <end>: close ; close ; close{form=nonfinite} ; close ; close ; close ; close ; close{form=nonfinite} ; close ; close{form=declarative}
- E1c:   okay: open clause@top ; place:discourse | now: place:modifier | I: open nominal@subject ; place:head | want: close ; place:verb | to: open relation@rel ; place:marker | see: open clause@to ; place:verb | a: open nominal@complement ; place:dependent | bar: place:dependent | chart: place:head | with: open relation@rel ; place:marker | the: open nominal@to ; place:dependent | dorms: place:dependent | split: place:head | by: open relation@rel ; place:marker | gender: open nominal@to ; place:head | <end>: close ; close ; close ; close ; close ; close{form=nonfinite} ; close ; close{form=declarative}

**Example 19** (opens too few (places where the label opens)). Text: "I need to send money to Maria, use any account that will allow that.". First divergence at word 15: after the last word. Stack before: clause > nominal > relation > clause > nominal.
- label: I: open nominal@held ; place:head | need: close ; open clause@top ; claim #0 as subject ; place:verb | to: open relation@rel ; place:marker | send: open clause@to ; place:verb | money: open nominal@complement ; place:head | to: close ; open relation@rel ; place:marker | Maria: open nominal@to ; place:head | use: close ; close ; close{form=nonfinite} ; close ; close{form=declarative} ; open clause@top ; place:verb | any: open nominal@complement ; place:dependent | account: place:head | that: open relation@rel ; place:marker | will: open clause@to ; place:auxiliary | allow: place:verb | that: open nominal@complement ; place:head | <end>: close ; close{form=declarative} ; close ; close ; close{form=imperative} ; coord@top gather[1, 7] ; close
- E1c:   I: open nominal@held ; place:head | need: close ; open clause@top ; claim #0 as subject ; place:verb | to: open relation@rel ; place:marker | send: open clause@to ; place:verb | money: open nominal@complement ; place:head | to: close ; open relation@rel ; place:marker | Maria: open nominal@to ; place:head | use: close ; close ; close{form=nonfinite} ; close ; close{form=declarative} ; open clause@top ; place:verb | any: open nominal@complement ; place:dependent | account: place:head | that: open relation@rel ; place:marker | will: open clause@to ; place:auxiliary | allow: place:verb | that: open nominal@complement ; place:head | <end>: close ; close{form=declarative} ; close ; close ; close{form=imperative}

**Example 20** (label needs reopen or point). Text: "i want a big orange kite in the sky — and that is the whole scene — the way the drawing looks so far". First divergence at word 16: "the". Stack before: coordination > clause > nominal.
- label: i: open nominal@held ; place:head | want: close ; open clause@top ; claim #0 as subject ; place:verb | a: open nominal@complement ; place:dependent | big: place:dependent | orange: place:dependent | kite: place:head | in: open relation@rel ; place:marker | the: open nominal@to ; place:dependent | sky: place:head | and: close ; close ; close ; close{form=declarative} ; coord@top gather[1] ; place:conjunction | that: open nominal@held ; place:head | is: close ; open clause@conjunct ; claim #6 as subject ; place:verb | the: open nominal@complement ; place:dependent | whole: place:dependent | scene: place:head | the: close ; close{form=declarative} ; reopen[1, 2] ; open relation@rel ; open nominal@to ; place:dependent | way: place:head | the: open nominal@held ; place:dependent | drawing: place:head | looks: close ; open relation@rel ; open clause@to ; claim #11 as subject ; place:verb | so: place:modifier | far: place:modifier | <end>: close{form=declarative} ; close ; close ; close ; close ; close{form=declarative} ; close
- E1c:   i: open nominal@held ; place:head | want: close ; open clause@top ; claim #0 as subject ; place:verb | a: open nominal@complement ; place:dependent | big: place:dependent | orange: place:dependent | kite: place:head | in: open relation@rel ; place:marker | the: open nominal@to ; place:dependent | sky: place:head | and: close ; close ; close ; close{form=declarative} ; coord@top gather[1] ; place:conjunction | that: open nominal@held ; place:head | is: close ; open clause@conjunct ; claim #6 as subject ; place:verb | the: open nominal@complement ; place:dependent | whole: place:dependent | scene: place:head | the: close ; close{form=declarative} ; open nominal@held ; place:dependent | way: place:head | the: open nominal@held ; place:dependent | drawing: place:head | looks: close ; open relation@rel ; open clause@to ; claim #10 as subject ; place:verb | so: place:modifier | far: place:modifier | <end>: close{form=declarative} ; close ; close ; open clause@conjunct ; claim #9 as complement ; close{form=fragment} ; close

# 11. Reminder of what to return

The fundamental cause(s) with evidence and the share of the gap each explains; a verdict on H1, H2 and H3 (confirmed,
refuted, undecided) with the deciding counts or code lines; any defect you see in the code excerpts, with lines; one or
two fixes ranked by gain per effort, each marked as inside the book's design or as a proposed change to it, with the
measurement that would show it worked.
