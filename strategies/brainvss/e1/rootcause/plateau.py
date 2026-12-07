"""brainVSS E1: three cheap CPU checks of the plateau (PLATEAU.md), on frozen checkpoints, under teacher forcing.

The v6 training records are memory-mapped (MapData: the arrays of train.npz are read in place, never loaded whole); only
the messages asked for are gathered. The dev split is the 2,443 messages with msgs[:, 8] == 1 (the same records train.py
evaluates); the training sample is a fixed random draw (seed 20261130) of the messages with msgs[:, 8] == 0.

  dump <run> <out.npz> --set dev|train [--n N] [--feats] [--threads 4] [--bs 64]
        every CLOSE and PLACE record of the set, read by the frozen model of <run>: kind, label, right, the reader's key,
        the wire type, the close group (inside the text: the first close at a word, a later one; after the last word),
        the close logit; with --feats, for the CLOSE records, the stack gate's 56 vote features (8 trials x 7: the incoming
        word tried as a word / nominal / relation / clause opener, in the top wire X and in the holder H) and, per trial,
        the best legal absolute match of the combined route address (max over the legal keys of sim = Re(addr R^H)/sqrt(D),
        before beta and softmax), its validity bit and the number of legal keys
  groups <a.npz> ...          close errors in the three groups and PLACE errors
  flips <a.npz> <b.npz> ...   PLACE errors per gold key and per wire type, right->wrong and wrong->right between neighbours
  probe <train.npz> <dev.npz> zero-start linear correction of the close logit fitted on the training sample's in-text
                              CLOSE records: (i) the vote features, (ii) the same plus the 16 absolute-match features,
                              (iii), (iv) the same with every feature taken once per top wire type;
                              in-text close errors on dev (first / later, missed / premature), by top wire type and by
                              single-legal-key cases
CPU only (CUDA_VISIBLE_DEVICES="")."""
import os as _os, sys as _sys
_sys.path.insert(0, _os.path.join(_os.path.dirname(_os.path.abspath(__file__)), '../../../../lib'))
from local_paths import LOCAL_DATA  # noqa: E402  (lib/local_paths.py: the local data and runs folders)
import argparse, json, math, os, sys, zipfile, struct
os.environ['CUDA_VISIBLE_DEVICES'] = ''
import numpy as np, torch, torch.nn as nn
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, os.path.dirname(HERE))
import train as T
import model as Mo
from model import E1, Data, word_stars, gap_stars, polar, NG, NG_RP, XNONE
from prep import K, KEYS, XT, C_KIND, C_LAB, C_CUR, C_XT, C_MSG

ROOT = '/home/salboaie/work/sopworlds/soplang-nlu'; E = LOCAL_DATA + '/brainvss/e1'
TRAIN = E + '/v6/train'


def npz_memmap(path):
    """the arrays of an uncompressed .npz, memory-mapped in place"""
    out = {}
    with zipfile.ZipFile(path) as z, open(path, 'rb') as f:
        for i in z.infolist():
            f.seek(i.header_offset); h = f.read(30)
            n, m = struct.unpack('<HH', h[26:30]); f.seek(i.header_offset + 30 + n + m)
            v = np.lib.format.read_magic(f)
            sh, fo, dt = (np.lib.format.read_array_header_1_0 if v == (1, 0) else np.lib.format.read_array_header_2_0)(f)
            out[i.filename[:-4]] = np.memmap(path, dtype=dt, mode='r', offset=f.tell(), shape=sh, order='F' if fo else 'C')
    return out


