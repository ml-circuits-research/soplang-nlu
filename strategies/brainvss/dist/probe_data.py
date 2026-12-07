"""brainVSS dist: the probe data. For every word of a labelled message, what its gold circuit says about it.

Sources (the ones of E1's records, strategies/brainvss/e1/rootcause/v6.sh): the training labels are the oracle's moves
of $SOP_NLU_LOCAL_DATA/rvss/model/distill19s.jsonl (rVSS's export, strategies/rvss/model/export.mjs), without the fresh-f
texts; E1's dev split is the messages with sha1(text) mod 100 = 0 ($SOP_NLU_LOCAL_DATA/brainvss/e1/dev.jsonl, 2,443 messages,
left out of E1's training). The fitting set here is the training messages with sha1(text) mod 100 in 1..25 (about a
quarter, 60k messages; never a dev message, checked also up to case and spaces).

The moves are replayed with rVSS's State (strategies/rvss/model/core.py, imported). Per word:
  key     the key of its place move (one of the 9 word keys)
  wtype   the type of the wire it is placed in (nominal, relation, coordination, clause)
  first   1 when it is the first of the words placed directly in its wire (final circuit)
  last    1 when it is the last of the words placed directly in its wire (final circuit)
  opens   1 when the oracle opens a new wire (an open or a coord move) between the previous word and this one
  closes  1 when the oracle closes a wire (a close move) between the previous word and this one
  reopen  1 when the oracle reopens a closed wire before this word (kept apart: not counted in opens)
with the word's text, the 25 station posteriors (stations.jsonl) and the punctuation before and after it (the gap's
first 3 characters, as E1 reads it).

  CUDA_VISIBLE_DEVICES= python strategies/brainvss/dist/probe_data.py $SOP_NLU_LOCAL_DATA/brainvss/dist
writes <out>/probe-fit.npz, probe-dev.npz (+ .words.json: the distinct words; .texts.json) and probe-data.json (counts).
"""
import os as _os, sys as _sys
_sys.path.insert(0, _os.path.join(_os.path.dirname(_os.path.abspath(__file__)), '../../../lib'))
from local_paths import LOCAL_DATA  # noqa: E402  (lib/local_paths.py: the local data and runs folders)
import hashlib, json, os, sys
from collections import Counter
import numpy as np
ROOT = '/home/salboaie/work/sopworlds/soplang-nlu/'
sys.path.insert(0, ROOT + 'strategies/rvss/model')
from core import State

KEYS = ['head', 'dependent', 'marker', 'negation', 'conjunction', 'verb', 'auxiliary', 'modifier', 'discourse']
TYP = ['nominal', 'relation', 'coordination', 'clause']
NST = 25
R = LOCAL_DATA + '/rvss/model/'; E = LOCAL_DATA + '/brainvss/e1/'


def norm(t): return ' '.join(t.lower().split())
def h100(t): return int(hashlib.sha1(t.encode()).hexdigest()[:8], 16) % 100


def message(o):
    words, moves = o['words'], o['moves']
    S = State(words, o['gaps']); n = len(words)
    key, wire, opens, closes, reopen = [0] * n, [0] * n, [0] * n, [0] * n, [0] * n
    for m in moves:
        op = m['op']
        if S.p < n:
            if op in ('open', 'coord'): opens[S.p] = 1
            elif op == 'close': closes[S.p] = 1
            elif op == 'reopen': reopen[S.p] = 1
        if op == 'place': key[S.p] = KEYS.index(m['key']); wire[S.p] = S.top().h
        S.apply(m)
    if not S.done(): raise ValueError('not done')
    first, last, wtype = [0] * n, [0] * n, [0] * n
    for h, nd in S.nodes.items():
        ps = [p for p, _ in nd.words]
        for p in ps: wtype[p] = TYP.index(nd.t)
        if ps: first[min(ps)] = 1; last[max(ps)] = 1
    return key, wtype, first, last, opens, closes, reopen


