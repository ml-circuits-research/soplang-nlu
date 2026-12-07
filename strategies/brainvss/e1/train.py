"""brainVSS E1: training of the book's reader made recursive (model.py), and its decisions under teacher forcing.

Losses (summed, weights 1; judged circuits weigh 3, as B1):
  key     cross-entropy of every placement: words (PLACE), closed constellations into the one below or held aside
          (CHILD), held stars claimed or left aside (CLAIM), gathered conjuncts (CONJ)
  cos     per-wire 1 - cos(C~_X, C*_X), C*_X compiled from the label (B1's compile), C~_X built from the voted addresses
          with soft receivers: each word's gold term weighted by the probability of the gold gate decisions before it,
          plus its terms in the constellations where other gate decisions would have dropped it (ALT records)
  gates   the oracle's opens and closes: close gate (binary), open gate (none or a type), gather gate (binary)
  form    the close atoms (clause form, relation ambiguity)
--loss-share: each term weighted by its share of the batch's weighted records (key, close, open, gather, reopen, point,
pointc, form records; cos: wires), so the total is one weighted mean over every decision, not nine means with weight 1.
--skip-forbidden: key records whose gold key the key mask forbids are left out of the key loss (counted in the log).
--no-gate-loss (DESIGN's B4): the close gate and the open-or-not part of the open gate get no cross-entropy; they learn
only through the cosine's soft receivers. The type of a constellation that opens (given that one opens) keeps its
cross-entropy, as do the gather gate and the forms (they are not open/close gates).

At the end: the decisions under teacher forcing on the dev split (never trained on) and on fresh f, counted like rVSS
(every gold move right when all the records it needs are right, by family and by the distance from the word to the
opener of the constellation it acts on), and each kind of record alone.

  python train.py --train <prefix> --eval <prefix> --out <dir> [--epochs 2] [--limit N] [--seed 1] [--no-gate-loss]
                  [--cpu] [--threads 4] [--max-steps N]
"""
import os as _os, sys as _sys
_sys.path.insert(0, _os.path.join(_os.path.dirname(_os.path.abspath(__file__)), '../../../lib'))
from local_paths import RUNS  # noqa: E402  (lib/local_paths.py: the local data and runs folders)
import argparse, json, math, os, sys, time
import numpy as np
import torch, torch.nn as nn
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE)
from model import GateMem as GateMemT
from model import E1, Data, word_stars, gap_stars, dist_lookup, polar, NK, DRAW, NG, NG_RP, G_REOPEN, G_RCHOICE, G_POINT, G_PCHOICE
from prep import KINDS, K, FAM, BUCKETS, KEYS, OPEN_LAB, FORMS, ASIDE
from prep import C_KIND, C_X, C_STOK, C_SWIRE, C_PS, C_CUR, C_LAB, C_ROW, C_XT, C_OPEN, C_RANK
try: from prep import C_OMASK
except ImportError: C_OMASK = 25

KEYREC = [K['PLACE'], K['CHILD'], K['CLAIM'], K['CONJ']]


def compile_star(model, b):
    """B1's compile of the label, bottom-up: every wire's condensed star c*(Y) and C*_X (no gradient)"""
    D = model.D; dev = b['y'].device
    X, p, cw, y = b['wire'], b['p'], b['cw'], b['y']
    NW = len(b['wt']); ischild = cw >= 0; ok = (y >= 0)[:, None]
    tok = b['tok0'][X] + p
    with torch.no_grad():
        cstar = torch.zeros(NW, D, dtype=torch.complex64, device=dev)
        Tr = torch.where(ischild[:, None], model.TF[b['wtf'][cw.clamp_min(0)]], model.T[4].expand(len(X), D))
        Zr = model.Z(p - b['wa'][X])
        rdepth = b['wdepth'][X]
        E = torch.zeros(len(X), D, dtype=torch.complex64, device=dev)
        lv = b.get('levels')            # --fast-levels: the levels' indices made on the host (Data.batch), no device sync
        for lvl in (range(int(rdepth.max().item()), 0, -1) if lv is None else lv['lvls']):
            r = torch.nonzero(rdepth == lvl)[:, 0] if lv is None else lv['r'][lvl]
            star = torch.where(ischild[r][:, None], cstar[cw[r].clamp_min(0)], model.W[b['wid'][tok[r]]])
            E[r] = Tr[r] * Zr[r] * star * ok[r]
            C = torch.zeros(NW, D, dtype=torch.complex64, device=dev).index_add(0, X[r], model.R[y[r].clamp_min(0)] * E[r])
            wl = torch.nonzero(b['wdepth'] == lvl)[:, 0] if lv is None else lv['w'][lvl]
            C = C[wl] + b['wamb'][wl][:, None] * model.AMB
            cstar[wl] = (C / C.abs().clamp_min(1e-6))[:, model.cperm]
        Cs = torch.zeros(NW, D, dtype=torch.complex64, device=dev).index_add(0, X, model.R[y.clamp_min(0)] * E) + b['wamb'][:, None] * model.AMB
    return cstar, Cs


def open_mask(b):
    """the open gate's options: at the message level before the end, 'none' is not one (the message holds no words)"""
    rec = b['rec']; isend = b['right'][rec[:, C_CUR]] == 0
    m = torch.ones(len(rec), len(OPEN_LAB), dtype=torch.bool, device=rec.device)
    m[:, 0] = ~((rec[:, C_XT] == 4) & ~isend)
    return m


def rec_cur(b):
    return b['rec'][:, C_CUR]


