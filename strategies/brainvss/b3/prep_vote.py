"""brainVSS B3: what the vote needs at every decision of the pilot, aligned with rVSS's prepared acts.

For every message of a split (in the order of rVSS prep.py's <prefix>.<split>.words.json, matched by words) this
writes B1's star rows and wires (the gold tree, b1/prep.py) and, for every act (one per gold move, in order, as rVSS
prep.py makes them):
  p        the incoming word (the next word to place; n after the last word)
  top, kt  the open wire the pilot fills (its id in the gold tree; -1 when none) and how many of its members the vote
           reads: the longest prefix of its rows (in the gold tree's order) that are already its members at this decision
  par, kp  the open wire below it (the receiver after a close), the same
  ot, at, op, ap  the opener and origin of top and par as they stand at this decision (State.opener; the first position
           among their current members), so that nothing after the decision is seen
and for every wire its first row in the message. The receiver candidates of the vote are top, par and a fresh wire
of each type with the word as its opener.
  python prep_vote.py <jsonl> <rvss prefix> <stations,...> <out prefix> --split train
"""
import argparse, json, os, sys
import numpy as np
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, '/home/salboaie/work/sopworlds/soplang-nlu/strategies/rvss/model')
from core import State
sys.path.insert(0, os.path.join(HERE, '..', 'b1'))
import prep as P


def message(o):
    S = State(o['words'], o['gaps'])
    claimed, acts_h = set(), []

    def cur_start(c):
        nd = S.nodes[c]; pos = [q for q, _ in nd.words] + [cur_start(x) for x in nd.children]
        return min(pos) if pos else nd.o

    def now(h):
        """at this decision: the wire's current members (('w', position) for words, ('c', node) for children), its
        opener (State.opener) and its origin (the first position among its current members; the current word if none)"""
        if h == 'M': return None
        nd = S.nodes[h]
        mem = {('w', q) for q, _ in nd.words} | {('c', c) for c in nd.children}
        pos = [q for q, _ in nd.words] + [cur_start(c) for c in nd.children]
        return mem, S.opener(nd), (min(pos) if pos else S.p)

    for m in o['moves']:
        top = S.top().h; par = S.stack[-2].h if len(S.stack) > 1 else 'M'
        acts_h.append((S.p, top, par, now(top), now(par)))
        if m['op'] == 'claim': claimed.add(m['item'])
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
    wires, rows, wfirst, rkey = [], [], [], {}
    for h in order:
        nd = nodes[h]; form = dict((k, v) for k, v in nd.atoms).get('form'); tf = nd.t + ('.' + form if form else '')
        wires.append((wid[nd.parent] if nd.parent in wid else -1, depth[h], P.TYP.index(nd.t), P.TFORMS.index(tf) if tf in P.TFORMS else P.TFORMS.index(nd.t),
                      st(h), S.opener(nd), int(any(k == 'attachment' for k, _ in nd.atoms))))
    for h in order:
        nd = nodes[h]; X = wid[h]
        items = [(p, 4, k, -1, 0, ('w', p)) for p, k in nd.words]
        for c in nd.children:
            cn = nodes[c]; items.append((st(c), P.TYP.index(cn.t), cn.key, wid[c], int(c in claimed), ('c', c)))
        items.sort(key=lambda x: (x[0], x[3]))
        first = len(rows); wfirst.append(first); rkey[X] = [x[5] for x in items]
        for i, (p, styp, k, cw, cl, _) in enumerate(items):
            rows.append((X, p, styp, P.KEYS.index(k) if k in P.DOM[nd.t] else -1, i, first + i - 1 if i else -1, cw, cl))

    def prefix(X, info):
        """the longest prefix of X's rows (gold-tree order) that are already X's members at this decision"""
        if X < 0 or info is None: return 0
        k = 0
        for key in rkey[X]:
            if key not in info[0]: break
            k += 1
        return k
    acts = []
    for p, top, par, it, ip in acts_h:
        t = wid.get(top, -1) if top != 'M' else -1; q = wid.get(par, -1) if par != 'M' else -1
        acts.append((p, t, prefix(t, it), q, prefix(q, ip), it[1] if it else -1, it[2] if it else -1, ip[1] if ip else -1, ip[2] if ip else -1))
    return wires, rows, wfirst, acts


def main():
    ap = argparse.ArgumentParser(); ap.add_argument('src'); ap.add_argument('rvss'); ap.add_argument('stations'); ap.add_argument('out')
    ap.add_argument('--split', default='train'); a = ap.parse_args()
    post = {}
    for f in a.stations.split(','):
        for l in open(f): o = json.loads(l); post[o['key']] = o['post']
    want = json.load(open(a.rvss + '.' + a.split + '.words.json'))
    nacts = np.load(a.rvss + '.' + a.split + '.npz')['msg'][:, 3]
    msgs, W, R, toks, posts, WF, A = [], [], [], [], [], [], []
    vocab = {}; i = 0; skipped = 0
    for l in open(a.src):
        if i >= len(want): break
        o = json.loads(l)
        if o.get('split') != a.split or o['words'] != want[i]:
            if o.get('split') == a.split: skipped += 1
            continue
        wires, rows, wfirst, acts = message(o)
        if len(acts) != nacts[i]: raise SystemExit('acts differ at message %d' % i)
        mi = len(msgs); w0 = len(W); t0 = len(toks); r0 = len(R); a0 = len(A)
        pp = post.get(chr(1).join(o['words'])); Pm = np.zeros((len(o['words']), P.NST), np.float16)
        if pp is not None and len(pp) == len(o['words']):
            for k, lst in enumerate(pp):
                for j, v in lst: Pm[k, j] = v
        posts.append(Pm)
        for w in o['words']: toks.append(vocab.setdefault(w, len(vocab)))
        weight = 3 if o.get('origin') in ('judge', 'written') else 1
        msgs.append((t0, len(o['words']), w0, len(wires), r0, len(rows), weight, 1 if o.get('area') == 'general' or o.get('origin') == 'general' else 0, a0, len(acts)))
        for par, d, t, tf, s, op, amb in wires: W.append((mi, -1 if par < 0 else w0 + par, d, t, tf, s, op, amb))
        WF.extend(wfirst)
        for X, p, styp, k, j, prev, cw, cl in rows: R.append((mi, w0 + X, p, styp, k, j, -1 if prev < 0 else r0 + prev, -1 if cw < 0 else w0 + cw, cl))
        for x in acts: A.append(x)      # p, top, kt, par, kp (wire ids local to the message), opener and origin of top and par now
        i += 1
    if i != len(want): raise SystemExit('matched %d of %d messages' % (i, len(want)))
    np.savez(a.out + '.npz', msgs=np.array(msgs, np.int64), wires=np.array(W, np.int64), rows=np.array(R, np.int64), toks=np.array(toks, np.int64),
             post=np.concatenate(posts), wfirst=np.array(WF, np.int64), acts=np.array(A, np.int64))
    json.dump(list(vocab), open(a.out + '.vocab.json', 'w'))
    print(json.dumps({'split': a.split, 'messages': len(msgs), 'acts': len(A), 'rows': len(R), 'wires': len(W), 'skipped (rVSS left them out)': skipped}))


if __name__ == '__main__':
    main()
