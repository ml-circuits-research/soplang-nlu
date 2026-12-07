"""brainVSS B3: the vote decides the receiver, under teacher forcing (DESIGN section 3 and milestone B3).

A copy of rVSS's pilot trainer (strategies/rvss/model/train.py; rVSS is not changed) with the route book added:
  --vote   at every decision the incoming word is placed by B1's route book (all five drawings, vote, cleanup) in every
           candidate receiver: the open wire the pilot fills (place), the one below it (close, then place there) and a
           fresh wire of each type with the word as its opener (open); for each candidate, the vote's margin (best -
           second key log-probability), its drawing agreement (product of experts over the drawings' own key
           distributions, log) and its best key log-probability are the receiver evidence. The decision's score is the
           pilot's own score (the gates) plus a learned linear map of that evidence (eta, per move label), plus gamma x
           the vote's log-probability of the key for each place move. Losses: the pilot's move and group cross-entropy
           (the gate cross-entropy), plus the route book's key cross-entropy and per-wire 1 - cos on the gold grouping.
  without --vote: the pilot alone (the a19b-like control: rVSS's VSA pilot with --k2 64 --hmm, trained from scratch).
Data: rVSS prep.py's sets in $SOP_NLU_LOCAL_DATA/brainvss/b3/ (d19nf: d19s without the fresh-f texts; split fresh-f), and
prep_vote.py's vote sets (vote-<split>). --eval-from <model dir>: teacher-forced decisions of an existing rVSS model.
Every run ends with the decisions by kind and by distance on the fresh-f split (by-decision.json, as rVSS measures).
"""
import os as _os, sys as _sys
_sys.path.insert(0, _os.path.join(_os.path.dirname(_os.path.abspath(__file__)), '../../../lib'))
from local_paths import LOCAL_DATA  # noqa: E402  (lib/local_paths.py: the local data and runs folders)
import argparse, json, math, os, sys, time
import numpy as np
import torch
sys.path.insert(0, '/home/salboaie/work/sopworlds/soplang-nlu/strategies/rvss/model')
from core import Stars, seeded
from net import VSA, LogReg
import importlib.util
_spec = importlib.util.spec_from_file_location('b1train', os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'b1', 'train.py'))
B1 = importlib.util.module_from_spec(_spec); _spec.loader.exec_module(B1)

L = LOCAL_DATA + '/brainvss/b3/'
TYPES = ['M', 'nominal', 'relation', 'clause', 'coordination']
WEIGHT = {0: 1.0, 1: 1.0, 2: 3.0, 3: 3.0, 4: 1.0, 5: 1.0}      # spacy, agreement, judge, written (DESIGN 9.3), general (spaCy on syntax/train/general), plausible


def load(name, split, maxw):
    R = dict(np.load(L + name + '.' + split + '.npz'))
    words = json.load(open(L + name + '.' + split + '.words.json'))
    R['words'] = words
    if maxw:
        keep = np.array([len(w) <= maxw for w in words])
        R = subset(R, keep)
    return R


def subset(R, keep):
    """keep a subset of messages, re-indexing everything"""
    idx = np.nonzero(keep)[0]
    M = R['msg'][idx]
    out = {'words': [R['words'][i] for i in idx], 'origin': R['origin'][idx]}
    return merge([R], [idx])[0] if False else _reindex(R, idx)


def _ranges(starts, lens):
    lens = np.asarray(lens, np.int64); starts = np.asarray(starts, np.int64)
    if lens.sum() == 0: return np.zeros(0, np.int64)
    ex = np.concatenate([[0], np.cumsum(lens)[:-1]])
    return np.repeat(starts - ex, lens) + np.arange(lens.sum())


def _reindex(R, idx):
    M = R['msg'][idx]
    eidx = _ranges(M[:, 2], M[:, 3]); gidx = _ranges(M[:, 4], M[:, 5])
    out = {'words': [R['words'][i] for i in idx], 'origin': R['origin'][idx]}
    ex_keys = ['ex_label', 'ex_type', 'ex_bw', 'ex_bt']
    for k in ex_keys: out[k] = R[k][eidx]
    tidx = _ranges(R['ex_tstart'][eidx], R['ex_nt'][eidx])
    for k in ('term_part', 'term_atom', 'term_off', 'term_tok'): out[k] = R[k][tidx]
    out['ex_nt'] = R['ex_nt'][eidx]; out['ex_tstart'] = np.concatenate([[0], np.cumsum(out['ex_nt'])[:-1]]).astype(np.int64)
    G = R['grp'][gidx]
    cidx = _ranges(G[:, 4], G[:, 5]); C = R['cand'][cidx]
    ctidx = _ranges(C[:, 1], C[:, 2])
    for k in ('cterm_part', 'cterm_atom', 'cterm_off', 'cterm_tok'): out[k] = R[k][ctidx]
    C2 = C.copy(); C2[:, 1] = np.concatenate([[0], np.cumsum(C[:, 2])[:-1]]); out['cand'] = C2
    G2 = G.copy(); G2[:, 4] = np.concatenate([[0], np.cumsum(G[:, 5])[:-1]])
    nt = np.array([len(w) for w in out['words']])
    M2 = np.zeros((len(idx), 6), np.int64)
    M2[:, 0] = np.concatenate([[0], np.cumsum(nt)[:-1]]); M2[:, 1] = nt
    M2[:, 3] = M[:, 3]; M2[:, 2] = np.concatenate([[0], np.cumsum(M[:, 3])[:-1]])
    M2[:, 5] = M[:, 5]; M2[:, 4] = np.concatenate([[0], np.cumsum(M[:, 5])[:-1]])
    G2[:, 0] = np.repeat(np.arange(len(idx)), M[:, 5])
    out['msg'] = M2; out['grp'] = G2
    return out


