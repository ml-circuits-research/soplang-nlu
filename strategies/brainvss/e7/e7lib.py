"""brainVSS E7: the text's star by soft reading (the shared parts of training and scoring).

The reader is E1's (e1/model.py, imported, not changed: kinds, route book, gates, close atoms). A message is read
as a weighted set of coherent stack histories (Astra's advice, folded into the owner's direction): the reader's own
final beam (decode.py, beam 8, n-best 8: distinct finished readings from the text alone) and, in training only, the
forced history of an accepted circuit. Each history h is teacher-forced through E1 in one batched pass, which gives
  log p(h)  the sum of the log-probabilities of its decisions (keys of words and closed constellations, claims,
            gathered conjuncts, close gate, open gate, gather gate, close atoms), and
  S_h       its star: B0's compile of its structure (e7/sstar.py), bottom-up with condensing at every wire, where each
            placed star's key is the route book's superposition sum_k pi(k) R_k (pi the key distribution of the record
            that placed it, `aside` excluded) instead of one named key; a one-hot pi gives B0's S* exactly.
The text's star: S(text) = sum_h w_h S_h with w = softmax over the message's histories of log p(h) (branch before
condensation, mix completed stars after), compared by cosine with the compiled S*(circuit) of each candidate.
"""
import json, math, os, sys
import numpy as np
import torch, torch.nn as nn
HERE = os.path.dirname(os.path.abspath(__file__)); BV = os.path.dirname(HERE)
sys.path.insert(0, os.path.join(BV, 'e1')); sys.path.insert(0, BV)
from model import E1, Data, word_stars, gap_stars, polar, NK
from prep import K, KEYS, ASIDE, TOP, OPEN_LAB, C_KIND, C_X, C_ROW, C_LAB, C_MSG, C_CUR
import importlib.util
_spec = importlib.util.spec_from_file_location('e1train', os.path.join(BV, 'e1', 'train.py'))
e1train = importlib.util.module_from_spec(_spec); _spec.loader.exec_module(e1train)     # e1/train.py: forward(), losses()

KEYREC = [K['PLACE'], K['CHILD'], K['CLAIM'], K['CONJ']]


class Data7(Data):
    """an E7 instance set (prep_inst.py): E1's arrays plus inst = (mid, gold, decoder log-score x 1000, rank)"""
    def __init__(self, prefix, vocab_index=None, gap_index=None):
        super().__init__(prefix, vocab_index, gap_index)
        z = np.load(prefix + '.npz'); self.inst = z['inst']
        self.mids = np.unique(self.inst[:, 0])
        order = np.argsort(self.inst[:, 0], kind='stable')
        self.by_mid = {}
        for i in order: self.by_mid.setdefault(int(self.inst[i, 0]), []).append(int(i))

    def batch(self, ms, dev, evals=False):
        ms = np.sort(np.asarray(ms)); b = super().batch(ms, dev, evals)
        M = self.msgs[ms]
        b['wloc'] = torch.as_tensor(np.repeat(np.arange(len(ms)), M[:, 3])).to(dev)
        b['imid'] = torch.as_tensor(self.inst[ms, 0]).to(dev); b['igold'] = torch.as_tensor(self.inst[ms, 1]).to(dev)
        b['irank'] = torch.as_tensor(self.inst[ms, 3]).to(dev)     # -1: a forced history the beam did not hold
        b['ilen'] = torch.as_tensor(M[:, 1]).to(dev)                 # tokens per instance (words + the end)
        b['itb'] = torch.as_tensor(np.concatenate([[0], np.cumsum(M[:, 1])[:-1]])).to(dev)   # each instance's first token in the batch
        b['inst_ids'] = ms
        return b


