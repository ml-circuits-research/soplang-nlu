"""brainVSS E1d step 2: the matched attachment test on frozen gold-prefix states (Astra's review of E1c, item 2).

A boundary: the gold moves have just placed word s-1, the constellation X on top is a nominal that E1 may close (it has a
head), and the gold moves then close k constellations and open a relation at word s. Its holder H is the nearest open
constellation below X that may hold a relation (a nominal, clause or coordination; the relations between them are
skipped). E1 can express both destinations: stay in X and open the relation there (k = 0), or close X (and the relations
in between) and open the relation in H (k = k_H). Boundaries where the gold destination is deeper than H are counted
and left out of the two-way test.

For every boundary this writes, for both destinations, the evidence a small scorer may read (E1c's own inputs: wire
type, the head or opener word's kind and its lexical identity, occupied and empty keys, distances, the route book's
votes for the incoming word as the opener of a relation at `rel` in that destination and as a word there; shared: the
incoming word's and the next two words' kinds and identity, the number of stars held aside) and rVSS's extra evidence
(station-HMM posteriors of the incoming word, the next two words, the next content word and the destination's head and
opener; the last closed wire's type, key and distance; the held-aside items by type and level), and E1c's own scores:
the close gate's logit of X, and the two whole paths as E1c's decoder scores them (stay + open a relation in X; close X,
place it, close the relations between, stay in H + open a relation in H).

  python attach.py extract <model dir> <messages.jsonl (words, gaps, moves)> <stations,...> <out.npz> [--every N] [--skip-dev]
       [--shard i/k] [--limit N] [--exclude texts.jsonl]
The messages' gold moves are walked with rVSS's State; E1c's kinds of closed constellations are computed at each close
exactly as its decoder computes them.
"""
import argparse, json, math, os, sys, zlib, hashlib
os.environ.setdefault('OMP_NUM_THREADS', '1')
import numpy as np
import torch
HERE = os.path.dirname(os.path.abspath(__file__))
E1 = os.path.join(os.path.dirname(HERE), 'e1'); sys.path.insert(0, E1)
from decode import Reader, Hyp, KI, SINGLE_REF
from prep import KEYS, XT, TYP, OPEN_LAB, NST
from model import NK
sys.path.insert(0, '/home/salboaie/work/sopworlds/soplang-nlu/strategies/rvss/model')
from core import State

STATIONS = ["determiner", "quantity", "degree", "modifier", "noun", "name", "pronoun", "literal", "possessive", "question", "auxiliary",
            "negation", "marker", "infinitive", "relative", "predicate", "following", "complement", "adverb", "expression", "filler",
            "separator", "terminator", "cue", "conjunction"]
CONTENT = {STATIONS.index(s) for s in ('quantity', 'modifier', 'noun', 'name', 'pronoun', 'literal', 'predicate')}
HOLD = ('nominal', 'clause', 'coordination')
LEX = 1 << 14
REL = OPEN_LAB.index('relation')         # index in the open options (gates[1:6])


def lex(w):
    return zlib.crc32(w.lower().encode()) % LEX + 1 if w is not None else 0


class R2(Reader):
    """E1c's reader, keeping the station posteriors of the message"""
    def prepare(self, words, gaps, post):
        super().prepare(words, gaps, post)
        P = np.zeros((self.n + 1, NST), np.float32)
        if post is not None and len(post) == self.n:
            for q, lst in enumerate(post):
                for j, v in lst: P[q, j] = v
        self.P = P; self.words = list(words)


def close_kind(R, H):
    """the kind of the constellation on top, as do_close computes it before it closes"""
    m = R.m; S = H.S; h = S.top().h; nd = S.node(h)
    mem = R.members(H, h); aY = R.sub_min(S, h)
    with torch.no_grad():
        terms = torch.stack([m.R[KI[x[2]]] * m.Zs(torch.tensor([x[0] - aY]))[0] * x[3] for x in mem]).sum(0, keepdim=True)
        piY = m.const_kind(terms)[0]
        ksY = m.T[TYP.index(nd.t)] * (piY.to(torch.complex64) @ R.KC); stepY = piY @ m.thPC
    H.kind[h] = (piY, ksY, stepY)


def holder_index(S):
    """the stack index of X's holder (nearest entry below the top that may hold a relation), or None"""
    for j in range(len(S.stack) - 2, -1, -1):
        h = S.stack[j].h
        if h == 'M': return None
        if S.node(h).t in HOLD: return j
    return None


