"""brainVSS E1v2: a paired comparison of two decodes of the same messages (RUN-PROTOCOL.md: messages fixed and broken,
not only percentages). Per message: exact (write.mjs's 'exact') and grouping (measure.py's tree: the wires' word sets
equal the label's). Fixed = wrong in A, right in B; broken = right in A, wrong in B; two-sided sign test on fixed vs broken.
  python paired.py <gold.jsonl> <A prefix> <B prefix>      (prefix = .../<run>-<set>-<tag>: -decoded.jsonl, -outputs.jsonl)"""
import json, math, os, sys

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'))
from measure import tree     # noqa: E402


def per_message(gold, prefix):
    outs = {}
    for l in open(prefix + '-outputs.jsonl'):
        o = json.loads(l); outs[o['text']] = o
    r = {}
    for l in open(prefix + '-decoded.jsonl'):
        d = json.loads(l); g = gold.get(d['text'])
        if g is None: continue
        try: grp = bool(d.get('moves')) and tree(g, d['moves'])[0] == tree(g, g['moves'])[0]
        except Exception: grp = False
        r[d['text']] = (bool(outs.get(d['text'], {}).get('exact')), grp)
    return r


def sign_p(a, b):
    n = a + b; k = min(a, b)
    if n == 0: return 1.0
    return min(1.0, 2 * sum(math.comb(n, i) for i in range(k + 1)) / 2 ** n)


def main():
    gold = {}
    for l in open(sys.argv[1]):
        o = json.loads(l); gold[o['text']] = o
    A, B = per_message(gold, sys.argv[2]), per_message(gold, sys.argv[3])
    common = sorted(set(A) & set(B))
    res = {'A': os.path.basename(sys.argv[2]), 'B': os.path.basename(sys.argv[3]), 'messages': len(common)}
    for i, name in ((0, 'exact'), (1, 'grouping')):
        fx = sum(1 for t in common if not A[t][i] and B[t][i]); br = sum(1 for t in common if A[t][i] and not B[t][i])
        res[name] = {'A %': round(100 * sum(A[t][i] for t in common) / max(1, len(common)), 2),
                     'B %': round(100 * sum(B[t][i] for t in common) / max(1, len(common)), 2),
                     'fixed': fx, 'broken': br, 'sign test p': round(sign_p(fx, br), 4)}
    print(json.dumps(res))


if __name__ == '__main__':
    main()
