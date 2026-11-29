"""brainVSS root cause: the close decisions one by one along the label's path.

At a word where the label closes k wires, a reader that closes one wire at a time takes k + 1 close decisions: "close"
for the wires 0..k-1 counted from the top of the stack, then "stay" for wire k (asked only when that wire could close:
not the message level, nothing held aside in it). For every word the reader reached with the skeleton still right
(diverge.py), this counts each of those decisions as right or wrong for the reader (its own number of leading closes
at that word: fewer = its first wrong decision is a "stay" where the label closes; more = a "close" where the label
stays), by the index of the decision in the cascade, by the type of the wire asked and by what the word then does.

  python gates.py <gold moves.jsonl> <out.json> name=moves.jsonl ...
"""
import json, sys, collections
sys.path.insert(0, '/home/salboaie/work/sopworlds/soplang-nlu/strategies/brainvss/e1/rootcause')
from diverge import annotate, sig, bucket


def main():
    gold = {}
    for l in open(sys.argv[1]):
        o = json.loads(l); gold[o['text']] = o
    G = {t: annotate(o, o['moves']) for t, o in gold.items()}
    out = {}
    for spec in sys.argv[3:]:
        name, f = spec.split('=')
        T = collections.defaultdict(lambda: collections.Counter())      # table -> (class, 'n'|'wrong')
        for l in open(f):
            d = json.loads(l); t = d['text']
            if t not in gold: continue
            o = gold[t]; n = len(o['words']); gs = G[t]
            try: rs = annotate(o, d['moves']) if d.get('moves') else None
            except Exception: rs = None
            if rs is None: continue
            for p, g in enumerate(gs):
                if p >= n: break                     # after the last word closing is forced in E1
                if p >= len(rs): break
                r = rs[p]
                kg, tg, og = sig(g); kr, tr, orr = sig(r)
                stack = g['stack']                   # types, bottom..top, before the word
                held_top = False
                # decisions along the label's path
                for i in range(kg + 1):
                    asked_type = stack[-1 - i] if i < len(stack) else 'M'
                    lab = 'close' if i < kg else 'stay'
                    if lab == 'stay' and asked_type == 'M': break          # nothing to ask at the message level
                    wrong = (kr == i and lab == 'close') or (kr > kg and i == kg)
                    reached = kr >= i
                    if not reached: break
                    after = 'coordination opens' if 'K' in tg else ('opens ' + '+'.join(og) if og else 'places the word') if lab == 'stay' else '-'
                    holder_type = stack[-2 - i] if i + 1 < len(stack) else 'M'
                    for tab, cls in (('by index and label', '%s | %s' % (bucket(i, 4), lab)),
                                     ('by index, label and wire type', '%s | %s | %s' % (bucket(i, 3), lab, asked_type)),
                                     ('by label and wire type', '%s | %s' % (lab, asked_type)),
                                     ('stay decisions by index and what the word then does', '%s | %s' % (bucket(i, 3), after) if lab == 'stay' else None),
                                     ('by index, label, wire type in holder type', '%s | %s | %s in %s' % (bucket(i, 2), lab, asked_type, holder_type)),
                                     ('all', 'all')):
                        if cls is None: continue
                        T[tab][(cls, 'n')] += 1; T[tab][(cls, 'wrong')] += int(wrong)
                    if wrong: break
                if r['skel'] != g['skel']: break
        res = {}
        for tab, c in T.items():
            res[tab] = {cls: dict(n=c[(cls, 'n')], wrong=c[(cls, 'wrong')], wrong_pct=round(100 * c[(cls, 'wrong')] / c[(cls, 'n')], 2))
                        for cls in sorted({k[0] for k in c})}
        out[name] = res
    json.dump(out, open(sys.argv[2], 'w'), indent=1)
    names = list(out)
    for tab in out[names[0]]:
        print('---', tab)
        for cls in out[names[0]][tab]:
            row = []
            for nm in names:
                x = out[nm][tab].get(cls)
                row.append('%s %d/%d = %.2f%%' % (nm, x['wrong'], x['n'], x['wrong_pct']) if x else nm + ' -')
            a, b = out[names[0]][tab][cls], out[names[-1]][tab].get(cls)
            if b and b['n'] >= 1 and a['n'] >= 50: row.append('ratio %.2f' % (a['wrong_pct'] / max(b['wrong_pct'], 0.01)))
            if a['n'] >= 40: print('   %-60s' % cls, ' | '.join(row))


if __name__ == '__main__':
    main()
