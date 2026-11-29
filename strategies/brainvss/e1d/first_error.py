"""brainVSS E1d: where a free-running E1 reading first leaves the gold moves (dev split), one category per message, and
the reconciliation with the exact count (Astra's review of E1c: the first-error rows summed to 1,455 while 2,443 - 1,016
exact = 1,427).

The decoded and the gold moves are walked side by side; an open move is compared without its key in the holder ('at',
which E1 decides when the constellation closes), and that key is compared when both close it. The first difference
is put in one category (each message counts once):
  premature close        E1 closes where the gold moves do not (place, open or claim)
  missed close           the gold moves close where E1 places, opens or claims
  open vs place          one opens where the other places
  type of an open        both open, different types (or a coordination's gathered stars)
  where a closed one goes  both close, different key in the holder (or held aside)
  relation ambiguity / clause form   both close, different close atoms
  word key               both place, different key
  claim                  a claim on one side only, or a different claim
  reopen or point        the gold move is a reopen or a point (E1 has neither)
  no reading             E1 wrote no moves
Then crossed with exact (write.mjs's flag: the circuit's normal-form core equals the gold circuit's).

  python first_error.py <decoded.jsonl> <outputs.jsonl (write.mjs --gold)> <gold moves.jsonl> <out.json>
"""
import json, sys
from collections import Counter


def category(g, d, gat, dat):
    if g is None or d is None: return 'one side ends first'
    go, do = g['op'], d['op']
    if go in ('reopen', 'point'): return 'reopen or point'
    if go == do:
        if go == 'place': return 'word key'
        if go == 'open': return 'type of an open'
        if go == 'coord': return 'type of an open'
        if go == 'claim': return 'claim'
        if go == 'close':
            ga, da = dict(map(tuple, g['atoms'])), dict(map(tuple, d['atoms']))
            if ga.get('attachment') != da.get('attachment'): return 'relation ambiguity'
            if ga.get('form') != da.get('form'): return 'clause form'
            if gat != dat: return 'where a closed one goes'
            return 'other close atoms'
    if do == 'close': return 'premature close'
    if go == 'close': return 'missed close'
    if {go, do} <= {'open', 'coord', 'place'}: return 'type of an open' if go != 'place' and do != 'place' else 'open vs place'
    if 'claim' in (go, do): return 'claim'
    return 'other'


def first_diff(gm, dm):
    gat, dat = {}, {}
    gopen, dopen = {}, {}
    stack_g, stack_d = [], []
    for i in range(max(len(gm), len(dm))):
        g = gm[i] if i < len(gm) else None; d = dm[i] if i < len(dm) else None
        strip = lambda m: {k: v for k, v in m.items() if k != 'at'} if m and m['op'] in ('open', 'coord') else m
        if strip(g) != strip(d):
            return i, category(g, d, None, None)
        if g['op'] in ('open', 'coord'): stack_g.append(g.get('at')); stack_d.append(d.get('at'))
        if g['op'] == 'close':
            a, b = stack_g.pop(), stack_d.pop()
            if a != b: return i, 'where a closed one goes'
        if g['op'] == 'reopen': return i, 'reopen or point'
    return None, None


def main():
    dec, outs, goldf, outp = sys.argv[1:5]
    gold = {json.loads(l)['text']: json.loads(l) for l in open(goldf)}
    ex = {json.loads(l)['text']: json.loads(l) for l in open(outs)}
    cats, cross = Counter(), Counter()
    n = 0
    for l in open(dec):
        d = json.loads(l); n += 1; g = gold[d['text']]; exact = bool(ex[d['text']].get('exact'))
        if not d.get('moves'): c = 'no reading'
        else:
            _, c = first_diff(g['moves'], d['moves'])
            if c is None: c = 'none (same moves)'
        cats[c] += 1; cross[(c == 'none (same moves)', exact)] += 1
    res = {'messages': n, 'exact (write.mjs)': sum(v for (s, e), v in cross.items() if e),
           'first difference, by category': dict(cats.most_common()),
           'messages with a first difference': n - cats['none (same moves)'],
           'same moves and exact': cross[(True, True)], 'same moves, not exact': cross[(True, False)],
           'a difference, yet exact (another derivation of the same circuit)': cross[(False, True)], 'a difference, not exact': cross[(False, False)]}
    json.dump(res, open(outp, 'w'), indent=1); print(json.dumps(res, indent=1))


if __name__ == '__main__':
    main()