def forward(model, b, want_cos=True):
    kap, pi = model.kinds(b['wid'], b['left'], b['right'], b['post'], b['gb'], b['ga'], crole=b.get('crole'))
    piY = model.child_kinds(b, kap)
    c = model.resolve(b, kap, pi, piY)
    logits, addr, gates, Dr, g = model.core(c)
    rec = b['rec']; kind = rec[:, C_KIND]
    out = dict(kap=kap, pi=pi, piY=piY, c=c, logits=logits, addr=addr, gates=gates)
    ol = gates[:, 1:6].masked_fill(~open_mask(b), -1e9)
    if model.rp:        # --rp: the open gate's sixth option, reopen (not after the last word)
        isend = b['right'][rec_cur(b)] == 0
        ol = torch.cat([ol, gates[:, G_REOPEN:G_REOPEN + 1].masked_fill(isend[:, None], -1e9)], 1)
        out['point'] = torch.cat([torch.zeros_like(gates[:, :1]), gates[:, G_POINT:G_POINT + 4]], 1)
    if rec.shape[1] > C_OMASK:      # records v6 (prep.py --parity2): the reader's legal open options, a bit each (context.open_legal)
        raw = torch.cat([gates[:, 1:6], gates[:, G_REOPEN:G_REOPEN + 1]], 1) if model.rp else gates[:, 1:6]
        bits = rec[:, C_OMASK]; lg = ((bits[:, None] >> torch.arange(raw.shape[1], device=rec.device)[None]) & 1).bool()
        ol = torch.where((bits > 0)[:, None], raw.masked_fill(~lg, -1e9), ol)
    out['open'] = ol
    fr = torch.nonzero(kind == K['FORM'])[:, 0]
    X = rec[fr, C_X].clamp_min(0); op = rec[fr, C_OPEN]
    X = torch.where(rec[fr, C_SWIRE] >= 0, rec[fr, C_SWIRE], X)      # records v6: the wire's kind as it stands at this close (prep.py kindwire)
    out['form_idx'] = fr
    out['form'] = model.form(piY[X], pi[rec[fr, C_CUR]], pi[op.clamp_min(0)] * (op >= 0)[:, None], c['empty'][fr], rec[fr, C_XT], rec[fr, C_RANK].long())
    # soft receivers: log-probability of each term's gate path
    cl = gates[:, 0]
    fo, frec = b['f_out'], b['f_rec']
    isclose = (kind[frec] == K['CLOSE']) | (kind[frec] == K['ALTCLOSE'])
    lp_close = torch.where(fo == 1, nn.functional.logsigmoid(cl[frec]), nn.functional.logsigmoid(-cl[frec]))
    lp_open = torch.log_softmax(ol[frec], -1).gather(1, fo.clamp(0, 4)[:, None])[:, 0]
    lpf = torch.where(isclose, lp_close, lp_open)
    tlw = torch.zeros(len(b['term_rec']), device=cl.device).index_add(0, b['f_term'], lpf)
    out['term_w'] = tlw.exp()
    if want_cos:
        cstar, Cs = compile_star(model, b)
        NW = len(b['wt'])
        wrec = torch.zeros(len(rec), device=cl.device)
        gold = ((kind == K['CHILD']) | (kind == K['CLAIM']) | (kind == K['CONJ'])) & (rec[:, C_ROW] >= 0)
        wrec = wrec + gold.float()
        wrec = wrec.index_put((b['term_rec'],), out['term_w'], accumulate=True)
        sel = torch.nonzero((wrec > 0) & (rec[:, C_X] >= 0))[:, 0]
        Xs = rec[sel, C_X]; sw = rec[sel, C_SWIRE]; isw = sw < 0
        star = torch.where(isw[:, None], model.W[b['wid'][rec[sel, C_STOK].clamp_min(0)]], cstar[sw.clamp_min(0)])
        Ty = torch.where(isw[:, None], model.T[4].expand(len(sel), -1), model.TF[b['wtf'][sw.clamp_min(0)]])
        E = Ty * model.Z(rec[sel, C_PS] - b['wa'][Xs]) * star
        Ct = torch.zeros(NW, model.D, dtype=torch.complex64, device=cl.device).index_add(0, Xs, wrec[sel].to(torch.complex64)[:, None] * addr[sel] * E)
        Ct = Ct + b['wamb'][:, None] * model.AMB
        cos = (Ct * Cs.conj()).sum(1).real / (Ct.abs().pow(2).sum(1).sqrt() * Cs.abs().pow(2).sum(1).sqrt()).clamp_min(1e-6)
        out['cos'] = cos
    return out


def joint_loss(out, b, wins=False, norm=False):
    """E1c step 2: a local softmax, at every word, over the structural alternatives the gold decisions compete with: the
    gold path (its gates, then the word's key), staying in a constellation the gold path closed, placing directly where
    the gold path opened, closing one more level, and opening a constellation of another type (or opening at all where
    the gold path places). An alternative's score is the sum of its raw gate scores (close: the close logit, stay: 0;
    open: the open option's logit) plus the word's key log-probability where it lands (the gold key for the gold path,
    the best key for the others). -> mean of -log p(gold) over words, the records the softmax covers"""
    rec = b['rec']; kind = rec[:, C_KIND]; dev = rec.device
    cl = out['gates'][:, 0]; ol = out['open'][:, :5]; lsm = torch.log_softmax(out['logits'], -1)      # (--rp: not the reopen option)
    fo, frec, ft = b['f_out'], b['f_rec'], b['f_term']
    isclose = (kind[frec] == K['CLOSE']) | (kind[frec] == K['ALTCLOSE'])
    if norm:      # each gate decision as its local log-probability: bounded, so paths of different lengths stay comparable
        olsm = torch.log_softmax(ol, -1)
        raw = torch.where(isclose, torch.where(fo == 1, nn.functional.logsigmoid(cl[frec]), nn.functional.logsigmoid(-cl[frec])),
                          olsm[frec].gather(1, fo.clamp(0, 4)[:, None])[:, 0])
        ol = olsm
    else:
        raw = torch.where(isclose, torch.where(fo == 1, cl[frec], torch.zeros_like(cl[frec])), ol[frec].gather(1, fo.clamp(0, 4)[:, None])[:, 0])
    raw = raw.masked_fill(raw < -1e8, -1e4)
    T = b['term_rec']; NT = len(T)
    tscore = torch.zeros(NT, device=dev).index_add(0, ft, raw)
    tk = kind[T]; gold = tk == K['PLACE']
    key = torch.where(gold, lsm[T].gather(1, rec[T, C_LAB].clamp(0, NK - 1)[:, None])[:, 0], lsm[T].max(1).values)
    tscore = tscore + key
    grp = torch.cumsum(gold.long(), 0) - 1                       # a word's terms: its gold term, then its alternatives
    # virtual alternatives: at every open decision of a gold path, the other open options (prefix score + their logit)
    cs = torch.cumsum(raw, 0); fstart = torch.zeros(NT, dtype=torch.long, device=dev).index_reduce_(0, ft, torch.arange(len(ft), device=dev), 'amin', include_self=False)
    prefix = cs - raw - torch.where(fstart[ft] > 0, cs[(fstart[ft] - 1).clamp_min(0)], torch.zeros_like(cs))
    isopen = ~isclose & gold[ft]
    vi = torch.nonzero(isopen)[:, 0]
    vs = prefix[vi][:, None] + ol[frec[vi]]                      # (V, 5)
    vm = (ol[frec[vi]] > -1e8) & (torch.arange(5, device=dev)[None] != fo[vi][:, None]) & (torch.arange(5, device=dev)[None] > 0)
    vgrp = grp[ft[vi]][:, None].expand(-1, 5)
    NG_ = int(grp.max().item()) + 1 if NT else 0
    if NG_ == 0: return torch.zeros((), device=dev), torch.zeros(len(rec), dtype=torch.bool, device=dev)
    allsc = torch.cat([tscore, vs[vm]]); allg = torch.cat([grp, vgrp[vm]])
    mx = torch.full((NG_,), -1e9, device=dev).index_reduce_(0, allg, allsc, 'amax', include_self=True)
    lse = mx + torch.zeros(NG_, device=dev).index_add(0, allg, (allsc - mx[allg]).exp()).log()
    gsc = tscore[gold]
    w = b['rweight'][T[gold]]
    loss = ((lse - gsc) * w).sum() / w.sum()
    covered = torch.zeros(len(rec), dtype=torch.bool, device=dev); covered[frec[gold[ft]]] = True
    if wins:      # per word: does the gold path score above every alternative?
        return (gsc >= mx - 1e-6), b['rarea'][T[gold]]
    return loss, covered


