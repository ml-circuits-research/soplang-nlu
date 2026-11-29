"""brainVSS E1d step 3: B1 keys on a supplied grouping with the supplied structural edges kept (Astra's review of E1c,
item 3). r0b (../r0b/decode.py) re-keyed every star of the supplied grouping, child wires included; here only the words'
keys come from B1 (the route book's frozen scores, r0b's cache: read once in order with its own independent keys as
context), decoded jointly legal per wire (r0b's word part: head and verb one run of adjacent words, a nominal's head,
a clause's verb unless it is a fragment, no verb in a fragment); every child wire keeps the key the grouping reader
gave it (subject, complement, rel, to, conjunct, ellipsis), and so do pointers and gathered conjuncts.

  python b1keys.py <B1 run dir> <moves.jsonl (moves-of.mjs)> <stations,...> <r0b out prefix (its .scores.npz)> <out.jsonl>
Writes {id, text, area, moves_indep: the grouping reader's own moves (a check: they must write the reader's circuit),
moves_joint: B1's word keys with the supplied child keys, word_keys_changed: words whose key differs from the reader's}
and <out>.count.json.
"""
import json, os, sys
import numpy as np
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(os.path.dirname(HERE), 'r0b'))
import decode as D          # r0b's decode.py (it puts B1 and rVSS's model folders on the path)
P, KEYS = D.P, D.KEYS


def main():
    run, movesf, stations, prefix, outf = sys.argv[1:6]
    post = {}
    for f in stations.split(','):
        for l in open(f): o = json.loads(l); post[o['key']] = o['post']
    items, nrows = [], 0
    count = {'texts': 0, 'grouping replay error': 0, 'no stations': 0, 'wires': 0, 'wires whose word part has no legal assignment (reader keys kept)': 0,
             'messages with word keys changed': 0, 'word keys changed': 0, 'messages by number of word keys changed': {}}
    for l in open(movesf):
        f = json.loads(l)
        try: wires, winfo, rows, src = D.rows_with_moves(f)
        except Exception: count['grouping replay error'] += 1; continue
        if chr(1).join(f['words']) not in post: count['no stations'] += 1; continue
        items.append((f, winfo, rows, src, nrows)); nrows += len(rows); count['texts'] += 1
    LPall = np.load(prefix + '.scores.npz')['lp']
    assert len(LPall) == nrows, 'cached scores do not match the rows'
    with open(outf, 'w') as fo:
        for f, winfo, rows, src, r0 in items:
            LP = LPall[r0:r0 + len(rows)]
            own = [KEYS[rows[r][3]] if rows[r][3] >= 0 else None for r in range(len(rows))]
            new = list(own)
            for X, w in enumerate(winfo):
                count['wires'] += 1
                words_ = [(r, rows[r][1]) for r in w['rows'] if rows[r][2] == 4]
                wp = D.word_part(w, words_, LP)
                if wp is None: count['wires whose word part has no legal assignment (reader keys kept)'] += 1; continue
                for r, k in wp[1].items(): new[r] = k
            changed = sum(1 for r in range(len(rows)) if rows[r][2] == 4 and new[r] != own[r])
            count['word keys changed'] += changed; count['messages with word keys changed'] += int(changed > 0)
            b = str(min(changed, 5)); count['messages by number of word keys changed'][b] = count['messages by number of word keys changed'].get(b, 0) + 1
            moves = json.loads(json.dumps(f['moves']))
            for r, s in enumerate(src):
                if s is None or rows[r][2] != 4: continue
                i, fld = s; moves[i][fld] = new[r]
            fo.write(json.dumps({'id': f['id'], 'text': f['text'], 'area': f['area'], 'moves_indep': f['moves'], 'moves_joint': moves,
                                 'word_keys_changed': changed}) + '\n')
    count['route book run'] = run
    json.dump(count, open(outf.replace('.jsonl', '') + '.count.json', 'w'), indent=1); print(json.dumps(count, indent=1))


if __name__ == '__main__':
    main()