def concat(Rs):
    if len(Rs) == 1: return _reindex(Rs[0], np.arange(len(Rs[0]['words'])))
    parts = [_reindex(R, np.arange(len(R['words']))) for R in Rs]
    out = {'words': sum((p['words'] for p in parts), []), 'origin': np.concatenate([p['origin'] for p in parts])}
    for k in ('ex_label', 'ex_type', 'ex_bw', 'ex_bt', 'ex_nt', 'term_part', 'term_atom', 'term_off', 'term_tok',
              'cterm_part', 'cterm_atom', 'cterm_off', 'cterm_tok'):
        out[k] = np.concatenate([p[k] for p in parts])
    out['ex_tstart'] = np.concatenate([[0], np.cumsum(out['ex_nt'])[:-1]])
    C = np.concatenate([p['cand'] for p in parts]); C[:, 1] = np.concatenate([[0], np.cumsum(C[:, 2])[:-1]]); out['cand'] = C
    G = np.concatenate([p['grp'] for p in parts]); G[:, 4] = np.concatenate([[0], np.cumsum(G[:, 5])[:-1]])
    M = np.concatenate([p['msg'] for p in parts])
    M[:, 0] = np.concatenate([[0], np.cumsum(M[:, 1])[:-1]]); M[:, 2] = np.concatenate([[0], np.cumsum(M[:, 3])[:-1]])
    M[:, 4] = np.concatenate([[0], np.cumsum(M[:, 5])[:-1]])
    G[:, 0] = np.repeat(np.arange(len(M)), M[:, 5])
    out['msg'] = M; out['grp'] = G
    return out


def tranges(starts, lens):
    lens = lens.long(); starts = starts.long()
    tot = int(lens.sum().item())
    if tot == 0: return torch.zeros(0, dtype=torch.long, device=lens.device)
    ex = torch.cumsum(lens, 0) - lens
    return torch.repeat_interleave(starts - ex, lens) + torch.arange(tot, device=lens.device)


NST = 25            # hmm-rules' stations
BYDEC = None
STATIONS = None     # key (words joined by U+0001) -> per word [[station, p], ...]


def load_stations(path):
    global STATIONS
    STATIONS = {}
    for f in path.split(','):       # a comma list of station files
        for line in open(f):
            o = json.loads(line); STATIONS[o['key']] = o['post']


def post_rows(words):
    """(len(words), NST) station posteriors of one message (zeros when unknown)"""
    P = np.zeros((len(words), NST), np.float32)
    for i, lst in enumerate(STATIONS.get('\u0001'.join(words), []) if STATIONS is not None else []):
        for j, p in lst: P[i, j] = p
    return P


class Data:
    def __init__(self, R, wid, aid, dev):
        self.n = len(R['words'])
        t = lambda a, dt=torch.int64: torch.as_tensor(np.asarray(a), dtype=dt, device=dev)
        self.tok = t([wid[w] for ws in R['words'] for w in ws])
        self.post = torch.as_tensor(np.concatenate([post_rows(ws) for ws in R['words']]), device=dev) if STATIONS is not None else None
        self.msg = t(R['msg']); self.origin = t(R['origin'])
        for k in ('ex_label', 'ex_type', 'ex_bw', 'ex_bt', 'ex_tstart', 'ex_nt'): setattr(self, k, t(R[k]))
        self.term_part = t(R['term_part']); self.term_off = t(R['term_off'], torch.int16); self.term_tok = t(R['term_tok'])
        self.term_atom = t(aid(R['term_atom']))
        self.grp = t(R['grp']); self.cand = t(R['cand'])
        self.cterm_part = t(R['cterm_part']); self.cterm_off = t(R['cterm_off'], torch.int16); self.cterm_tok = t(R['cterm_tok'])
        self.cterm_atom = t(aid(R['cterm_atom']))
        self.nwords = t([len(w) for w in R['words']])
        mw = R.get('mw'); self.mw = torch.as_tensor(mw if mw is not None else np.ones(self.n, np.float32), dtype=torch.float32, device=dev)

    def batch(self, mi):
        M = self.msg[mi]
        B = len(mi)
        tidx = tranges(M[:, 0], M[:, 1]); nt = M[:, 1]
        base = torch.cumsum(nt, 0) - nt
        tmsg = torch.repeat_interleave(torch.arange(B, device=mi.device), nt)
        left = torch.arange(len(tidx), device=mi.device) - base[tmsg]
        right = nt[tmsg] - 1 - left
        NTOK = len(tidx)
        eidx = tranges(M[:, 2], M[:, 3]); emsg = torch.repeat_interleave(torch.arange(B, device=mi.device), M[:, 3])
        trm = tranges(self.ex_tstart[eidx], self.ex_nt[eidx])
        tex = torch.repeat_interleave(torch.arange(len(eidx), device=mi.device), self.ex_nt[eidx])
        tt = self.term_tok[trm]
        ttok = torch.where(tt >= 0, base[emsg[tex]] + tt, torch.full_like(tt, NTOK))
        def bind(x, msgs):
            return torch.where(x >= 0, base[msgs] + x, torch.full_like(x, NTOK))
        b = dict(wid=self.tok[tidx], post=self.post[tidx] if self.post is not None else None, left=left, right=right, NTOK=NTOK,
                 ex=tex, part=self.term_part[trm], atom=self.term_atom[trm], off=self.term_off[trm], tok=ttok,
                 bw=bind(self.ex_bw[eidx], emsg), bt=bind(self.ex_bt[eidx], emsg),
                 label=self.ex_label[eidx], type=self.ex_type[eidx], w=self.origin[mi][emsg], mw=self.mw[mi][emsg], NE=len(eidx), emsg=emsg)
        gidx = tranges(M[:, 4], M[:, 5]); gmsg = torch.repeat_interleave(torch.arange(B, device=mi.device), M[:, 5])
        G = self.grp[gidx]
        cidx = tranges(G[:, 4], G[:, 5]); cg = torch.repeat_interleave(torch.arange(len(gidx), device=mi.device), G[:, 5])
        C = self.cand[cidx]
        ctr = tranges(C[:, 1], C[:, 2]); cc = torch.repeat_interleave(torch.arange(len(cidx), device=mi.device), C[:, 2])
        ct = self.cterm_tok[ctr]
        b.update(cidx=cc, cpart=self.cterm_part[ctr], catom=self.cterm_atom[ctr], coff=self.cterm_off[ctr],
                 ctok=torch.where(ct >= 0, base[gmsg[cg[cc]]] + ct, torch.full_like(ct, NTOK)),
                 cgrp=cg, cgold=C[:, 0], ckind=G[cg, 1], cbw=bind(G[cg, 2], gmsg[cg]), cbt=bind(G[cg, 3], gmsg[cg]),
                 gkind=G[:, 1], NG=len(gidx), NC=len(cidx), gw=self.origin[mi][gmsg], gmw=self.mw[mi][gmsg])
        return b


