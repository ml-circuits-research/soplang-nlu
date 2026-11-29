"""brainVSS root cause: what each oracle recovers (oracle_decode.py's outputs against the label's moves).
  python oracle_summary.py <out prefix> <gold moves.jsonl> <out.json> mode1 mode2 ...
Per mode: messages with the whole skeleton right (grouping), with every move right (skeleton, word keys, close atoms,
holder keys: the circuit the label writes), and exact circuits by write.mjs (normal-form core against the circuit the
label's moves write). Points = share of the 2,581 messages whose label derives."""
import json, sys, subprocess, os, glob, collections
sys.path.insert(0, '/home/salboaie/work/sopworlds/soplang-nlu/strategies/brainvss/e1/rootcause')
from diverge import annotate


def main():
    prefix, goldf, outf = sys.argv[1:4]; modes = sys.argv[4:]
    gold = {}
    for l in open(goldf):
        o = json.loads(l); gold[o['text']] = o
    G = {t: annotate(o, o['moves']) for t, o in gold.items()}
    mc = json.load(open(os.path.dirname(prefix) + '/message-class.json'))
    res = {}
    for m in modes:
        parts = sorted(glob.glob('%s.%s.part*.jsonl' % (prefix, m)))
        rows = [json.loads(l) for p in parts for l in open(p)]
        merged = '%s.%s.decoded.jsonl' % (prefix, m)
        with open(merged, 'w') as f:
            for r in rows: f.write(json.dumps(r) + '\n')
        n = sk = al = forced = 0; bycls = collections.Counter()
        for d in rows:
            t = d['text']
            if t not in gold: continue
            n += 1; forced += d.get('forced', 0)
            try: rs = annotate(gold[t], d['moves']) if d.get('moves') else None
            except Exception: rs = None
            s_ok = rs is not None and len(rs) == len(G[t]) and all(a['skel'] == b['skel'] for a, b in zip(rs, G[t]))
            a_ok = s_ok and all(a['lab'] == b['lab'] for a, b in zip(rs, G[t]))
            sk += int(s_ok); al += int(a_ok); bycls[mc[t][:2]] += int(s_ok)
        outs = '%s.%s.outputs.jsonl' % (prefix, m)
        w = subprocess.run(['node', '--max-old-space-size=4000', 'strategies/brainvss/e1/write.mjs', merged, outs, '--gold', goldf], capture_output=True, text=True)
        try: ex = json.loads(w.stdout)['all']
        except Exception: ex = {'exact': -1, 'labelled': n, 'valid': -1}
        res[m] = dict(messages=n, skeleton_right=sk, every_move_right=al, exact=ex['exact'], valid=ex['valid'], decisions_overridden=forced, skeleton_right_by_class=dict(bycls))
        print('%-28s n=%d skeleton %d (%.1f%%) every move %d (%.1f%%) exact %d (%.1f%%) valid %d overridden %d  %s' % (
            m, n, sk, 100 * sk / n, al, 100 * al / n, ex['exact'], 100 * ex['exact'] / n, ex['valid'], forced, dict(sorted(bycls.items()))), flush=True)
    b = res.get('base')
    if b:
        for m, r in res.items():
            r['recovered_skeleton_points'] = round(100 * (r['skeleton_right'] - b['skeleton_right']) / r['messages'], 2)
            r['recovered_exact_points'] = round(100 * (r['exact'] - b['exact']) / r['messages'], 2)
            r['recovered_exact_messages'] = r['exact'] - b['exact']
    json.dump(res, open(outf, 'w'), indent=1)


if __name__ == '__main__':
    main()
