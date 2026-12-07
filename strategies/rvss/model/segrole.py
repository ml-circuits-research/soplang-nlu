"""rVSS --seg-role: the syntacticSegmenter's per-word channel (strategies/syntactic-segmenter), the one brainVSS c21 reads
with --ctx-role. Per word 15 numbers: the distribution over the word's 14 roles in the circuit (wire type and key, the
clause form of a verb) and the probability that the word starts a value. The segmenter reads the reader's own input, the
words and the gap atoms (the first 3 characters of the marks before each word and after the last).

The channel is only a set of scores: rVSS's pilot still makes every move (net.py VSA, seg > 0).

Training (stacking, as brainVSS c21): a message whose text is in fold f (strategies/brainvss/ctxrole/tagger.py fold_of)
gets its channel from the segmenter trained on the other fold, so rVSS learns how far to trust the hints on text the
segmenter never saw. The dev set and the reader use fold 0's segmenter (f0), whose checkpoint is saved inside rVSS's
model.pt (ck['seg_role']), so one model file is the whole install.

  python segrole.py annotate --src part.jsonl[.gz] --prefix $SOP_NLU_LOCAL_DATA/rvss/model/d21ra --split train \
      --ckpt0 $SOP_NLU_LOCAL_DATA/syntactic-segmenter/f0 --ckpt1 $SOP_NLU_LOCAL_DATA/syntactic-segmenter/f1 --reader $SOP_NLU_LOCAL_DATA/syntactic-segmenter/f0
  python segrole.py annotate --src distill20f.jsonl.gz --prefix $SOP_NLU_LOCAL_DATA/rvss/model/d20f --split fresh-f --reader .../f0
writes <prefix>.<split>.segrole.npy (float16, one row per word of <prefix>.<split>.words.json, messages in order) and
<prefix>.<split>.segrole.json (the segmenters' sha1, fold counts). The words and gaps come from the source jsonl that
prep.py read (prep.py keeps the source order and drops the messages its state machine rejects; they are matched in order).
"""
import argparse, gzip, hashlib, json, os, sys, time
import numpy as np
import torch

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE, '..', '..', 'brainvss', 'ctxrole'))
import tagger as CT     # noqa: E402  (from_ck builds the segmenter for an arch='syntactic-segmenter' checkpoint)

NOUT = CT.NOUT


def gap_atom(g):
    """brainVSS prep.py gap_atom: the first 3 characters of the marks"""
    return g[:3] if g else ''


def load_ck(ckdir):
    return torch.load(os.path.join(ckdir, 'tagger.pt'), map_location='cpu', weights_only=False)


def sha1_of(ckdir):
    return hashlib.sha1(open(os.path.join(ckdir, 'tagger.pt'), 'rb').read()).hexdigest()


class Channel:
    """the segmenter from a checkpoint dict (tagger.pt, or the copy in rVSS's model.pt) -> per message (n, 15) float32"""
    def __init__(self, ck, dev='cpu'):
        self.m, self.fz = CT.from_ck(ck, dev); self.dev = dev

    def many(self, msgs, bs=256):
        """msgs: [(words, gaps)] with len(gaps) = len(words) + 1 -> [np.float32 (n, 15)], rounded to float16 as stored"""
        P = CT.channel(self.m, self.fz, [(list(w), [gap_atom(g) for g in gs[:len(w) + 1]]) for w, gs in msgs], self.dev, bs=bs)
        return [p[:len(w)].astype(np.float32) for p, (w, _) in zip(P, msgs)]

    def __call__(self, words, gaps):
        if not len(words): return np.zeros((0, NOUT), np.float32)
        return self.many([(words, gaps)])[0]


def read_jsonl(path):
    f = gzip.open(path, 'rt') if path.endswith('.gz') else open(path)
    for line in f:
        if line.strip(): yield json.loads(line)


