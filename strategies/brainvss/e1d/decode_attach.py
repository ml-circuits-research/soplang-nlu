"""brainVSS E1d step 2: E1c's free decoding with the nominal-or-holder attachment choice (a) supplied by the oracle, or
(b) helped by the two-way scorer (attach_fit.py), at the boundaries of attach.py; everything else is E1c's decoder
unchanged (../e1/decode.py, its step_word copied here with two hooks).

(a) --oracle <gold moves.jsonl>: at a word s where the gold moves open a relation whose destination is the nominal on top
    or its holder (attach.py's two-way boundaries), the destination's words so far (its subtree's words before s) are
    looked up in the decoder's own stack: when the constellation on top has them, its close gate is forced to stay;
    when the holder of the top (nearest open nominal, clause or coordination below it) has them, the close gates above
    it are forced to close. A forced decision scores log 1 (supplied, so the beam cannot prefer a path that avoids the
    boundary), and the other option is not taken. Nothing is forced once a constellation has opened at s (the first
    replay lacked this check and forced closes of constellations opened at s, e.g. a clause opened for the relation's to;
    its results were discarded). Nothing else is supplied (the open of the relation, its key, the keys of the words stay
    E1c's).
(b) --scorer <scorer.pt> --weight w: where the constellation on top is a nominal E1c may close, it has a holder, and E1c's
    open gate in the nominal gives the incoming word a relation with probability >= 0.5 (E1c's own guess that a
    relation begins: the decoder cannot know the gold), the close gate's logit g becomes g + w * (s(H) - s(X)).
    w = 0 must give E1c's outputs exactly.

  python decode_attach.py <model dir> <inputs.jsonl> <stations,...> <out.jsonl> [--beam 1] [--shard i/k]
         (--oracle <gold.jsonl> | --scorer <pt> --weight w)
"""
import argparse, json, math, os, sys, time
os.environ.setdefault('OMP_NUM_THREADS', '1')
import numpy as np, torch
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE)
import attach as A
from attach_fit import Scorer
from decode import SINGLE_WORD, KI
from prep import KEYS, OPEN_LAB


def span(S, h, s):
    out = set(); nd = S.node(h)
    out |= {p for p, _ in nd.words if p < s}
    for c in nd.children: out |= span(S, c, s)
    return frozenset(out)


