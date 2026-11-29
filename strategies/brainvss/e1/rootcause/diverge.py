"""brainVSS root cause: where a reader's moves first leave the label's moves, per word, by class.

Every message's moves are cut into one segment per word (the moves after the previous place up to this word's place) and
one segment after the last word. A segment is "<k closes> <opens, claims, ...> place". The reader is compared with the
label segment by segment; the first segment whose skeleton differs is the first grouping divergence (skeleton = the
operations, the types of what opens, which stars are claimed or gathered, whether a closed star is held aside; not the
keys, the close atoms or the holder key). Hazard = first divergences in a class / words of that class the reader reached
with the skeleton still right (so a class is normalised by how often the label has it AND the reader got there).

  python diverge.py <gold moves.jsonl> <out.json> name=moves.jsonl [name=moves.jsonl ...]
"""
import json, sys, collections
sys.path.insert(0, '/home/salboaie/work/sopworlds/soplang-nlu/strategies/rvss/model')
from core import State


def annotate(o, moves):
    """-> list of segments; a segment = dict(skel=[...], lab=[...], depth, top, toptypes) ; segment p < n ends with place p"""
    S = State(o['words'], o['gaps'])
    segs = []; cur = dict(skel=[], lab=[], depth=len(S.stack) - 1, stack=[S.node(E.h).t for E in S.stack[1:]], mv=[])
    for m in moves:
        op = m['op']
        if op == 'open': sk, lb = ('O', m['t']), None
        elif op == 'coord': sk, lb = ('K', tuple(sorted(m['gather']))), None
        elif op == 'claim': sk, lb = ('c', m['item']), m['key']
        elif op == 'place': sk, lb = ('P',), m['key']
        elif op == 'close':
            at = S.top().at
            sk, lb = ('C', at == 'held'), (tuple(sorted(tuple(a) for a in m['atoms'])), at)
        elif op == 'reopen': sk, lb = ('R', tuple(m['chain'])), None
        elif op == 'point': sk, lb = ('p', m['target']), m['key']
        else: raise ValueError(op)
        if op == 'close': cur.setdefault('closed_types', []).append(S.node(S.top().h).t)
        S.apply(m)
        cur['skel'].append(sk); cur['lab'].append(lb); cur['mv'].append(m)
        if op == 'place':
            segs.append(cur)
            cur = dict(skel=[], lab=[], depth=len(S.stack) - 1, stack=[S.node(E.h).t for E in S.stack[1:]], mv=[])
    segs.append(cur)
    if not S.done(): raise ValueError('not done')
    return segs


def sig(seg):
    """(leading closes, tail letters, opened types)"""
    sk = seg['skel']; k = 0
    while k < len(sk) and sk[k][0] == 'C': k += 1
    tail = sk[k:]
    opens = [x[1] if x[0] == 'O' else 'coordination' for x in tail if x[0] in 'OK']
    return k, ''.join(x[0] for x in tail), opens


def bucket(k, cap=3):
    return str(k) if k < cap else '%d+' % cap


def classify(G, R):
    """the kind of the first skeleton divergence in one word's segment (label segment G, reader segment R)"""
    kg, tg, og = sig(G); kr, tr, orr = sig(R)
    if any(x[0] in 'Rp' for x in G['skel']) and not any(x[0] in 'Rp' for x in R['skel']): return 'label needs reopen or point'
    if kr < kg: main = 'closes too few (stays in a wire the label closes)'
    elif kr > kg: main = 'closes too many (closes a wire the label keeps open)'
    else: main = None
    if main:
        same_tail = (tg == tr and og == orr)
        return main + (', then the same opens as the label' if same_tail else ', and other opens')
    # same number of leading closes
    if [x for x in G['skel'][:kg]] != [x for x in R['skel'][:kr]]: return 'closed star held aside vs placed (same closes)'
    if len(og) != len(orr): return 'opens too few (places where the label opens)' if len(orr) < len(og) else 'opens too many (opens where the label places)'
    if og != orr: return 'type of what opens'
    return 'claims, gathers or closes after an open'


