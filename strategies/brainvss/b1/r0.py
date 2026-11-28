"""brainVSS r0, the quick reader (decoding only, nothing retrained): the grouping (open, close, claim, coord, reopen,
point moves, and the clause forms and attachment marks of the closes) comes from the rVSS a19b pilot; every star's key
(each word's place key, each child wire's key in its holder) comes from the B1 route book, read in order (deepest
wires first, each wire's members left to right). The re-keyed moves are written as a circuit by r0-write.mjs
(oracle2.mjs replay, the writer rVSS's sets use).

A child's key is held by one move: the open or coord that made it (its `at`), or the claim that took it (its `key`); a
reopened child keeps the move it had. Children gathered into a coordination are conjuncts by the move itself and are
not re-keyed (counted).

  python r0.py <B1 run dir> <pilot decoded.jsonl> <fresh-f.jsonl> <stations,...> <out.jsonl>
"""
import json, os, sys
import numpy as np, torch
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, '/home/salboaie/work/sopworlds/soplang-nlu/strategies/rvss/model'); sys.path.insert(0, HERE)   # this folder first: rVSS also has prep.py and train.py
import train as T          # before prep: prep.py puts rVSS's model folder first on the path (it has its own train.py)
from core import State
import prep as P


def rows_with_moves(o):
    """prep.message_rows, plus for every row the move (index, field) that holds its key (None: fixed by the move)"""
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
    wires, rows, src = [], [], []
    for h in order:
        nd = nodes[h]; form = dict((k, v) for k, v in nd.atoms).get('form'); tf = nd.t + ('.' + form if form else '')
        wires.append((wid[nd.parent] if nd.parent in wid else -1, depth[h], P.TYP.index(nd.t), P.TFORMS.index(tf) if tf in P.TFORMS else P.TFORMS.index(nd.t),
                      st(h), S.opener(nd), int(any(k == 'attachment' for k, _ in nd.atoms))))
    for h in order:
        nd = nodes[h]; X = wid[h]
        items = [(p, 4, k, -1, 0, word_src.get(p)) for p, k in nd.words]
        for c in nd.children:
            cn = nodes[c]; items.append((st(c), P.TYP.index(cn.t), cn.key, wid[c], int(c in claimed), node_src.get(c)))
        items.sort(key=lambda x: (x[0], x[3]))
        first = len(rows)
        for i, (p, styp, k, cw, cl, s) in enumerate(items):
            kk = P.KEYS.index(k) if k in P.DOM[nd.t] else -1
            rows.append((X, p, styp, kk, i, first + i - 1 if i else -1, cw, cl)); src.append(s)
    return wires, rows, src


def main():
    run, decoded, fresh, stations, out = sys.argv[1:6]
    B = os.path.dirname(os.path.dirname(run.rstrip('/'))) + '/'
    post = {}
    for f in stations.split(','):
        for l in open(f): o = json.loads(l); post[o['key']] = o['post']
    ff = {json.loads(l)['text']: json.loads(l) for l in open(fresh)}
    msgs, W, R, toks, posts, srcs, items, count = [], [], [], [], [], [], [], {'texts': 0, 'pilot replay error': 0, 'fixed conjuncts': 0, 'rows': 0}
    vocab = {}
    for l in open(decoded):
        d = json.loads(l)
        if d['text'] not in ff or not d.get('moves'): continue
        f = ff[d['text']]; o = {'words': f['words'], 'gaps': f['gaps'], 'moves': d['moves']}
        try: wires, rows, src = rows_with_moves(o)
        except Exception: count['pilot replay error'] += 1; continue
        mi = len(msgs); w0 = len(W); t0 = len(toks); r0 = len(R)
        pp = post[chr(1).join(f['words'])]; Pm = np.zeros((len(f['words']), P.NST), np.float16)
        for i, lst in enumerate(pp):
            for j, v in lst: Pm[i, j] = v
        posts.append(Pm)
        for w in f['words']: toks.append(vocab.setdefault(w, len(vocab)))
        msgs.append((t0, len(f['words']), w0, len(wires), r0, len(rows), 1, 1 if f['area'] == 'general' else 0))
        for par, dd, t, tf, s, op, amb in wires: W.append((mi, -1 if par < 0 else w0 + par, dd, t, tf, s, op, amb))
        for X, p, styp, k, i, prev, cw, cl in rows: R.append((mi, w0 + X, p, styp, k, i, -1 if prev < 0 else r0 + prev, -1 if cw < 0 else w0 + cw, cl))
        srcs.append(src); items.append((d, f)); count['texts'] += 1
    pre = B + 'r0-pilot-set'
    np.savez(pre + '.npz', msgs=np.array(msgs, np.int64), wires=np.array(W, np.int64), rows=np.array(R, np.int64), toks=np.array(toks, np.int64), post=np.concatenate(posts))
    json.dump(list(vocab), open(pre + '.vocab.json', 'w'))
    dev = torch.device('cuda')
    ck = torch.load(run + '/model.pt', map_location=dev, weights_only=False); args = ck['args']; words = ck['words']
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
        # every row is read (the pilot's out-of-domain keys, if any, are read too)
        b['y'] = torch.where(b['y'] < 0, torch.zeros_like(b['y']), b['y'])
        lg, keys = T.read_free(lambda k: rb(b, k)[0], b)
    keys = keys.cpu().numpy(); pilot = EV.rows[:, 4]
    changed = 0; fixed = 0
    with open(out, 'w') as fo:
        r = 0
        for mi, ((d, f), src) in enumerate(zip(items, srcs)):
            moves = json.loads(json.dumps(d['moves']))
            for s in src:
                k = P.KEYS[keys[r]]
                if s is None:
                    fixed += 1
                else:
                    i, fld = s
                    if moves[i][fld] != k: changed += 1
                    moves[i][fld] = k
                r += 1
            fo.write(json.dumps({'id': f['id'], 'text': f['text'], 'area': f['area'], 'moves': moves, 'pilot_moves': d['moves']}) + '\n')
    count.update({'rows': int(len(keys)), 'keys changed from the pilot': changed, 'fixed conjuncts': fixed,
                  'route book run': run})
    print(json.dumps(count))
    json.dump(count, open(out + '.count.json', 'w'), indent=1)


if __name__ == '__main__':
    main()
