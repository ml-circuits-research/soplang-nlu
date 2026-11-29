"""brainVSS E1d step 2: at the gold two-way boundaries (attach.py), where does each reader's own final reading put the
relation that begins at word s? A reader's moves are walked with rVSS's State: at word s (right after word s-1 is
placed) the run of closes followed by an open of a relation gives its destination; it is right when the destination's
words before s are the gold destination's (the nominal's, or its holder's). Readers: E1c free running (its decoded
moves), the held-out rVSS (its circuits turned into moves by r0b's moves-of.mjs), E1c with the oracle's attachment.

  python attach_inspect.py <gold moves.jsonl> <out.json> name=<moves.jsonl[:field]> ...
"""
import json, sys
sys.path.insert(0, '/home/salboaie/work/sopworlds/soplang-nlu/strategies/rvss/model')
from core import State
HOLD = ('nominal', 'clause', 'coordination')


def span(S, h, s):
    out = set(); nd = S.node(h)
    out |= {p for p, _ in nd.words if p < s}
    for c in nd.children: out |= span(S, c, s)
    return frozenset(out)


def holder_index(S):
    for j in range(len(S.stack) - 2, -1, -1):
        h = S.stack[j].h
        if h == 'M': return None
        if S.node(h).t in HOLD: return j
    return None


def relation_dests(o, moves, gold=False):
    """{s: (destination span, k closes, kH or None, top is a closable-looking nominal)} at every relation opened right after
    word s-1 is placed"""
    S = State(o['words'], o['gaps']); out = {}; i = 0; prev = True
    while i < len(moves):
        mv = moves[i]
        if mv['op'] in ('reopen', 'point'): break
        if prev and S.p < S.n:
            k = 0
            while i + k < len(moves) and moves[i + k]['op'] == 'close': k += 1
            nx = moves[i + k] if i + k < len(moves) else None
            if nx is not None and nx['op'] == 'open' and nx['t'] == 'relation' and k < len(S.stack):
                X = S.top().h
                nominal = X != 'M' and S.node(X).t == 'nominal' and any(kk == 'head' for _, kk in S.node(X).words)
                j = holder_index(S)
                kH = len(S.stack) - 1 - j if j is not None else None
                d = S.stack[len(S.stack) - 1 - k].h
                out[S.p] = (span(S, d, S.p), k, kH, nominal)
        prev = mv['op'] == 'place'
        try: S.apply(mv)
        except Exception: break
        i += 1
    return out


def main():
    goldf, outp = sys.argv[1:3]
    gold = [json.loads(l) for l in open(goldf)]
    readers = {}
    for spec in sys.argv[3:]:
        name, f = spec.split('=', 1); fld = 'moves'
        if ':' in f: f, fld = f.split(':')
        readers[name] = {json.loads(l)['text']: json.loads(l).get(fld) for l in open(f)}
    res = {name: {'boundaries': 0, 'right': 0, 'right where gold stays': 0, 'gold stays': 0, 'right where gold goes to the holder': 0, 'gold to holder': 0,
                  'no relation opened at s': 0, 'other destination': 0, 'no reading': 0} for name in readers}
    for o in gold:
        if not o.get('moves'): continue
        G = relation_dests(o, o['moves'])
        two = {s: v for s, v in G.items() if v[3] and v[2] is not None and (v[1] == 0 or v[1] == v[2])}
        if not two: continue
        for name, rd in readers.items():
            mv = rd.get(o['text'])
            Rd = relation_dests(o, mv) if mv else None
            for s, (gs, k, kH, _) in two.items():
                x = res[name]; x['boundaries'] += 1; stay = k == 0
                x['gold stays' if stay else 'gold to holder'] += 1
                if Rd is None: x['no reading'] += 1; continue
                r = Rd.get(s)
                if r is None: x['no relation opened at s'] += 1; continue
                if r[0] == gs:
                    x['right'] += 1; x['right where gold stays' if stay else 'right where gold goes to the holder'] += 1
                else: x['other destination'] += 1
    for x in res.values():
        x['right %'] = round(100 * x['right'] / max(1, x['boundaries']), 2)
        x['right % where gold stays'] = round(100 * x['right where gold stays'] / max(1, x['gold stays']), 2)
        x['right % where gold goes to the holder'] = round(100 * x['right where gold goes to the holder'] / max(1, x['gold to holder']), 2)
    json.dump(res, open(outp, 'w'), indent=1); print(json.dumps(res, indent=1))


if __name__ == '__main__':
    main()