def build(objs, post, name, out, gvocab, count):
    wv = {}; cols = {k: [] for k in ('msg', 'pos', 'n', 'word', 'key', 'wtype', 'first', 'last', 'opens', 'closes', 'reopen', 'gb', 'ga')}
    posts, texts = [], []
    for o in objs:
        words = o['words']; n = len(words)
        pp = post.get('\u0001'.join(words))
        if pp is None or len(pp) != n: count[name + ': no stations (left out)'] += 1; continue
        try: key, wtype, first, last, opens, closes, reopen = message(o)
        except Exception as e: count[name + ': replay error (left out)'] += 1; continue
        P = np.zeros((n, NST), np.float16)
        for q, lst in enumerate(pp):
            for j, v in lst: P[q, j] = v
        posts.append(P); mi = len(texts); texts.append(o['text']); g = o['gaps']
        for q in range(n):
            cols['msg'].append(mi); cols['pos'].append(q); cols['n'].append(n); cols['word'].append(wv.setdefault(words[q], len(wv)))
            cols['key'].append(key[q]); cols['wtype'].append(wtype[q]); cols['first'].append(first[q]); cols['last'].append(last[q])
            cols['opens'].append(opens[q]); cols['closes'].append(closes[q]); cols['reopen'].append(reopen[q])
            cols['gb'].append(gvocab.setdefault(g[q][:3], len(gvocab))); cols['ga'].append(gvocab.setdefault(g[q + 1][:3], len(gvocab)))
    np.savez(os.path.join(out, 'probe-%s.npz' % name), post=np.concatenate(posts), **{k: np.array(v, np.int32) for k, v in cols.items()})
    json.dump(list(wv), open(os.path.join(out, 'probe-%s.words.json' % name), 'w'), ensure_ascii=False)
    json.dump(texts, open(os.path.join(out, 'probe-%s.texts.json' % name), 'w'), ensure_ascii=False)
    count[name + ': messages'] = len(texts); count[name + ': words'] = len(cols['msg']); count[name + ': distinct words'] = len(wv)
    for k in ('first', 'last', 'opens', 'closes', 'reopen'): count[name + ': words with %s = 1' % k] = int(np.sum(cols[k]))
    count[name + ': words by key'] = {KEYS[i]: int(c) for i, c in enumerate(np.bincount(cols['key'], minlength=9))}
    count[name + ': words by wire type'] = {TYP[i]: int(c) for i, c in enumerate(np.bincount(cols['wtype'], minlength=4))}
    return texts


def main():
    out = sys.argv[1]; os.makedirs(out, exist_ok=True)
    post = {}
    for f in ('stations.jsonl', 'stations-fresh-f.jsonl'):
        for l in open(R + f):
            o = json.loads(l); post[o['key']] = o['post']
    excl, exclN = set(), set()
    for l in open(R + 'fresh-f-inputs.jsonl'):
        t = json.loads(l)['text']; excl.add(t); exclN.add(norm(t))
    dev = [json.loads(l) for l in open(E + 'dev.jsonl')]
    devN = {norm(o['text']) for o in dev}
    count = Counter(); fit = []; trainwords = Counter()
    for l in open(R + 'distill19s.jsonl'):
        o = json.loads(l); t = o['text']; count['export lines'] += 1
        if t in excl or norm(t) in exclN: count['fresh f text (left out)'] += 1; continue
        h = h100(t)
        if h == 0: count['dev split (left out of fitting)'] += 1; continue
        count['E1 training messages'] += 1
        trainwords.update(o['words'])
        if not 1 <= h <= 25: continue
        if norm(t) in devN: count['fitting candidate equal to a dev text up to case and spaces (left out)'] += 1; continue
        fit.append(o)
    gvocab = {'': 0}
    ft = build(fit, post, 'fit', out, gvocab, count)
    dt = build(dev, post, 'dev', out, gvocab, count)
    count['dev texts also in the fitting set (exact)'] = len(set(ft) & set(dt))
    count['dev texts also in the fitting set (up to case and spaces)'] = len({norm(t) for t in ft} & {norm(t) for t in dt})
    json.dump(list(gvocab), open(os.path.join(out, 'probe-gaps.json'), 'w'), ensure_ascii=False)
    json.dump(dict(trainwords), open(os.path.join(out, 'train-word-counts.json'), 'w'), ensure_ascii=False)
    json.dump(count, open(os.path.join(out, 'probe-data.json'), 'w'), indent=1)
    print(json.dumps(count, indent=1))


if __name__ == '__main__':
    main()
