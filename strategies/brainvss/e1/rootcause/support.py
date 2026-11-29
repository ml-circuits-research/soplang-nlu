"""brainVSS root cause: which labels can E1's reader not write at all, whatever its decisions (the support of its walk)?

The label's moves are replayed through the rules of decode.Reader.step_word (no model): the close gate is asked only for
a wire that may close (declared constraints), after the last word closing is forced and the message ends at the first
moment nothing is held, at most 3 opens per word, a coordination needs a closed star to gather in the wire on top or
held in it, claims only right after an open from the lists below, no reopen, no point. The first move the walk cannot
make is the reason. Also: how many first grouping divergences of a reader come after one of its own wrong word keys,
and in how many the label's close was barred by the declared constraints because of that key.
  python support.py <gold moves.jsonl> <out.json> [reader rows.jsonl reader moves.jsonl]
"""
import json, sys, collections
sys.path.insert(0, '/home/salboaie/work/sopworlds/soplang-nlu/strategies/rvss/model')
from core import State


def can_close(S, h):
    nd = S.node(h)
    if nd.t == 'nominal': return any(k == 'head' for _, k in nd.words)
    if nd.t == 'relation': return any(S.nodes[c].key == 'to' for c in nd.children)
    if nd.t == 'coordination':
        cj = [S.nodes[c].t for c in nd.children if S.nodes[c].key == 'conjunct']
        return len(cj) >= 2 and len(set(cj)) == 1
    return bool(nd.words or nd.children)


def closable(S):
    E = S.top(); return E.h != 'M' and not E.held and bool(S.node(E.h).words or S.node(E.h).children)


def first_gap(o):
    S = State(o['words'], o['gaps']); n = S.n; nopen = 0; mv = o['moves']
    for j, m in enumerate(mv):
        op = m['op']; E = S.top(); h = E.h; at_end = S.p >= n
        if op in ('reopen', 'point'): return 'needs ' + op
        if op == 'close':
            if not closable(S): return 'close of a wire that holds stars aside or is empty'
            if not at_end and not can_close(S, h): return 'close barred by a declared constraint (%s)' % S.node(h).t
        else:
            if op in ('open', 'coord'):
                if at_end and closable(S): return 'after the last word: the label opens while a wire could close (closing is forced)'
                if nopen >= 3: return 'more than 3 opens at one word'
                if at_end and h != 'M' and not E.held: return 'after the last word: an open inside a wire with nothing held'
                if at_end and h == 'M' and not E.held: return 'after the last word: an open at the message level with nothing held (the message has ended)'
                if op == 'coord':
                    X = S.node(h)
                    cands = [c for c in X.children if S.nodes[c].status == 'closed' and not (X.t == 'coordination' and S.nodes[c].key == 'conjunct')] + list(E.held)
                    if not cands: return 'coordination with nothing to gather in the wire on top'
                    if any(g not in cands for g in m['gather']): return 'coordination gathers a star held deeper'
                    if not m['gather']: return 'coordination that gathers nothing'
                nopen += 1
            elif op == 'claim':
                if j == 0 or mv[j - 1]['op'] not in ('open', 'coord', 'claim'): return 'claim not right after an open'
                if m['item'] not in [x for F in S.stack[:-1] for x in F.held]: return 'claim of a star not held below'
            elif op == 'place':
                nopen = 0
        S.apply(m)
    return None


def main():
    gold = {}
    for l in open(sys.argv[1]):
        o = json.loads(l); gold[o['text']] = o
    c = collections.Counter(); ex = {}
    for t, o in gold.items():
        g = first_gap(o); c[g or 'the walk can write the label'] += 1
        if g: ex.setdefault(g, []).append(t)
    res = {'labels': len(gold), 'first move the walk cannot make': dict(c.most_common()), 'examples': {k: v[:3] for k, v in ex.items()}}
    print(json.dumps(res['first move the walk cannot make'], indent=1))
    if len(sys.argv) > 4:
        rows = [json.loads(l) for l in open(sys.argv[3])]
        dec = {}
        for l in open(sys.argv[4]):
            d = json.loads(l); dec[d['text']] = d
        k = collections.Counter()
        for r in rows:
            k['first grouping divergences'] += 1
            if r.get('label_error_before') == 'word key': k['after a wrong word key of the reader'] += 1
            if r['where'] != 'words' or not r['reader']: continue
            # the reader's state at the start of the word, then the label's leading closes one by one
            o = gold[r['text']]; S = State(o['words'], o['gaps'])
            for m in dec[r['text']]['moves']:
                if S.p == r['p'] and m['op'] != 'close' or S.p > r['p']: break
                if S.p == r['p']: break
                S.apply(m)
            # replay the reader's moves up to the place of word p-1
            S = State(o['words'], o['gaps'])
            for m in dec[r['text']]['moves']:
                if S.p >= r['p']: break
                S.apply(m)
            ng = 0
            for m in r['gold']:
                if m['op'] != 'close': break
                ng += 1
            nr = 0
            for m in r['reader']:
                if m['op'] != 'close': break
                nr += 1
            if nr < ng:
                k['the reader closes fewer wires than the label'] += 1
                T = S.clone(); barred = False
                for i in range(ng):
                    if not closable(T) or not can_close(T, T.top().h):
                        barred = i >= nr; break
                    T.apply({'op': 'close', 'atoms': []})
                if barred: k['... and the next close of the label was barred in the reader\'s state by a declared constraint'] += 1
        res['reader'] = dict(k); print(json.dumps(res['reader'], indent=1))
    json.dump(res, open(sys.argv[2], 'w'), indent=1)


if __name__ == '__main__':
    main()