class Reader2(A.R2):
    oracle = None; scorer = None; weight = 0.0; how = 'e1c'; fired = 0; forced = 0

    def gold_spans(self, o, post):
        out = {}
        for s, k, kH, H in A.boundaries(self, o, post):
            if kH is None or not (k == 0 or k == kH): continue
            S = H.S; d = S.stack[len(S.stack) - 1 - k].h
            out[s] = span(S, d, s)
        return out

    def force(self, H):
        """'stay' / 'close' / None at a close test, from the gold destination of a two-way boundary at this word"""
        S = H.S; s = S.p
        g = self.gold.get(s) if self.gold else None
        if g is None: return None
        # the choice is over once something has opened at this word (the relation, or another constellation)
        if any(E.h != 'M' and S.node(E.h).o == s for E in S.stack): return None
        top = S.top().h
        if top != 'M' and S.node(top).t in A.HOLD and span(S, top, s) == g: return 'stay'
        j = A.holder_index(S)
        if j is not None and span(S, S.stack[j].h, s) == g: return 'close'
        return None

    def bonus(self, H, gates):
        S = H.S; s = S.p; X = S.top().h
        if S.node(X).t != 'nominal': return 0.0
        j = A.holder_index(S)
        if j is None: return 0.0
        if float(torch.softmax(gates[0, 1:6], -1)[A.REL]) < 0.5: return 0.0
        self.fired += 1
        kH = len(S.stack) - 1 - j; Hd = S.stack[j].h
        xn, xl, xr = A.dest_feats(self, H, X, s, 0); hn, hl, hr = A.dest_feats(self, H, Hd, s, kH); sn, sl, sr = A.shared_feats(self, H, s)
        if self.how.startswith('rvss'): xn, hn, sn = np.concatenate([xn, xr]), np.concatenate([hn, hr]), np.concatenate([sn, sr])
        t = lambda v, dt=torch.float32: torch.as_tensor(np.asarray(v)[None], dtype=dt)
        with torch.no_grad():
            sx = self.scorer.one(t(xn), t(xl, torch.long), t(sn), t(sl, torch.long)); sh = self.scorer.one(t(hn), t(hl, torch.long), t(sn), t(sl, torch.long))
        return self.weight * float(sh - sx)

    def step_word(self, H0, beam):
        branch_lim = self.branch_lim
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
                    g = float(gates[0, 0])
                    if self.scorer is not None and self.weight != 0.0: g += self.bonus(H, gates)
                    lc, ls = -math.log1p(math.exp(-g)), -math.log1p(math.exp(g))
                    f = self.force(H) if self.oracle else None
                    if f:
                        # the oracle supplies the choice: it costs nothing, and the other option is not taken
                        self.forced += 1
                        if f == 'close': lc = 0.0
                        else: ls = 0.0
                    if (lc > ls - branch_lim and f != 'stay') or f == 'close':
                        G = H.clone(); G.logp += lc
                        todo += [(K, 'C') for K in self.do_close(G, branch=True)]
                    if (ls > lc - branch_lim and f != 'close') or f == 'stay':
                        G = H.clone(); G.logp += ls
                        todo.append((G, 'O'))
                    continue
                todo.append((H, 'O')); continue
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
                    l = lp[0].clone()
                    for k in SINGLE_WORD:
                        if not self.place_ok(S, h, k): l[KI[k]] = -1e9
                    kb = torch.argsort(l, descending=True)[:2].tolist()
                    for j, ki in enumerate(kb):
                        if l[ki] < -1e8 or (j > 0 and l[ki] < l[kb[0]] - branch_lim): continue
                        G = H.clone(); G.logp += float(lo[0]) + float(l[ki])
                        mv = {'op': 'place', 'key': KEYS[ki]}; G.S.apply(mv); G.moves.append(mv); G.nopen = 0
                        out.append(G)
                else:
                    G = H.clone(); G.logp += float(lo[i])
                    G = self.do_open(G, OPEN_LAB[i], force_claim=at_end)
                    todo.append((G, 'C'))
            if len(todo) > 4 * beam:
                todo.sort(key=lambda x: x[0].logp + x[0].raw); todo = todo[-4 * beam:]
        return out


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('model'); ap.add_argument('inputs'); ap.add_argument('stations'); ap.add_argument('out')
    ap.add_argument('--beam', type=int, default=1); ap.add_argument('--shard', default='0/1'); ap.add_argument('--branch', type=float, default=3.0)
    ap.add_argument('--oracle', default=None); ap.add_argument('--scorer', default=None); ap.add_argument('--weight', type=float, default=0.0)
    a = ap.parse_args()
    post = {}
    for f in a.stations.split(','):
        for l in open(f): o = json.loads(l); post[o['key']] = o['post']
    R = Reader2(a.model, 1); R.branch_lim = a.branch
    assert not R.joint, 'E1c with --joint is not supported here'
    if a.scorer:
        ck = torch.load(a.scorer, weights_only=False); R.scorer = Scorer(ck['nd'], ck['ns']); R.scorer.load_state_dict(ck['state']); R.scorer.eval()
        R.how = ck['how']; R.weight = a.weight
    gold = {}
    if a.oracle:
        R.oracle = True
        for l in open(a.oracle): o = json.loads(l); gold[o['text']] = o
    si, sk = map(int, a.shard.split('/'))
    rows = [json.loads(l) for l in open(a.inputs)][si::sk]
    with open(a.out, 'w') as f:
        for k, o in enumerate(rows):
            t = time.time(); res = {'id': o.get('id'), 'text': o['text']}
            pp = post.get('\u0001'.join(o['words']))
            try:
                R.gold = R.gold_spans(gold[o['text']], pp) if a.oracle and gold.get(o['text'], {}).get('moves') else {}
                fin = R.read(o['words'], o['gaps'], pp, a.beam)
                res.update(moves=fin[0].moves, logp=round(fin[0].logp, 3), error=None)
            except Exception as e:
                res.update(moves=None, error=type(e).__name__ + ': ' + str(e)[:200])
            res['ms'] = round((time.time() - t) * 1000, 1)
            f.write(json.dumps(res) + '\n')
            if k % 200 == 0: print(k, len(rows), res['ms'], res['error'], 'fired', R.fired, 'forced', R.forced, flush=True)
    print(json.dumps({'scorer fired': R.fired, 'oracle forced': R.forced}), flush=True)


if __name__ == '__main__':
    main()