def group_loss(logits, b):
    """softmax within each claim / reopen / point group; a yes/no per candidate of a gather group"""
    dev = logits.device
    if b['NC'] == 0: return logits.sum() * 0, (0, 0), (0, 0)
    g = b['cgrp']; kind = b['ckind']; gold = b['cgold'].float()
    gat = kind == 3
    ng = b['NG']
    cnt = torch.bincount(g, minlength=ng); start = torch.cumsum(cnt, 0) - cnt
    pos = torch.arange(len(g), device=dev) - start[g]
    mx = int(cnt.max().item())
    pad = torch.full((ng, mx), -1e9, device=dev)
    pad[g[~gat], pos[~gat]] = logits[~gat]
    gpad = torch.zeros((ng, mx), device=dev); gpad[g, pos] = gold
    sel = b['gkind'] != 3
    w = torch.tensor([WEIGHT[i] for i in range(6)], device=dev)
    loss = 0; ptr = (0, 0); gth = (0, 0)
    if sel.any():
        tgt = gpad[sel].argmax(1)
        lw = w[b['gw'][sel]] * b['gmw'][sel]
        loss = loss + (torch.nn.functional.cross_entropy(pad[sel], tgt, reduction='none') * lw).sum()
        ptr = (int((pad[sel].argmax(1) == tgt).sum().item()), int(sel.sum().item()))
    if gat.any():
        lw = w[b['gw'][g[gat]]] * b['gmw'][g[gat]]
        loss = loss + (torch.nn.functional.binary_cross_entropy_with_logits(logits[gat], gold[gat], reduction='none') * lw).sum()
        # a gather group is right when every candidate is right
        wrong = torch.zeros(ng, device=dev).index_add_(0, g[gat], ((logits[gat] > 0).float() != gold[gat]).float())
        gs = b['gkind'] == 3
        gth = (int((wrong[gs] == 0).sum().item()), int(gs.sum().item()))
    return loss, ptr, gth


class VData(B1.Data):
    """B1's star rows of the gold tree, plus the acts' receiver candidates (prep_vote.py)"""
    def __init__(self, prefix, vocab_index):
        super().__init__(prefix, vocab_index)
        z = np.load(prefix + '.npz'); self.acts = z['acts']; self.wfirst = z['wfirst']

    def batch(self, ms, dev):
        ms = np.sort(ms); b = super().batch(ms, dev); M = self.msgs[ms]
        cz = lambda x: np.concatenate([[0], np.cumsum(x)[:-1]])
        nt, nw, nr, a0, na = M[:, 1], M[:, 3], M[:, 5], M[:, 8], M[:, 9]
        tb, wb, rbase = cz(nt), cz(nw), cz(nr)
        aidx = np.concatenate([np.arange(x, x + n) for x, n in zip(a0, na)]); aloc = np.repeat(np.arange(len(ms)), na)
        A = self.acts[aidx]
        widx = np.concatenate([np.arange(x, x + n) for x, n in zip(M[:, 2], nw)])
        g = lambda c: torch.as_tensor(np.ascontiguousarray(c)).to(dev)
        b.update(a_p=g(A[:, 0]), a_tok0=g(tb[aloc]), a_valid=g(A[:, 0] < nt[aloc]), a_top=g(np.where(A[:, 1] >= 0, A[:, 1] + wb[aloc], -1)), a_kt=g(A[:, 2]),
                 a_par=g(np.where(A[:, 3] >= 0, A[:, 3] + wb[aloc], -1)), a_kp=g(A[:, 4]), a_ot=g(A[:, 5]), a_at=g(A[:, 6]), a_op=g(A[:, 7]), a_ap=g(A[:, 8]), wfirst=g(self.wfirst[widx] + np.repeat(rbase, nw)))
        return b


DR4 = [0, 1, 2, 4]      # the drawings that act on a word (the backward drawing acts only on claimed wires)


