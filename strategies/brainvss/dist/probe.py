"""brainVSS dist: one probe. A one-hidden-layer MLP (multi-layer perceptron: 256 ReLU units, the same for every
feature set) is fitted on the words of the fitting set and tested on the words of E1's dev split.

Feature parts for the word at position p (--feat, joined by +):
  S    the station posteriors of the words p-2 .. p+2 (25 each, zeros outside the message) and the punctuation
       before and after the word as two one-hot groups (marks seen at least 5 times in the fitting set, else "other")
  V    the distributional vectors (vectors.py, --dim 64 or 128) of the words p-1, p, p+1; a word without a vector
       takes the vector of its lower-cased form, else zeros
  Vw   the vector of the word p only
  I    the identity of the word p as one-hot, for words seen at least 5 times in the fitting set (the others share
       one "other" unit): what a reader can do by memorising the word
  I3   the identities of the words p-1, p, p+1 (three one-hot groups)
  Vt   as V, and a word with no vector (own or lower-cased form) takes the one made from its letter trigrams
       (backoff.py) instead of zeros
  R    control: as V, with a fixed random vector of length 1 per word in place of its distributional vector (the same
       words have one; a word and its lower-cased form share nothing, as today's random stars)
Targets (--target): key (9 word keys), first, last (first / last word placed directly in its wire), opens, closes (the
oracle opens / closes a wire between the previous word and this one).

  CUDA_VISIBLE_DEVICES= python strategies/brainvss/dist/probe.py <dir> --feat S+V --dim 64 --target key --seed 1
appends one line to <dir>/probes/results.jsonl and writes the dev predictions to <dir>/probes/<name>.npy.
"""
import argparse, json, os, time
from collections import Counter
import numpy as np, torch, torch.nn as nn

KEYS = ['head', 'dependent', 'marker', 'negation', 'conjunction', 'verb', 'auxiliary', 'modifier', 'discourse']
TYP = ['nominal', 'relation', 'coordination', 'clause']
BUCKETS = ['0', '1-4', '5-49', '50+']
HID = 256


def bucket_of(c):
    return np.where(c == 0, 0, np.where(c < 5, 1, np.where(c < 50, 2, 3)))


def load(d, name):
    z = np.load(os.path.join(d, 'probe-%s.npz' % name)); words = json.load(open(os.path.join(d, 'probe-%s.words.json' % name)))
    return {k: z[k] for k in z.files}, words