def one_logits(out, b):
    """--one-softmax (variant b): close, place (open nothing) and every open type in one softmax at a state. Rows: the CLOSE
    records whose label closes (target 0) and every OPEN record (target 1 + its label); close competes where the reader
    asked the close gate at that state (an OPEN record paired with its "stay" record), else it is masked"""
    rec = b['rec']; kind = rec[:, C_KIND]; lab = rec[:, C_LAB]; g = out['gates']; ol = out['open']
    cl1 = torch.nonzero((kind == K['CLOSE']) & (lab == 1))[:, 0]; op = torch.nonzero(kind == K['OPEN'])[:, 0]
    paired = b['stay_pair'][op] >= 0
    lc = torch.cat([g[cl1, 0], torch.where(paired, g[op, 0], torch.full_like(g[op, 0], -1e9))])
    lg = torch.cat([lc[:, None], torch.cat([ol[cl1], ol[op]])], 1)
    tg = torch.cat([torch.zeros_like(cl1), 1 + lab[op]])
    return torch.cat([cl1, op]), lg, tg


def losses(out, b, no_gate_loss=False, joint=False, norm=False, one=False, skip_forbidden=False, counts=None):
    """the loss terms, each a weighted mean over its own records. counts (a dict, optional) receives each term's weighted
    number of records (its mean's denominator; total_loss --loss-share) and, under 'forbidden key records', the key records
    whose gold key the key mask forbids (rootcause/v7-forbidden-gold-keys.md; --skip-forbidden leaves them out of the key loss)"""
    rec = b['rec']; kind = rec[:, C_KIND]; lab = rec[:, C_LAB]; w = b['rweight']
    N = counts if counts is not None else {}
    def wmean(name, v, m):
        m = m.float() * w; d = m.sum(); N[name] = d.detach(); return (v * m).sum() / d.clamp_min(1e-6)
    L = {}
    km = torch.zeros_like(lab, dtype=torch.bool)
    for kk in KEYREC: km |= kind == kk
    km &= lab >= 0
    forb = km & ~out['c']['allowed'].gather(1, lab.clamp(0, NK - 1)[:, None])[:, 0]
    N['forbidden key records'] = forb.sum().detach()       # a tensor: no device sync per step
    if skip_forbidden: km &= ~forb
    L['key'] = wmean('key', nn.functional.cross_entropy(out['logits'], lab.clamp(0, NK - 1), reduction='none'), km)
    cm = kind == K['CLOSE']
    om = kind == K['OPEN']
    gm = kind == K['GATHER']
    if joint:
        L['joint'], covered = joint_loss(out, b, norm=norm)
        tr = b['term_rec']; N['joint'] = w[tr[kind[tr] == K['PLACE']]].sum().detach()
        cm = cm & ~covered; om = om & ~covered          # the gate decisions no word's softmax covers (after the last word)
    if not no_gate_loss:
        L['close'] = wmean('close', nn.functional.binary_cross_entropy_with_logits(out['gates'][:, 0], lab.float().clamp(0, 1), reduction='none'), cm)
        L['open'] = wmean('open', nn.functional.cross_entropy(out['open'], lab.clamp(0, out['open'].shape[1] - 1), reduction='none'), om)
    else:   # the type of what opens, given that something opens
        tl = out['open'][:, 1:]
        L['open type'] = wmean('open type', nn.functional.cross_entropy(tl, (lab - 1).clamp(0, 3), reduction='none'), om & (lab > 0))
    L['gather'] = wmean('gather', nn.functional.binary_cross_entropy_with_logits(out['gates'][:, 6], lab.float().clamp(0, 1), reduction='none'), gm)
    if one:             # --one-softmax, beside the per-gate cross-entropies
        ri, lg, tg = one_logits(out, b); ww = w[ri]
        L['one'] = (nn.functional.cross_entropy(lg, tg, reduction='none') * ww).sum() / ww.sum().clamp_min(1e-6); N['one'] = ww.sum().detach()
    if 'point' in out:      # --rp
        L['reopen'] = wmean('reopen', nn.functional.binary_cross_entropy_with_logits(out['gates'][:, G_RCHOICE], lab.float().clamp(0, 1), reduction='none'), kind == K['REOPEN'])
        L['point'] = wmean('point', nn.functional.cross_entropy(out['point'], lab.clamp(0, 4), reduction='none'), kind == K['POINT'])
        L['pointc'] = wmean('pointc', nn.functional.binary_cross_entropy_with_logits(out['gates'][:, G_PCHOICE], lab.float().clamp(0, 1), reduction='none'), kind == K['POINTC'])
    fr = out['form_idx']
    if len(fr):
        fw = w[fr]; L['form'] = (nn.functional.cross_entropy(out['form'], lab[fr].clamp_min(0), reduction='none') * fw).sum() / fw.sum(); N['form'] = fw.sum().detach()
    if 'cos' in out:
        ww = b['wweight']; L['cos'] = ((1 - out['cos']) * ww).sum() / ww.sum(); N['cos'] = ww.sum().detach()
    return L


def total_loss(L, N, share=False):
    """the training loss: the terms' sum (each term a mean over its own records, weight 1), or with --loss-share each term
    weighted by its share of the batch's weighted records, so that the total is one weighted mean over every decision
    (rootcause/rvss-d20-vs-k14.md, hypothesis 2)"""
    if not share: return sum(L.values())
    tot = sum(N[k] for k in L)
    return sum(L[k] * N[k] for k in L) / tot.clamp_min(1e-6)