def head_word(S, nd):
    want = {'nominal': 'head', 'clause': 'verb', 'coordination': 'conjunction'}.get(nd.t)
    ws = [p for p, k in nd.words if k == want]
    return ws[-1] if ws else None


def route_votes(R, H, D, s):
    """the route book's votes for word s in destination D: as the opener of a relation (log-prob of `rel` among the keys a
    relation may take there, best, margin, each drawing's similarity with R_rel) and as a word (best, margin)"""
    m = R.m
    c = R.ctx(H, D, ('w', s), 'PLACE')
    xt = c['xt']; kap = R.kap[s]
    out = []
    for tau in (1, 4):
        d = dict(c); d['ks'] = m.T[tau] * kap; d['st'] = tau
        d['allowed'] = (m.dom[xt] & (m.comp[tau] if tau < 4 else m.wkey)).clone()
        if not d['allowed'].any(): out += [0.0] * (8 if tau == 1 else 2); continue
        st = lambda k: torch.stack([d[k]])
        tn = lambda k, dt=torch.long: torch.tensor([d[k]], dtype=dt)
        b = dict(ks=st('ks'), pis=st('pis'), piYs=st('piYs'), st=tn('st'), xt=tn('xt'), ko=st('ko'), kprev=st('kprev'), Rprev=st('Rprev'),
                 dpos=tn('dpos'), dprev=tn('dprev'), pathpre=st('pathpre'), empty=st('empty'), claimed=tn('claimed', torch.float32), allowed=st('allowed'))
        with torch.no_grad():
            lg, _, Dr, _, _, _, _, _ = m.route(b)
        lsm = torch.log_softmax(lg[0], -1); top = lsm.topk(2).values
        best, marg = float(top[0]), float(min(10.0, top[0] - top[1]))
        if tau == 1:
            ri = KI['rel']; lr = float(lsm[ri]) if d['allowed'][ri] else -20.0
            sims = ((Dr[0] @ m.R[ri].conj()).real / math.sqrt(R.D)).tolist()
            out += [max(lr, -20.0) / 5, best / 5, marg / 5] + sims
        else:
            out += [best / 5, marg / 5]
    return out


def dest_feats(R, H, D, s, depth):
    """E1c evidence of one destination; returns (numeric vector, [head lex, opener lex]), and rVSS extra (numeric)"""
    S = H.S; nd = S.node(D); m = R.m
    tv = [float(nd.t == t) for t in HOLD]
    hw = head_word(S, nd); op = S.opener(nd)
    pi_h = R.pi[hw] if hw is not None else torch.zeros(R.pi.shape[1]); pi_o = R.pi[op]
    occ = np.zeros(NK, np.float32)
    for _, k in nd.words: occ[KI[k]] = min(2, occ[KI[k]] + 1)
    for c in nd.children: occ[KI[S.nodes[c].key]] = min(2, occ[KI[S.nodes[c].key]] + 1)
    emp = (m.dom[XT.index(nd.t)].numpy() & (occ == 0)).astype(np.float32)
    mem = R.members(H, D)
    dl = s - mem[-1][0] if mem else 0; do = s - R.origin(S, D)
    rb = route_votes(R, H, D, s)
    num = np.concatenate([tv, pi_h.numpy(), pi_o.numpy(), occ / 2, emp, [min(dl, 12) / 12, min(do, 24) / 24, depth / 3, float(hw is None)], rb]).astype(np.float32)
    lx = [lex(R.words[hw]) if hw is not None else 0, lex(R.words[op]) if op < R.n else 0]
    # rVSS: stations of the head and opener, held items at D's level, the last closed wire is D's child
    ix = next(i for i, E in enumerate(S.stack) if E.h == D)
    lc = S.last_closed
    rx = np.concatenate([R.P[hw] if hw is not None else np.zeros(NST, np.float32), R.P[op], [min(len(S.stack[ix].held), 3) / 3,
                         float(lc is not None and S.nodes[lc].parent == D)]]).astype(np.float32)
    return num, lx, rx


