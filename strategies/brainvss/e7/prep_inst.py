"""brainVSS E7: the reader's histories of every message as E1 decision records (teacher forcing of each history), so
that one batched pass gives every history's log-probability and its soft star.

A message has up to K+1 histories: the forced history of an accepted circuit (training and dev messages: inputs.mjs's
moves; `gold`) and the finished readings of the reader's final beam (decode.py --nbest K: distinct circuits, each
with its moves and the decoder's log-score). Each history becomes one "instance" with E1's records (e1/prep.py's
final_tree and walk_records, imported, not changed; the per-move evaluation requirements are not written).
A beam history whose circuit equals the gold one (same moves) is kept once, as gold.

  python prep_inst.py <inputs.jsonl> <decoded.jsonl or -> <stations.jsonl,...> <out prefix> [--workers 3] [--no-gold]
     [--nbest 8]
Writes <prefix>.npz (E1's arrays, plus inst: per instance (mid, gold, decoder log-score x 1000, nbest rank)),
.vocab.json, .gaps.json, .count.json.
"""
import argparse, json, os, sys
from multiprocessing import Pool
import numpy as np
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(os.path.dirname(HERE), 'e1'))
import prep as P
from prep import NST, KINDS, C_MSG, C_X, C_STOK, C_SWIRE, C_CUR, C_ROW, C_OPEN, C_H, C_HOPEN, C_A, C_AOPEN, NCOL, gap_atom


def proc(o):
    try:
        wires, rows, wid, rowof, items_of = P.final_tree(o)
        R, terms, factors, evals, reqs, conf = P.walk_records(o, wid, rowof, items_of, False)
    except Exception as e:
        return {'error': type(e).__name__ + ': ' + str(e)[:80], 'o': o}
    return dict(o=o, wires=wires, rows=rows, R=R, terms=terms, factors=factors, conflicts=conf)