def record_right(out, b):
    """every record: is the reader's choice the label's?"""
    rec = b['rec']; kind = rec[:, C_KIND]; lab = rec[:, C_LAB]
    right = out['logits'].argmax(1) == lab
    g = out['gates']
    right = torch.where(kind == K['CLOSE'], (g[:, 0] > 0).long() == lab, right)
    right = torch.where(kind == K['GATHER'], (g[:, 6] > 0).long() == lab, right)
    right = torch.where(kind == K['OPEN'], out['open'].argmax(1) == lab, right)
    if 'point' in out:
        right = torch.where(kind == K['REOPEN'], (g[:, G_RCHOICE] > 0).long() == lab, right)
        right = torch.where(kind == K['POINTC'], (g[:, G_PCHOICE] > 0).long() == lab, right)
        right = torch.where(kind == K['POINT'], out['point'].argmax(1) == lab, right)
    fr = out['form_idx']
    right[fr] = out['form'].argmax(1) == lab[fr]
    return right


def evaluate(model, D, dev, bs=256, limit=0):
    """decisions under teacher forcing: per record kind, per gold move (rVSS's families and buckets), per area"""
    model.eval(); n = D.n if not limit else min(D.n, limit)
    acc = {}; mv = {}; cosv = []; msg_ok = [0, 0]
    def add(k, r, t):
        a = acc.setdefault(k, [0, 0]); a[0] += r; a[1] += t
    with torch.no_grad():
        for s in range(0, n, bs):
            ms = np.arange(s, min(n, s + bs))
            b = D.batch(ms, dev, evals=True)
            out = forward(model, b)
            right = record_right(out, b)
            rec = b['rec']; kind = rec[:, C_KIND]; lab = rec[:, C_LAB]; area = b['rarea']
            for kn in ('PLACE', 'CHILD', 'CLAIM', 'CLOSE', 'OPEN', 'FORM', 'GATHER', 'CONJ') + (('REOPEN', 'POINT', 'POINTC') if model.rp else ()):
                m = (kind == K[kn]) & (lab >= 0)
                for an, am in (('all', m), ('webmeet', m & (area == 0)), ('general', m & (area == 1))):
                    add(f'{kn} | {an}', int((right & am).sum()), int(am.sum()))
            if 'stay_pair' in b:        # --one-softmax: the state's decision (close, place or an open type) right as one softmax
                ri, lg, tg = one_logits(out, b); ok_ = lg.argmax(1) == tg
                add('one softmax (close / place / open type) | all', int(ok_.sum()), len(tg))
            xtr = rec[:, C_XT]
            for xn, xi in (('nominal', 0), ('relation', 1), ('clause', 3), ('coordination', 2)):
                cm_ = (kind == K['CLOSE']) & (xtr == xi)
                add(f'premature close (gold stays) | {xn}', int((cm_ & (lab == 0) & ~right).sum()), int((cm_ & (lab == 0)).sum()))
                add(f'missed close (gold closes) | {xn}', int((cm_ & (lab == 1) & ~right).sum()), int((cm_ & (lab == 1)).sum()))
            for nm_, m in (('CLOSE, gold close', (kind == K['CLOSE']) & (lab == 1)), ('CLOSE, gold stay', (kind == K['CLOSE']) & (lab == 0)),
                           ('OPEN, gold none', (kind == K['OPEN']) & (lab == 0)), ('OPEN, gold opens', (kind == K['OPEN']) & (lab > 0)),
                           ('CHILD, gold aside', (kind == K['CHILD']) & (lab == ASIDE)), ('CLAIM, gold aside', (kind == K['CLAIM']) & (lab == ASIDE)),
                           ('CLAIM, gold claimed', (kind == K['CLAIM']) & (lab != ASIDE) & (lab >= 0))):
                add(nm_, int((right & m).sum()), int(m.sum()))
            # E1S: the stay after one or more closes at the same word (the previous CLOSE record: same message, same word, closed)
            ci = torch.nonzero(kind == K['CLOSE'])[:, 0]
            if len(ci) > 1:
                pm = torch.zeros(len(ci), dtype=torch.bool, device=ci.device)
                pm[1:] = (b['rmsg'][ci[1:]] == b['rmsg'][ci[:-1]]) & (rec[ci[1:], C_CUR] == rec[ci[:-1], C_CUR]) & (lab[ci[:-1]] == 1)
                for nm_, m in (('CLOSE, gold stay after a close at the word', pm & (lab[ci] == 0)), ('CLOSE, gold close after a close at the word', pm & (lab[ci] == 1))):
                    add(nm_, int((right[ci] & m).sum()), int(m.sum()))
            cosv.append(out['cos'][b['wdepth'] > 0].cpu())          # not the context wires of prep.py --live (depth 0)
            gw, ga_ = joint_loss(out, b, wins=True)
            for an, am in (('all', torch.ones_like(gw)), ('webmeet', ga_ == 0), ('general', ga_ == 1)):
                add(f'words whose gold path outscores every structural alternative | {an}', int((gw & am).sum()), int(am.sum()))
            # gold moves
            qr = b['q_rec']; ok = torch.where(qr >= 0, right[qr.clamp_min(0)], torch.zeros_like(qr, dtype=torch.bool))
            bad = torch.zeros(b['nev'], device=qr.device).index_add(0, b['q_ev'], (~ok).float())
            evr = bad == 0
            for f, bk, r in zip(b['ev_fam'].tolist(), b['ev_bucket'].tolist(), evr.tolist()):
                for key in ((FAM[f], 'all'), (FAM[f], BUCKETS[bk]), ('all', 'all')):
                    a = mv.setdefault(' | '.join(key), [0, 0]); a[0] += int(r); a[1] += 1
            wrong = torch.zeros(b['nmsg'], device=qr.device).index_add(0, b['ev_msg'], (~evr).float())
            msg_ok[0] += int((wrong == 0).sum()); msg_ok[1] += b['nmsg']
    model.train()
    f = lambda a: {'right': a[0], 'n': a[1], 'acc': round(a[0] / max(1, a[1]), 4)}
    return {'records': {k: f(v) for k, v in sorted(acc.items())}, 'moves (as rVSS counts decisions)': {k: f(v) for k, v in sorted(mv.items())},
            'messages with every move right': f(msg_ok), 'mean per-wire cos': round(float(torch.cat(cosv).mean()), 4)}


