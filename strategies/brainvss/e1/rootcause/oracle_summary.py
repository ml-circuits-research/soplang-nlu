"""brainVSS root cause: what each oracle recovers (oracle_decode.py's outputs against the label's moves).

The oracle readings come in two blocks: block 1 = the first messages of the sample in file order, all read (a census
of that block); block 2 = a random sample of all the other messages (read in a shuffled order, stopped when the time
was up). Every figure is the stratified estimate over the 2,581 messages whose label derives:
  block 1 count + (messages of block 2 / messages of block 2 read) x block 2 count.
Per mode: the grouping (whole skeleton right), every move right (skeleton, word keys, close atoms, holder keys: the
circuit the label writes), and exact circuits by write.mjs (normal-form core against the circuit the label's moves write).

  python oracle_summary.py <block 1 dir> <block 2 prefix> <gold moves.jsonl> <out.json> mode1 mode2 ...
"""
import json, sys, subprocess, os, glob, collections
sys.path.insert(0, '/home/salboaie/work/sopworlds/soplang-nlu/strategies/brainvss/e1/rootcause')
from diverge import annotate


def load(pattern):
    out = {}
    for p in sorted(glob.glob(pattern)):
        for l in open(p):
            try: d = json.loads(l)
            except Exception: continue
            out[d['text']] = d
    return out


def main():
    b1dir, b2prefix, goldf, outf = sys.argv[1:5]; modes = sys.argv[5:]
    gold = {}
    for l in open(goldf):
        o = json.loads(l); gold[o['text']] = o
    G = {t: annotate(o, o['moves']) for t, o in gold.items()}
    done1 = set(json.load(open(b1dir + '/done.json'))) & set(gold)
    R2 = {m: load('%s.%s.part*.jsonl' % (b2prefix, m)) for m in modes}
    done2 = set.intersection(*[set(r) for r in R2.values()]) & set(gold)
    R1 = {m: load('%s/oracle.%s.part*.jsonl' % (b1dir, m)) for m in modes}
    have1 = all(done1 <= set(R1[m]) for m in modes)
    N = len(gold); N2 = N - len(done1); w2 = N2 / max(1, len(done2))
    print('labels', N, '| block 1 read', len(done1), '| block 2:', N2, 'messages, read', len(done2), '(weight %.3f)' % w2)
    res = {'labels': N, 'block 1 (census)': len(done1), 'block 2 messages': N2, 'block 2 read (random sample)': len(done2)}
    tmp = os.path.dirname(b2prefix) + '/oracle-merged'
    os.makedirs(tmp, exist_ok=True)
    for m in modes:
        blocks = [(done2, R2[m], w2)] + ([(done1, R1[m], 1.0)] if have1 or done1 <= set(R1[m]) else [])
        full = len(blocks) == 2
        merged = '%s/%s.decoded.jsonl' % (tmp, m)
        with open(merged, 'w') as f:
            for texts, R, w in blocks:
                for t in sorted(texts): f.write(json.dumps(R[t]) + '\n')
        outs = '%s/%s.outputs.jsonl' % (tmp, m)
        subprocess.run(['node', '--max-old-space-size=4000', 'strategies/brainvss/e1/write.mjs', merged, outs, '--gold', goldf], capture_output=True, text=True)
        exact = {}
        try:
            for l in open(outs):
                d = json.loads(l); exact[d['text']] = bool(d.get('exact'))
        except Exception: pass
        est = collections.Counter(); raw = collections.Counter()
        for texts, R, w in blocks:
            for t in texts:
                d = R[t]
                try: rs = annotate(gold[t], d['moves']) if d.get('moves') else None
                except Exception: rs = None
                s_ok = rs is not None and len(rs) == len(G[t]) and all(a['skel'] == b['skel'] for a, b in zip(rs, G[t]))
                a_ok = s_ok and all(a['lab'] == b['lab'] for a, b in zip(rs, G[t]))
                for k, v in (('n', 1), ('skeleton', s_ok), ('every move', a_ok), ('exact', exact.get(t, False)), ('overridden', d.get('forced', 0))):
                    est[k] += w * v; raw[k] += int(v)
        res[m] = dict(blocks='both' if full else 'block 2 only', messages_read=raw['n'], estimated_messages=round(est['n']),
                      grouping_pct=round(100 * est['skeleton'] / est['n'], 2), every_move_pct=round(100 * est['every move'] / est['n'], 2),
                      exact_pct=round(100 * est['exact'] / est['n'], 2), decisions_overridden_per_100_messages=round(100 * est['overridden'] / est['n'], 1),
                      raw=dict(raw))
    for ref in ('both', 'block 2 only'):
        b = next((res[m] for m in modes if m == 'base'), None)
        if b is None: break
    # the base on the same blocks as each mode
    for m in modes:
        r = res[m]
        if r['blocks'] == 'both': b = res['base']
        else:
            # base on block 2 only
            est = collections.Counter()
            for t in done2:
                d = R2['base'][t]
                try: rs = annotate(gold[t], d['moves']) if d.get('moves') else None
                except Exception: rs = None
                s_ok = rs is not None and len(rs) == len(G[t]) and all(a['skel'] == b_['skel'] for a, b_ in zip(rs, G[t]))
                a_ok = s_ok and all(a['lab'] == b_['lab'] for a, b_ in zip(rs, G[t]))
                est['n'] += 1; est['skeleton'] += s_ok; est['every move'] += a_ok
            b = dict(grouping_pct=round(100 * est['skeleton'] / est['n'], 2), every_move_pct=round(100 * est['every move'] / est['n'], 2), exact_pct=None)
            r['base_on_the_same_messages'] = b
        r['recovered_grouping_points'] = round(r['grouping_pct'] - b['grouping_pct'], 2)
        r['recovered_every_move_points'] = round(r['every_move_pct'] - b['every_move_pct'], 2)
        if b.get('exact_pct') is not None: r['recovered_exact_points'] = round(r['exact_pct'] - b['exact_pct'], 2)
        print('%-28s %-12s read %4d | grouping %.1f%% (%+.1f) | every move %.1f%% (%+.1f) | exact %.1f%% (%s) | overridden per 100 messages %.0f' % (
            m, r['blocks'], r['messages_read'], r['grouping_pct'], r['recovered_grouping_points'], r['every_move_pct'], r['recovered_every_move_points'], r['exact_pct'],
            '%+.1f' % r['recovered_exact_points'] if 'recovered_exact_points' in r else '-', r['decisions_overridden_per_100_messages']), flush=True)
    json.dump(res, open(outf, 'w'), indent=1)


if __name__ == '__main__':
    main()
