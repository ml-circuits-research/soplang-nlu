"""brainVSS r0b: r0 retried with joint key assignment (Astra's review, item 2). Nothing is retrained.

The grouping is frozen (a reader's moves, or the labels' moves: moves-of.mjs), and so are the B1 route book's key
scores: every star (each word's place key, each child wire's key in its holder) is read once by the route book in
order (train.read_free: deepest wires first, each wire's members left to right, each group seeing the keys already
read), giving one log-probability vector per star. Two decodings of the same scores:

  independent  every star takes its best key (r0's choice)
  joint        every wire takes the highest-scoring assignment of its stars' keys that is legal for its declared type
               (the syntax schema, lib/syntax.mjs and schemas/syntax/schema.sop, as the oracle2 replay writes it):
                 - a word takes a quoted key of its wire's type, a child wire a reference key whose target type the
                   schema allows (subject / complement: nominal or coordination; to: clause, nominal or coordination;
                   conjunct: clause, nominal or relation; rel: a relation, or a coordination whose conjuncts are
                   relations; ellipsis: a clause, in a fragment)
                 - single-value keys once: head and verb are one run of adjacent words (the replay joins adjacent
                   words of one key into one value), subject, ellipsis and to at most one star (pointers of the
                   wire count)
                 - required: a nominal's head; a relation's to (exactly one); a coordination's two conjuncts or more,
                   all of one wire type (conjuncts gathered by a coord move stay conjuncts); a clause's verb unless
                   its form is fragment, where a verb is not allowed
               Exact search per wire: the word part (the position of the head / verb run) and the child part (the
               subject / ellipsis / to choice, the conjunct set) are independent, each searched exhaustively.
               Wires are decoded deepest first, so a coordination's conjunct type is known when its holder decides
               whether it can be a rel. A wire with no legal assignment keeps the independent keys (counted).

  python decode.py <B1 run dir> <moves.jsonl> <stations,...> <out prefix> [--threads 8] [--check]
--limit n: the first n messages only (a smoke test; scores are not cached then).
Writes <out>.scores.npz (the frozen scores, reused when present), <out>.jsonl ({id, text, area, moves_indep,
moves_joint, grouping_moves}) and <out>.count.json. --check: brute-force the joint search on every small wire.
"""
import argparse, itertools, json, os, sys
import numpy as np, torch
HERE = os.path.dirname(os.path.abspath(__file__))
B1 = os.path.join(os.path.dirname(HERE), 'b1')
sys.path.insert(0, '/home/salboaie/work/sopworlds/soplang-nlu/strategies/rvss/model'); sys.path.insert(0, B1)
import train as T          # before prep (rVSS's model folder has its own train.py and prep.py)
from core import State
import prep as P

KEYS, TYP = P.KEYS, P.TYP
K = {k: i for i, k in enumerate(KEYS)}
WORD_KEYS = {'head', 'dependent', 'marker', 'negation', 'conjunction', 'verb', 'auxiliary', 'modifier', 'discourse'}
REF_KEYS = {'rel', 'to', 'conjunct', 'subject', 'complement', 'ellipsis'}
SCHEMA_KEYS = {'nominal': {'head', 'dependent', 'rel'}, 'relation': {'marker', 'negation', 'to'},
               'coordination': {'conjunction', 'conjunct', 'rel'},
               'clause': {'verb', 'auxiliary', 'negation', 'modifier', 'discourse', 'subject', 'complement', 'rel', 'ellipsis'}}
NEG = -1e9


