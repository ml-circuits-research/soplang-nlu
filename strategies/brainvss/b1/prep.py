"""brainVSS B1: the stars of every message with the grouping given, for the route book (train.py).

Each message's moves (oracle2.mjs, as the rVSS sets) are replayed with rVSS's State (strategies/rvss/model/core.py,
imported, not changed). Every star placed in a wire X (a word, or a closed child wire Y) is one row:
  msg, wire (X), position p (the word, or the child's origin a_Y), star type (word / the child's type), key, index in X,
  previous member of X (row), child wire, claimed (the child was held aside and claimed by X's opener: the backward
  drawing), depth of X (top wire = 1)
and every wire: msg, holder wire, depth, type, type with form (for S*), origin a_X (first position of its subtree, as
rVSS M1), opener o_X (its first own word, else its first child's opener: the token that shows it), ambiguity mark.
Pointers (point moves) are not stars of a wire and are left out, as in rVSS M2a.

  python prep.py train <distill19s.jsonl> <stations.jsonl,...> <out prefix> [--exclude fresh-f.jsonl]
  python prep.py eval  <fresh-f.jsonl>    <stations.jsonl,...> <out prefix>
"""
import argparse, json, os, sys
import numpy as np
sys.path.insert(0, '/home/salboaie/work/sopworlds/soplang-nlu/strategies/rvss/model')
from core import State

TYP = ['nominal', 'relation', 'coordination', 'clause', 'word']
KEYS = ['head', 'dependent', 'marker', 'negation', 'conjunction', 'verb', 'auxiliary', 'modifier', 'discourse',
        'rel', 'to', 'conjunct', 'subject', 'complement', 'ellipsis']
# the keys each wire type may hold (the syntax schema, as strategies/rvss/hierarchy-checks/v2/m1star.py)
DOM = {'nominal': ['head', 'dependent', 'rel'], 'relation': ['marker', 'negation', 'to'],
       'coordination': ['conjunction', 'conjunct', 'rel'],
       'clause': ['verb', 'auxiliary', 'negation', 'modifier', 'discourse', 'subject', 'complement', 'rel', 'ellipsis', 'conjunct', 'to']}
TFORMS = ['nominal', 'relation', 'coordination', 'clause', 'clause.imperative', 'clause.declarative', 'clause.interrogative',
          'clause.fragment', 'clause.nonfinite']
NST = 25   # stations of the hmm-rules station HMM


def norm(t):
    return ' '.join(t.lower().split())


def message_rows(o):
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
    wires, rows = [], []
    for h in order:
        nd = nodes[h]
        form = dict((k, v) for k, v in nd.atoms).get('form')
        tf = nd.t + ('.' + form if form else '')
        amb = int(any(k == 'attachment' for k, _ in nd.atoms))
        par = wid[nd.parent] if nd.parent in wid else -1
        wires.append((par, depth[h], TYP.index(nd.t), TFORMS.index(tf) if tf in TFORMS else TFORMS.index(nd.t), st(h), S.opener(nd), amb))
    bad = 0
    for h in order:
        nd = nodes[h]; X = wid[h]
        items = [(p, 4, k, -1, 0) for p, k in nd.words]
        for c in nd.children:
            cn = nodes[c]; items.append((st(c), TYP.index(cn.t), cn.key, wid[c], int(c in claimed)))
        items.sort(key=lambda x: (x[0], x[3]))
        first = len(rows)
        for i, (p, styp, k, cw, cl) in enumerate(items):
            if k not in DOM[nd.t]: bad += 1; k = None
            rows.append((X, p, styp, -1 if k is None else KEYS.index(k), i, first + i - 1 if i else -1, cw, cl))
    return wires, rows, bad


def main():
    ap = argparse.ArgumentParser(); ap.add_argument('kind'); ap.add_argument('src'); ap.add_argument('stations'); ap.add_argument('out')
    ap.add_argument('--exclude', default=None); a = ap.parse_args()
    post = {}
    for f in a.stations.split(','):
        for l in open(f):
            o = json.loads(l); post[o['key']] = o['post']
    excl, exclN = set(), set()
    if a.exclude:
        for l in open(a.exclude):
            t = json.loads(l)['text']; excl.add(t); exclN.add(norm(t))
    toks, msgs, W, R, posts = [], [], [], [], []
    count = {'lines': 0, 'kept': 0, 'excluded (fresh f text)': 0, 'excluded (same text up to case and spaces)': 0, 'replay error': 0,
             'no stations': 0, 'rows outside the domain': 0}
    vocab = {}
    for l in open(a.src):
        o = json.loads(l); count['lines'] += 1
        if o['text'] in excl: count['excluded (fresh f text)'] += 1; continue
        if norm(o['text']) in exclN: count['excluded (same text up to case and spaces)'] += 1; continue
        try: wires, rows, bad = message_rows(o)
        except Exception: count['replay error'] += 1; continue
        count['rows outside the domain'] += bad
        mi = len(msgs); w0 = len(W); t0 = len(toks)
        key = '\u0001'.join(o['words']); pp = post.get(key)
        P = np.zeros((len(o['words']), NST), np.float16)
        if pp is None or len(pp) != len(o['words']): count['no stations'] += 1
        else:
            for i, lst in enumerate(pp):
                for j, v in lst: P[i, j] = v
        posts.append(P)
        for w in o['words']: toks.append(vocab.setdefault(w, len(vocab)))
        weight = 3 if o.get('origin') in ('judge', 'written') else 1
        area = 1 if (o.get('origin') == 'general' or o.get('area') == 'general') else 0
        msgs.append((t0, len(o['words']), w0, len(wires), len(R), len(rows), weight, area))
        for par, d, t, tf, s, op, amb in wires: W.append((mi, -1 if par < 0 else w0 + par, d, t, tf, s, op, amb))
        r0 = len(R)
        for X, p, styp, k, i, prev, cw, cl in rows: R.append((mi, w0 + X, p, styp, k, i, -1 if prev < 0 else r0 + prev, -1 if cw < 0 else w0 + cw, cl))
        count['kept'] += 1
    np.savez(a.out + '.npz', msgs=np.array(msgs, np.int64), wires=np.array(W, np.int64), rows=np.array(R, np.int64),
             toks=np.array(toks, np.int64), post=np.concatenate(posts))
    json.dump(list(vocab), open(a.out + '.vocab.json', 'w'))
    count['wires'] = len(W); count['rows'] = len(R); count['tokens'] = len(toks); count['vocab'] = len(vocab)
    count['max depth'] = int(max(w[2] for w in W))
    json.dump(count, open(a.out + '.count.json', 'w'), indent=1)
    print(json.dumps(count))


if __name__ == '__main__':
    main()
