"""brainVSS dist: distributional word vectors from raw text only (no label, no dictionary, no pretrained model).

Input: tokens.txt (tokens.mjs: one message per line, the cutter's words, case as typed).
  1. vocabulary: every word seen at least --min-count times (3), most frequent first;
  2. co-occurrence counts with position-aware contexts: for a word at position p the contexts are the words at
     p-W .. p-1 and p+1 .. p+W (W = --window, 2), each kept apart by its offset (so "the word one to the left" and
     "the word one to the right" are different contexts). A context word seen fewer than --ctx-min times (10) counts
     as one common context <rare>; the start and the end of the message are the contexts <s> and </s>;
  3. PPMI (positive pointwise mutual information): max(0, log P(w, c) / (P(w) P_a(c))), with the context
     distribution smoothed, P_a(c) ~ count(c)^0.75 (Levy, Goldberg and Dagan 2015), which lowers the weight of rare contexts;
  4. truncated SVD (singular value decomposition) of the PPMI matrix, by the randomized method of Halko, Martinsson
     and Tropp 2011 (what sklearn's TruncatedSVD runs; neither scipy nor sklearn is installed in nlp-venv, so it is
     written here with torch sparse products on CPU): rank --dim (128) with 32 more directions and 6 power steps.
     The vector of a word is its row of U * S^0.5, scaled to length 1. The 64-dimension vectors are the first 64
     components (the truncated SVD of rank 64 is the first 64 components of the one of rank 128), scaled to length 1.
Output: <out>/vocab.json (words, most frequent first), counts.npy, vec128.f16.npy, vec64.f16.npy (float16), vectors.json
(sizes, times), neighbours.txt (--probe words with their 10 nearest neighbours by cosine).

  CUDA_VISIBLE_DEVICES= python strategies/brainvss/dist/vectors.py $SOP_NLU_LOCAL_DATA/brainvss/dist/tokens.txt $SOP_NLU_LOCAL_DATA/brainvss/dist
"""
import argparse, json, os, time
from collections import Counter
import numpy as np, torch

PROBES = ['delete', 'under', 'meeting', 'blue', 'and', 'which', 'tomorrow', 'can', 'it', 'please', 'arrow', 'bigger',
          'Delete', 'quickly', 'not', 'three']