def rows_with_moves(o):
    """r0's rows (b1/r0.py), plus per wire: type, form, holder, pointer keys; per row: the move field holding its key,
    the child's wire, the star's position"""
    S = State(o['words'], o['gaps'])
    claimed, pending, node_src, word_src = set(), {}, {}, {}
    for i, m in enumerate(o['moves']):
        op = m['op']
        if op in ('open', 'coord'): pending[m['h']] = (i, 'at')
        elif op == 'claim': claimed.add(m['item']); node_src[m['item']] = (i, 'key')
        elif op == 'place': word_src[S.p] = (i, 'key')
        elif op == 'close':
            e = S.top()
            if e.at != 'held': node_src[e.h] = pending.get(e.h)
        elif op == 'reopen':
            for h in m['chain']: pending[h] = node_src.get(h)
        if op == 'coord':
            for g in m['gather']: node_src[g] = None
        S.apply(m)
    if not S.done(): raise ValueError('not done')
    nodes = S.nodes; depth, start, order = {}, {}, []
    def st(h):
        if h in start: return start[h]
        nd = nodes[h]; a = min([p for p, _ in nd.words] + [st(c) for c in nd.children] + [10 ** 9])
        start[h] = a if a < 10 ** 9 else min(nd.o, S.n - 1); return start[h]
    def walk(h, d):
        depth[h] = d; order.append(h)
        for c in nodes[h].children: walk(c, d + 1)
    for h in S.M.children: walk(h, 1)
    wid = {h: i for i, h in enumerate(order)}
    wires, winfo, rows, src = [], [], [], []
    for h in order:
        nd = nodes[h]; form = dict((k, v) for k, v in nd.atoms).get('form'); tf = nd.t + ('.' + form if form else '')
        wires.append((wid[nd.parent] if nd.parent in wid else -1, depth[h], P.TYP.index(nd.t), P.TFORMS.index(tf) if tf in P.TFORMS else P.TFORMS.index(nd.t),
                      st(h), S.opener(nd), int(any(k == 'attachment' for k, _ in nd.atoms))))
        winfo.append({'t': nd.t, 'form': form, 'depth': depth[h], 'ptr': [k for k, _ in nd.refs], 'rows': []})
    for h in order:
        nd = nodes[h]; X = wid[h]
        items = [(p, 4, k, -1, 0, word_src.get(p)) for p, k in nd.words]
        for c in nd.children:
            cn = nodes[c]; items.append((st(c), P.TYP.index(cn.t), cn.key, wid[c], int(c in claimed), node_src.get(c)))
        items.sort(key=lambda x: (x[0], x[3]))
        first = len(rows)
        for i, (p, styp, k, cw, cl, s) in enumerate(items):
            kk = P.KEYS.index(k) if k in P.DOM[nd.t] else -1
            winfo[X]['rows'].append(len(rows))
            rows.append((X, p, styp, kk, i, first + i - 1 if i else -1, cw, cl)); src.append(s)
    return wires, winfo, rows, src


# ---- the joint search
def allowed(wt, form, star, child_t, child_conj_t):
    """the keys a star may take in a wire of type wt (star: 'word' or 'child')"""
    ks = SCHEMA_KEYS[wt] & (WORD_KEYS if star == 'word' else REF_KEYS)
    out = set()
    for k in ks:
        if star == 'word':
            if k == 'verb' and form == 'fragment': continue
            out.add(k); continue
        if k in ('subject', 'complement') and child_t in ('nominal', 'coordination'): out.add(k)
        elif k == 'to' and child_t in ('clause', 'nominal', 'coordination'): out.add(k)
        elif k == 'conjunct' and child_t in ('clause', 'nominal', 'relation'): out.add(k)
        elif k == 'rel' and (child_t == 'relation' or (child_t == 'coordination' and child_conj_t == 'relation')): out.add(k)
        elif k == 'ellipsis' and child_t == 'clause' and form == 'fragment': out.add(k)
    return out


def legal(w, stars, keys):
    """is this assignment legal? (the same rules as the search, checked directly; used for counts and --check)
    stars: [(kind 'word'/'child', position, child type, child conjunct type, fixed)]"""
    wt, form = w['t'], w['form']
    for (kind, p, ct, cct, fixed), k in zip(stars, keys):
        if fixed and k != 'conjunct': return False
        if not fixed and k not in allowed(wt, form, kind, ct, cct): return False
    ptr = w['ptr']
    for k in ('subject', 'ellipsis'):
        if keys.count(k) + ptr.count(k) > 1: return False
    for k in ('head', 'verb'):
        pos = sorted(p for (kind, p, *_), kk in zip(stars, keys) if kk == k)
        if pos and pos[-1] - pos[0] != len(pos) - 1: return False
    if wt == 'nominal' and 'head' not in keys: return False
    if wt == 'relation' and keys.count('to') + ptr.count('to') != 1: return False
    if wt == 'clause' and form and form != 'fragment' and 'verb' not in keys: return False
    if wt == 'coordination':
        ts = {s[2] for s, k in zip(stars, keys) if k == 'conjunct'}
        if keys.count('conjunct') + ptr.count('conjunct') < 2 or len(ts) > 1: return False
    return True


