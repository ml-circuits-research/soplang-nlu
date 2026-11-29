import json, sys
sys.path.insert(0, '/home/salboaie/work/sopworlds/soplang-nlu/strategies/brainvss/e1')
from measure import tree
gold = {}
for l in open(sys.argv[1]):
    o = json.loads(l); gold[o['text']] = o
for name, f in zip(sys.argv[2::2], sys.argv[3::2]):
    c = dict(n=0, nomoves=0, count_wrong=0, split_wrong=0, type_wrong=0, key_wrong=0, all_right=0, more=0, fewer=0)
    tw = dict(clause=[0,0], nominal=[0,0], relation=[0,0], coordination=[0,0])
    for l in open(f):
        d = json.loads(l); g = gold.get(d['text'])
        if g is None: continue
        c['n'] += 1
        G = tree(g, g['moves'])
        try: P = tree(g, d['moves']) if d.get('moves') else None
        except Exception: P = None
        if P is None: c['nomoves'] += 1; continue
        ng, np_ = sum(G[0].values()), sum(P[0].values())
        # per type wire counts
        for t in tw:
            gt = sum(v for (tt, s), v in G[1].items() if tt == t); pt = sum(v for (tt, s), v in P[1].items() if tt == t)
            tw[t][0] += gt; tw[t][1] += min(gt, pt) if False else 0
        if ng != np_:
            c['count_wrong'] += 1; c['more' if np_ > ng else 'fewer'] += 1
        elif P[0] != G[0]: c['split_wrong'] += 1
        elif P[1] != G[1]: c['type_wrong'] += 1
        elif any(P[2].get(p) != G[2][p] for p in G[2]): c['key_wrong'] += 1
        else: c['all_right'] += 1
    n = c['n']
    print(name, {k: (f"{100*v/n:.1f}%" if k != 'n' else v) for k, v in c.items()})
