"""brainVSS B3c v2: the messages as arrays for the structured span critic (train2.py).

  python prep2.py <messages.jsonl> <out prefix>      (default $SOP_NLU_LOCAL_DATA/brainvss/b3c/v2/data)

Per message: its words (lowercased, as ids of a vocabulary whose word stars f(w) are stored), capitals, the marks of
its n + 1 gaps (ids, -1 for none), and the label's groups as spans [i, j] (the label = the first accepted circuit,
export.mjs). A label group that is not contiguous cannot be a span: such messages are flagged (`contiguous` = 0) and
their contiguous groups kept. Also: whether the label was accepted by a judge (accepted-by.mjs; judged circuits weigh 3 in training), the line index (the critic's development split is line % 100 < 3), held out
(fresh f), area, whether the text is exactly a fresh-f sample text, and, for fresh-f messages, the word sets of rVSS
a19b's and spaCy's circuits (a side file) for the comparison.
"""
import os as _os, sys as _sys
_sys.path.insert(0, _os.path.join(_os.path.dirname(_os.path.abspath(__file__)), '../../../lib'))
from local_paths import LOCAL_DATA, RUNS  # noqa: E402  (lib/local_paths.py: the local data and runs folders)
import gzip, json, os, sys
import numpy as np
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from stars3c import Stars
from groups import tree_nodes, yld

ROOT = '/home/salboaie/work/sopworlds/soplang-nlu/'


def word_sets(tree):
    if not tree: return None
    return sorted({tuple(sorted(yld(nd))) for nd, _ in tree_nodes(tree)[0] if yld(nd)})


def main():
    src = sys.argv[1] if len(sys.argv) > 1 else LOCAL_DATA + '/brainvss/b3c/messages.jsonl'
    out = sys.argv[2] if len(sys.argv) > 2 else LOCAL_DATA + '/brainvss/b3c/v2/data'
    os.makedirs(os.path.dirname(out), exist_ok=True)
    sample = {s['text'] for s in json.load(gzip.open(RUNS + '/2026-11-28-syntax-benchmark-fresh-f/sample.json.gz'))}
    acc_by = json.load(open(os.path.join(os.path.dirname(out), 'accepted-by.json')))   # accepted-by.mjs
    vocab, marks = {}, {}
    toks, caps, gaps, spans = [], [], [], []
    msgs = []       # tok0, n, gap0, span0, nspan, line, heldout, general, contiguous, in sample, label accepted by a judge
    side = {}
    for line, raw in enumerate(open(src)):
        m = json.loads(raw); n = len(m['words'])
        groups = word_sets(m['acc'][0])
        cont = [g for g in groups if g[-1] - g[0] + 1 == len(g)]
        msgs.append((len(toks), n, len(gaps), len(spans), len(cont), line, int(m['heldout']), int(m['area'] == 'general'),
                     int(len(cont) == len(groups)), int(m['text'] in sample), int(acc_by.get(m['text']) == 'judge')))
        for w in m['words']:
            toks.append(vocab.setdefault(w.lower(), len(vocab))); caps.append(int(w[:1].isupper()))
        for g in m['gaps']: gaps.append(marks.setdefault(g, len(marks)) if g else -1)
        spans += [(g[0], g[-1]) for g in cont]
        if m['heldout']:
            side[line] = {'text': m['text'], 'area': m['area'], 'label': groups, 'rvss': word_sets(m.get('rvss')), 'spacy': word_sets(m.get('spacy'))}
    st = Stars()
    W = np.stack([st.fa(w) for w in vocab]).astype(np.float32)
    M = np.stack([st.fa(g) for g in marks]).astype(np.float32)
    np.savez(out + '.npz', msgs=np.array(msgs, np.int64), toks=np.array(toks, np.int64), caps=np.array(caps, np.int8),
             gaps=np.array(gaps, np.int64), spans=np.array(spans, np.int64).reshape(-1, 2), W=W, M=M)
    json.dump(side, open(out + '.fresh.json', 'w'))
    a = np.array(msgs)
    print(json.dumps({'messages': len(msgs), 'vocabulary': len(vocab), 'marks': len(marks), 'label spans': len(spans),
                      'held out': int(a[:, 6].sum()), 'not contiguous': int((a[:, 8] == 0).sum()),
                      'not contiguous, held out': int(((a[:, 8] == 0) & (a[:, 6] == 1)).sum())}))


if __name__ == '__main__':
    main()