def best_free(lp, ks):
    if not ks: return None, NEG
    k = max(ks, key=lambda x: lp[K[x]]); return k, float(lp[K[k]])


def word_part(w, words, LP):
    """words: [(row index in the wire, position)] in order -> (score, {row: key}) or None"""
    wt, form = w['t'], w['form']
    ks = allowed(wt, form, 'word', None, None)
    run = 'head' if wt == 'nominal' else 'verb' if wt == 'clause' else None
    if run is None:
        out = {}; sc = 0.0
        for r, _ in words:
            k, s = best_free(LP[r], ks)
            if k is None: return None
            out[r] = k; sc += s
        return sc, out
    need = (wt == 'nominal') or (form is not None and form != 'fragment')
    if run not in ks: need_ok = not need
    else: need_ok = True
    if not need_ok: return None
    rest = ks - {run}
    free = [best_free(LP[r], rest) for r, _ in words]
    base = sum(s for _, s in free) if all(k is not None for k, _ in free) else None
    best = None
    if not need and base is not None: best = (base, {r: k for (r, _), (k, _) in zip(words, free)})
    if run in ks:
        n = len(words)
        for a in range(n):
            gain = 0.0
            for b in range(a, n):
                if b > a and words[b][1] != words[b - 1][1] + 1: break
                gain += float(LP[words[b][0]][K[run]])
                # every word outside a..b takes its free key
                outside = [i for i in range(n) if i < a or i > b]
                if any(free[i][0] is None for i in outside): continue
                sc = gain + sum(free[i][1] for i in outside)
                if best is None or sc > best[0]:
                    asg = {words[i][0]: free[i][0] for i in outside}
                    for i in range(a, b + 1): asg[words[i][0]] = run
                    best = (sc, asg)
    return best