class MapData(Data):
    """Data over memory-mapped arrays; the derived indexes computed without reading whole record arrays"""
    def __init__(self, prefix):
        z = npz_memmap(prefix + '.npz')
        for k in ('msgs', 'wires', 'rows', 'toks', 'gb', 'ga', 'post', 'rec', 'terms', 'fact', 'evals', 'req'): setattr(self, k, z[k])
        self.msgs = np.array(self.msgs)
        self.vocab = json.load(open(prefix + '.vocab.json')); self.gvocab = json.load(open(prefix + '.gaps.json'))
        self.n = len(self.msgs)
        rw = np.array(self.rows[:, 1]); r7 = np.array(self.rows[:, 7]); NR = len(rw)
        start = np.ones(NR, bool); start[1:] = rw[1:] != rw[:-1]
        first = np.where(start, np.arange(NR), 0); np.maximum.accumulate(first, out=first); self.rfirst = first
        self.wfirst = np.searchsorted(rw, np.arange(len(self.wires)))
        lc = np.where(r7 >= 0, np.arange(NR), -1); np.maximum.accumulate(lc, out=lc)
        self.lastchild = np.where(lc >= first, lc, -1)
        c0 = self.msgs[:, 9]
        tm = np.searchsorted(c0, np.array(self.terms[:, 0]), 'right') - 1     # the message of each term's record
        self.tstart = np.searchsorted(tm, np.arange(self.n + 1))
        em = np.array(self.evals[:, 0]) if len(self.evals) else np.zeros(0, np.int64)
        self.estart = np.searchsorted(em, np.arange(self.n + 1))
        self._stay = None


def check_mapdata(prefix):
    """MapData's derived indexes equal Data's (run on the small dev records)"""
    a, b = Data(prefix), MapData(prefix)
    for k in ('rfirst', 'wfirst', 'lastchild', 'tstart', 'estart'):
        print(k, bool(np.array_equal(getattr(a, k), getattr(b, k))))


def build(run, D):
    ck = torch.load(run + '/model.pt', map_location='cpu', weights_only=False); a = ck['args']
    W = torch.as_tensor(word_stars(D.vocab, a['D'])); G = torch.as_tensor(gap_stars(D.gvocab, a['D']))
    torch.manual_seed(1)
    model = E1(a['D'], W, G, M=a['M'], beacon_raw=not a.get('beacon_phase'), holder=a.get('holder'), stack=a.get('stack'), coord=a.get('coord'),
               gm=a.get('gm', 0), pairlin=a.get('pairlin', False), rp=True, starread=a.get('starread', 0), fast_real=True, fast_votes=True,
               starread_lin=a.get('starread_lin', False), look_lex=a.get('look_lex', False),
               C=a.get('C', 64), C2=a.get('C2', 64), CK=a.get('CK', 64), lex_rows=a.get('lex_rows', 0))
    sd = ck['state']; own = model.state_dict()
    for k_, v_ in list(sd.items()):     # train.py --rp from a model without it (e1l-k4): the new gate outputs start rare
        if k_ in own and own[k_].dim() == v_.dim() and own[k_].shape != v_.shape:
            dims = [d for d in range(v_.dim()) if own[k_].shape[d] != v_.shape[d]]
            if len(dims) == 1 and v_.shape[dims[0]] == NG and own[k_].shape[dims[0]] == NG_RP:
                nv = own[k_].clone(); nv.narrow(dims[0], 0, NG).copy_(v_)
                if k_ == 'gl.bias': nv[NG:] = -4.0
                sd[k_] = nv
    if 'lexrow' in sd:        # --lex: the records' vocabulary is a prefix of the model's (train.py extends it with the eval words)
        sd['lexrow'] = sd['lexrow'][:len(own['lexrow'])]
    sd = {k: v for k, v in sd.items() if k in own and own[k].shape == v.shape and k not in ('W', 'G')}
    missing = [k for k in own if k not in sd and k not in ('W', 'G') and not isinstance(getattr(model, k, None), torch.Tensor)]
    model.load_state_dict(sd, strict=False); model.eval()
    print('model', run, 'tensors loaded', len(sd), 'of', len(own), flush=True)
    return model