def shared_feats(R, H, s):
    S = H.S; n = R.n
    at = lambda q: min(q, n)
    num = np.concatenate([R.pi[at(s)].numpy(), R.pi[at(s + 1)].numpy(), R.pi[at(s + 2)].numpy(),
                          np.eye(4, dtype=np.float32)[min(sum(len(E.held) for E in S.stack), 3)]]).astype(np.float32)
    lx = [lex(R.words[s]) if s < n else 0, lex(R.words[s + 1]) if s + 1 < n else 0]
    # rVSS: stations of s, s+1, s+2 and the next content word; the last closed wire; held items by type
    nc = next((q for q in range(s + 1, n) if int(np.argmax(R.P[q])) in CONTENT and R.P[q].sum() > 0), None)
    st = lambda q: R.P[q] if q is not None and q < n else np.zeros(NST, np.float32)
    lc = S.last_closed
    if lc is not None:
        nd = S.nodes[lc]
        lcv = np.concatenate([[float(nd.t == t) for t in ('nominal', 'relation', 'coordination', 'clause')],
                              np.eye(NK, dtype=np.float32)[KI[nd.key]] if nd.key in KI else np.zeros(NK, np.float32),
                              [float(nd.parent is None), min(len(R.members(H, lc)), 12) / 12, min(s - S.opener(nd), 24) / 24, 1.0]])
    else: lcv = np.zeros(4 + NK + 4, np.float32)
    ht = np.zeros(4, np.float32)
    for h, d, _ in S.held_items(): ht[['nominal', 'relation', 'coordination', 'clause'].index(S.nodes[h].t)] += 1
    rx = np.concatenate([st(s), st(s + 1), st(s + 2), st(nc), lcv, np.minimum(ht, 3) / 3]).astype(np.float32)
    return num, lx, rx


def path_scores(R, H, s, kH):
    """E1c's decoder scores of the two paths from the boundary state: (stay in X, open a relation there) and (close X and
    the relations between, place each by its best key, stay in H, open a relation there); also the close gate logit"""
    S = H.S; X = S.top().h
    lp, gates = R.run([R.ctx(H, X, ('w', s), 'PLACE')])
    g = float(gates[0, 0]); lc, ls = -math.log1p(math.exp(-g)), -math.log1p(math.exp(g))
    def open_rel(G):
        T = G.S.top().h; Xn = G.S.node(T)
        _, gt = R.run([R.ctx(G, T, ('w', s), 'PLACE')])
        ol = gt[0, 1:6].clone()
        cands = [c for c in Xn.children if G.S.nodes[c].status == 'closed' and not (Xn.t == 'coordination' and G.S.nodes[c].key == 'conjunct')] + list(G.S.top().held)
        if not cands: ol[4] = -1e9
        return float(torch.log_softmax(ol, -1)[REL])
    pX = ls + open_rel(H)
    G = H.clone(); G.logp = 0.0
    G.logp += lc; G = R.do_close(G, branch=False)[0]
    ok = True
    for _ in range(kH - 1):
        S2 = G.S; T = S2.top().h
        if R.closable(S2) and R.can_close(S2, T):
            _, gt = R.run([R.ctx(G, T, ('w', s), 'PLACE')]); gg = float(gt[0, 0])
            G.logp += -math.log1p(math.exp(-gg)); G = R.do_close(G, branch=False)[0]
        else: ok = False; break
    if not ok: return g, pX, -1e9, float(torch.softmax(gates[0, 1:6], -1)[REL])
    S2 = G.S; T = S2.top().h
    if R.closable(S2) and R.can_close(S2, T):
        _, gt = R.run([R.ctx(G, T, ('w', s), 'PLACE')]); gg = float(gt[0, 0]); G.logp += -math.log1p(math.exp(gg))
    pH = G.logp + open_rel(G)
    return g, pX, pH, float(torch.softmax(gates[0, 1:6], -1)[REL])


def boundaries(R, o, post, want=None):
    """walk the gold moves; yield (s, k_gold, k_H, H snapshot) at every relation boundary under a closable nominal"""
    words, gaps, moves = o['words'], o['gaps'], o['moves']
    R.prepare(words, gaps, post)
    H = Hyp(); H.S = State(words, gaps); H.moves = []; H.openidx = {}; H.kind = {}; H.logp = 0.0; H.nopen = 0; H.done = False; H.raw = 0.0
    S = H.S; i = 0; prev_place = True
    while i < len(moves):
        mv = moves[i]
        if mv['op'] in ('reopen', 'point'): return
        if prev_place and S.p < R.n:
            k = 0
            while i + k < len(moves) and moves[i + k]['op'] == 'close': k += 1
            nx = moves[i + k] if i + k < len(moves) else None
            if nx is not None and nx['op'] == 'open' and nx['t'] == 'relation':
                X = S.top().h
                if X != 'M' and S.node(X).t == 'nominal' and R.closable(S) and R.can_close(S, X):
                    j = holder_index(S)
                    kH = (len(S.stack) - 1 - j) if j is not None else None
                    yield S.p, k, kH, H
        prev_place = mv['op'] == 'place'
        if mv['op'] == 'close': close_kind(R, H)
        S.apply(mv)
        if mv['op'] in ('open', 'coord'): H.openidx[mv['h']] = len(H.moves)
        H.moves.append(mv)
        i += 1


