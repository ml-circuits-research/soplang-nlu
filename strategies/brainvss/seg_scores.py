"""Agreement of candidate circuits with the syntacticSegmenter (strategies/syntactic-segmenter), a feature of the
first-reading selector: per head, the sum over words of the log probability the segmenter gives to the candidate's own
per-word labels (labels.mjs wordLabels: role tag, value start, noun-phrase boundary, slot, tie pointers).
Used by worker.py (request {seg: {words, gaps, labels}, segmenter: dir}) and eval-results/2026-12-06-reranker/segscore.py."""
import os, sys
import numpy as np
HERE = os.path.dirname(os.path.abspath(__file__))
for p in ('../syntactic-segmenter', 'ctxrole', '../cutter'):
    sys.path.insert(0, os.path.normpath(os.path.join(HERE, p)))
import segmenter as S  # noqa: E402

TI = {t: i for i, t in enumerate(S.TAGS)}
NAMES = ('segTag', 'segStart', 'segNp', 'segSlot', 'segTie')


def logsm(x):
    x = x - x.max(-1, keepdims=True)
    return x - np.log(np.exp(x).sum(-1, keepdims=True))


def heads_of(model, messages):
    """[(words, gaps)] -> per message the log-softmax head outputs (or None)"""
    m, fz = model
    H = S.run_heads(m, fz, messages)
    return [None if h is None else {k: logsm(h[k]) for k in ('tag', 'start', 'np', 'slot', 'tf', 'tt')} for h in H]


def scores_of(h, labels):
    """per candidate {segTag, segStart, segNp, segSlot, segTie, segOk}; zeros when a candidate has no labels"""
    out = []
    for L in labels:
        if h is None or L is None:
            out.append(dict(segTag=0., segStart=0., segNp=0., segSlot=0., segTie=0., segOk=0)); continue
        n = h['tag'].shape[0]; rng = range(min(n, len(L['tags'])))
        out.append(dict(
            segTag=float(sum(h['tag'][i, TI[L['tags'][i]]] for i in rng)),
            segStart=float(sum(h['start'][i, L['starts'][i]] for i in rng)),
            segNp=float(sum(h['np'][i, L['np'][i]] for i in rng)),
            segSlot=float(sum(h['slot'][i, L['slot'][i]] for i in rng if L['slot'][i] >= 0)),
            segTie=float(sum(h['tf'][i, L['tf'][i]] for i in rng if 0 <= L['tf'][i] < n) +
                         sum(h['tt'][i, L['tt'][i]] for i in rng if 0 <= L['tt'][i] < n)),
            segOk=1))
    return out


def load(ckdir):
    """a segmenter folder (tagger.pt), or a brainVSS model folder whose model.pt carries the segmenter as its word-role
    channel (ck['ctx_role'], as c21 does), so the selector needs no second copy"""
    if not os.path.exists(os.path.join(ckdir, 'tagger.pt')) and os.path.exists(os.path.join(ckdir, 'model.pt')):
        import torch
        ck = torch.load(os.path.join(ckdir, 'model.pt'), map_location='cpu', weights_only=False).get('ctx_role')
        if not ck or ck.get('arch') != S.ARCH:
            raise ValueError('no syntacticSegmenter inside ' + os.path.join(ckdir, 'model.pt'))
        return S.from_ck(ck)
    return S.load(ckdir)