def votes_x(self, cc, kap_s):
    """model.E1.votes (the same 56 features) plus, per trial, the best legal absolute match of the combined route address
    (max over legal keys of sim, before beta and the softmax), its validity bit and the number of legal keys -> stored in
    self._absx as (n, 8, 3)"""
    D = self.D; sq = math.sqrt(D); taus = (4, 0, 1, 3); n4 = len(taus)
    Tq = self.T[list(taus)][:, self.qperm]; kq = kap_s[:, self.qperm]
    mems = []
    for m in (self.A, self.B):
        Qp = polar(m.Q); mems.append(((Qp[None] * Tq[:, None].conj()).reshape(-1, D), polar(m.V), m))
    Rn = self.R / sq
    feats = []; extra = []
    for dest in ('X', 'H'):
        sfx = '' if dest == 'X' else '_H'
        xt = cc['xt' + sfx]; ok = xt != XNONE; xtc = torch.where(ok, xt, torch.full_like(xt, 4)); n = len(xt)
        tX = self.TX[xtc]; Zp = self.Zs(cc['dpos' + sfx])
        u = [tX * cc['ko' + sfx] * kq * Zp, tX * cc['kprev' + sfx] * kq * self.Zs(cc['dprev' + sfx])]
        Dm = []
        for (Kt, Vp, m), uj in zip(mems, u):
            a = torch.softmax(m.beta * self._re(uj, Kt).view(n, n4, -1) / math.sqrt(m.D), -1)
            v = self._mix(a.reshape(n * n4, -1), Vp).view(n, n4, D)
            Dm.append(v / v.abs().clamp_min(1e-6))
        Dm[1] = Dm[1] * cc['Rprev' + sfx][:, None]
        path = polar(cc['pathpre' + sfx] + cc['pis'] @ self.thP)
        att = torch.softmax(self.beta_b * self._re(tX * Zp, self._pol('QB')) / sq, -1)
        wk = self.b[xtc] + att @ self.VB
        empty = cc['empty' + sfx] & ok[:, None]
        bv = self._mix(empty.float() * wk, self.R)
        bv = bv if self.beacon_raw else bv / bv.abs().clamp_min(1e-6)
        oh_x = nn.functional.one_hot(xtc, 5).float(); pz = torch.zeros_like(cc['piYs'])
        gin = torch.cat([torch.cat([cc['pis'], pz, oh_x, nn.functional.one_hot(torch.full_like(xtc, tau), 5).float()], 1) for tau in taus])
        g = torch.softmax(self.g(gin), -1).view(n4, n, 5).transpose(0, 1).to(torch.complex64)
        addr = g[:, :, 0, None] * Dm[0] + g[:, :, 1, None] * Dm[1] + g[:, :, 2, None] * path[:, None] + g[:, :, 4, None] * bv[:, None]
        addr = addr / addr.abs().clamp_min(1e-6)
        sim = self._re(addr.reshape(n * n4, D), self.R).view(n, n4, -1) / sq
        dsm = [self._re(x.reshape(-1, D), Rn).view(n, -1, self.R.shape[0]) for x in (Dm[0], Dm[1])]
        dss = self._re(torch.stack([path, bv], 1).reshape(-1, D), Rn).view(n, 2, -1)
        zero = torch.zeros_like(dss[:, 0])
        for j, tau in enumerate(taus):
            al = (self.dom[xtc] & (self.wkey[None] if tau == 4 else self.comp[tau][None])) & ok[:, None]
            lg = (self.beta * sim[:, j]).masked_fill(~al, -1e9)
            valid = al.any(1)
            lsm = torch.log_softmax(lg, -1); top = lsm.topk(2, -1).values
            best = top[:, 0]; marg = (top[:, 0] - top[:, 1]).clamp(max=10)
            dr = torch.stack([dsm[0][:, j], dsm[1][:, j], dss[:, 0], zero, dss[:, 1]], 1)
            ds = dr.masked_fill(~al[:, None, :], -10).max(-1).values.clamp(min=-1)
            feats.append(torch.cat([best[:, None] / 5, marg[:, None] / 5, ds], 1) * valid[:, None])
            absm = sim[:, j].masked_fill(~al, -1e9).max(-1).values * valid
            extra.append(torch.stack([absm, valid.float(), al.sum(1).float()], 1))
    self._absx = torch.stack(extra, 1)
    return feats


