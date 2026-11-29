"""brainVSS E7, Astra's decisive comparison: the forced accepted star, a wide read and beam reads of 4, 8 and 16 on the
same short dev texts (at most 8 words). The wide read (beam 64, n-best 64, branching within 8 nats) stands in for the
exhaustive enumeration, which the reader's decoder cannot do (it branches only into the best two options of a
decision). Per beam: the cosine of its text star to the wide read's, the probability mass it keeps (sum of p(h) over its
histories / the same over the wide read's, each p(h) from the same teacher-forced pass), the norm of the mixture before
normalisation, the chooser on the dev challenge pool (top-1 accepted, per-text pair ordering) and how often its pick
equals the wide read's; the forced accepted history's own star as the ceiling.
  python beams.py <model dir> <targets.npz> <dev instances prefix with gold> <tag=instances prefix>...
"""
import json, os, sys
import numpy as np, torch
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE)
from e7lib import Data7, Targets, history_logp, soft_stars, mix, cosine, load_model, word_stars, gap_stars, e1train

model_dir, tpath, goldp = sys.argv[1:4]; runs = [a.split('=') for a in sys.argv[4:]]
dev = torch.device('cuda')
prefixes = [goldp] + [p for _, p in runs]
vocab, gv = {}, {}
for p in prefixes:
    for w in json.load(open(p + '.vocab.json')): vocab.setdefault(w, len(vocab))
    for g in json.load(open(p + '.gaps.json')): gv.setdefault(g, len(gv))
W = torch.as_tensor(word_stars(list(vocab), 1024)).to(dev); Wl = torch.as_tensor(word_stars([w.lower() for w in vocab], 1024)).to(dev)
G = torch.as_tensor(gap_stars(list(gv), 1024)).to(dev)
model, _, _ = load_model(model_dir, dev, W, G); model.eval()
T = Targets(tpath)


def read(prefix, gold_only=False):
    D = Data7(prefix, vocab, gv); out = {}
    with torch.no_grad():
        mids = [int(m) for m in D.mids]
        for s in range(0, len(mids), 16):
            ms = mids[s:s + 16]; ids = [i for m in ms for i in D.by_mid[m]]
            b = D.batch(ids, dev); o = e1train.forward(model, b, want_cos=False)
            lp = history_logp(o, b); Sh = soft_stars(model, b, o, Wl)
            use = (b['igold'] == 1) if gold_only else (b['igold'] == 0)
            um, S, w, norm = mix(Sh, lp, b['imid'], use)
            inv = torch.unique(b['imid'], return_inverse=True)[1]
            for j, m in enumerate(um.tolist()):
                sel = (b['imid'] == m) & use
                if bool(sel.any()): out[m] = (S[j].cpu(), float(norm[j]), float(torch.logsumexp(lp[sel].double(), 0)))
    return out


def chooser(res):
    top, pairs, picks = [], [], {}
    for m, (S, _, _) in res.items():
        idx = T.by_mid.get(m, [])
        if not idx: continue
        lab = T.lab[idx]
        if not (lab == 1).any() or not (lab == 0).any(): continue
        c = cosine(S[None], T.stars(idx, 'cpu')).numpy(); picks[m] = int(np.argmax(c))
        top.append(bool(lab[picks[m]] == 1)); pairs.append(float((c[lab == 1][:, None] > c[lab == 0][None, :]).mean()))
    return np.mean(top), np.mean(pairs), picks, len(top)


gold = read(goldp, gold_only=True)
R = {tag: read(p) for tag, p in runs}
ref = R[runs[-1][0]]
common = sorted(set(ref) & set(gold) & set.intersection(*[set(r) for r in R.values()]))
out = {'messages (at most 8 words, read by every setting)': len(common)}
g1, g2, gp, gn = chooser({m: gold[m] for m in common})
out['forced accepted history (ceiling)'] = {'top-1 accepted': round(float(g1), 4), 'pair ordering': round(float(g2), 4)}
_, _, rpicks, _ = chooser({m: ref[m] for m in common})
for tag, _ in runs:
    r = {m: R[tag][m] for m in common}
    t1, pr, picks, n = chooser(r)
    out[tag] = {'top-1 accepted': round(float(t1), 4), 'pair ordering': round(float(pr), 4),
                'pick equals the wide read\'s': round(float(np.mean([picks[m] == rpicks[m] for m in picks if m in rpicks])), 4),
                'cos to the wide read\'s star': round(float(np.mean([float(cosine(r[m][0][None], ref[m][0][None])) for m in common])), 4),
                'mass kept (vs the wide read)': round(float(np.mean([min(1.0, float(np.exp(r[m][2] - ref[m][2]))) for m in common])), 4),
                'norm of the mixture before normalisation': round(float(np.mean([r[m][1] for m in common])), 4),
                'cos to the forced accepted star': round(float(np.mean([float(cosine(r[m][0][None], gold[m][0][None])) for m in common])), 4)}
print(json.dumps(out, indent=1))