# the arguments that fix the model's shape and inputs: an --eval-only run takes them from the --init model, not from the command line
ARCH_ARGS = ('D', 'M', 'C', 'C2', 'CK', 'gm', 'lex', 'kind_lex', 'no_stations', 'dist_stars', 'dist_dim', 'dist_scale', 'look_lex', 'starread', 'starread_lin', 'pairlin', 'coord', 'holder', 'stack', 'rp', 'beacon_phase',
             'one_softmax', 'joint', 'joint_norm', 'msg_star', 'msg_star_decay', 'msg_star_max',
             'kind_attn', 'kind_attn_dk', 'kind_attn_passes', 'ctx_role')


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--train', required=True); ap.add_argument('--eval', required=True); ap.add_argument('--out', required=True)
    ap.add_argument('--epochs', type=float, default=2); ap.add_argument('--limit', type=int, default=0); ap.add_argument('--seed', type=int, default=1)
    ap.add_argument('--epoch-checkpoints', action='store_true', help='save and evaluate each intermediate full epoch without restarting Adam or OneCycle')
    ap.add_argument('--D', type=int, default=1024); ap.add_argument('--M', type=int, default=256); ap.add_argument('--bs', type=int, default=256)
    ap.add_argument('--lr', type=float, default=0.01); ap.add_argument('--no-gate-loss', action='store_true')
    ap.add_argument('--lr-phase', type=float, default=None, help='PLATEAU.md: peak learning rate of the phase tables (model.phase_params: kind stars, '
                    'path keys, memory keys, B1 memory values); set with or without --lr-scalar it makes two Adam groups, as rVSS (0.02 / 0.005); unset: --lr')
    ap.add_argument('--lr-scalar', type=float, default=None, help='PLATEAU.md: peak learning rate of every other parameter (model.scalar_params); unset: --lr')
    ap.add_argument('--pct-start', type=float, default=None, help='OneCycle warm-up fraction (rVSS: 0.05); unset: min(0.3, max(0.05, 3 / steps))')
    ap.add_argument('--beacon-phase', action='store_true', help='phase-normalise the beacon (B1 as designed); default: its pull at the learned size (B1 --beacon-raw)')
    ap.add_argument('--cpu', action='store_true'); ap.add_argument('--threads', type=int, default=4); ap.add_argument('--max-steps', type=int, default=0)
    ap.add_argument('--eval-limit', type=int, default=0)
    ap.add_argument('--tf-dev-only', action='store_true', help='E1S: the teacher-forced evaluation on the dev split only (selection on dev; fresh f is for the end)')
    ap.add_argument('--result-name', default='result.json', help='file name of the result in --out (e.g. a later --eval-only table beside the training result)')
    ap.add_argument('--holder', action='store_true', help='close atoms also see the holder (its type, its last member\'s type): chosen on dev, where relation ambiguity was the main form error')
    ap.add_argument('--joint', action='store_true', help='E1c step 2: a local softmax over the structural alternatives at every word in place of the per-gate cross-entropies')
    ap.add_argument('--joint-norm', action='store_true', help='with --joint: score each gate decision by its local log-probability, not its raw logit (raw logits are shift-free per decision, so paths with more opens gain arbitrary offsets)')
    ap.add_argument('--coord', action='store_true', help='E1c rank 3: the coordination drawing (needs --stack)')
    ap.add_argument('--stack', action='store_true', help='E1c: the gates see the holder and next ancestor, the route book votes in top and holder, the next two words')
    ap.add_argument('--eval-only', action='store_true', help='no training: evaluate the --init model under teacher forcing; the model\'s shape (ARCH_ARGS) comes from its saved arguments')
    ap.add_argument('--init', default='', help='start from this run\'s model.pt (new parameters start fresh)')
    ap.add_argument('--gm', type=int, default=0, help='slots of the pair memories G1, G2 (0: --M); from a smaller --init, the trained slots are repeated with a little noise on the keys, so the start reads as the init')
    ap.add_argument('--one-softmax', action='store_true', help='variant b (ROOT-CAUSE.md fix 3): close, place and every open type also scored in one softmax '
                    'at each state, beside the per-gate losses; decode.py then takes the three decisions as one')
    ap.add_argument('--mwire', action='store_true', help='records from prep.py --mwire (the message level described like a wire): only noted in the run\'s '
                    'arguments, so that decode.py builds the same contexts')
    ap.add_argument('--rp', action='store_true', help='ROOT-CAUSE.md cause 2b: rVSS\'s reopen and point moves (needs records from prep.py --rp); from an --init without them, '
                    'the trained gate outputs are kept and the new ones start fresh')
    ap.add_argument('--starread', type=int, default=0, help='E1S S1: the gates also read wire stars (open wire, holder, last closed wire, bound with the incoming '
                    'kind) against this many prototype stars per gate output; part weights start at 0 (0: off)')
    ap.add_argument('--starread-lin', action='store_true', help='E1S repair: the wire-star parts read by a complex linear map per gate output that starts at zero '
                    '(in place of the prototypes; the gradient is the star bundle itself, so the module learns from step 0)')
    ap.add_argument('--valid-rules', type=int, default=0, help='job C: the records were written with prep.py --valid-rules N: only noted in the run\'s arguments, so that '
                    'decode.py reads with the same rules (context.VALID)')
    ap.add_argument('--C', type=int, default=64, help='number of word kinds (the first level of the kind cleanup); a model trained from scratch only')
    ap.add_argument('--C2', type=int, default=64, help='number of second-level word kinds; from scratch only')
    ap.add_argument('--CK', type=int, default=64, help='number of constellation (closed wire) kinds; from scratch only')
    ap.add_argument('--lex', type=int, default=0, help='PLATEAU.md form (b): learned evidence per word for the key vote, a table over the 9 word keys for the '
                    'incoming word and one for the next word, zero at the start; N: words seen fewer than N times in the training split share the unseen row (0: off)')
    ap.add_argument('--kind-lex', type=int, default=0, help='a learned index of words and their roles: a table with one row of C numbers per word, added to the word\'s '
                    'kind scores before the softmax, zero at the start; N: words seen fewer than N times in the training split share the unseen row (0: off)')
    ap.add_argument('--no-stations', action='store_true', help='the kinds without the station model (its probabilities read as zero): a measurement of what the stations are worth; from scratch only')
    ap.add_argument('--dist-stars', default='', help='strategies/brainvss/dist: the folder of the distributional vectors (vocab.json, vec<dim>.f16.npy); their stars '
                    'join the kind window (model.py); the table is saved with the model; from scratch only (empty: off)')
    ap.add_argument('--dist-dim', type=int, default=64, help='with --dist-stars: the vectors\' size (64 or 128)')
    ap.add_argument('--dist-scale', type=float, default=2.0, help='with --dist-stars: s in exp(i s R v): star similarity about exp(-s^2 |v-u|^2 / 2)')
    ap.add_argument('--look-lex', action='store_true', help='PLATEAU.md: the route book\'s lexical lookahead drawing: the word\'s own star and the next word\'s star, '
                    'each bound to a learned star of the wire type (zero at the start), join the key vote')
    ap.add_argument('--msg-star', action='store_true', help='RUNS.md "Whole-message context": every word\'s kind also hears the whole message (right context, '
                    'left context, message star: fixed stars of the message\'s words), read by learned maps that start at zero (model.msg_context)')
    ap.add_argument('--msg-star-decay', type=float, default=0.8, help='with --msg-star: the weight decay^(j-1) of the word j positions away in the right and left contexts')
    ap.add_argument('--msg-star-max', type=int, default=0, help='with --msg-star: cap the contexts\' offsets at this many words (a local control; 0: the whole message)')
    ap.add_argument('--kind-attn', type=int, default=0, help='RUNS.md "Learned whole-message context": N heads of learned attention over all words of the message '
                    'on the first-level kind distributions, added to the kind logits by a map that starts at zero (model.kind_attend; 0: off)')
    ap.add_argument('--kind-attn-dk', type=int, default=16, help='with --kind-attn: query and key numbers per head')
    ap.add_argument('--kind-attn-passes', type=int, default=1, help='with --kind-attn: attention passes, each with its own tables, each on the updated kinds')
    ap.add_argument('--ctx-role', default='', help=RUNS + '/2026-12-05-c19-ctx-role: the contextual word-role channel of the tagger in this folder '
                    '(strategies/brainvss/ctxrole/tagger.py, tagger.pt) joins the word kinds and the word-key logits, beside the static tables; the records '
                    'need their channel (<prefix>.ctxrole.npy, tagger.py annotate; the eval set\'s made by this tagger). The tagger is saved in model.pt, '
                    'so the reader runs it on the words it reads')
    ap.add_argument('--pairlin', action='store_true', help='the two pair codes also read by a linear map beside G1, G2 (zero at the start)')
    ap.add_argument('--fast-real', action='store_true', help='SPEED.md: Re(x @ Y^H) and real-weighted mixes of complex stars as real matmuls (the same numbers up to float rounding)')
    ap.add_argument('--fast-votes', action='store_true', help='SPEED.md: the stack parts\' eight route-book votes in one pass sharing the terms the type tried does not change (the same numbers up to float rounding)')
    ap.add_argument('--loss-share', action='store_true', help='rootcause/rvss-d20-vs-k14.md hypothesis 2: weight each loss term by its share of the batch\'s weighted '
                    'records, so that the total is one mean over every decision (default: the terms\' means added with weight 1)')
    ap.add_argument('--skip-forbidden', action='store_true', help='rootcause/v7-forbidden-gold-keys.md: leave out of the key loss the key records whose gold key the key '
                    'mask forbids (their cross-entropy is 1e9 with no gradient to the gold key); they are counted in the log either way')
    ap.add_argument('--amp-bf16', action='store_true', help='SPEED.md: the large real matmuls (model.re_mm, mix_mm: needs --fast-real) in bfloat16, '
                    'their results and everything else (losses included) in float32 (not exact: bfloat16 rounding)')
    ap.add_argument('--tf32', action='store_true', help='SPEED.md: float32 matmuls on the GPU\'s TF32 tensor cores (not exact: TF32 rounding)')
    ap.add_argument('--compile', action='store_true', help='SPEED.md: torch.compile (mode default, dynamic shapes) of the model\'s hot functions: '
                    'kinds, resolve, route, votes, summary and the gate memories (fused kernels; the same math up to float rounding)')
    ap.add_argument('--fast-levels', action='store_true', help='SPEED.md: the depth levels of compile_star and child_kinds indexed on the host '
                    '(Data.batch), without a device sync per level (the same numbers)')
    a = ap.parse_args(); os.makedirs(a.out, exist_ok=True)
    if a.amp_bf16:
        assert a.fast_real, '--amp-bf16 acts on the --fast-real products: pass --fast-real'
        import model as _m; _m.LOWP = torch.bfloat16
    if a.tf32: torch.backends.cuda.matmul.allow_tf32 = True; torch.backends.cudnn.allow_tf32 = True
    if a.eval_only and a.init:          # an evaluation builds the model the run trained: its architecture comes from the saved arguments
        saved = torch.load(os.path.join(a.init, 'model.pt'), map_location='cpu', weights_only=False).get('args', {})
        for k in ARCH_ARGS:
            if k in saved and getattr(a, k, None) != saved[k]:
                print('eval-only: --%s %s from the model (was %s)' % (k.replace('_', '-'), saved[k], getattr(a, k, None)), flush=True); setattr(a, k, saved[k])
    dev = torch.device('cpu' if a.cpu else 'cuda'); torch.set_num_threads(a.threads)
    torch.manual_seed(a.seed); np.random.seed(a.seed)
    t0 = time.time()
    TR = Data(a.train)
    if a.fast_levels: TR.levels = True
    a.parity2 = bool(TR.rec.shape[1] > C_OMASK)     # records v6 (prep.py --parity2): saved in the args, so decode.py reads with the same rules
    if a.one_softmax: TR.stay_pairs()
    vocab = {w: i for i, w in enumerate(TR.vocab)}; gvoc = {g: i for i, g in enumerate(TR.gvocab)}
    for w in json.load(open(a.eval + '.vocab.json')): vocab.setdefault(w, len(vocab))
    for g in json.load(open(a.eval + '.gaps.json')): gvoc.setdefault(g, len(gvoc))
    EV = Data(a.eval, vocab, gvoc)
    if a.one_softmax: EV.stay_pairs()
    words, gaps = list(vocab), list(gvoc)
    W = torch.as_tensor(word_stars(words, a.D)).to(dev); G = torch.as_tensor(gap_stars(gaps, a.D)).to(dev)
    devsplit = np.nonzero(TR.msgs[:, 8] == 1)[0]; trainset = np.nonzero(TR.msgs[:, 8] == 0)[0]
    print(f'data: train {len(trainset)} messages (dev split {len(devsplit)} left out), {len(TR.rec)} records; eval {EV.n} messages; vocab {len(words)}; {time.time()-t0:.0f}s', flush=True)
    lex_rows = 0
    if a.lex:
        tm = TR.msgs[trainset]; ti = np.concatenate([np.arange(s0, s0 + n0) for s0, n0 in zip(tm[:, 0], tm[:, 1])])
        cnt = np.bincount(TR.toks[ti], minlength=len(words))[:len(words)]; keep = np.nonzero(cnt >= a.lex)[0]; lex_rows = len(keep)
        lexrow = np.full(len(words), lex_rows, np.int64); lexrow[keep] = np.arange(lex_rows)
    a.lex_rows = lex_rows
    kind_rows = 0
    if a.kind_lex:
        tm = TR.msgs[trainset]; ti = np.concatenate([np.arange(s0, s0 + n0) for s0, n0 in zip(tm[:, 0], tm[:, 1])])
        cnt = np.bincount(TR.toks[ti], minlength=len(words))[:len(words)]; keepk = np.nonzero(cnt >= a.kind_lex)[0]; kind_rows = len(keepk)
        kindrow = np.full(len(words), kind_rows, np.int64); kindrow[keepk] = np.arange(kind_rows)
    a.kind_rows = kind_rows
    ctab = None
    if a.ctx_role:      # --ctx-role: the tagger (saved in model.pt for the reader) and the records' channel, made by it (eval) or by the fold taggers (train)
        sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'ctxrole'))
        import tagger as CT
        if a.init: ctab = torch.load(os.path.join(a.init, 'model.pt'), map_location='cpu', weights_only=False).get('ctx_role')
        if ctab is None or not a.eval_only:
            ctab = torch.load(os.path.join(a.ctx_role, 'tagger.pt'), map_location='cpu', weights_only=False)
        import hashlib
        tsha = hashlib.sha1(open(os.path.join(a.ctx_role, 'tagger.pt'), 'rb').read()).hexdigest() if os.path.exists(os.path.join(a.ctx_role, 'tagger.pt')) else None
        for nm, D_, pre in (('train', TR, a.train), ('eval', EV, a.eval)):
            if D_.crole is None: raise SystemExit('--ctx-role: %s records have no channel: run strategies/brainvss/ctxrole/tagger.py annotate --records %s' % (nm, pre))
            meta = json.load(open(pre + '.ctxrole.json'))
            if meta.get('reader_sha1') != tsha: raise SystemExit('--ctx-role: %s channel made with another reader tagger (%s)' % (nm, meta.get('reader')))
            if D_.crole.shape != (len(D_.toks), CT.NOUT): raise SystemExit('--ctx-role: %s channel shape %s' % (nm, D_.crole.shape))
            print('ctx-role: %s channel %s (folds %s)' % (nm, pre + '.ctxrole.npy', meta.get('messages')), flush=True)
        a.ctx_roles = CT.NOUT
    else: a.ctx_roles = 0
    model = E1(a.D, W, G, M=a.M, beacon_raw=not a.beacon_phase, holder=a.holder, stack=a.stack, coord=a.coord, gm=a.gm, pairlin=a.pairlin, rp=a.rp, starread=a.starread,
                fast_real=a.fast_real, fast_votes=a.fast_votes, starread_lin=a.starread_lin, look_lex=a.look_lex,
                C=a.C, C2=a.C2, CK=a.CK, lex_rows=lex_rows, kind_rows=kind_rows, no_stations=a.no_stations,
                dist_dim=a.dist_dim if a.dist_stars else 0, dist_scale=a.dist_scale,
                msg_star=a.msg_star, msg_decay=a.msg_star_decay, msg_max=a.msg_star_max,
                kind_attn=a.kind_attn, kind_attn_dk=a.kind_attn_dk, kind_attn_passes=a.kind_attn_passes, ctx_roles=a.ctx_roles).to(dev)
    dtab = None
    if a.dist_stars:    # the vectors table: the --init model's own when it has one (an evaluation reads what was trained), else the folder's
        if a.init: dtab = torch.load(os.path.join(a.init, 'model.pt'), map_location='cpu', weights_only=False).get('dist')
        if dtab is None:
            dtab = {'words': json.load(open(os.path.join(a.dist_stars, 'vocab.json'))), 'vec': np.load(os.path.join(a.dist_stars, 'vec%d.f16.npy' % a.dist_dim)),
                    'source': os.path.abspath(a.dist_stars)}
        model.DV.copy_(torch.as_tensor(dist_lookup(words, dtab)))
        print('dist-stars: %d of %d words of the vocabulary have a vector (%s)' % (int((model.DV.abs().sum(-1) > 0).sum()), len(words), dtab.get('source')), flush=True)
    if a.kind_lex:      # --kind-lex N: rows for the words seen at least N times in the training split (the dev split excluded)
        model.kindrow.copy_(torch.as_tensor(kindrow)); print('kind-lex: rows for', kind_rows, 'words seen at least', a.kind_lex, 'times', flush=True)
    if a.lex:           # --lex N: rows for the words seen at least N times in the training split (the dev split excluded)
        model.lexrow.copy_(torch.as_tensor(lexrow)); print('lex: rows for', lex_rows, 'words seen at least', a.lex, 'times', flush=True)
    if a.init:
        ck_init = torch.load(os.path.join(a.init, 'model.pt'), map_location=dev, weights_only=False)
        sd = ck_init['state']
        own = model.state_dict()
        # --lex / --kind-lex from an init trained on other records: the per-word tables' rows are by the init's vocabulary,
        # so they are carried over word by word (the rows of the words both vocabularies keep; the unseen row as is); the
        # row maps (lexrow, kindrow) are always this run's own
        old_ix = {w: i for i, w in enumerate(ck_init.get('words', []))}
        for tab, rowbuf, axis in (('TL', 'lexrow', 1), ('TK', 'kindrow', 0)):
            if tab in sd and rowbuf in sd and tab in own:
                T_old, r_old, T_new, r_new = sd[tab], sd[rowbuf].cpu(), own[tab].clone(), getattr(model, rowbuf).cpu()
                n_old, n_new = T_old.shape[axis] - 1, T_new.shape[axis] - 1
                src, dst = [n_old], [n_new]
                for j, w in enumerate(words):
                    rn, i = int(r_new[j]), old_ix.get(w)
                    if rn < n_new and i is not None and i < len(r_old) and int(r_old[i]) < n_old: src.append(int(r_old[i])); dst.append(rn)
                src, dst = torch.as_tensor(src, device=T_old.device), torch.as_tensor(dst, device=T_old.device)
                if axis == 0: T_new[dst] = T_old[src].to(T_new.dtype)
                else: T_new[:, dst] = T_old[:, src].to(T_new.dtype)
                sd[tab] = T_new; print('init: %s rows carried over by word: %d of %d' % (tab, len(dst) - 1, n_new), flush=True)
            sd.pop(rowbuf, None)
        for gname in ('G1', 'G2'):         # --gm larger than the init's slots: repeat the trained slots (keys with small noise)
            q, v = sd.get(gname + '.Q'), sd.get(gname + '.V')
            if q is not None and own[gname + '.Q'].shape != q.shape and own[gname + '.Q'].shape[0] % q.shape[0] == 0:
                r = own[gname + '.Q'].shape[0] // q.shape[0]
                sd[gname + ".Q"] = q.repeat(r, 1) + 0.3 * torch.randn(r * q.shape[0], q.shape[1], device=q.device) * (torch.arange(r * q.shape[0], device=q.device) >= q.shape[0])[:, None]
                sd[gname + '.V'] = v.repeat(r, 1)
        if a.rp:          # --rp from a model without it: the gate tensors grow from NG to NG_RP outputs; keep the trained ones
            for k_, v_ in list(sd.items()):
                if k_ in own and own[k_].dim() == v_.dim() and own[k_].shape != v_.shape:
                    dims = [d for d in range(v_.dim()) if own[k_].shape[d] != v_.shape[d]]
                    if len(dims) == 1 and v_.shape[dims[0]] == NG and own[k_].shape[dims[0]] == NG_RP:
                        nv = own[k_].clone().to(v_.device); nv.narrow(dims[0], 0, NG).copy_(v_)
                        if k_ == 'gl.bias': nv[NG:] = -4.0       # the new options start rare
                        sd[k_] = nv
        sd = {k: v for k, v in sd.items() if k in own and own[k].shape == v.shape and k not in ('W', 'G', 'DV')}
        print('init from', a.init, ':', len(sd), 'of', len(own), 'tensors', flush=True)
        model.load_state_dict(sd, strict=False)
    if a.compile and not a.eval_only:     # after the init is loaded; the module keeps its parameters (model.pt unchanged)
        for nm in ('kinds', 'resolve', 'route', 'votes', 'summary'): setattr(model, nm, torch.compile(getattr(model, nm), dynamic=True))
        for m_ in model.modules():
            if isinstance(m_, GateMemT): m_.forward = torch.compile(m_.forward, dynamic=True)
    nparam = {n_: int(p_.numel()) for n_, p_ in model.named_parameters()}
    print('learned parameters:', sum(nparam.values()), flush=True)
    if a.lr_phase is None and a.lr_scalar is None: opt = torch.optim.Adam(model.parameters(), lr=a.lr)
    else:           # two groups, as rVSS: the phase tables and everything else, each with its own peak
        opt = torch.optim.Adam([{'params': model.phase_params(), 'lr': a.lr if a.lr_phase is None else a.lr_phase},
                                {'params': model.scalar_params(), 'lr': a.lr if a.lr_scalar is None else a.lr_scalar}])
        print('lr groups: phase', len(opt.param_groups[0]['params']), 'tensors at', opt.param_groups[0]['lr'], '; scalar',
              len(opt.param_groups[1]['params']), 'tensors at', opt.param_groups[1]['lr'], flush=True)
    order = trainset.copy()
    if a.limit: order = np.random.permutation(trainset)[:a.limit]
    steps_total = int(math.ceil(len(order) / a.bs) * a.epochs)
    if a.max_steps: steps_total = min(steps_total, a.max_steps)
    if a.eval_only: steps_total = 0
    max_lr = a.lr if len(opt.param_groups) == 1 else [g['lr'] for g in opt.param_groups]
    pct = min(0.3, max(0.05, 3 / steps_total)) if a.pct_start is None and steps_total else a.pct_start
    sched = torch.optim.lr_scheduler.OneCycleLR(opt, max_lr=max_lr, total_steps=steps_total, pct_start=pct) if steps_total else None
    step = 0; t1 = time.time(); log = []; nforb = 0; epoch = 0; epoch_eval_s = 0.0
    while step < steps_total:
        np.random.shuffle(order)
        for s in range(0, len(order), a.bs):
            if step >= steps_total: break
            b = TR.batch(order[s:s + a.bs], dev)
            out = forward(model, b)
            N = {}
            L = losses(out, b, a.no_gate_loss, a.joint, a.joint_norm, a.one_softmax, a.skip_forbidden, N)
            loss = total_loss(L, N, a.loss_share); nforb = nforb + N['forbidden key records']
            opt.zero_grad(); loss.backward(); opt.step(); sched.step()
            step += 1
            if step % 50 == 0 or step == steps_total:
                with torch.no_grad():
                    r = record_right(out, b); kind = b['rec'][:, C_KIND]; lab = b['rec'][:, C_LAB]
                    accs = {kn: float((r & (kind == K[kn]) & (lab >= 0)).sum() / ((kind == K[kn]) & (lab >= 0)).sum().clamp_min(1)) for kn in ('PLACE', 'CLOSE', 'OPEN', 'CHILD')}
                line = f'step {step}/{steps_total} ' + ' '.join(f'{k} {v.item():.4f}' for k, v in L.items()) + ' | ' + ' '.join(f'{k} {v:.3f}' for k, v in accs.items()) + f' | forbidden key records {int(nforb)}' + f' | {time.time()-t1:.0f}s'
                print(line, flush=True); log.append(line)
        epoch += 1
        if a.epoch_checkpoints and step < steps_total:
            et = time.time()
            epoch_dir = os.path.join(a.out, 'epoch-%d' % epoch); os.makedirs(epoch_dir, exist_ok=True)
            torch.save({'state': model.state_dict(), 'args': vars(a), 'words': words, 'gaps': gaps,
                        **({'dist': dtab} if dtab is not None else {}), **({'ctx_role': ctab} if ctab is not None else {})}, os.path.join(epoch_dir, 'model.pt'))
            epoch_res = {'args': vars(a), 'epoch': epoch, 'steps': step,
                         'train seconds': round(time.time() - t1 - epoch_eval_s),
                         'dev split (teacher forcing)': evaluate(model, Sub(TR, devsplit), dev, limit=a.eval_limit)}
            json.dump(epoch_res, open(os.path.join(epoch_dir, 'result.json'), 'w'), indent=1)
            print('epoch checkpoint:', epoch_dir, flush=True)
            epoch_eval_s += time.time() - et
    train_s = time.time() - t1 - epoch_eval_s
    if not a.eval_only: torch.save({'state': model.state_dict(), 'args': vars(a), 'words': words, 'gaps': gaps, **({'dist': dtab} if dtab is not None else {}), **({'ctx_role': ctab} if ctab is not None else {})}, a.out + '/model.pt')
    res = {'args': vars(a), 'learned parameters': sum(nparam.values()), 'parameters by tensor': nparam, 'train messages': int(len(order)),
           'steps': step, 'train seconds': round(train_s), 'log': log[-5:],
           'forbidden key records seen': int(nforb)}
    t2 = time.time()
    res['dev split (teacher forcing)'] = evaluate(model, Sub(TR, devsplit), dev, limit=a.eval_limit)
    if not a.tf_dev_only: res['fresh f (teacher forcing)'] = evaluate(model, EV, dev, limit=a.eval_limit)
    res['eval seconds'] = round(time.time() - t2)
    print(json.dumps({k: v for k, v in res.items() if k != 'parameters by tensor'}, indent=1)[:6000])
    json.dump(res, open(os.path.join(a.out, a.result_name), 'w'), indent=1)


class Sub:
    """a subset of a Data set's messages, as a Data for evaluate()"""
    def __init__(self, D, ms):
        self.D, self.ms, self.n = D, np.asarray(ms), len(ms)
    def batch(self, idx, dev, evals=False):
        return self.D.batch(self.ms[idx], dev, evals)


if __name__ == '__main__':
    main()
