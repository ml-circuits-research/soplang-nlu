"""brainVSS root cause: hazard of the first grouping divergence by the label's exact boundary event at a word
(leading closes, then what opens, with types; the type of the wire on top and of the wire the word lands in).
  python fine.py <gold moves.jsonl> <out.json> a=moves.jsonl b=moves.jsonl
Sorted by the excess of first divergences of a over b (b scaled to a's reach)."""
import json, sys, collections
sys.path.insert(0, '/home/salboaie/work/sopworlds/soplang-nlu/strategies/brainvss/e1/rootcause')
from diverge import annotate, sig, bucket


def event(g):
    kg, tg, og = sig(g)
    tail = []
    for x in g['skel'][kg:]:
        if x[0] == 'O': tail.append('open ' + x[1])
        elif x[0] == 'K': tail.append('coordination')
        elif x[0] == 'c': tail.append('claim')
        elif x[0] == 'C': tail.append('close')
        elif x[0] == 'R': tail.append('reopen')
        elif x[0] == 'p': tail.append('point')
    stack = g['stack']
    top = stack[-1] if stack else 'M'
    land = stack[-1 - kg] if kg < len(stack) else 'M'
    return '%s closes from %s, lands in %s: %s' % (bucket(kg, 3), top, land, ', '.join(tail) or 'place')


def main():
    gold = {}
    for l in open(sys.argv[1]):
        o = json.loads(l); gold[o['text']] = o
    G = {t: annotate(o, o['moves']) for t, o in gold.items()}
    out = {}; names = []
    for spec in sys.argv[3:]:
        name, f = spec.split('='); names.append(name)
        reach, div = collections.Counter(), collections.Counter()
        for l in open(f):
            d = json.loads(l); t = d['text']
            if t not in gold: continue
            o = gold[t]; n = len(o['words']); gs = G[t]
            try: rs = annotate(o, d['moves']) if d.get('moves') else None
            except Exception: rs = None
            if rs is None: continue
            for p, g in enumerate(gs):
                if p >= n: break
                e = event(g); reach[e] += 1
                if p >= len(rs) or rs[p]['skel'] != g['skel']: div[e] += 1; break
        out[name] = {e: [reach[e], div[e]] for e in reach}
    a, b = names
    rows = []
    for e in out[a]:
        ra, da = out[a][e]; rb, db = out[b].get(e, [0, 0])
        exp_b = db * ra / rb if rb else 0.0
        rows.append((da - exp_b, e, ra, da, rb, db))
    rows.sort(reverse=True)
    tot = sum(r[0] for r in rows)
    res = [dict(event=e, **{a + '_reached': ra, a + '_diverged': da, a + '_hazard_pct': round(100 * da / max(ra, 1), 1), b + '_reached': rb, b + '_diverged': db,
                b + '_hazard_pct': round(100 * db / max(rb, 1), 1), 'excess': round(x, 1)}) for x, e, ra, da, rb, db in rows]
    json.dump(dict(total_excess=tot, rows=res), open(sys.argv[2], 'w'), indent=1)
    print('total excess', round(tot, 1))
    cum = 0
    for x, e, ra, da, rb, db in rows[:45]:
        cum += x
        print('%6.1f (cum %5.1f)  %-78s %s %d/%d = %.1f%% | %s %d/%d = %.1f%%' % (x, cum, e, a, da, ra, 100 * da / max(ra, 1), b, db, rb, 100 * db / max(rb, 1)))
    print('...')
    for x, e, ra, da, rb, db in rows[-8:]:
        print('%6.1f  %-78s %s %d/%d = %.1f%% | %s %d/%d = %.1f%%' % (x, e, a, da, ra, 100 * da / max(ra, 1), b, db, rb, 100 * db / max(rb, 1)))


if __name__ == '__main__':
    main()
