"""brainVSS E7 unit test (Astra): forcing the actions of an accepted circuit reproduces its reference star. For every
message with a forced accepted history, the history's star with its own keys (soft_stars hard=True), and with the
route book's key superpositions, against S* of that accepted reading compiled by sstar.py (B0). Circuits whose B0 tree
has pointers (ellipsis, a second holder) are counted apart: E1's reader has no point move, so its star lacks those terms.
  python unit.py <instances prefix> <targets.npz> <groups.jsonl,...> <inputs.jsonl> <init model dir> [--limit 500]
"""
import argparse, json, os, sys
import numpy as np, torch
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE)
from e7lib import Data7, Targets, soft_stars, cosine, load_model, word_stars, gap_stars, e1train

ap = argparse.ArgumentParser(); ap.add_argument('inst'); ap.add_argument('targets'); ap.add_argument('groups'); ap.add_argument('inputs'); ap.add_argument('init')
ap.add_argument('--limit', type=int, default=500); ap.add_argument('--cpu', action='store_true')
a = ap.parse_args()
dev = torch.device('cpu' if a.cpu else 'cuda'); torch.set_num_threads(2)
inp = {}
for l in open(a.inputs):
    o = json.loads(l); inp[o['mid']] = o
ptr = {}
for f in a.groups.split(','):
    for l in open(f):
        g = json.loads(l); ptr[g['text']] = [any(w['p'] for w in x['tree']['wires']) for x in g['acc']]
vocab = {w: i for i, w in enumerate(json.load(open(a.inst + '.vocab.json')))}; gv = {g: i for i, g in enumerate(json.load(open(a.inst + '.gaps.json')))}
D = Data7(a.inst, vocab, gv)
W = torch.as_tensor(word_stars(list(vocab), 1024)).to(dev); Wl = torch.as_tensor(word_stars([w.lower() for w in vocab], 1024)).to(dev)
G = torch.as_tensor(gap_stars(list(gv), 1024)).to(dev)
model, _, _ = load_model(a.init, dev, W, G); model.eval()
T = Targets(a.targets)
gold = [i for i in range(D.n) if D.inst[i, 1] == 1][:a.limit]
res = {'with pointers': {'hard': [], 'soft': []}, 'without pointers': {'hard': [], 'soft': []}}
with torch.no_grad():
    for s in range(0, len(gold), 64):
        ids = gold[s:s + 64]; b = D.batch(ids, dev)
        out = e1train.forward(model, b, want_cos=False)
        Sh = soft_stars(model, b, out, Wl, hard=True); Ss = soft_stars(model, b, out, Wl, hard=False)
        for j, i in enumerate(b['inst_ids']):
            m = int(D.inst[i, 0]); o = inp[m]; gi = o['gacc']
            acc = [t for t in T.by_mid[m] if T.lab[t] == 1]
            tgt = T.stars([acc[gi]], dev)
            k = 'with pointers' if ptr[o['text']][gi] else 'without pointers'
            res[k]['hard'].append(float(cosine(Sh[j][None], tgt)[0])); res[k]['soft'].append(float(cosine(Ss[j][None], tgt)[0]))
out = {k: {'messages': len(v['hard']), 'cos forced (own keys) to S*: mean / share > 0.999': [round(float(np.mean(v['hard'])), 4), round(float(np.mean(np.array(v['hard']) > 0.999)), 4)] if v['hard'] else None,
           'cos forced (route book key superpositions) to S*: mean': round(float(np.mean(v['soft'])), 4) if v['soft'] else None} for k, v in res.items()}
print(json.dumps(out, indent=1))
