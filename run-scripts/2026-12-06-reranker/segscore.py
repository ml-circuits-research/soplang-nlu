"""Segmenter agreement features (strategies/brainvss/seg_scores.py) for features.mjs lines on stdin; writes them with
candidate fields segTag, segStart, segNp, segSlot, segTie, segOk (and drops the label lists).
  python segscore.py --f0 DIR --f1 DIR [--oof] < features.jsonl > scored.jsonl
--oof: score a text with the fold checkpoint that was NOT trained on it (fold_of of the text: fold 0 -> f1); used for the
fitting data, which may be in the segmenter's training data. Without it every text uses f0, the checkpoint the reader
uses (official texts are excluded from both folds' data)."""
import argparse, json, os, sys
import torch
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../strategies/brainvss'))
import seg_scores as G
import tagger as CT

ap = argparse.ArgumentParser(); ap.add_argument('--f0'); ap.add_argument('--f1'); ap.add_argument('--oof', action='store_true')
a = ap.parse_args()
torch.set_num_threads(2)
models = [G.load(a.f0), G.load(a.f1) if a.oof else None]
rows = [json.loads(l) for l in sys.stdin if l.strip()]
heads = [None] * len(rows)
for k in (0, 1):
    idx = [i for i, r in enumerate(rows) if r['seg']['words'] and (k == 0 if not a.oof else (CT.fold_of(r['text']) == 0) == (k == 1))]
    if not idx: continue
    for i, h in zip(idx, G.heads_of(models[k], [(rows[i]['seg']['words'], rows[i]['seg']['gaps']) for i in idx])): heads[i] = h
for r, h in zip(rows, heads):
    for c, s in zip(r['candidates'], G.scores_of(h, r.pop('seg')['labels'])): c.update(s)
    print(json.dumps(r, separators=(',', ':')))
