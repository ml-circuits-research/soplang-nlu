"""brainVSS E1: merge the outputs of parity_check.py --shard i/k into one (counts summed, maxima taken).
  python parity_merge.py <out.json> <shard0.json> <shard1.json> ..."""
import sys, json, collections


def add(a, b):
    for k, v in b.items():
        if isinstance(v, dict): add(a.setdefault(k, {}), v)
        elif isinstance(v, bool) or isinstance(v, str) or v is None: a[k] = v
        elif isinstance(v, list): a.setdefault(k, []).extend(v)
        elif k in ('max', 'tol', 'score_tol') or k.startswith('loop: max'): a[k] = max(a.get(k, 0), v)
        elif k.endswith('pct'): pass
        else: a[k] = a.get(k, 0) + v


out = {}
parts = [json.load(open(f)) for f in sys.argv[2:]]
for p in parts:
    r = p.pop('reachability', None); m = p.pop('records_manifest', None)
    add(out, p)
    if r is not None: out['reachability'] = r            # reachability covers every label in each shard
    out['records_manifest'] = m
if 'forced' in out: out['forced']['replayed_pct'] = round(100 * out['forced'].get('replayed by the loop', 0) / max(out['forced'].get('labels', 1), 1), 2)
if 'free' in out: pass
json.dump(out, open(sys.argv[1], 'w'), indent=1)
print(json.dumps({k: out[k] for k in ('messages', 'total', 'forced', 'free') if k in out}, indent=1))