def vote_rows(rb, b, I, t, a, o, p, stok, prev, first, k):
    """the route book's vote for the word at token stok placed in a candidate receiver (type t, origin a, opener o, its
    members so far: the k rows from `first`, the last one `prev`) -> key log-probabilities (masked to t's domain) and the
    drawings' agreement (log of the product of experts, geometric mean over DR4)"""
    D = rb.D; kap, pi = I['kap'], I['pi']
    ks = rb.T[4] * kap[stok]; qs = ks[:, rb.qperm]; tX = rb.T[t]; ko = kap[b['a_tok0r'] + o]
    hp = k > 0; pr = prev.clamp_min(0); fr = first.clamp_min(0); one = torch.ones_like(ks)
    d_open = rb.A(tX * ko * qs * rb.Zs(p - a))
    kprev = torch.where(hp[:, None], I['ks'][pr], one); Rprev = torch.where(hp[:, None], I['Rin'][pr], one)
    dprev = torch.where(hp, p - b['p'][pr], torch.zeros_like(p))
    d_pair = rb.B(tX * kprev * qs * rb.Zs(dprev)) * Rprev
    prefix = torch.where(hp[:, None], I['cs'][pr] - I['cs'][fr] + I['step'][fr], torch.zeros_like(I['cs'][:1]).expand(len(p), -1))
    d_path = B1.polar(rb.thT[t] + prefix + pi[stok] @ rb.thP)
    filled = torch.where(hp[:, None], I['co'][pr] - I['co'][fr] + I['oh'][fr], torch.zeros(len(p), len(B1.KEYS), device=p.device)) > 0.5
    empty = rb.dom[t] & ~filled
    att = torch.softmax(rb.beta_b * (tX * rb.Zs(p - a) @ B1.polar(rb.QB).conj().T).real / math.sqrt(D), -1)
    bv = (empty.float() * (rb.b[t] + att @ rb.VB)).to(torch.complex64) @ rb.R
    d_beac = bv if rb.beacon_raw else bv / bv.abs().clamp_min(1e-6)
    Dr = torch.stack([d_open, d_pair, d_path, torch.zeros_like(d_open), d_beac], 1)
    gin = torch.cat([pi[stok], torch.zeros(len(p), rb.KC.shape[0], device=p.device), torch.nn.functional.one_hot(t, 4).float(),
                     torch.nn.functional.one_hot(torch.full_like(t, 4), 5).float()], 1)
    gw = torch.softmax(rb.g(gin), -1)
    addr = (gw.to(torch.complex64)[:, :, None] * Dr).sum(1); addr = addr / addr.abs().clamp_min(1e-6)
    dom = rb.dom[t]
    lp = torch.log_softmax((rb.beta * (addr @ rb.R.conj().T).real / D * math.sqrt(D)).masked_fill(~dom, -1e9), -1)
    la = torch.log_softmax((rb.beta * (Dr[:, DR4] @ rb.R.conj().T).real / D * math.sqrt(D)).masked_fill(~dom[:, None, :], -1e9), -1)
    logA = torch.logsumexp(la.clamp_min(-50).mean(1).masked_fill(~dom, -1e9), -1)
    return lp, logA