def child_part(w, kids, LP):
    """kids: [(row, child type, child conjunct type, fixed)] -> (score, {row: key}) or None"""
    wt, form, ptr = w['t'], w['form'], w['ptr']
    A = {r: allowed(wt, form, 'child', ct, cct) for r, ct, cct, fx in kids}
    fixed = [r for r, ct, cct, fx in kids if fx]
    if wt == 'relation':
        need = 1 - ptr.count('to')
        if need < 0 or len(kids) != need or any('to' not in A[r] for r, *_ in kids): return None
        return sum(float(LP[r][K['to']]) for r, *_ in kids), {r: 'to' for r, *_ in kids}
    if wt == 'coordination':
        best = None
        types = {ct for r, ct, cct, fx in kids if fx}
        cand_types = types if types else {'clause', 'nominal', 'relation'}
        if len(types) > 1: return None
        for T_ in cand_types:
            asg, sc, gains = {}, 0.0, []
            ok = True
            for r, ct, cct, fx in kids:
                if fx: asg[r] = 'conjunct'; sc += float(LP[r][K['conjunct']]); continue
                other = A[r] - {'conjunct'}
                ko, so = best_free(LP[r], other)
                if ct == T_ and 'conjunct' in A[r]:
                    sconj = float(LP[r][K['conjunct']])
                    if ko is None or sconj >= so: asg[r] = 'conjunct'; sc += sconj
                    else: asg[r] = ko; sc += so; gains.append((sconj - so, r))
                else:
                    if ko is None: ok = False; break
                    asg[r] = ko; sc += so
            if not ok: continue
            nconj = sum(1 for k in asg.values() if k == 'conjunct') + ptr.count('conjunct')
            gains.sort(reverse=True)
            while nconj < 2 and gains:
                g, r = gains.pop(0); asg[r] = 'conjunct'; sc += g; nconj += 1
            if nconj < 2: continue
            if best is None or sc > best[0]: best = (sc, asg)
        return best
    # nominal, clause: subject and ellipsis at most once, everything else free
    singles = [k for k in ('subject', 'ellipsis') if k in SCHEMA_KEYS[wt] and k not in ptr]
    blocked = {k for k in ('subject', 'ellipsis') if k in ptr}
    opts = {k: [None] + [r for r, *_ in kids if k in A[r] and r not in fixed] for k in singles}
    best = None
    for choice in itertools.product(*[opts[k] for k in singles]):
        chosen = [c for c in choice if c is not None]
        if len(set(chosen)) != len(chosen): continue
        asg, sc, ok = {}, 0.0, True
        for k, r in zip(singles, choice):
            if r is not None: asg[r] = k; sc += float(LP[r][K[k]])
        for r, ct, cct, fx in kids:
            if r in asg: continue
            if fx: ok = False; break          # a gathered conjunct outside a coordination: no legal key
            ko, so = best_free(LP[r], A[r] - set(singles) - blocked)
            if ko is None: ok = False; break
            asg[r] = ko; sc += so
        if ok and (best is None or sc > best[0]): best = (sc, asg)
    return best


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('run'); ap.add_argument('moves'); ap.add_argument('stations'); ap.add_argument('out')
    ap.add_argument('--threads', type=int, default=8); ap.add_argument('--check', action='store_true'); ap.add_argument('--limit', type=int, default=0)
    a = ap.parse_args()
    torch.set_num_threads(a.threads)
    post = {}
    for f in a.stations.split(','):
        for l in open(f): o = json.loads(l); post[o['key']] = o['post']
    msgs, W, R, toks, posts, items, count = [], [], [], [], [], [], {'texts': 0, 'grouping replay error': 0, 'no stations': 0}
    vocab = {}
    for l in open(a.moves):
        if a.limit and count['texts'] >= a.limit: break
        f = json.loads(l)
        try: wires, winfo, rows, src = rows_with_moves(f)
        except Exception: count['grouping replay error'] += 1; continue
        key = chr(1).join(f['words'])
        if key not in post: count['no stations'] += 1; continue
        mi = len(msgs); w0 = len(W); t0 = len(toks); r0 = len(R)
        Pm = np.zeros((len(f['words']), P.NST), np.float16)
        for i, lst in enumerate(post[key]):
            for j, v in lst: Pm[i, j] = v
        posts.append(Pm)
        for w in f['words']: toks.append(vocab.setdefault(w, len(vocab)))
        msgs.append((t0, len(f['words']), w0, len(wires), r0, len(rows), 1, 1 if f['area'] == 'general' else 0))
        for par, dd, t, tf, s, op, amb in wires: W.append((mi, -1 if par < 0 else w0 + par, dd, t, tf, s, op, amb))
        for X, p, styp, k, i, prev, cw, cl in rows: R.append((mi, w0 + X, p, styp, k, i, -1 if prev < 0 else r0 + prev, -1 if cw < 0 else w0 + cw, cl))
        items.append((f, wires, winfo, rows, src, r0)); count['texts'] += 1
    scores_file = a.out + '.scores.npz'
    if a.limit: scores_file = a.out + '.limit.scores.npz'
    if os.path.exists(scores_file):
        z = np.load(scores_file); LPall = z['lp']; assert len(LPall) == len(R), 'cached scores do not match the rows'
    else:
        pre = a.out + '.set'
        np.savez(pre + '.npz', msgs=np.array(msgs, np.int64), wires=np.array(W, np.int64), rows=np.array(R, np.int64), toks=np.array(toks, np.int64), post=np.concatenate(posts))
        json.dump(list(vocab), open(pre + '.vocab.json', 'w'))
        dev = torch.device('cpu')
        ck = torch.load(a.run + '/model.pt', map_location=dev, weights_only=False); args = ck['args']; words = ck['words']
        vi = {w: i for i, w in enumerate(words)}
        for w in vocab: vi.setdefault(w, len(vi))
        words = list(vi)
        EV = T.Data(pre, vi)
        Wst = torch.as_tensor(T.word_stars(words, args['D'])).to(dev)
        rb = T.RouteBook(args['D'], Wst, M=args['M'], drop=[x for x in args['drop'].split(',') if x], dist=not args['no_dist'],
                         beacon_kind=args.get('beacon_kind', False), beacon_filled=args.get('beacon_filled', False), beacon_raw=args.get('beacon_raw', False)).to(dev)
        sd = ck['rb']; sd['W'] = Wst; rb.load_state_dict(sd); rb.eval()
        with torch.no_grad():
            b = EV.batch(np.arange(EV.n), dev)
            b['y'] = torch.where(b['y'] < 0, torch.zeros_like(b['y']), b['y'])
            lg, keys = T.read_free(lambda k: rb(b, k)[0], b)
            LPall = torch.log_softmax(lg, -1).numpy().astype(np.float32)
        np.savez(scores_file, lp=LPall)
        os.remove(pre + '.npz')
    c = {'wires': 0, 'wires illegal, independent': 0, 'wires illegal, joint (no legal assignment)': 0,
         'wires re-keyed by the joint search': 0, 'stars re-keyed by the joint search': 0, 'checked by brute force': 0, 'brute force disagreed': 0,
         'stars': int(len(R)), 'wires illegal, the grouping reader\'s own keys': 0, 'gathered conjuncts (fixed)': 0}
    by_reason = {}
    with open(a.out + '.jsonl', 'w') as fo:
        for f, wires, winfo, rows, src, r0 in items:
            LP = LPall[r0:r0 + len(rows)]
            indep = [KEYS[int(np.argmax(LP[i]))] for i in range(len(rows))]
            joint = list(indep)
            ctype = [w['t'] for w in winfo]
            conj_t = [None] * len(winfo)
            for X in sorted(range(len(winfo)), key=lambda x: -winfo[x]['depth']):
                w = winfo[X]; rr = w['rows']
                # the final conjunct type of each child coordination (decoded already: deeper)
                stars = []
                for r in rr:
                    _, p, styp, _, _, _, cw, _ = rows[r]
                    if styp == 4: stars.append(('word', p, None, None, False))
                    else: stars.append(('child', p, ctype[cw], conj_t[cw], src[r] is None))
                c['gathered conjuncts (fixed)'] += sum(1 for s in stars if s[4])
                c['wires'] += 1
                ind_keys = ['conjunct' if s[4] else indep[r] for s, r in zip(stars, rr)]
                own = ['conjunct' if s[4] else (KEYS[rows[r][3]] if rows[r][3] >= 0 else 'outside') for s, r in zip(stars, rr)]
                if not legal(w, stars, own): c['wires illegal, the grouping reader\'s own keys'] += 1
                if not legal(w, stars, ind_keys):
                    c['wires illegal, independent'] += 1
                    by_reason[w['t']] = by_reason.get(w['t'], 0) + 1
                words_ = [(r, s[1]) for s, r in zip(stars, rr) if s[0] == 'word']
                kids = [(r, s[2], s[3], s[4]) for s, r in zip(stars, rr) if s[0] == 'child']
                wp = word_part(w, words_, LP); cp = child_part(w, kids, LP)
                if wp is None or cp is None:
                    c['wires illegal, joint (no legal assignment)'] += 1
                    new = ind_keys
                else:
                    asg = {**wp[1], **cp[1]}; new = [asg[r] for r in rr]
                    assert legal(w, stars, new), (f['text'], w, new)
                if a.check and len(rr) <= 5:
                    c['checked by brute force'] += 1
                    choices = [['conjunct'] if s[4] else sorted(allowed(w['t'], w['form'], s[0], s[2], s[3])) or [ind_keys[i]] for i, s in enumerate(stars)]
                    bb, bs = None, None
                    for comb in itertools.product(*choices):
                        if legal(w, stars, list(comb)):
                            sc = sum(float(LP[r][K[k]]) for r, k in zip(rr, comb))
                            if bs is None or sc > bs + 1e-6: bb, bs = list(comb), sc
                    got = None if (wp is None or cp is None) else sum(float(LP[r][K[k]]) for r, k in zip(rr, new))
                    if (bs is None) != (got is None) or (bs is not None and abs(bs - got) > 1e-4): c['brute force disagreed'] += 1
                if new != ind_keys:
                    c['wires re-keyed by the joint search'] += 1
                    c['stars re-keyed by the joint search'] += sum(1 for x, y in zip(new, ind_keys) if x != y)
                for r, k in zip(rr, new): joint[r] = k
                if w['t'] == 'coordination':
                    ts = {stars[i][2] for i, k in enumerate(new) if k == 'conjunct'}
                    conj_t[X] = ts.pop() if len(ts) == 1 else None
            def rekey(keys):
                moves = json.loads(json.dumps(f['moves']))
                for r, s in enumerate(src):
                    if s is None: continue
                    i, fld = s; moves[i][fld] = keys[r]
                return moves
            fo.write(json.dumps({'id': f['id'], 'text': f['text'], 'area': f['area'], 'moves_indep': rekey(indep), 'moves_joint': rekey(joint),
                                 'grouping_moves': f['moves']}) + '\n')
    count.update(c); count['wires illegal, independent, by type'] = by_reason; count['route book run'] = a.run
    print(json.dumps(count, indent=1))
    json.dump(count, open(a.out + '.count.json', 'w'), indent=1)


if __name__ == '__main__':
    main()