def dump(a):
    D = MapData(TRAIN)
    if a.set == 'dev': ms = np.nonzero(D.msgs[:, 8] == 1)[0]
    else: ms = np.sort(np.random.default_rng(20261130).permutation(np.nonzero(D.msgs[:, 8] == 0)[0])[:a.n])
    if a.set == 'dev' and a.n: ms = ms[:a.n]
    model = build(a.run, D)
    if a.feats:
        model.votes = votes_x.__get__(model)
        _sg = model.stack_gates
        def sg(c, tX, qs):
            model._gi = torch.nonzero(c['gate'])[:, 0]; out = _sg(c, tX, qs)
            model._vf = model._last_feats; return out
        _v = model.votes
        def vv(cc, kap_s):
            f = _v(cc, kap_s); model._last_feats = torch.cat(f, 1); return f
        model.votes = vv; model.stack_gates = sg
    cols = {k: [] for k in ('kind', 'lab', 'right', 'pred', 'xt', 'msg', 'group', 'logit', 'cur')}
    fcols = {'vf': [], 'absx': [], 'fidx': []}
    nrec = 0
    with torch.no_grad():
        for s in range(0, len(ms), a.bs):
            bm = ms[s:s + a.bs]
            b = D.batch(bm, 'cpu', evals=False)
            out = T.forward(model, b, want_cos=False)
            right = T.record_right(out, b)
            rec = b['rec']; kind = rec[:, C_KIND]; lab = rec[:, C_LAB]; msg = b['rmsg']
            M = D.msgs[np.sort(bm)]; nt = torch.as_tensor(M[:, 1]); tb = torch.as_tensor(np.concatenate([[0], np.cumsum(M[:, 1])[:-1]]))
            pos = rec[:, C_CUR] - tb[msg]; end = pos >= (nt[msg] - 1)
            ci = torch.nonzero(kind == K['CLOSE'])[:, 0]
            later = torch.zeros(len(ci), dtype=torch.bool)
            if len(ci) > 1:
                later[1:] = (msg[ci[1:]] == msg[ci[:-1]]) & (rec[ci[1:], C_CUR] == rec[ci[:-1], C_CUR]) & (lab[ci[:-1]] == 1)
            grp = torch.full((len(rec),), -1, dtype=torch.long)
            grp[ci] = torch.where(end[ci], 2, torch.where(later, 1, 0))
            keep = torch.nonzero(((kind == K['CLOSE']) | (kind == K['PLACE'])) & (lab >= 0))[:, 0]
            cols['kind'].append(kind[keep]); cols['lab'].append(lab[keep]); cols['right'].append(right[keep])
            cols['pred'].append(out['logits'][keep].argmax(1)); cols['xt'].append(rec[keep, C_XT]); cols['msg'].append(torch.as_tensor(np.sort(bm))[msg[keep]])
            cols['group'].append(grp[keep]); cols['logit'].append(out['gates'][keep, 0]); cols['cur'].append(pos[keep])
            if a.feats:
                cl = keep[kind[keep] == K['CLOSE']]
                loc = torch.full((len(rec),), -1, dtype=torch.long); loc[model._gi] = torch.arange(len(model._gi))
                li = loc[cl]; assert (li >= 0).all(), 'a CLOSE record without stack gate features'
                fcols['vf'].append(model._vf[li]); fcols['absx'].append(model._absx[li])
                pk = torch.full((len(rec),), -1, dtype=torch.long); pk[keep] = torch.arange(len(keep)) + nrec
                fcols['fidx'].append(pk[cl])
            nrec += len(keep)
            if (s // a.bs) % 10 == 0: print(f'{s + len(bm)}/{len(ms)} messages', flush=True)
    res = {k: torch.cat(v).numpy() for k, v in cols.items()}
    if a.feats: res.update({k: torch.cat(v).numpy() for k, v in fcols.items()})
    np.savez(a.out, msgs=ms, **res)
    print('saved', a.out, {k: v.shape for k, v in res.items()})


def load(p):
    return dict(np.load(p))


def groups(paths):
    out = {}
    for p in paths:
        d = load(p); cl = d['kind'] == K['CLOSE']; r = {}
        for gi, gn in enumerate(('inside, first', 'inside, later', 'after last word')):
            m = cl & (d['group'] == gi); w = m & ~d['right'].astype(bool)
            r[gn] = dict(missed=int((w & (d['lab'] == 1)).sum()), premature=int((w & (d['lab'] == 0)).sum()), total=int(w.sum()), n=int(m.sum()))
        pl = d['kind'] == K['PLACE']
        r['PLACE'] = dict(errors=int((pl & ~d['right'].astype(bool)).sum()), n=int(pl.sum()))
        r['messages'] = int(len(d['msgs']))
        out[os.path.basename(p)] = r
    print(json.dumps(out, indent=1)); return out


def flips(paths):
    ds = [load(p) for p in paths]; names = [os.path.basename(p) for p in paths]
    pl = [d['kind'] == K['PLACE'] for d in ds]
    for d, m in zip(ds, pl): assert np.array_equal(ds[0]['lab'][pl[0]], d['lab'][m]), 'PLACE records differ'
    lab = ds[0]['lab'][pl[0]]; xt = ds[0]['xt'][pl[0]]
    R = [d['right'][m].astype(bool) for d, m in zip(ds, pl)]; P = [d['pred'][m] for d, m in zip(ds, pl)]
    res = {'n PLACE': int(len(lab)), 'errors': {n: int((~r).sum()) for n, r in zip(names, R)}, 'by gold key': {}, 'by wire type': {}, 'flips': {}}
    for k in np.unique(lab):
        m = lab == k; res['by gold key'][KEYS[k]] = {'n': int(m.sum()), **{n: int((~r & m).sum()) for n, r in zip(names, R)}}
    for x in np.unique(xt):
        m = xt == x; res['by wire type'][XT[x]] = {'n': int(m.sum()), **{n: int((~r & m).sum()) for n, r in zip(names, R)}}
    for i in range(len(ds) - 1):
        for j in range(i + 1, len(ds)):
            rw = R[i] & ~R[j]; wr = ~R[i] & R[j]
            f = {'right->wrong': int(rw.sum()), 'wrong->right': int(wr.sum()), 'by gold key (right->wrong / wrong->right)': {}, 'by wire type': {},
                 'top new wrong choices (gold -> chosen)': {}}
            for k in np.unique(lab):
                m = lab == k
                if (rw & m).sum() or (wr & m).sum(): f['by gold key (right->wrong / wrong->right)'][KEYS[k]] = [int((rw & m).sum()), int((wr & m).sum())]
            for x in np.unique(xt):
                m = xt == x; f['by wire type'][XT[x]] = [int((rw & m).sum()), int((wr & m).sum())]
            pairs = {}
            for g_, c_ in zip(lab[rw], P[j][rw]): pairs[f'{KEYS[g_]} -> {KEYS[c_]}'] = pairs.get(f'{KEYS[g_]} -> {KEYS[c_]}', 0) + 1
            f['top new wrong choices (gold -> chosen)'] = dict(sorted(pairs.items(), key=lambda x: -x[1])[:12])
            res['flips'][f'{names[i]} -> {names[j]}'] = f
    print(json.dumps(res, indent=1)); return res


def probe(a):
    tr, dv = load(a.train), load(a.dev)
    def rows(d):
        f = d['fidx']; g = d['group'][f]; m = g < 2         # in-text CLOSE records
        f = f[m]; vf = d['vf'][m]; ax = d['absx'][m]
        abs_ = np.concatenate([ax[:, :, 0], ax[:, :, 1]], 1)  # best legal absolute match per trial, validity bit per trial
        return dict(logit=d['logit'][f], y=d['lab'][f].astype(np.float32), g=g[m], xt=d['xt'][f], vf=vf, abs=abs_, nleg=ax[:, :, 2],
                    msg=d['msg'][f])
    A, B = rows(tr), rows(dv)
    def errs(r, z):
        w = (z > 0) != (r['y'] > 0.5); o = {}
        for gi, gn in ((0, 'first'), (1, 'later')):
            m = r['g'] == gi
            o[gn] = [int((w & m & (r['y'] == 1)).sum()), int((w & m & (r['y'] == 0)).sum()), int((w & m).sum())]
        o['total'] = int(w.sum())
        o['nominal top'] = int((w & (r['xt'] == XT.index('nominal'))).sum())
        sk = (r['nleg'][:, 2] == 1)          # the X trial "the incoming word as a relation opener" has exactly one legal key
        o['X relation-opener trial with 1 legal key'] = [int((w & sk).sum()), int(sk.sum())]
        return o, w
    out = {'train records (in-text CLOSE)': len(A['y']), 'dev records (in-text CLOSE)': len(B['y'])}
    base_tr, _ = errs(A, A['logit']); base_dv, wb = errs(B, B['logit'])
    out['frozen e2-k5'] = {'train': base_tr, 'dev': base_dv}
    def inter(r, keys, by):
        X = np.concatenate([r[k] for k in keys], 1).astype(np.float64)
        if not by: return X
        oh = np.eye(5)[r['xt']]                # every feature once per top wire type (and a bias per type)
        return np.concatenate([(X[:, None, :] * oh[:, :, None]).reshape(len(X), -1), oh], 1)
    for name, keys, by in (('(i) vote features', ('vf',), False), ('(ii) vote features + absolute matches', ('vf', 'abs'), False),
                           ('(iii) = (i) per top wire type', ('vf',), True), ('(iv) = (ii) per top wire type', ('vf', 'abs'), True)):
        X = inter(A, keys, by); Xd = inter(B, keys, by)
        mu, sd = X.mean(0), X.std(0) + 1e-6
        Xt = torch.as_tensor((X - mu) / sd, dtype=torch.float64); Xv = torch.as_tensor((Xd - mu) / sd, dtype=torch.float64)
        l0 = torch.as_tensor(A['logit'], dtype=torch.float64); y = torch.as_tensor(A['y'], dtype=torch.float64)
        w = torch.zeros(X.shape[1], dtype=torch.float64, requires_grad=True); b0 = torch.zeros((), dtype=torch.float64, requires_grad=True)
        opt = torch.optim.LBFGS([w, b0], lr=1, max_iter=500, line_search_fn='strong_wolfe')
        def closure():
            opt.zero_grad(); z = l0 + Xt @ w + b0
            loss = nn.functional.binary_cross_entropy_with_logits(z, y) + a.l2 * (w ** 2).sum(); loss.backward(); return loss
        opt.step(closure)
        with torch.no_grad():
            zt = (l0 + Xt @ w + b0).numpy(); zd = (torch.as_tensor(B['logit'], dtype=torch.float64) + Xv @ w + b0).numpy()
            lt = float(nn.functional.binary_cross_entropy_with_logits(torch.as_tensor(zt), y))
            ld = float(nn.functional.binary_cross_entropy_with_logits(torch.as_tensor(zd), torch.as_tensor(B['y'], dtype=torch.float64)))
        et, _ = errs(A, zt); ed, wn = errs(B, zd)
        fixed = int((wb & ~wn).sum()); broken = int((~wb & wn).sum())
        out[name] = {'features': int(X.shape[1]), 'train': et, 'dev': ed, 'train loss': round(lt, 5), 'dev loss': round(ld, 5),
                     'dev records fixed / broken against frozen': [fixed, broken], '|w|': round(float(w.norm()), 3)}
        if 'abs' in keys and not by:
            nv = A['vf'].shape[1]; out[name]['largest weights on the absolute features (standardised)'] = {
                f"{'XH'[j // 4]} {('word', 'nominal', 'relation', 'clause')[j % 4]} {'match' if q == 0 else 'valid'}": round(float(w[nv + q * 8 + j]), 3)
                for q in (0, 1) for j in range(8)}
    base_loss = float(nn.functional.binary_cross_entropy_with_logits(torch.as_tensor(B['logit'], dtype=torch.float64), torch.as_tensor(B['y'], dtype=torch.float64)))
    out['frozen e2-k5']['dev loss'] = round(base_loss, 5)
    print(json.dumps(out, indent=1)); return out


if __name__ == '__main__':
    ap = argparse.ArgumentParser(); ap.add_argument('cmd'); ap.add_argument('args', nargs='*')
    ap.add_argument('--set', default='dev'); ap.add_argument('--n', type=int, default=0); ap.add_argument('--feats', action='store_true')
    ap.add_argument('--threads', type=int, default=4); ap.add_argument('--bs', type=int, default=64); ap.add_argument('--l2', type=float, default=1e-4)
    ap.add_argument('--json', default='')
    a = ap.parse_args(); torch.set_num_threads(a.threads)
    if a.cmd == 'dump': a.run, a.out = a.args; dump(a); res = None
    elif a.cmd == 'check': check_mapdata(a.args[0]); res = None
    elif a.cmd == 'groups': res = groups(a.args)
    elif a.cmd == 'flips': res = flips(a.args)
    elif a.cmd == 'probe': a.train, a.dev = a.args; res = probe(a)
    if a.json and res is not None: json.dump(res, open(a.json, 'w'), indent=1)