def main():
    gold = {}
    for l in open(sys.argv[1]):
        o = json.loads(l); gold[o['text']] = o
    out = {}
    G = {}
    for t, o in gold.items(): G[t] = annotate(o, o['moves'])
    # the label's own class frequencies
    freq = collections.Counter()
    for t, segs in G.items():
        n = len(gold[t]['words'])
        for p, s in enumerate(segs):
            k, tail, opens = sig(s)
            freq[('words' if p < n else 'end', bucket(k), bucket(len(opens)))] += 1
    out['label segments by (where, leading closes, opens)'] = {' / '.join(k): v for k, v in sorted(freq.items())}
    for spec in sys.argv[3:]:
        name, f = spec.split('=')
        res = dict(messages=0, no_moves=0, skeleton_right=0, all_right=0, label_only_wrong=0)
        risk = collections.defaultdict(collections.Counter); err = collections.defaultdict(collections.Counter)
        kinds = collections.Counter(); conf = collections.Counter(); conf_end = collections.Counter()
        labfirst = collections.Counter()
        rows = []
        for l in open(f):
            d = json.loads(l); t = d['text']
            if t not in gold: continue
            res['messages'] += 1
            o = gold[t]; n = len(o['words']); gs = G[t]
            try: rs = annotate(o, d['moves']) if d.get('moves') else None
            except Exception: rs = None
            if rs is None: res['no_moves'] += 1
            first = None; lab_first = None
            for p, g in enumerate(gs):
                kg, tg, og = sig(g)
                where = 'words' if p < n else 'end'
                cls = dict(closes=bucket(kg), opens=bucket(len(og)), depth=bucket(g['depth'], 6), where=where,
                           closes_x_opens=bucket(kg) + ' closes, ' + bucket(len(og)) + ' opens',
                           closes_exact=bucket(kg, 8),
                           top=(g['stack'][-1] if g['stack'] else 'M'),
                           depth_x_closes=bucket(g['depth'], 4) + ' deep, ' + bucket(kg) + ' closes',
                           top_x_closes=(g['stack'][-1] if g['stack'] else 'M') + ', ' + bucket(kg) + ' closes',
                           tail=tg if tg in ('P', 'OP', 'OOP', 'OcP', 'KP', 'OOcP', '') else 'other')
                if where == 'words':
                    for a, b in cls.items(): risk[a][b] += 1
                    risk['all']['all'] += 1
                else: risk['end']['closes ' + bucket(kg, 8) + ', tail ' + (tg or '-')] += 0; risk['end-all']['all'] += 1
                if rs is None or p >= len(rs):
                    first = (p, 'no reading', g, None); break
                r = rs[p]
                if r['skel'] != g['skel']:
                    first = (p, classify(g, r), g, r); break
                if lab_first is None and r['lab'] != g['lab']:
                    j = next(i for i in range(len(g['lab'])) if r['lab'][i] != g['lab'][i])
                    what = g['skel'][j][0]
                    lab_first = (p, {'P': 'word key', 'C': 'close atoms or holder key', 'c': 'claim key', 'p': 'point key'}.get(what, what))
            if first is None:
                res['skeleton_right'] += 1
                if lab_first is None: res['all_right'] += 1
                else: res['label_only_wrong'] += 1; labfirst[lab_first[1]] += 1
                continue
            p, kind, g, r = first
            where = 'words' if p < n else 'end'
            kinds[(where, kind)] += 1
            kg, tg, og = sig(g)
            if where == 'words':
                cls = dict(closes=bucket(kg), opens=bucket(len(og)), depth=bucket(g['depth'], 6), where=where,
                           closes_x_opens=bucket(kg) + ' closes, ' + bucket(len(og)) + ' opens',
                           closes_exact=bucket(kg, 8),
                           top=(g['stack'][-1] if g['stack'] else 'M'),
                           depth_x_closes=bucket(g['depth'], 4) + ' deep, ' + bucket(kg) + ' closes',
                           top_x_closes=(g['stack'][-1] if g['stack'] else 'M') + ', ' + bucket(kg) + ' closes',
                           tail=tg if tg in ('P', 'OP', 'OOP', 'OcP', 'KP', 'OOcP', '') else 'other')
                for a, b in cls.items(): err[a][b] += 1
                err['all']['all'] += 1
            else: err['end-all']['all'] += 1
            if r is not None:
                kr, tr, orr = sig(r)
                (conf if where == 'words' else conf_end)[(bucket(kg, 5), bucket(kr, 5))] += 1
            rows.append(dict(text=t, p=p, n=n, where=where, kind=kind, depth=g['depth'], stack=g['stack'],
                             gold=[m for m in g['mv']], reader=[m for m in r['mv']] if r else None,
                             label_error_before=lab_first[1] if lab_first and lab_first[0] < p else None))
        res['first skeleton divergence, by kind'] = {a + ': ' + b: v for (a, b), v in kinds.most_common()}
        res['label-only failures, by first wrong label'] = dict(labfirst.most_common())
        hz = {}
        for a in risk:
            hz[a] = {b: dict(reached=risk[a][b], diverged=err[a][b], hazard_pct=round(100 * err[a][b] / max(1, risk[a][b]), 2),
                             share_of_divergences_pct=round(100 * err[a][b] / max(1, sum(err[a].values())), 1))
                     for b in sorted(risk[a])}
        res['hazard'] = hz
        res['leading closes at the first divergence in the words: label -> reader'] = {'%s -> %s' % k: v for k, v in sorted(conf.items())}
        res['leading closes at the first divergence after the last word: label -> reader'] = {'%s -> %s' % k: v for k, v in sorted(conf_end.items())}
        out[name] = res
        with open(sys.argv[2].replace('.json', '') + '.' + name + '.rows.jsonl', 'w') as fo:
            for r in rows: fo.write(json.dumps(r) + '\n')
    json.dump(out, open(sys.argv[2], 'w'), indent=1)
    # a compact print
    for name, res in out.items():
        if not isinstance(res, dict) or 'hazard' not in res: continue
        print('==', name, {k: v for k, v in res.items() if isinstance(v, int)})
        for k, v in res['first skeleton divergence, by kind'].items(): print('   ', v, k)
        print('   label-only:', res['label-only failures, by first wrong label'])


if __name__ == '__main__':
    main()
