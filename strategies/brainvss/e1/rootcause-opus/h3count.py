"""brainVSS E1 root cause (Opus), step 3: what the reader's mechanism can express, and whether a declared constraint
forced its first grouping error.

1. Action-set limits, on the label's moves: words that open more than 3 constellations (E1's decoder allows at most 3
   opens per word), words with k closes before them, opens after the last word while a wire could close (E1 forces
   closing there), reopen and point.
2. First grouping divergence of a reader against the label (word by word: the moves from the previous place up to this
   word's place; skeleton = operations, opened types, claimed/gathered items, held or placed; not keys or atoms). At
   that word, for a reader that closes fewer wires than the label: could the reader have closed the wire it kept open
   under E1's declared constraints (decode.py can_close: a nominal needs a head, a relation a 'to', a coordination two
   conjuncts of one type)? If not, the stay was forced by an earlier key (a word keyed 'dependent' where the label has
   'head'), not chosen by the close gate. Also: were all keys before the divergence right?
  python h3count.py <gold moves.jsonl> <out.json> name=moves.jsonl ...
"""
import json, sys, collections
sys.path.insert(0, '/home/salboaie/work/sopworlds/soplang-nlu/strategies/rvss/model')
from core import State


def segments(moves):
    segs, cur = [], []
    for m in moves:
        cur.append(m)
        if m['op'] == 'place': segs.append(cur); cur = []
    segs.append(cur)
    return segs


def skel(m):
    op = m['op']
    if op == 'open': return ('O', m['t'])
    if op == 'coord': return ('K',)
    if op == 'claim': return ('c',)
    if op == 'close': return ('C',)
    return (op[0].upper(),)


def lead_closes(seg):
    k = 0
    while k < len(seg) and seg[k]['op'] == 'close': k += 1
    return k


def can_close(S, h):
    nd = S.node(h)
    if nd.t == 'nominal': return any(k == 'head' for _, k in nd.words)
    if nd.t == 'relation': return any(S.nodes[c].key == 'to' for c in nd.children)
    if nd.t == 'coordination':
        cj = [S.nodes[c].t for c in nd.children if S.nodes[c].key == 'conjunct']
        return len(cj) >= 2 and len(set(cj)) == 1
    return bool(nd.words or nd.children)


def keys_of(seg):
    return [m.get('key') for m in seg if m['op'] in ('place', 'claim')]


def main():
    gold = {}
    for l in open(sys.argv[1]):
        o = json.loads(l); gold[o['text']] = o
    out = {}
    # 1. action-set limits on the label
    A = collections.Counter(); n_words = 0
    for o in gold.values():
        segs = segments(o['moves']); n = len(o['words'])
        for i, sg in enumerate(segs):
            if i < n: n_words += 1
            no = sum(1 for m in sg if m['op'] in ('open', 'coord'))
            A['opens at a word: %s' % (str(no) if no < 4 else '4+')] += 1
            A['closes at a word: %s' % (str(lead_closes(sg)) if lead_closes(sg) < 4 else '4+')] += 1
            if any(m['op'] in ('reopen', 'point') for m in sg): A['segments with reopen or point'] += 1
        msg_flags = set()
        for i, sg in enumerate(segs):
            no = sum(1 for m in sg if m['op'] in ('open', 'coord'))
            if no > 3: msg_flags.add('a word opens 4 or more')
            if any(m['op'] in ('reopen', 'point') for m in sg): msg_flags.add('reopen or point')
        for f in msg_flags: A['messages: ' + f] += 1
    A['messages'] = len(gold); A['segments'] = sum(len(o['words']) + 1 for o in gold.values())
    out['label'] = dict(sorted(A.items()))
    # 2. first divergence of each reader
    for spec in sys.argv[3:]:
        name, f = spec.split('=')
        C = collections.Counter()
        for l in open(f):
            d = json.loads(l); t = d['text']
            if t not in gold or not d.get('moves'): continue
            o = gold[t]; gs = segments(o['moves']); rs = segments(d['moves'])
            Sg, Sr = State(o['words'], o['gaps']), State(o['words'], o['gaps'])
            keys_ok = True; div = None
            for i in range(min(len(gs), len(rs))):
                if [skel(m) for m in gs[i]] != [skel(m) for m in rs[i]]: div = i; break
                if keys_of(gs[i]) != keys_of(rs[i]): keys_ok = False
                try:
                    for m in gs[i]: Sg.apply(m)
                    for m in rs[i]: Sr.apply(m)
                except Exception: div = -1; break
            C['messages'] += 1
            if div is None: C['no skeleton divergence'] += 1; continue
            if div == -1: C['replay error'] += 1; continue
            kg, kr = lead_closes(gs[div]), lead_closes(rs[div])
            pre = 'keys before it all right' if keys_ok else 'a key before it wrong'
            if kr < kg:
                # the wire the reader kept open: the (kr)-th from the top of its stack
                try:
                    Sx = Sr.clone()
                    for m in rs[div][:kr]: Sx.apply(m)
                    h = Sx.top().h
                    forced = (h == 'M') or bool(Sx.top().held) or not can_close(Sx, h)
                    typ = Sx.node(h).t
                except Exception:
                    forced, typ = None, '?'
                cls = 'closes too few: stay forced by a constraint' if forced else 'closes too few: the close gate chose to stay'
                C[cls] += 1; C[cls + ' | ' + pre] += 1; C[cls + ' | wire ' + typ] += 1
            elif kr > kg:
                C['closes too many'] += 1; C['closes too many | ' + pre] += 1
            else:
                no_g = sum(1 for m in gs[div] if m['op'] in ('open', 'coord')); no_r = sum(1 for m in rs[div] if m['op'] in ('open', 'coord'))
                cls = 'same closes: opens too few' if no_r < no_g else 'same closes: opens too many' if no_r > no_g else 'same closes: other (type, claim, gather, held)'
                C[cls] += 1; C[cls + ' | ' + pre] += 1
                if no_g > 3 and no_r <= 3: C['same closes: label opens 4+ at the word'] += 1
        out[name] = dict(sorted(C.items()))
    json.dump(out, open(sys.argv[2], 'w'), indent=1)
    print(json.dumps(out, indent=1))


if __name__ == '__main__':
    main()