def history_logp(out, b, per_record=False):
    """per instance: the sum of the log-probabilities of its decisions (the history's own labels)"""
    rec = b['rec']; kind = rec[:, C_KIND]; lab = rec[:, C_LAB]; dev = rec.device
    lsm = torch.log_softmax(out['logits'], -1)
    km = torch.zeros_like(lab, dtype=torch.bool)
    for kk in KEYREC: km |= kind == kk
    km &= lab >= 0
    lp = torch.zeros(len(rec), device=dev)
    lp = torch.where(km, lsm.gather(1, lab.clamp(0, NK - 1)[:, None])[:, 0], lp)
    g = out['gates']
    cm = kind == K['CLOSE']
    lp = torch.where(cm, nn.functional.logsigmoid(torch.where(lab == 1, g[:, 0], -g[:, 0])), lp)
    om = kind == K['OPEN']
    lp = torch.where(om, torch.log_softmax(out['open'], -1).gather(1, lab.clamp(0, 4)[:, None])[:, 0], lp)
    gm = kind == K['GATHER']
    lp = torch.where(gm, nn.functional.logsigmoid(torch.where(lab == 1, g[:, 6], -g[:, 6])), lp)
    fr = out['form_idx']
    if len(fr):
        lf = torch.log_softmax(out['form'], -1).gather(1, lab[fr].clamp_min(0)[:, None])[:, 0]
        lp = lp.index_put((fr,), lf)
    raw = lp
    lp = lp.clamp_min(-30.0)          # a masked option the history took anyway (a constraint the records do not see)
    tot = torch.zeros(b['nmsg'], device=dev).index_add(0, b['rmsg'], lp)
    return (tot, raw) if per_record else tot


def soft_stars(model, b, out, Wl, hard=False):
    """per instance: its message star (B0's compile; keys as the route book's superpositions, or the history's own
    keys with hard=True). Wl: the lowercased word stars (B0 lowercases words). -> (ninst, D) complex, unit modulus"""
    D = model.D; dev = b['y'].device
    rec = b['rec']; kind = rec[:, C_KIND]; row = rec[:, C_ROW]
    X, p, cw, y = b['wire'], b['p'], b['cw'], b['y']
    NW = len(b['wt']); ischild = cw >= 0; ok = (y >= 0)[:, None]
    Rrow = model.R[y.clamp_min(0)]
    if not hard:
        km = torch.zeros_like(row, dtype=torch.bool)
        for kk in KEYREC: km |= kind == kk
        km &= row >= 0
        ki = torch.nonzero(km)[:, 0]
        lg = out['logits'][ki].clone(); lg[:, ASIDE] = -1e9
        pi = torch.softmax(lg, -1)
        Rrow = Rrow.index_copy(0, row[ki], pi.to(torch.complex64) @ model.R)
    tok = b['tok0'][X] + p
    cstar = torch.zeros(NW, D, dtype=torch.complex64, device=dev)
    Tr = torch.where(ischild[:, None], model.TF[b['wtf'][cw.clamp_min(0)]], model.T[4].expand(len(X), D))
    Zr = model.Z(p - b['wa'][X])
    rdepth = b['wdepth'][X]
    for lvl in range(int(rdepth.max().item()), 0, -1):
        r = torch.nonzero(rdepth == lvl)[:, 0]
        star = torch.where(ischild[r][:, None], cstar[cw[r].clamp_min(0)], Wl[b['wid'][tok[r]]])
        E = Tr[r] * Zr[r] * star * ok[r]
        C = torch.zeros(NW, D, dtype=torch.complex64, device=dev).index_add(0, X[r], Rrow[r] * E)
        wl = torch.nonzero(b['wdepth'] == lvl)[:, 0]
        C = C[wl] + b['wamb'][wl][:, None] * model.AMB
        cstar = cstar.index_copy(0, wl, (C / C.abs().clamp_min(1e-6))[:, model.cperm])
    top = torch.nonzero(b['wdepth'] == 1)[:, 0]
    term = model.R[TOP] * model.TF[b['wtf'][top]] * model.Z(b['wa'][top]) * cstar[top]
    Cm = torch.zeros(b['nmsg'], D, dtype=torch.complex64, device=dev).index_add(0, b['wloc'][top], term)
    return (Cm / Cm.abs().clamp_min(1e-6))[:, model.cperm]