def aligned(src, prefix, split, full=False):
    """the source rows behind <prefix>.<split>.words.json, in order: (text, words, gaps), or the whole rows (full)"""
    W = json.load(open(f'{prefix}.{split}.words.json'))
    out = []; j = 0
    for o in read_jsonl(src):
        if j < len(W) and o.get('split') == split and o['words'] == W[j]:
            out.append(o if full else (o['text'], o['words'], o['gaps'])); j += 1
    if j != len(W): raise SystemExit(f'{prefix}.{split}: matched {j} of {len(W)} messages in {src}')
    return out


def annotate(a):
    rows = aligned(a.src, a.prefix, a.split)
    folds = {}
    if a.ckpt0: folds[1] = Channel(load_ck(a.ckpt0), a.device)     # fold-1 texts: by the segmenter trained on fold 0
    if a.ckpt1: folds[0] = Channel(load_ck(a.ckpt1), a.device)
    reader = Channel(load_ck(a.reader), a.device)
    groups = {}
    for i, (text, _, _) in enumerate(rows):
        f = CT.fold_of(text) if folds else -1
        groups.setdefault(f if f in folds else -1, []).append(i)
    n = np.array([len(w) for _, w, _ in rows]); start = np.concatenate([[0], np.cumsum(n)[:-1]])
    out = np.zeros((int(n.sum()), NOUT), np.float16); t0 = time.time()
    for f, idx in sorted(groups.items()):
        ch = folds[f] if f in folds else reader
        for s in range(0, len(idx), 20000):
            chunk = idx[s:s + 20000]
            P = ch.many([(rows[i][1], rows[i][2]) for i in chunk], bs=512)
            for i, p in zip(chunk, P): out[start[i]:start[i] + n[i]] = p
            print(f'fold group {f}: {s + len(chunk)}/{len(idx)} {time.time()-t0:.0f}s', flush=True)
    np.save(f'{a.prefix}.{a.split}.segrole.npy', out)
    json.dump(dict(src=os.path.abspath(a.src), prefix=os.path.abspath(a.prefix), split=a.split,
                   ckpt0=a.ckpt0 and os.path.abspath(a.ckpt0), ckpt1=a.ckpt1 and os.path.abspath(a.ckpt1),
                   reader=os.path.abspath(a.reader), reader_sha1=sha1_of(a.reader),
                   messages={str(k): len(v) for k, v in groups.items()}, words=int(n.sum()), nout=NOUT),
              open(f'{a.prefix}.{a.split}.segrole.json', 'w'), indent=1)
    print('saved', f'{a.prefix}.{a.split}.segrole.npy', out.shape, f'{time.time()-t0:.0f}s', flush=True)


def load_channel(prefix, split, reader_dir, nwords):
    """train.py: the channel of a prepared set, checked against the reader's segmenter and the set's words"""
    meta = json.load(open(f'{prefix}.{split}.segrole.json'))
    if meta['reader_sha1'] != sha1_of(reader_dir):
        raise SystemExit(f'--seg-role: {prefix}.{split} channel made with another reader segmenter ({meta["reader"]})')
    X = np.load(f'{prefix}.{split}.segrole.npy')
    if X.shape != (nwords, NOUT): raise SystemExit(f'--seg-role: {prefix}.{split} channel shape {X.shape}, words {nwords}')
    print(f'seg-role: {prefix}.{split} channel (folds {meta["messages"]})', flush=True)
    return X


if __name__ == '__main__':
    ap = argparse.ArgumentParser()
    ap.add_argument('cmd', choices=['annotate'])
    ap.add_argument('--src', required=True); ap.add_argument('--prefix', required=True); ap.add_argument('--split', default='train')
    ap.add_argument('--ckpt0', default=''); ap.add_argument('--ckpt1', default=''); ap.add_argument('--reader', required=True)
    ap.add_argument('--device', default='cpu'); ap.add_argument('--threads', type=int, default=8)
    a = ap.parse_args(); torch.set_num_threads(a.threads)
    annotate(a)
