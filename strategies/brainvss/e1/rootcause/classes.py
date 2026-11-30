"""brainVSS root cause: a reading's grouping by class of message and at the words where a coordination opens.
  python classes.py <gold moves.jsonl> <out.json> name=decoded.jsonl ...
Classes as ROOT-CAUSE.md section 1 (support.py's walk test, then: a coordination opens inside a clause or relation;
some word closes 2+ or opens 2+ wires; the rest). Grouping right = the whole skeleton of the label's moves."""
import json, sys, collections
sys.path.insert(0, '/home/salboaie/work/sopworlds/soplang-nlu/strategies/brainvss/e1/rootcause')
from diverge import annotate, sig
from support import first_gap


def main():
    gold = {}
    for l in open(sys.argv[1]):
        o = json.loads(l); gold[o['text']] = o
    G = {t: annotate(o, o['moves']) for t, o in gold.items()}
    lvl = lambda s: s['stack'][-1 - sig(s)[0]] if sig(s)[0] < len(s['stack']) else 'M'
    def cls(t):
        g = first_gap(gold[t])
        if g is not None: return 'A1 needs reopen or point' if g.startswith('needs') else 'A2 open after the last word' if g.startswith('after the last word') else 'A3 other unsupported'
        if any('K' in sig(s)[1] and lvl(s) != 'M' for s in G[t]): return 'B coordination inside a wire'
        if any(sig(s)[0] >= 2 or len(sig(s)[2]) >= 2 for s in G[t][:len(gold[t]['words'])]): return 'C a word with 2+ closes or opens'
        return 'D rest'
    C = {t: cls(t) for t in gold}
    out = {}
    for spec in sys.argv[3:]:
        name, f = spec.split('=')
        tab = collections.defaultdict(lambda: [0, 0]); kw = collections.defaultdict(lambda: [0, 0])
        for l in open(f):
            d = json.loads(l); t = d['text']
            if t not in gold: continue
            o = gold[t]; n = len(o['words'])
            try: rs = annotate(o, d['moves']) if d.get('moves') else None
            except Exception: rs = None
            ok = rs is not None and len(rs) == len(G[t]) and all(a['skel'] == b['skel'] for a, b in zip(rs, G[t]))
            for k in (C[t], 'all'): tab[k][0] += int(ok); tab[k][1] += 1
            if rs is None: continue
            for p, g in enumerate(G[t]):
                if p >= len(rs): break
                if 'K' in sig(g)[1] and p < n:
                    k = 'coordination opens at the message level' if lvl(g) == 'M' else 'coordination opens inside a clause or relation'
                    kw[k][0] += int(rs[p]['skel'] == g['skel']); kw[k][1] += 1
                if rs[p]['skel'] != g['skel']: break
        out[name] = {'grouping right by class of message': {k: dict(right=v[0], n=v[1]) for k, v in sorted(tab.items())},
                     'coordination words reached with the skeleton right': {k: dict(right=v[0], n=v[1]) for k, v in sorted(kw.items())}}
        print('==', name)
        for k, v in sorted(tab.items()): print('   %-36s %4d / %4d = %.1f%%' % (k, v[0], v[1], 100 * v[0] / max(1, v[1])))
        for k, v in sorted(kw.items()): print('   %-50s %4d / %4d' % (k, v[0], v[1]))
    json.dump(out, open(sys.argv[2], 'w'), indent=1)


if __name__ == '__main__':
    main()
