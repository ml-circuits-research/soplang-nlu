"""brainVSS E7b: score parity between the decoder (CPU, e1/decode.py's running log-score with its masks) and the
teacher-forced pass (e7lib.history_logp on the GPU) for the beam histories of a dev instance set. Reports the mean
absolute difference, how often the two agree on the top history of a message, the within-message rank correlation, the
mean change of the mixture weights (total variation between softmax of each score), and how many decisions hit the
-30 clamp (a masked option the history took anyway).
  python parity.py <model dir> <instances prefix> <out.json>
"""
import json, os, sys
import numpy as np, torch
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, os.path.join(os.path.dirname(HERE), 'e7'))
from e7lib import Data7, history_logp, load_model, word_stars, gap_stars, e1train

model_dir, prefix, outp = sys.argv[1:4]
dev = torch.device('cuda')
vocab = {w: i for i, w in enumerate(json.load(open(prefix + '.vocab.json')))}; gv = {g: i for i, g in enumerate(json.load(open(prefix + '.gaps.json')))}
D = Data7(prefix, vocab, gv)
W = torch.as_tensor(word_stars(list(vocab), 1024)).to(dev); G = torch.as_tensor(gap_stars(list(gv), 1024)).to(dev)
model, _, _ = load_model(model_dir, dev, W, G); model.eval()
tf, dec, mid, clamped, ndec = [], [], [], 0, 0
mids = [int(m) for m in D.mids]
with torch.no_grad():
    for s in range(0, len(mids), 24):
        ms = mids[s:s + 24]; ids = [i for m in ms for i in D.by_mid[m] if D.inst[i, 3] >= 0]
        if not ids: continue
        b = D.batch(ids, dev); out = e1train.forward(model, b, want_cos=False)
        lp, raw = history_logp(out, b, per_record=True)
        clamped += int((raw < -30).sum()); ndec += int((raw != 0).sum())
        tf += lp.cpu().tolist(); dec += (D.inst[b['inst_ids'], 2] / 1000).tolist(); mid += D.inst[b['inst_ids'], 0].tolist()
tf, dec, mid = np.array(tf), np.array(dec), np.array(mid)
agree, rho, tv, n = [], [], [], 0
for m in np.unique(mid):
    k = mid == m
    if k.sum() < 2: continue
    a, d = tf[k], dec[k]
    agree.append(int(np.argmax(a) == np.argmax(d)))
    ra, rd = np.argsort(np.argsort(a)), np.argsort(np.argsort(d))
    rho.append(float(np.corrcoef(ra, rd)[0, 1]) if ra.std() > 0 and rd.std() > 0 else 1.0)
    wa = np.exp(a - a.max()); wa /= wa.sum(); wd = np.exp(d - d.max()); wd /= wd.sum()
    tv.append(0.5 * float(np.abs(wa - wd).sum()))
res = {'histories': int(len(tf)), 'messages with 2+ histories': len(agree), 'mean |teacher-forced - decoder|': round(float(np.mean(np.abs(tf - dec))), 4),
       'median |difference|': round(float(np.median(np.abs(tf - dec))), 4), 'share with |difference| > 1 nat': round(float(np.mean(np.abs(tf - dec) > 1)), 4),
       'top history agrees': round(float(np.mean(agree)), 4), 'within-message rank correlation': round(float(np.mean(rho)), 4),
       'mixture weights, mean total variation': round(float(np.mean(tv)), 4),
       'decisions below the -30 clamp / scored decisions': [clamped, ndec]}
print(json.dumps(res, indent=1)); json.dump(res, open(outp, 'w'), indent=1)
