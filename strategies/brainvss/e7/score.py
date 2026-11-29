"""brainVSS E7: the text star of every message of a held-out set (the reader's own beam only, from the text alone), and
cos(S(text), S*(candidate)) for every candidate of its locked pool (pool.mjs, targets.py pool).
  python score.py <model dir> <instances prefix> <pool targets.npz> <out.jsonl> [--cpu] [--alpha 1] [--hard-keys] [--hist-out <jsonl>]
out: one line per message {mid, cos: [per candidate, in pool order], norm, histories}
"""
import argparse, json, os, sys
import numpy as np, torch
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE)
from e7lib import Data7, Targets, cosine, load_model, word_stars, gap_stars
import importlib.util
_spec = importlib.util.spec_from_file_location('e7train', os.path.join(HERE, 'train.py'))
e7train = importlib.util.module_from_spec(_spec); _spec.loader.exec_module(e7train); text_stars = e7train.text_stars     # e7/train.py (e1/ is first on the path)

ap = argparse.ArgumentParser(); ap.add_argument('model'); ap.add_argument('inst'); ap.add_argument('targets'); ap.add_argument('out')
ap.add_argument('--cpu', action='store_true'); ap.add_argument('--alpha', type=float, default=1.0); ap.add_argument('--hard-keys', action='store_true')
ap.add_argument('--threads', type=int, default=3); ap.add_argument('--hist-out', help='E7b: per message, each history\'s beam rank and mixture weight')
a = ap.parse_args()
dev = torch.device('cpu' if a.cpu else 'cuda'); torch.set_num_threads(a.threads)
vocab = {w: i for i, w in enumerate(json.load(open(a.inst + '.vocab.json')))}; gv = {g: i for i, g in enumerate(json.load(open(a.inst + '.gaps.json')))}
D = Data7(a.inst, vocab, gv)
W = torch.as_tensor(word_stars(list(vocab), 1024)).to(dev); Wl = torch.as_tensor(word_stars([w.lower() for w in vocab], 1024)).to(dev)
G = torch.as_tensor(gap_stars(list(gv), 1024)).to(dev)
model, _, _ = load_model(a.model, dev, W, G); model.eval()
T = Targets(a.targets)
mids = [int(m) for m in D.mids]
hs = {} if a.hist_out else None
res = text_stars(model, D, D.by_mid, mids, dev, Wl, use_gold=False, alpha=a.alpha, hard=a.hard_keys, hists=hs)
if a.hist_out:
    with open(a.hist_out, 'w') as f:
        for m, (H, w, g, rk) in sorted(hs.items()):
            f.write(json.dumps({'mid': m, 'rank': [int(x) for x in rk], 'w': [round(float(x), 5) for x in w]}) + '\n')
with open(a.out, 'w') as f:
    for m in sorted(T.by_mid):
        idx = T.by_mid[m]
        if m not in res: f.write(json.dumps({'mid': m, 'cos': None}) + '\n'); continue
        S, norm, nh, _ = res[m]
        c = cosine(S[None].to(torch.complex64), T.stars(idx, 'cpu')).numpy()
        f.write(json.dumps({'mid': m, 'cos': [round(float(x), 5) for x in c], 'norm': round(norm, 4), 'histories': nh}) + '\n')
print(json.dumps({'messages': len(T.by_mid), 'read': len(res)}))