def extract(a):
    post = {}
    for f in a.stations.split(','):
        for l in open(f): o = json.loads(l); post[o['key']] = o['post']
    R = R2(a.model, 1); R.branch_lim = 4.0
    si, sk = map(int, a.shard.split('/'))
    cols = {k: [] for k in ('msg', 's', 'k', 'kH', 'g', 'pX', 'pH', 'prel', 'Xn', 'Hn', 'Xl', 'Hl', 'Xr', 'Hr', 'Sn', 'Sl', 'Sr')}
    count = {'messages': 0, 'boundaries': 0, 'two-way': 0, 'stay': 0, 'to holder': 0, 'deeper than holder': 0, 'no holder': 0, 'between': 0}
    texts = []
    norm = lambda t: ' '.join(t.lower().split())
    ex = {norm(json.loads(l)['text']) for l in open(a.exclude)} if a.exclude else set()
    j = -1
    for li, l in enumerate(open(a.messages)):
        if a.every > 1 and li % a.every: continue
        o = json.loads(l)
        if ex and norm(o['text']) in ex: continue
        if a.skip_dev and int(hashlib.sha1(o['text'].encode()).hexdigest()[:8], 16) % 100 == 0: continue
        j += 1
        if j % sk != si: continue
        if a.limit and count['messages'] >= a.limit: break
        if not o.get('moves'): continue
        count['messages'] += 1; mi = len(texts); texts.append(o['text'])
        try:
            for s, k, kH, H in boundaries(R, o, post.get('\u0001'.join(o['words']))):
                count['boundaries'] += 1
                if kH is None: count['no holder'] += 1; continue
                if k > kH: count['deeper than holder'] += 1; continue
                if 0 < k < kH: count['between'] += 1; continue
                count['two-way'] += 1; count['stay' if k == 0 else 'to holder'] += 1
                S = H.S; X = S.top().h; Hd = S.stack[len(S.stack) - 1 - kH].h
                xn, xl, xr = dest_feats(R, H, X, s, 0); hn, hl, hr = dest_feats(R, H, Hd, s, kH)
                sn, sl, sr = shared_feats(R, H, s)
                g, pX, pH, prel = path_scores(R, H, s, kH)
                for key, v in (('msg', mi), ('s', s), ('k', k), ('kH', kH), ('g', g), ('pX', pX), ('pH', pH), ('prel', prel), ('Xn', xn), ('Hn', hn),
                               ('Xl', xl), ('Hl', hl), ('Xr', xr), ('Hr', hr), ('Sn', sn), ('Sl', sl), ('Sr', sr)):
                    cols[key].append(v)
        except Exception as e:
            count.setdefault('errors', 0); count['errors'] += 1
            if count['errors'] < 5: print('error', o['text'][:60], type(e).__name__, e, flush=True)
        if count['messages'] % 500 == 0: print(count, flush=True)
    np.savez_compressed(a.out, **{k: np.asarray(v, np.float32 if k not in ('Xl', 'Hl', 'Sl', 'msg', 's', 'k', 'kH') else np.int64) for k, v in cols.items()})
    json.dump({'count': count, 'texts': texts}, open(a.out.replace('.npz', '') + '.info.json', 'w'))
    print(json.dumps(count))


if __name__ == '__main__':
    ap = argparse.ArgumentParser()
    ap.add_argument('what'); ap.add_argument('model'); ap.add_argument('messages'); ap.add_argument('stations'); ap.add_argument('out')
    ap.add_argument('--every', type=int, default=1); ap.add_argument('--skip-dev', action='store_true'); ap.add_argument('--shard', default='0/1')
    ap.add_argument('--limit', type=int, default=0); ap.add_argument('--exclude', default=None, help='texts (jsonl) left out, as E1 prep (fresh f)')
    a = ap.parse_args()
    if a.what == 'extract': extract(a)
