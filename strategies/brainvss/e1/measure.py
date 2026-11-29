"""brainVSS E1: the measures of a decoded set against the labels.

  python measure.py <decoded.jsonl> <outputs.jsonl (write.mjs)> <gold moves.jsonl> <out.json> [--two-readings <json>]
Per area (webmeet / general), from write.mjs's outputs: valid share, exact circuit equality with the label (normal-form
core). From the moves (decoded vs the label's moves, for the messages whose label derives): grouping exact (the
multiset of the wires' word sets, each wire's set = the words of its subtree, as B3c), grouping with types exact,
word keys right (each word's key), word places right (same key, in a wire with the same word set), messages with every
word place right.
"""
import argparse, json, sys
from collections import Counter
sys.path.insert(0, '/home/salboaie/work/sopworlds/soplang-nlu/strategies/rvss/model')
from core import State


def tree(o, moves):
    S = State(o['words'], o['gaps'])
    for m in moves: S.apply(m)
    span = {}
    def sub(h):
        if h in span: return span[h]
        nd = S.nodes[h]; s = {p for p, _ in nd.words}
        for c in nd.children: s |= sub(c)
        span[h] = frozenset(s); return span[h]
    groups, typed, place, coords = Counter(), Counter(), {}, Counter()
    for h, nd in S.nodes.items():
        s = sub(h); groups[s] += 1; typed[(nd.t, s)] += 1
        for p, k in nd.words: place[p] = (k, s)
        if nd.t == 'coordination':      # a coordination: its word set, its conjuncts' word sets, its holder's word set
            cj = tuple(sorted(tuple(sorted(sub(c))) for c in nd.children if S.nodes[c].key == 'conjunct'))
            coords[(s, cj, sub(nd.parent) if nd.parent not in (None, 'M') else None)] += 1
    return groups, typed, place, coords


def main():
    ap = argparse.ArgumentParser(); ap.add_argument('decoded'); ap.add_argument('outputs'); ap.add_argument('gold'); ap.add_argument('out')
    ap.add_argument('--two-readings', default=None); a = ap.parse_args()
    gold = {}
    for l in open(a.gold):
        o = json.loads(l); gold[o['text']] = o
    outs = {}
    for l in open(a.outputs):
        o = json.loads(l); outs[o['text']] = o
    blank = lambda: dict(messages=0, valid=0, labelled=0, exact=0, derived=0, group=0, typed=0, words=0, keys=0, places=0, msg_places=0, coords=0, coords_right=0)
    R = {'all': blank(), 'webmeet': blank(), 'general': blank()}
    for l in open(a.decoded):
        d = json.loads(l); w = outs.get(d['text'], {}); area = w.get('area', 'webmeet')
        g = gold.get(d['text'])
        for x in (R['all'], R[area]):
            x['messages'] += 1; x['valid'] += int(not w.get('error')); x['exact'] += int(bool(w.get('exact')))
        if g is None: continue
        G = tree(g, g['moves'])
        try: P = tree(g, d['moves']) if d.get('moves') else None
        except Exception: P = None
        for x in (R['all'], R[area]):
            x['derived'] += 1; n = len(g['words']); x['words'] += n; x['coords'] += sum(G[3].values())
            if P is None: continue
            x['group'] += int(P[0] == G[0]); x['typed'] += int(P[1] == G[1])
            k = sum(1 for p in range(n) if p in P[2] and P[2][p][0] == G[2][p][0]); pl = sum(1 for p in range(n) if P[2].get(p) == G[2][p])
            x['keys'] += k; x['places'] += pl; x['msg_places'] += int(pl == n)
            x['coords_right'] += sum((G[3] & P[3]).values())
    out = {}
    for a_, x in R.items():
        pc = lambda u, v: round(100 * u / max(1, v), 2)
        out[a_] = {'messages': x['messages'], 'valid %': pc(x['valid'], x['messages']), 'exact % (of decoded messages)': pc(x['exact'], x['messages']),
                   'messages with derivable label moves': x['derived'], 'grouping exact %': pc(x['group'], x['derived']),
                   'grouping with types exact %': pc(x['typed'], x['derived']), 'word keys right %': pc(x['keys'], x['words']),
                   'word places right %': pc(x['places'], x['words']), 'messages with every word place right %': pc(x['msg_places'], x['derived']),
                   'label coordinations found exactly (conjuncts and holder) %': pc(x['coords_right'], x['coords']), 'label coordinations': x['coords']}
    if a.two_readings: out['two-reading rule (two-readings.mjs)'] = json.load(open(a.two_readings))
    json.dump(out, open(a.out, 'w'), indent=1); print(json.dumps(out, indent=1))


if __name__ == '__main__':
    main()