class VoteHead(torch.nn.Module):
    """receiver evidence of the six candidates -> additive scores per move label (eta), and gamma for the place keys"""
    NF = 24

    def __init__(self, labels):
        super().__init__()
        self.Wv = torch.nn.Parameter(torch.zeros(self.NF, len(labels))); self.gam = torch.nn.Parameter(torch.tensor(0.0))
        pk = [B1.KEYS.index(l.split(':')[1]) if l.startswith('place:') and l.split(':')[1] in B1.KEYS else -1 for l in labels]
        self.register_buffer('placek', torch.tensor(pk))

    def forward(self, rb, b, I):
        NE = len(b['a_p']); dev = b['a_p'].device; valid = b['a_valid']
        p = torch.where(valid, b['a_p'], torch.zeros_like(b['a_p'])); b['a_tok0r'] = b['a_tok0']; stok = b['a_tok0'] + p
        C = []
        # the candidate's opener and origin as they stand at this decision (prep_vote.py), never the final tree's
        for X, k, ow, aw in ((b['a_top'], b['a_kt'], b['a_ot'], b['a_at']), (b['a_par'], b['a_kp'], b['a_op'], b['a_ap'])):
            pres = (X >= 0) & valid; Xc = X.clamp_min(0)
            kk = torch.where(pres, k, torch.zeros_like(k)); first = b['wfirst'][Xc]
            C.append((b['wt'][Xc], torch.minimum(aw.clamp_min(0), p), torch.minimum(ow.clamp_min(0), p), torch.where(kk > 0, first + kk - 1, -1), first, kk, pres))
        z = torch.zeros_like(p)
        for t0 in range(4): C.append((torch.full_like(p, t0), p, p, z - 1, z, z, valid))
        cat = lambda j: torch.cat([c[j] for c in C])
        b['a_tok0r'] = b['a_tok0'].repeat(6)
        lp, logA = vote_rows(rb, b, I, cat(0), cat(1), cat(2), p.repeat(6), stok.repeat(6), cat(3), cat(4), cat(5))
        lp = lp.view(6, NE, -1); logA = logA.view(6, NE); pres = torch.stack([c[6] for c in C]).float()
        top2 = lp.topk(2, -1).values
        F = torch.stack([(top2[..., 0] - top2[..., 1]).clamp(0, 20), logA.clamp(-20, 0), top2[..., 0].clamp(-20, 0), pres], -1) * pres[..., None]
        F = F.permute(1, 0, 2).reshape(NE, -1)
        out = F @ self.Wv
        lpt = lp[0].clamp_min(-20) * pres[0][:, None]
        out = out + self.gam * torch.where(self.placek >= 0, lpt[:, self.placek.clamp_min(0)], torch.zeros(NE, len(self.placek), device=dev))
        return out


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--model', default='vsa'); ap.add_argument('--data', default='d15g'); ap.add_argument('--out', required=True)
    ap.add_argument('--epochs', type=float, default=2); ap.add_argument('--D', type=int, default=1024); ap.add_argument('--C', type=int, default=64)
    ap.add_argument('--P', type=int, default=4)
    ap.add_argument('--batch', type=int, default=96); ap.add_argument('--max-words', type=int, default=0); ap.add_argument('--minutes', type=float, default=1e9)
    ap.add_argument('--lr', type=float, default=0.02); ap.add_argument('--lr-scalar', type=float, default=0.005); ap.add_argument('--seed', type=int, default=1)
    ap.add_argument('--dev-limit', type=int, default=4000); ap.add_argument('--triples', action='store_true'); ap.add_argument('--sit', type=int, default=0); ap.add_argument('--lex', action='store_true'); ap.add_argument('--dev', default=''); ap.add_argument('--k2', type=int, default=0); ap.add_argument('--eval-train', type=int, default=0); ap.add_argument('--by-decision', action='store_true'); ap.add_argument('--hmm', default='', help='station posteriors (data/stations.mjs output)')
    ap.add_argument('--init', default=''); ap.add_argument('--data-weight', default=''); ap.add_argument('--dev-split', default='dev-B'); ap.add_argument('--rb', type=int, default=0, help='route book memory slots (DESIGN 7)'); ap.add_argument('--path', type=int, default=0, help='path drawing memory slots (DESIGN 7.2)')
    ap.add_argument('--focus', default='', help='weights of the weak kinds of message, e.g. len25=2,coord=1.5,reopen=2,rel3=1.5 (multiplied, at most 4)')
    ap.add_argument('--vote', action='store_true'); ap.add_argument('--cos', type=float, default=1.0); ap.add_argument('--rb-weight', type=float, default=1.0); ap.add_argument('--rb-lr', type=float, default=0.01); ap.add_argument('--eval-from', default='')
    ap.add_argument('--eval-only', action='store_true'); ap.add_argument('--replace', action='store_true'); ap.add_argument('--confusion', action='store_true')
    a = ap.parse_args()
    torch.manual_seed(a.seed); np.random.seed(a.seed)
    os.makedirs(a.out, exist_ok=True)
    dev = torch.device(os.environ.get('RVSS_TRAIN_DEVICE', 'cuda'))   # cpu for a small --eval-only check
    meta = json.load(open(L + a.data.split(',')[0] + '.meta.json')); a.view = meta.get('view', 1)
    dvname = a.dev or a.data.split(',')[0]
    # the move-label list: the checkpoint's (eval-only, or init), then every set's own list (meta.json), in order
    def set_labels(name):
        m = json.load(open(L + name + '.meta.json'))
        if 'labels' not in m: raise SystemExit(name + '.meta.json has no labels (prepare it again with prep.py / rollin.py)')
        return m['labels']
    ck_src = (a.eval_from or a.out) if a.eval_only else a.init
    labels = list(torch.load(ck_src + '/model.pt', map_location='cpu', weights_only=False)['labels']) if ck_src else []
    for name in a.data.split(',') + [dvname]:
        for lab in set_labels(name):
            if lab not in labels:
                labels.append(lab)      # a label the model does not know: its rows start empty (eval-only: never chosen)
    def remap(R, name):
        lut = np.array([labels.index(lab) for lab in set_labels(name)], np.int64)
        R['ex_label'] = lut[R['ex_label']]; return R
    allowed = {}
    for name in a.data.split(','):
        for k, c in json.load(open(L + name + '.meta.json'))['allowed'].items():
            t, lab = k.split('|', 1); allowed.setdefault(t, set()).add(lab)
    mask = torch.zeros(len(TYPES), len(labels), dtype=torch.bool, device=dev)
    for t, labs in allowed.items():
        for lab in labs: mask[TYPES.index(t), labels.index(lab)] = True
    t0 = time.time()
    if a.hmm: load_stations(a.hmm); print('stations', len(STATIONS), flush=True)
    parts = [remap(load(n, 'train', a.max_words), n) for n in a.data.split(',')]
    if a.replace and len(parts) == 2:
        # mixed.jsonl.gz: a message with a label is learned from its label only (spaCy's line is dropped)
        lab = {tuple(w) for w in parts[1]['words']}
        keep = np.array([tuple(w) not in lab for w in parts[0]['words']])
        print('replace: spaCy lines kept', int(keep.sum()), 'of', len(keep), flush=True)
        parts[0] = _reindex(parts[0], np.nonzero(keep)[0])
    if a.data_weight:
        reps = [int(x) for x in a.data_weight.split(',')]
        parts = [p for p, r in zip(parts, reps) for _ in range(r)]
    tr = concat(parts)
    if a.focus:
        # the weak kinds of message (by length and by construct, read from the gold moves; no word is named) weigh more
        fw = {k: float(v) for k, v in (x.split('=') for x in a.focus.split(','))}
        li = {lab: i for i, lab in enumerate(labels)}
        is_coord = np.array([lab.startswith('coord:') for lab in labels]); is_reopen = np.array([lab == 'reopen' for lab in labels])
        is_rel = np.array([lab.startswith('open:relation') for lab in labels])
        M_ = tr['msg']; lab_ = tr['ex_label']
        mid = np.repeat(np.arange(len(M_)), M_[:, 3])
        ncoord = np.bincount(mid, weights=is_coord[lab_], minlength=len(M_)); nre = np.bincount(mid, weights=is_reopen[lab_], minlength=len(M_))
        nrel = np.bincount(mid, weights=is_rel[lab_], minlength=len(M_)); nw = np.array([len(w) for w in tr['words']])
        mw = np.ones(len(M_), np.float32)
        mw *= np.where(nw >= 25, fw.get('len25', 1), 1); mw *= np.where(ncoord > 0, fw.get('coord', 1), 1)
        mw *= np.where(nre > 0, fw.get('reopen', 1), 1); mw *= np.where(nrel >= 3, fw.get('rel3', 1), 1)
        tr['mw'] = np.minimum(mw, 4).astype(np.float32)
        print('focus', fw, 'mean weight', float(tr['mw'].mean()), 'messages weighted', int((tr['mw'] > 1).sum()), flush=True)
    dv = remap(load(dvname, a.dev_split, a.max_words), dvname)
    dv = _reindex(dv, np.arange(min(len(dv['words']), 10 ** 9)))
    print('loaded', len(tr['words']), 'train messages', len(tr['ex_label']), 'acts;', len(dv['words']), 'dev-B', f'{time.time()-t0:.0f}s', flush=True)
    # vocabularies of fixed stars
    vocab = {}
    for ws in tr['words'] + dv['words']:
        for w in ws: vocab.setdefault(w, len(vocab))
    atoms = np.unique(np.concatenate([tr['term_atom'], tr['cterm_atom'], dv['term_atom'], dv['cterm_atom']]))
    src = (a.eval_from or a.out) if a.eval_only else a.init
    if src:
        # the atom rows of the model read (the control hashes an atom's row): its own atoms first, in its order
        old = torch.load(src + '/model.pt', map_location='cpu', weights_only=False).get('atoms')
        if old is not None:
            known = set(old); atoms = np.array(list(old) + [int(x) for x in atoms if int(x) not in known], np.int64)
    amap = {int(x): i for i, x in enumerate(atoms)}
    lut = np.zeros(int(np.max(atoms)) + 1, np.int64); lut[atoms] = np.arange(len(atoms))
    aid = lambda arr: lut[np.asarray(arr)]
    S = Stars(a.D)
    t1 = time.time()
    if a.model == 'vsa':
        W = np.stack([S.f(w) for w in vocab]); A = np.stack([seeded('rvss-atom-id:%d' % int(x), a.D) for x in atoms])
        print('stars', W.shape, A.shape, f'{time.time()-t1:.0f}s', flush=True)
        model = VSA(len(labels), a.D, a.C, a.P, torch.as_tensor(A), torch.as_tensor(W), torch.as_tensor(S.phi_s), torch.as_tensor(S.perm), sit=a.sit, lex=a.lex, k2=a.k2, hmm=NST if a.hmm else 0, view=a.view, rb=a.rb, path=a.path).to(dev)
        opt = torch.optim.Adam([{'params': model.phase_params(), 'lr': a.lr}, {'params': model.scalar_params(), 'lr': a.lr_scalar}])
    else:
        import zlib
        low = np.array([zlib.crc32(w.lower().encode()) & 0x7fffffff for w in vocab]); sf = np.array([zlib.crc32(('suf:' + w.lower()[-3:]).encode()) & 0x7fffffff for w in vocab])
        model = LogReg(len(labels), 21, torch.as_tensor(low), torch.as_tensor(sf), a.triples).to(dev)
        opt = torch.optim.Adam(model.parameters(), lr=a.lr)
    def copy_from(src, unknown_bias=None):
        """a checkpoint's parameters into the model: as they are where the shapes agree, else row by row by the label's
        name (Pr, bias: labels first; Grb: labels last); unknown_bias for labels the checkpoint does not know"""
        ck = torch.load(src + '/model.pt', map_location=dev, weights_only=False)
        own = model.state_dict(); old_labels = ck['labels']; ix = [labels.index(lab) for lab in old_labels]
        for k, v in ck['state'].items():
            if k not in own: continue
            if own[k].shape == v.shape: own[k].copy_(v)
            elif k in ('Pr', 'bias') and own[k].shape[1:] == v.shape[1:]:
                for i, j in enumerate(ix): own[k][j] = v[i]
            elif k in ('Grb', 'Gp') and own[k].shape[:-1] == v.shape[:-1]:
                for i, j in enumerate(ix): own[k][..., j] = v[..., i]
            else: print('init: not copied', k, tuple(v.shape), tuple(own[k].shape), flush=True)
        if unknown_bias is not None:
            for j, lab in enumerate(labels):
                if lab not in old_labels: own['bias'][j] = unknown_bias
    if a.init:
        copy_from(a.init); print('init from', a.init, flush=True)
    T = Data(tr, vocab, aid, dev); Dv = Data(dv, vocab, aid, dev)
    TV = TVv = rb = head = None
    if a.vote:
        vv = {}
        for nm in ('vote-train', 'vote-' + a.dev_split):
            for w in json.load(open(L + nm + '.vocab.json')): vv.setdefault(w, len(vv))
        TV = VData(L + 'vote-train', vv); TVv = VData(L + 'vote-' + a.dev_split, vv)
        assert TV.n == T.n and TVv.n == Dv.n, (TV.n, T.n, TVv.n, Dv.n)
        rb = B1.RouteBook(a.D, torch.as_tensor(B1.word_stars(list(vv), a.D)).to(dev), beacon_raw=True).to(dev)
        head = VoteHead(labels).to(dev)
        opt.add_param_group({'params': list(rb.parameters()) + list(head.parameters()), 'lr': a.rb_lr})
        print('vote: route book and head', sum(x.numel() for x in rb.parameters() if x.requires_grad) + sum(x.numel() for x in head.parameters()), 'parameters', flush=True)
    RBL = {}
    print('on gpu', f'{time.time()-t0:.0f}s', flush=True)
    w_or = torch.tensor([WEIGHT[i] for i in range(6)], device=dev)

    # route book: the receiver below the top, read from the parent part's terms ('opener:<type>' with its token; 'type:M')
    if a.rb:
        import zlib as _z
        RBT = ['M', 'nominal', 'relation', 'clause', 'coordination', 'none']
        opt_ = torch.full((len(atoms),), -1, dtype=torch.long, device=dev)
        for ti, tn in enumerate(RBT[:5]):
            for nm in (('type:M',) if tn == 'M' else ('opener:' + tn,)):
                r_ = amap.get(_z.crc32(nm.encode()) & ((1 << 20) - 1))
                if r_ is not None: opt_[r_] = ti

    def receivers(b):
        NE, NT = b['NE'], b['NTOK']
        t2 = torch.full((NE,), 5, dtype=torch.long, device=dev); o2 = torch.full((NE,), NT, dtype=torch.long, device=dev)
        ty = opt_[b['atom']]; m_ = (b['part'] == 2) & (ty >= 0)
        t2[b['ex'][m_]] = ty[m_]; o2[b['ex'][m_]] = torch.where(ty[m_] == 0, torch.full_like(b['tok'][m_], NT), b['tok'][m_])
        return b['bt'], b['type'], o2, t2

    def forward(b, bv=None):
        if a.model == 'vsa':
            kap, pi = model.kinds(b['wid'], b['left'], b['right'], b['post'])
            lg = model.act_logits(kap, b['ex'], b['part'], b['atom'], b['off'], b['tok'], b['bw'], b['bt'])
            if a.rb:
                rc = receivers(b); lg = lg + model.rb_logits(kap, b['bw'], *rc)
                if a.path: lg = lg + model.path_logits(pi, b['bw'], *rc)
            cl = model.cand_logits(kap, b['cidx'], b['cpart'], b['catom'], b['coff'], b['ctok'], b['ckind'], b['cbw'], b['cbt']) if b['NC'] else None
        else:
            wid = torch.cat([b['wid'], torch.full((1,), -1, device=dev, dtype=b['wid'].dtype)])
            lg = model.act_logits(b['ex'], b['part'], b['atom'], b['off'], wid[b['tok']], wid[b['bw']][b['ex']], b['NE'])
            cl = model.cand_logits(b['cidx'], b['cpart'], b['catom'], b['coff'], wid[b['ctok']], wid[b['cbt']][b['cidx']], b['ckind'], b['NC']) if b['NC'] else None
        if a.vote and bv is not None:
            lgk, cos, ww, I = rb(bv, bv['y'], want_cos=True, want_internals=True)
            y_ = bv['y']; m_ = y_ >= 0; w_ = bv['weight'] * m_
            RBL['ce'] = (torch.nn.functional.cross_entropy(lgk, y_.clamp_min(0), reduction='none') * w_).sum() / w_.sum()
            RBL['cos'] = ((1 - cos) * ww).sum() / ww.sum()
            vl = head(rb, bv, I)
            if len(vl) != len(lg): raise RuntimeError('acts differ: %d vs %d' % (len(vl), len(lg)))
            lg = lg + vl
        lg = lg.masked_fill(~mask[b['type']], -1e9)
        return lg, cl

    def evaluate(D, limit, V=None):
        model.eval(); ok = tot = 0; pr = [0, 0]; ga = [0, 0]; msg_ok = msg_tot = 0
        with torch.no_grad():
            idx = torch.arange(min(D.n, limit), device=dev)
            for s in range(0, len(idx), 256):
                b = D.batch(idx[s:s + 256])
                lg, cl = forward(b, V.batch(idx[s:s + 256].cpu().numpy(), dev) if V is not None else None)
                right = lg.argmax(1) == b['label']
                ok += int(right.sum()); tot += len(right)
                if BYDEC is not None:
                    # per decision family (gold label's first part) and distance from the word to the opener of the wire it acts on
                    dist = torch.where((b['bw'] < b['NTOK']) & (b['bt'] < b['NTOK']), b['bw'] - b['bt'], torch.full_like(b['bw'], -1))
                    for g_, r_, d_ in zip(b['label'].tolist(), right.tolist(), dist.tolist()):
                        fam = labels[g_].split(':')[0]
                        db = 'after the last word, or no wire open' if d_ < 0 else '0' if d_ == 0 else '1' if d_ == 1 else '2-3' if d_ <= 3 else '4-7' if d_ <= 7 else '8+'
                        for k_ in ((fam, 'all'), (fam, db), ('all', 'all')):
                            c_ = BYDEC.setdefault(k_, [0, 0]); c_[0] += int(r_); c_[1] += 1
                if CONF is not None:
                    for g_, p_ in zip(b['label'][~right].tolist(), lg.argmax(1)[~right].tolist()): CONF[(labels[g_], labels[p_])] = CONF.get((labels[g_], labels[p_]), 0) + 1
                wrong = torch.zeros(len(idx[s:s + 256]), device=dev).index_add_(0, b['emsg'], (~right).float())
                if cl is not None:
                    _, p_, g_ = group_loss(cl, b); pr[0] += p_[0]; pr[1] += p_[1]; ga[0] += g_[0]; ga[1] += g_[1]
                    if BYDEC is not None:
                        # which item a claim / reopen / point takes, by kind (softmax within the group)
                        for kk, kn in enumerate(['claim (which item)', 'reopen (which wire)', 'point (which wire)']):
                            sel = (b['ckind'] == kk)
                            if not sel.any(): continue
                            gs = torch.unique(b['cgrp'][sel])
                            for gi in gs.tolist():
                                m_ = b['cgrp'] == gi
                                c_ = BYDEC.setdefault((kn, 'all'), [0, 0]); c_[0] += int(b['cgold'][m_][cl[m_].argmax()] == 1); c_[1] += 1
                msg_ok += int((wrong == 0).sum()); msg_tot += len(wrong)
        model.train()
        return {'act': ok / max(tot, 1), 'acts': tot, 'pointer': pr[0] / max(pr[1], 1), 'pointers': pr[1], 'gather': ga[0] / max(ga[1], 1), 'gathers': ga[1],
                'messages_all_acts_right': msg_ok / max(msg_tot, 1)}

    CONF = {} if a.confusion else None
    global BYDEC
    BYDEC = {} if a.by_decision else None
    if a.eval_only:
        if a.model == 'vsa': copy_from(a.eval_from or a.out, unknown_bias=-1e4)
        else: model.load_state_dict(torch.load(a.out + '/model.pt', map_location=dev, weights_only=False)['state'], strict=False)
        res = {}
        nw = np.array([len(w) for w in dv['words']])
        if a.by_decision:
            evaluate(Dv, 10 ** 9, TVv)
            out = {f'{k[0]} | {k[1]}': {'right': v[0], 'n': v[1], 'acc': round(v[0] / v[1], 4)} for k, v in sorted(BYDEC.items())}
            print(json.dumps(out, indent=0)); json.dump(out, open(a.out + '/by-decision' + ('-' + dvname if dvname != 'd12' else '') + ('-' + a.dev_split if a.dev_split != 'dev-B' else '') + '.json', 'w'), indent=1); return
        if a.eval_train:
            # teacher forcing on train messages (every 37th, up to N): fitting against generalising
            sel = np.arange(0, len(tr['words']), 37)[:a.eval_train]
            res['train sample'] = evaluate(Data(_reindex(tr, sel), vocab, aid, dev), 10 ** 9); res['train sample']['messages'] = len(sel)
            sel = np.arange(len(dv['words']))[:a.eval_train]
            res['dev-B sample'] = evaluate(Data(_reindex(dv, sel), vocab, aid, dev), 10 ** 9); res['dev-B sample']['messages'] = len(sel)
            print(json.dumps(res, indent=1)); return
        for name, keep in [('<=12 words', nw <= 12), ('>12 words', nw > 12), ('all', nw > 0)]:
            res[name] = evaluate(Data(_reindex(dv, np.nonzero(keep)[0]), vocab, aid, dev), 10 ** 9); res[name]['messages'] = int(keep.sum())
        print(json.dumps(res, indent=1)); json.dump(res, open(a.out + '/tf-by-length.json', 'w'), indent=1)
        if CONF is not None:
            top = sorted(CONF.items(), key=lambda x: -x[1])[:30]
            json.dump([[g, p_, c // 2] for (g, p_), c in top], open(a.out + '/tf-confusion.json', 'w'), indent=0)
            for (g, p_), c in top: print('confusion', g, '->', p_, c // 2)   # counted twice: the <=12 / >12 parts and all
        return
    steps = int(a.epochs * T.n / a.batch)
    sched = torch.optim.lr_scheduler.OneCycleLR(opt, max_lr=[g['lr'] for g in opt.param_groups], total_steps=steps, pct_start=0.05)
    log = []; best = -1; t2 = time.time()
    perm = torch.randperm(T.n, device=dev); pi = 0
    for step in range(steps):
        if pi + a.batch > T.n: perm = torch.randperm(T.n, device=dev); pi = 0
        mi = perm[pi:pi + a.batch].sort().values; pi += a.batch
        b = T.batch(mi)
        lg, cl = forward(b, TV.batch(mi.cpu().numpy(), dev) if a.vote else None)
        loss = (torch.nn.functional.cross_entropy(lg, b['label'], reduction='none') * w_or[b['w']] * b['mw']).sum()
        if cl is not None: loss = loss + group_loss(cl, b)[0]
        loss = loss / b['NE']
        if a.vote: loss = loss + a.rb_weight * (RBL['ce'] + a.cos * RBL['cos'])
        opt.zero_grad(); loss.backward(); opt.step(); sched.step()
        if step % 200 == 0:
            print(f'step {step}/{steps} loss {loss.item():.4f} {time.time()-t2:.0f}s', flush=True)
        if (step + 1) % 2000 == 0 or step == steps - 1 or (time.time() - t2) / 60 > a.minutes:
            r = evaluate(Dv, a.dev_limit, TVv); r['step'] = step + 1; r['seconds'] = round(time.time() - t2); log.append(r)
            print('dev-B', json.dumps(r), flush=True)
            torch.save({'state': {k: v for k, v in model.state_dict().items() if k not in ('wordstars', 'atomstars', 'lower', 'suffix')}, 'args': vars(a), 'labels': labels, 'atoms': atoms.tolist(), 'allowed': {t: sorted(v) for t, v in allowed.items()}, 'rb': rb.state_dict() if rb is not None else None, 'head': head.state_dict() if head is not None else None}, a.out + '/model.pt')
            if (time.time() - t2) / 60 > a.minutes: break
    BYDEC = {}
    r = evaluate(Dv, 10 ** 9, TVv)
    out = {f'{k[0]} | {k[1]}': {'right': v[0], 'n': v[1], 'acc': round(v[0] / v[1], 4)} for k, v in sorted(BYDEC.items())}
    json.dump(out, open(a.out + '/by-decision.json', 'w'), indent=1)
    if a.vote: print('vote weights: gamma', float(head.gam), 'eta norm', float(head.Wv.norm()), flush=True)
    r['final'] = True; r['seconds'] = round(time.time() - t2); log.append(r)
    print('dev-B full', json.dumps(r), flush=True)
    json.dump(log, open(a.out + '/log.json', 'w'), indent=1)


if __name__ == '__main__':
    main()
