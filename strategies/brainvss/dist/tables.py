"""brainVSS dist: the result tables (Markdown) from <dir>/probes/results.jsonl. Every number of errors is the mean of
the seeds (the range over the seeds is given for the whole dev split).

  python strategies/brainvss/dist/tables.py $SOP_NLU_LOCAL_DATA/brainvss/dist
"""
import json, os, sys
from collections import defaultdict
import numpy as np

KEYS = ['head', 'dependent', 'marker', 'negation', 'conjunction', 'verb', 'auxiliary', 'modifier', 'discourse']
TYP = ['nominal', 'relation', 'coordination', 'clause']
BUCKETS = ['0', '1-4', '5-49', '50+']
ORDER = [('S', 0), ('S+V', 64), ('S+V', 128), ('S+Vt', 64), ('S+I', 0), ('S+V+I', 64), ('S+V+I', 128), ('S+I3', 0), ('S+Vw', 64), ('V', 64), ('S+R', 64)]
TARGETS = [('key', 'the key of the word (9 keys)'), ('first', 'the word is the first word of its wire'), ('last', 'the word is the last word of its wire'),
           ('opens', 'the oracle opens a wire just before the word'), ('closes', 'the oracle closes a wire just before the word')]


def name(f, d): return f + (' (%d)' % d if d else '')
def cell(e, n): return '%.0f (%.2f%%)' % (e, 100 * e / n) if n else '-'


def main():
    d = sys.argv[1]
    R = defaultdict(list)
    for l in open(os.path.join(d, 'probes', 'results.jsonl')):
        o = json.loads(l); R[(o['target'], o['feat'], o['dim'])].append(o)
    any_ = next(iter(R.values()))[0]
    nb = any_['dev words by bucket']; nt = any_['dev words by wire type']; N = any_['dev words']
    print('Dev words by how often the word occurs in the fitting set, and how many have a vector (own form or lower-cased form):\n')
    print('| Occurrences in the fitting set | Dev words | With a vector |\n| --- | ---: | ---: |')
    for b in range(4): print('| %s | %d | %d (%.1f%%) |' % (BUCKETS[b], nb[b], any_['dev words with a vector by bucket'][b], 100 * any_['dev words with a vector by bucket'][b] / nb[b]))
    print('| all | %d | %d (%.1f%%) |' % (N, sum(any_['dev words with a vector by bucket']), 100 * sum(any_['dev words with a vector by bucket']) / N))
    for t, title in TARGETS:
        rs = {(f, dm): R.get((t, f, dm)) for f, dm in ORDER}
        if not any(rs.values()): continue
        o0 = next(v for v in rs.values() if v)[0]
        print('\n### Target: %s\n' % title)
        print('Dev errors (error rate), mean of %d seeds. The majority answer alone makes %d errors (%.2f%%).\n' % (
            len(next(v for v in rs.values() if v)), o0['dev errors of the majority answer'], 100 * o0['dev errors of the majority answer'] / N))
        print('| Features | All (%d) | Seeds: least to most | 0 (%d) | 1-4 (%d) | 5-49 (%d) | 50+ (%d) |\n| --- | ---: | ---: | ---: | ---: | ---: | ---: |' % (N, *nb))
        for (f, dm), v in rs.items():
            if not v: continue
            e = np.mean([o['dev errors'] for o in v]); eb = np.mean([o['dev errors by bucket'] for o in v], 0)
            print('| %s | %s | %d to %d | %s |' % (name(f, dm), cell(e, N), min(o['dev errors'] for o in v), max(o['dev errors'] for o in v),
                                                 ' | '.join(cell(eb[b], nb[b]) for b in range(4))))
        if t == 'key':
            nk = o0['dev words by gold key']
            print('\nDev errors by gold key (mean of the seeds):\n')
            print('| Features | ' + ' | '.join('%s (%d)' % (KEYS[k], nk[k]) for k in range(9)) + ' |\n| --- |' + ' ---: |' * 9)
            for (f, dm), v in rs.items():
                if not v: continue
                ek = np.mean([o['dev errors by gold key'] for o in v], 0)
                print('| %s | %s |' % (name(f, dm), ' | '.join('%.0f' % x for x in ek)))
        else:
            print('\nDev errors by the type of the wire the word sits in (mean of the seeds):\n')
            print('| Features | ' + ' | '.join('%s (%d)' % (TYP[k], nt[k]) for k in range(4)) + ' |\n| --- |' + ' ---: |' * 4)
            for (f, dm), v in rs.items():
                if not v: continue
                ek = np.mean([o['dev errors by wire type'] for o in v], 0)
                print('| %s | %s |' % (name(f, dm), ' | '.join(cell(ek[k], nt[k]) for k in range(4))))
        if t in ('first', 'last'):
            nbt = np.array(o0['dev words by bucket and wire type'])
            print('\nThe same for the words seen fewer than 5 times in the fitting set (buckets 0 and 1-4 together):\n')
            n2 = nbt[:2].sum(0)
            print('| Features | ' + ' | '.join('%s (%d)' % (TYP[k], n2[k]) for k in range(4)) + ' |\n| --- |' + ' ---: |' * 4)
            for (f, dm), v in rs.items():
                if not v: continue
                ek = np.mean([np.array(o['dev errors by bucket and wire type'])[:2].sum(0) for o in v], 0)
                print('| %s | %s |' % (name(f, dm), ' | '.join(cell(ek[k], n2[k]) for k in range(4))))


if __name__ == '__main__':
    main()