def main():
    ap = argparse.ArgumentParser(); ap.add_argument('dir'); ap.add_argument('--feat', default='S'); ap.add_argument('--dim', type=int, default=64)
    ap.add_argument('--target', default='key'); ap.add_argument('--seed', type=int, default=1); ap.add_argument('--epochs', type=int, default=6)
    ap.add_argument('--threads', type=int, default=1); ap.add_argument('--batch', type=int, default=1024); ap.add_argument('--tag', default='')
    a = ap.parse_args()
    torch.set_num_threads(a.threads); torch.manual_seed(a.seed); rng = np.random.default_rng(a.seed)
    parts = a.feat.split('+'); t0 = time.time()
    fit, fwords = load(a.dir, 'fit'); dev, dwords = load(a.dir, 'dev')
    fcount = Counter()
    for w, c in zip(fwords, np.bincount(fit['word'], minlength=len(fwords))): fcount[w] = int(c)
    # identities: 0 other, 1 outside the message, 2.. the words seen at least 5 times in the fitting set
    ident = {w: i + 2 for i, w in enumerate(w for w in fwords if fcount[w] >= 5)}
    vocab = json.load(open(os.path.join(a.dir, 'vocab.json'))); vix = {w: i for i, w in enumerate(vocab)}; NV = len(vocab)
    vec = np.load(os.path.join(a.dir, 'vec%d.f16.npy' % a.dim)).astype(np.float32) * np.float32(np.sqrt(a.dim))
    if 'R' in parts:
        r = np.random.default_rng(20261130).normal(size=vec.shape).astype(np.float32)
        vec = (r / np.linalg.norm(r, axis=1, keepdims=True) * np.float32(np.sqrt(a.dim))).astype(np.float32)
    extra = {}
    if 'Vt' in parts:            # trigram vectors for the words of the probe data with no vector, as extra rows
        import sys; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); from backoff import Backoff
        B = Backoff(vocab, vec / np.float32(np.sqrt(a.dim)))
        for w in sorted(set(json.load(open(os.path.join(a.dir, 'probe-fit.words.json')))) | set(json.load(open(os.path.join(a.dir, 'probe-dev.words.json'))))):
            if w not in vix and w.lower() not in vix: extra[w] = len(extra)
        ev = np.array([B.of(w) for w in extra], np.float32).reshape(-1, a.dim) * np.float32(np.sqrt(a.dim))
        vec = np.concatenate([vec, ev]); NV = len(vec)
    vec = torch.tensor(np.concatenate([vec, np.zeros((1, a.dim), np.float32)]))
    def vid_of(w, backoff=True):
        i = vix.get(w)
        if i is None and backoff: i = vix.get(w.lower())
        if i is None and w in extra: i = len(vocab) + extra[w]
        return NV if i is None else i
    gaps = json.load(open(os.path.join(a.dir, 'probe-gaps.json')))
    gc = np.bincount(np.concatenate([fit['gb'], fit['ga']]), minlength=len(gaps))
    gmap = np.zeros(len(gaps), np.int64); kept = [i for i in range(len(gaps)) if gc[i] >= 5]
    for j, i in enumerate(kept): gmap[i] = j + 1
    NG = len(kept) + 1

    def tensors(z, words):
        N = len(z['msg']); T = {}
        post = np.concatenate([z['post'].astype(np.float32), np.zeros((1, 25), np.float32)])
        nb = np.full((5, N), N, np.int64)                      # the row of the word at p + off, N (a zero row) outside the message
        for j, off in enumerate(range(-2, 3)):
            q = z['pos'] + off; ok = (q >= 0) & (q < z['n']); nb[j, ok] = np.nonzero(ok)[0] + off
        T['post'], T['nb'] = torch.tensor(post), torch.tensor(nb)
        T['g'] = torch.tensor(np.stack([gmap[z['gb']], gmap[z['ga']]]))
        wid = np.array([vid_of(w, 'R' not in parts) for w in words] + [NV], np.int64)
        T['vid'] = torch.tensor(np.concatenate([wid[z['word']], [NV]]))
        wi = np.array([ident.get(w, 0) for w in words], np.int64)
        T['id'] = torch.tensor(np.concatenate([wi[z['word']], [1]]))
        T['y'] = torch.tensor(z[a.target].astype(np.int64)); T['N'] = N
        return T
    F, D = tensors(fit, fwords), tensors(dev, dwords)
    NI = len(ident) + 2; NCLS = 9 if a.target == 'key' else 2
    nd = (125 + 2 * NG if 'S' in parts else 0) + (3 * a.dim if ('V' in parts or 'Vt' in parts or 'R' in parts) else 0) + (a.dim if 'Vw' in parts else 0)

    def dense(T, idx):
        xs = []
        if 'S' in parts:
            xs += [T['post'][T['nb'][j, idx]] for j in range(5)]
            xs += [nn.functional.one_hot(T['g'][0, idx], NG).float(), nn.functional.one_hot(T['g'][1, idx], NG).float()]
        if 'V' in parts or 'Vt' in parts or 'R' in parts: xs += [vec[T['vid'][T['nb'][j, idx]]] for j in (1, 2, 3)]
        if 'Vw' in parts: xs.append(vec[T['vid'][idx]])
        return torch.cat(xs, 1) if xs else torch.zeros(len(idx), 0)

    class Net(nn.Module):
        def __init__(s):
            super().__init__()
            s.lin = nn.Linear(max(nd, 1), HID)
            s.emb = nn.ModuleList([nn.Embedding(NI, HID) for _ in range(3 if 'I3' in parts else 1 if 'I' in parts else 0)])
            for e in s.emb: nn.init.normal_(e.weight, std=0.05)
            s.out = nn.Linear(HID, NCLS)
        def forward(s, T, idx):
            h = s.lin(dense(T, idx)) if nd else s.lin.bias.expand(len(idx), HID)
            if len(s.emb) == 1: h = h + s.emb[0](T['id'][idx])
            elif len(s.emb) == 3: h = h + sum(s.emb[k](T['id'][T['nb'][j, idx]]) for k, j in enumerate((1, 2, 3)))
            return s.out(torch.relu(h))
    net = Net(); opt = torch.optim.Adam(net.parameters(), lr=1e-3)
    steps = a.epochs * ((F['N'] + a.batch - 1) // a.batch); sched = torch.optim.lr_scheduler.OneCycleLR(opt, 2e-3, total_steps=steps, pct_start=0.1)
    for ep in range(a.epochs):
        perm = torch.tensor(rng.permutation(F['N'])); tot, right = 0.0, 0
        for b in range(0, F['N'], a.batch):
            idx = perm[b:b + a.batch]; lg = net(F, idx); loss = nn.functional.cross_entropy(lg, F['y'][idx])
            opt.zero_grad(); loss.backward(); opt.step(); sched.step()
            tot += loss.item() * len(idx); right += int((lg.argmax(1) == F['y'][idx]).sum())
    with torch.no_grad():
        pred = torch.cat([net(D, torch.arange(b, min(b + 8192, D['N']))).argmax(1) for b in range(0, D['N'], 8192)]).numpy()
    y = dev[a.target]; wrong = pred != y
    dc = np.array([fcount.get(w, 0) for w in dwords])[dev['word']]; bk = bucket_of(dc)
    hasvec = (np.array([vid_of(w) for w in dwords]) < NV)[dev['word']]
    res = {'feat': a.feat, 'dim': a.dim if any(p in parts for p in ('V', 'Vt', 'Vw', 'R')) else 0, 'target': a.target, 'seed': a.seed, 'epochs': a.epochs,
           'dense inputs': nd, 'identity units': NI if ('I' in parts or 'I3' in parts) else 0, 'parameters': sum(p.numel() for p in net.parameters()),
           'fit words': F['N'], 'fit accuracy (last epoch, while training)': round(right / F['N'], 5), 'fit loss': round(tot / F['N'], 5),
           'dev words': int(D['N']), 'dev errors': int(wrong.sum()),
           'dev words by bucket': [int((bk == b).sum()) for b in range(4)], 'dev errors by bucket': [int(wrong[bk == b].sum()) for b in range(4)],
           'dev words with a vector by bucket': [int(hasvec[bk == b].sum()) for b in range(4)],
           'dev words by wire type': [int((dev['wtype'] == t).sum()) for t in range(4)],
           'dev errors by wire type': [int(wrong[dev['wtype'] == t].sum()) for t in range(4)],
           'dev words by bucket and wire type': [[int(((bk == b) & (dev['wtype'] == t)).sum()) for t in range(4)] for b in range(4)],
           'dev errors by bucket and wire type': [[int(wrong[(bk == b) & (dev['wtype'] == t)].sum()) for t in range(4)] for b in range(4)],
           'dev words by gold key': [int((dev['key'] == k).sum()) for k in range(9)],
           'dev errors by gold key': [int(wrong[dev['key'] == k].sum()) for k in range(9)],
           'dev positives': int(y.sum()) if NCLS == 2 else None,
           'dev errors of the majority answer': int((y != np.bincount(fit[a.target]).argmax()).sum()),
           'seconds': round(time.time() - t0, 1)}
    os.makedirs(os.path.join(a.dir, 'probes'), exist_ok=True)
    name = '%s-d%d-%s-s%d%s' % (a.feat, a.dim, a.target, a.seed, a.tag)
    np.save(os.path.join(a.dir, 'probes', name + '.npy'), pred.astype(np.int8))
    with open(os.path.join(a.dir, 'probes', 'results%s.jsonl' % a.tag), 'a') as f: f.write(json.dumps(res) + '\n')
    print(name, 'dev errors', res['dev errors'], 'of', res['dev words'], 'by bucket', res['dev errors by bucket'], 'of', res['dev words by bucket'],
          'fit acc', res['fit accuracy (last epoch, while training)'], '%.0f s' % res['seconds'])


if __name__ == '__main__':
    main()
