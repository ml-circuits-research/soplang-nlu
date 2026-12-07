"""brainVSS E1 job C (RUNS.md, E1V2.md): the label states behind the reader's invalid circuits on records v6, counted in
the labels (the oracle's moves replayed with rVSS's State).
  repeated single-valued key  a wire closes while a single-valued reference key (subject, to, ellipsis) holds two stars
                              (children, or a child and a point): inside the text / after the last word; is that wire
                              reopened later, and does the final circuit still hold the repeat
  ellipsis                    the clause an ellipsis names (a child or claim at key ellipsis, or a point with key ellipsis):
                              has it a verb when the name is made, when the naming wire closes, at the end
  mixed conjuncts             a coordination closes with conjuncts of more than one type
  python v6defects.py <labels.jsonl> <out.json> [--every K] [--limit N]"""
import os as _os, sys as _sys
_sys.path.insert(0, _os.path.join(_os.path.dirname(_os.path.abspath(__file__)), '../../../../lib'))
from local_paths import RUNS  # noqa: E402  (lib/local_paths.py: the local data and runs folders)
import sys, json, argparse, collections
ROOT = '/home/salboaie/work/sopworlds/soplang-nlu'
sys.path.insert(0, ROOT + '/strategies/rvss/model')
from core import State

SINGLE_REF = {'subject', 'ellipsis', 'to'}


def keys_of(S, h):
    nd = S.node(h)
    return [S.nodes[c].key for c in nd.children] + [k for k, _ in getattr(nd, 'refs', [])]


def dups(S, h):
    ks = [k for k in keys_of(S, h) if k in SINGLE_REF]
    return sorted({k for k in ks if ks.count(k) > 1})


def has_verb(S, h):
    return any(k == 'verb' for _, k in S.node(h).words)


def main():
    ap = argparse.ArgumentParser(); ap.add_argument('labels'); ap.add_argument('out')
    ap.add_argument('--every', type=int, default=1); ap.add_argument('--limit', type=int, default=0)
    a = ap.parse_args()
    C = collections.Counter(); ex = collections.defaultdict(list)
    n = 0
    for i, l in enumerate(open(a.labels)):
        if i % a.every: continue
        o = json.loads(l)
        if 'moves' not in o: continue
        n += 1
        if a.limit and n > a.limit: break
        S = State(o['words'], o['gaps']); closed_dup = {}
        try:
            for m in o['moves']:
                op = m['op']
                if op == 'close':
                    h = S.top().h; d = dups(S, h); where = 'in the text' if S.p < S.n else 'after the last word'
                    if d:
                        closed_dup[h] = where
                        for k in d: C['close with a repeated %s, %s' % (k, where)] += 1
                        if len(ex['dup ' + where]) < 5: ex['dup ' + where].append(o['text'])
                    nd = S.node(h)
                    if nd.t == 'coordination':
                        ts = {S.nodes[c].t for c in nd.children if S.nodes[c].key == 'conjunct'}
                        if len(ts) > 1: C['coordination closes with mixed conjuncts'] += 1; ex['mixed'].append(o['text'])
                    for c in nd.children:
                        if S.nodes[c].key == 'ellipsis': C['ellipsis child, its clause %s a verb when the namer closes' % ('has' if has_verb(S, c) else 'has not')] += 1
                    for k, t in getattr(nd, 'refs', []):
                        if k == 'ellipsis': C['ellipsis point, its clause %s a verb when the namer closes' % ('has' if has_verb(S, t) else 'has not')] += 1
                if op == 'point' and m['key'] == 'ellipsis':
                    t = m['target']; C['ellipsis point: target %s, %s a verb when pointed' % (S.nodes[t].t, 'with' if has_verb(S, t) else 'without')] += 1
                    C['ellipsis point: target %s when pointed' % S.nodes[t].status] += 1
                    if not has_verb(S, t) and len(ex['ellipsis point to a clause without a verb yet']) < 5: ex['ellipsis point to a clause without a verb yet'].append(o['text'])
                if op == 'claim' and m['key'] == 'ellipsis':
                    C['ellipsis claim, %s a verb when claimed' % ('with' if has_verb(S, m['item']) else 'without')] += 1
                if op == 'reopen':
                    for h in m['chain']:
                        if h in closed_dup: C['reopened later, after a close with a repeat %s' % closed_dup.pop(h)] += 1
                if op == 'close' and S.top().at not in ('held',) and S.top().at == 'ellipsis':
                    C['ellipsis child (a clause closes at key ellipsis), %s a verb' % ('with' if has_verb(S, S.top().h) else 'without')] += 1
                S.apply(m)
        except Exception as e:
            C['replay error'] += 1; continue
        for h, where in closed_dup.items(): C['never reopened, after a close with a repeat %s' % where] += 1
        for h in list(S.nodes) + ['M']:
            if dups(S, h): C['final circuit: a wire with a repeated single-valued key'] += 1
            nd = S.node(h)
            for k, t in [(S.nodes[c].key, c) for c in nd.children] + list(getattr(nd, 'refs', [])):
                if k == 'ellipsis' and not has_verb(S, t): C['final circuit: ellipsis names a clause without a verb'] += 1
        C['labels'] += 1
    res = {'labels': a.labels, 'every': a.every, 'counts': dict(sorted(C.items())), 'examples': {k: v[:5] for k, v in ex.items()}}
    json.dump(res, open(a.out, 'w'), indent=1); print(json.dumps(res['counts'], indent=1))


if __name__ == '__main__':
    main()