def mix(S_h, lp, imid, use, alpha=1.0):
    """the text star of every message of the batch: sum_h w_h S_h, w = softmax(alpha log p(h)) over the message's
    used instances. -> (mids (M,), S (M, D) complex, weights (ninst,), retained norm (M,))"""
    mids, inv = torch.unique(imid, return_inverse=True)
    sc = torch.where(use, alpha * lp, torch.full_like(lp, -1e9))
    mx = torch.full((len(mids),), -1e9, device=lp.device).index_reduce_(0, inv, sc, 'amax', include_self=True)
    e = torch.where(use, (sc - mx[inv]).exp(), torch.zeros_like(sc))
    z = torch.zeros(len(mids), device=lp.device).index_add(0, inv, e)
    w = e / z[inv].clamp_min(1e-30)
    S = torch.zeros(len(mids), S_h.shape[1], dtype=torch.complex64, device=lp.device).index_add(0, inv, w.to(torch.complex64)[:, None] * S_h)
    norm = S.abs().pow(2).mean(1).sqrt()      # 1 when every history has the same star; lower when they disagree
    return mids, S, w, norm


def cosine(S, T):
    """cos between rows of S (any norm) and rows of T (unit modulus phasors)"""
    return (S * T.conj()).sum(-1).real / (S.abs().pow(2).sum(-1).sqrt() * T.abs().pow(2).sum(-1).sqrt()).clamp_min(1e-9)


def load_model(path, dev, W, G):
    ck = torch.load(os.path.join(path, 'model.pt'), map_location='cpu', weights_only=False)
    a = ck['args']
    m = E1(a['D'], W, G, M=a['M'], beacon_raw=not a.get('beacon_phase', False), holder=a.get('holder', False),
           stack=a.get('stack', False), coord=a.get('coord', False)).to(dev)
    own = m.state_dict()
    sd = {k: v for k, v in ck['state'].items() if k in own and own[k].shape == v.shape and k not in ('W', 'G')}
    m.load_state_dict(sd, strict=False)
    return m, a, ck


class Targets:
    """the compiled S* of every candidate circuit of a set (targets.py): phases (float16), message id, label (1
    accepted, 0 not), kind (0 accepted, 1 judged rejection, 2 one-edit variant, 3 other candidate), weight"""
    def __init__(self, path):
        z = np.load(path)
        self.ph = z['ph']; self.mid = z['mid']; self.lab = z['lab']; self.kind = z['kind']
        order = np.argsort(self.mid, kind='stable'); self.by_mid = {}
        for i in order: self.by_mid.setdefault(int(self.mid[i]), []).append(int(i))
        self.extra = {k: z[k] for k in z.files if k not in ('ph', 'mid', 'lab', 'kind')}

    def stars(self, idx, dev):
        return torch.polar(torch.ones(len(idx), self.ph.shape[1], device=dev), torch.as_tensor(self.ph[idx].astype(np.float32)).to(dev))


def prefix_scores(raw, b):
    """per instance and word position s: the sum of its decisions' log-probabilities up to word s (records whose
    current word is <= s; the decoder prunes its beam after each word). raw: per-record log-probabilities
    (history_logp(..., per_record=True)). -> (ninst, L) with L the longest instance; positions past an instance's end
    repeat its total"""
    rec = b['rec']; dev = rec.device
    pos = (rec[:, C_CUR] - b['itb'][b['rmsg']]).clamp_min(0)
    L = int(b['ilen'].max())
    P = torch.zeros(b['nmsg'] * L, device=dev).index_add(0, b['rmsg'] * L + pos.clamp_max(L - 1), raw.clamp_min(-30.0))
    return P.view(b['nmsg'], L).cumsum(1)