def main():
    ap = argparse.ArgumentParser(); ap.add_argument('tokens'); ap.add_argument('out')
    ap.add_argument('--min-count', type=int, default=3); ap.add_argument('--ctx-min', type=int, default=10)
    ap.add_argument('--window', type=int, default=2); ap.add_argument('--dim', type=int, default=128)
    ap.add_argument('--threads', type=int, default=4); ap.add_argument('--tag', default='')
    a = ap.parse_args()
    torch.set_num_threads(a.threads); torch.manual_seed(20261130)
    T = {'start': time.time()}
    msgs = [l.split() for l in open(a.tokens, encoding='utf8')]
    cnt = Counter(w for m in msgs for w in m)
    vocab = [w for w, c in cnt.most_common() if c >= a.min_count]
    V = len(vocab); ix = {w: i for i, w in enumerate(vocab)}
    counts = np.array([cnt[w] for w in vocab], np.int64)
    NC = int((counts >= a.ctx_min).sum())              # context words: the first NC of the vocabulary
    RARE, BOS, EOS, C = NC, NC + 1, NC + 2, NC + 3
    W = a.window
    # the corpus as one array of word ids (-1: not in the vocabulary), each message padded with W boundary marks
    total = sum(len(m) for m in msgs)
    wid = np.full(total + (len(msgs) + 1) * W, -2, np.int32)     # -2: outside a message
    at = W
    for m in msgs:
        n = len(m)
        wid[at:at + n] = [ix.get(w, -1) for w in m]
        at += n + W
    T['read'] = time.time()
    rows = np.nonzero(wid >= 0)[0]
    keys = []
    for s, off in enumerate([o for o in range(-W, W + 1) if o]):
        c = wid[rows + off].astype(np.int64)
        ctx = np.where(c >= NC, RARE, c)
        ctx = np.where(c == -1, RARE, ctx)
        # outside the message: <s> to the left, </s> to the right (every offset beyond the edge)
        ctx = np.where(c == -2, BOS if off < 0 else EOS, ctx)
        keys.append((wid[rows].astype(np.int64) * (2 * W) + s) * C + ctx)
        del c
    keys = np.concatenate(keys)
    uk, uc = np.unique(keys, return_counts=True); del keys
    r = uk // (2 * W * C); col = uk % (2 * W * C); del uk
    NCOL = 2 * W * C
    T['count'] = time.time()
    tot = uc.sum()
    rs = np.bincount(r, weights=uc, minlength=V); cs = np.bincount(col, weights=uc, minlength=NCOL)
    pc = cs ** 0.75; pc /= pc.sum()
    pmi = np.log(uc / tot) - np.log(rs[r] / tot) - np.log(pc[col])
    keep = pmi > 0
    r, col, val = r[keep], col[keep], pmi[keep].astype(np.float32)
    nnz = len(val)
    M = torch.sparse_coo_tensor(np.stack([r, col]), val, (V, NCOL)).coalesce().to_sparse_csr()
    Mt = torch.sparse_coo_tensor(np.stack([col, r]), val, (NCOL, V)).coalesce().to_sparse_csr()
    T['ppmi'] = time.time()
    k = a.dim + 32
    Q = torch.linalg.qr(M @ torch.randn(NCOL, k))[0]
    for _ in range(6):
        Z = torch.linalg.qr(Mt @ Q)[0]
        Q = torch.linalg.qr(M @ Z)[0]
    B = (Mt @ Q).T                                           # k x NCOL = Q^T M
    ev, Uh = torch.linalg.eigh(B @ B.T)
    order = torch.argsort(ev, descending=True)[:a.dim]
    S = ev[order].clamp(min=0).sqrt(); U = Q @ Uh[:, order]
    Wv = (U * S.sqrt()).numpy()
    T['svd'] = time.time()
    os.makedirs(a.out, exist_ok=True)
    tag = a.tag
    def unit(x): return x / np.maximum(np.linalg.norm(x, axis=1, keepdims=True), 1e-9)
    sizes = {}
    for d in sorted({a.dim, a.dim // 2}):
        f = os.path.join(a.out, 'vec%d%s.f16.npy' % (d, tag))
        np.save(f, unit(Wv[:, :d]).astype(np.float16)); sizes['vec%d' % d] = os.path.getsize(f)
    json.dump(vocab, open(os.path.join(a.out, 'vocab%s.json' % tag), 'w'), ensure_ascii=False)
    np.save(os.path.join(a.out, 'counts%s.npy' % tag), counts)
    info = {'messages': len(msgs), 'words': int(total), 'distinct words': len(cnt), 'vocabulary (count >= %d)' % a.min_count: V,
            'words of the corpus covered by the vocabulary': round(float(counts.sum()) / total, 5),
            'context words (count >= %d)' % a.ctx_min: NC, 'window': W, 'context columns': NCOL, 'PPMI nonzeros': int(nnz),
            'singular values (first, 64th, last)': [round(float(S[0]), 2), round(float(S[min(63, len(S) - 1)]), 2), round(float(S[-1]), 2)],
            'file bytes (float16)': sizes, 'threads': a.threads,
            'seconds': {'read and index': round(T['read'] - T['start'], 1), 'count pairs': round(T['count'] - T['read'], 1),
                        'PPMI': round(T['ppmi'] - T['count'], 1), 'SVD': round(T['svd'] - T['ppmi'], 1), 'total': round(T['svd'] - T['start'], 1)}}
    json.dump(info, open(os.path.join(a.out, 'vectors%s.json' % tag), 'w'), indent=1)
    print(json.dumps(info, indent=1))
    lines = []
    for d in sorted({a.dim, a.dim // 2}, reverse=True):
        E = unit(Wv[:, :d])
        lines.append('## %d dimensions' % d)
        for w in PROBES:
            if w not in ix: lines.append('%s: not in the vocabulary' % w); continue
            sim = E @ E[ix[w]]; sim[ix[w]] = -9
            nn = np.argsort(-sim)[:10]
            lines.append('%s (%d): ' % (w, counts[ix[w]]) + ', '.join('%s %.2f' % (vocab[j], sim[j]) for j in nn))
    open(os.path.join(a.out, 'neighbours%s.txt' % tag), 'w').write('\n'.join(lines) + '\n')
    print('\n'.join(lines))


if __name__ == '__main__':
    main()