def main():
    ap = argparse.ArgumentParser(); ap.add_argument('inputs'); ap.add_argument('decoded'); ap.add_argument('stations'); ap.add_argument('out')
    ap.add_argument('--workers', type=int, default=3); ap.add_argument('--no-gold', action='store_true'); ap.add_argument('--nbest', type=int, default=8)
    a = ap.parse_args()
    post = {}
    for f in a.stations.split(','):
        for l in open(f):
            o = json.loads(l); post[o['key']] = o['post']
    dec = {}
    if a.decoded != '-':
        for l in open(a.decoded):
            o = json.loads(l); dec[o['id']] = o
    inst = []
    count = {'messages': 0, 'gold': 0, 'beam': 0, 'beam equal to gold': 0, 'no reading': 0, 'errors': {}, 'conflicts': {}, 'records by kind': {}}
    for l in open(a.inputs):
        o = json.loads(l); count['messages'] += 1
        base = dict(text=o['text'], words=o['words'], gaps=o['gaps'], area=o.get('area'), mid=o['mid'])
        gm = gi = None
        if not a.no_gold and o.get('moves'):
            gm = json.dumps(o['moves'], sort_keys=True); gi = len(inst)
            inst.append(dict(base, moves=o['moves'], gold=1, lp=0.0, rank=-1)); count['gold'] += 1
        d = dec.get(o['mid'])
        nb = (d or {}).get('nbest') or ([{'moves': d['moves'], 'logp': d.get('logp', 0.0)}] if d and d.get('moves') else [])
        if not nb: count['no reading'] += 1
        for r, h in enumerate(nb[:a.nbest]):
            if gm is not None and json.dumps(h['moves'], sort_keys=True) == gm:
                count['beam equal to gold'] += 1; inst[gi]['lp'] = h['logp']; inst[gi]['rank'] = r
                continue
            inst.append(dict(base, moves=h['moves'], gold=0, lp=h['logp'], rank=r)); count['beam'] += 1
    vocab, gvocab = {}, {'': 0}
    toks, gb, ga, posts, msgs, W, RW, REC, TERMS, FACT, INST = [], [], [], [], [], [], [], [], [], [], []
    with Pool(a.workers) as pool:
        for res in pool.imap(proc, inst, chunksize=32):
            if 'error' in res:
                k = res['error'][:40]; count['errors'][k] = count['errors'].get(k, 0) + 1; continue
            o = res['o']; n = len(o['words'])
            mi = len(msgs); w0 = len(W); t0 = len(toks); r0 = len(RW); c0 = len(REC); f0 = len(FACT)
            for kk, v in res['conflicts'].items(): count['conflicts'][kk] = count['conflicts'].get(kk, 0) + v
            pp = post.get('\u0001'.join(o['words']))
            Pm = np.zeros((n + 1, NST), np.float16)
            if pp is not None and len(pp) == n:
                for q, lst in enumerate(pp):
                    for j, v in lst: Pm[q, j] = v
            else: count['no stations'] = count.get('no stations', 0) + 1
            posts.append(Pm)
            for w in o['words'] + ['</s>']: toks.append(vocab.setdefault(w, len(vocab)))
            g = o['gaps']
            for q in range(n + 1):
                gb.append(gvocab.setdefault(gap_atom(g[q]), len(gvocab)))
                ga.append(gvocab.setdefault(gap_atom(g[q + 1]) if q + 1 <= n else '', len(gvocab)))
            area = 1 if o.get('area') == 'general' else 0
            msgs.append((t0, n + 1, w0, len(res['wires']), r0, len(res['rows']), 1, area, 0, c0, len(res['R']), 0, 0))
            INST.append((o['mid'], o['gold'], int(round(o['lp'] * 1000)), o['rank']))
            for par, d, t, tf, s, op, amb in res['wires']: W.append((mi, -1 if par < 0 else w0 + par, d, t, tf, s, op, amb))
            for X, p, styp, k, idx, prev, cw, cl in res['rows']:
                RW.append((mi, w0 + X, p, styp, k, idx, -1 if prev < 0 else r0 + prev, -1 if cw < 0 else w0 + cw, cl))
            for r in res['R']:
                r = list(r); r[C_MSG] = mi
                if r[C_X] >= 0: r[C_X] += w0
                if r[C_STOK] >= 0: r[C_STOK] += t0
                if r[C_SWIRE] >= 0: r[C_SWIRE] += w0
                r[C_CUR] += t0
                if r[C_ROW] >= 0: r[C_ROW] += r0
                if r[C_OPEN] >= 0: r[C_OPEN] += t0
                for cw_, co_ in ((C_H, C_HOPEN), (C_A, C_AOPEN)):
                    if r[cw_] >= 0: r[cw_] += w0
                    if r[co_] >= 0: r[co_] += t0
                REC.append(r); kn = KINDS[r[1]]; count['records by kind'][kn] = count['records by kind'].get(kn, 0) + 1
            for (rc, fs, fn) in res['terms']: TERMS.append((rc + c0, fs + f0, fn))
            for (rc, oc) in res['factors']: FACT.append((rc + c0, oc))
    I = lambda x, w=None: np.array(x, np.int64).reshape(-1, w) if w else np.array(x, np.int64)
    np.savez(a.out + '.npz', msgs=I(msgs, 13), wires=I(W, 8), rows=I(RW, 9), toks=I(toks), gb=I(gb), ga=I(ga),
             post=np.concatenate(posts), rec=np.array(REC, np.int32).reshape(-1, NCOL), terms=I(TERMS, 3), fact=I(FACT, 2),
             evals=np.zeros((0, 5), np.int64), req=np.zeros(0, np.int64), inst=I(INST, 4))
    json.dump(list(vocab), open(a.out + '.vocab.json', 'w'))
    json.dump(list(gvocab), open(a.out + '.gaps.json', 'w'))
    count.update(instances=len(INST), wires=len(W), rows=len(RW), records=len(REC))
    json.dump(count, open(a.out + '.count.json', 'w'), indent=1)
    print(json.dumps(count))


if __name__ == '__main__':
    main()
