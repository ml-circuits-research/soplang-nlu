"""brainVSS E1 root cause (Opus): shared parts. Loads an E1 run and a prep.py record set (teacher forcing on the label's
moves) and splits every gate output into the terms it is the sum of, so that each term can be measured and ablated.

The E1 gate output (model.py core() + stack_gates()) is a plain sum:
  gates = G1(q1) + G2(q2) + gl(gin) [+ G3(stack summary x incoming) + G4(type x incoming x next word)
          + G5(type x incoming x word after next) + gs(route-book vote features)]
gl is linear, so it splits exactly by input group; gs is linear, so it splits exactly by destination (top X, holder H),
by the type the incoming word is tried as, and by feature (best key log-prob, margin, each drawing's best key sim).
"""
import json, math, os, sys
import numpy as np
import torch, torch.nn as nn
E1DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, E1DIR)
from model import E1, Data, word_stars, gap_stars, polar, NK, NG          # noqa: E402
from prep import K, KEYS, XT, TYP, OPEN_LAB, C_KIND, C_X, C_LAB, C_XT, C_CUR, C_NB, C_MSG, C_DPOS, C_HXT, C_AXT, XNONE  # noqa: E402
import importlib.util
_spec = importlib.util.spec_from_file_location('e1train', os.path.join(E1DIR, 'train.py'))
e1train = importlib.util.module_from_spec(_spec); _spec.loader.exec_module(e1train)

GIN_GROUPS = [('kind of incoming word (pis)', 64), ('constellation kind of incoming star (piYs)', 64), ('kind of current word (picur)', 64),
              ('type of X', 5), ('type of incoming', 5), ('empty keys of X (beacon state)', NK), ('held-aside count', 4), ('rank', 8),
              ('distance to origin', 1), ('distance to previous member', 1)]
FEATS = ['best key logp', 'margin', 'opener drawing', 'pair drawing', 'path drawing', 'backward drawing', 'beacon drawing']
TAUS = {4: 'as word', 0: 'as nominal opener', 1: 'as relation opener', 3: 'as clause opener'}


def load(run, data_prefix, dev):
    EV = Data(data_prefix)
    W = torch.as_tensor(word_stars(EV.vocab, 1024)).to(dev); G = torch.as_tensor(gap_stars(EV.gvocab, 1024)).to(dev)
    ck = torch.load(os.path.join(run, 'model.pt'), map_location='cpu', weights_only=False); a = ck['args']
    m = E1(a['D'], W, G, M=a['M'], beacon_raw=not a.get('beacon_phase', False), holder=a.get('holder', False),
           stack=a.get('stack', False), coord=a.get('coord', False), gm=a.get('gm', 0), pairlin=a.get('pairlin', False)).to(dev)
    sd = {k: v for k, v in ck['state'].items() if k not in ('W', 'G')}
    m.load_state_dict(sd, strict=False); m.eval()
    return m, EV


def attn_stats(mem, q):
    """a GateMem's attention: top weight and effective number of slots (exp of the entropy)"""
    a = torch.softmax(mem.beta * (q @ polar(mem.Q).conj().T).real / math.sqrt(mem.D), -1)
    ent = -(a * a.clamp_min(1e-12).log()).sum(-1)
    return a.max(-1).values, ent.exp()


def gate_parts(m, c):
    """-> dict name -> (N, NG) contribution, whose sum (with 'bias') equals core()'s gates; plus diagnostics"""
    logits, addr, Dr, g, q1, q2, tX, qs = m.route(c)
    oh_x = nn.functional.one_hot(c['xt'], 5).float(); oh_s = nn.functional.one_hot(c['st'], 5).float()
    gin = torch.cat([c['pis'], c['piYs'], c['picur'], oh_x, oh_s, c['empty'].float(), nn.functional.one_hot(c['nheld'].clamp(0, 3), 4).float(),
                     nn.functional.one_hot(c['rank'].clamp(0, 7), 8).float(), (c['dpos'].float().clamp(-12, 12) / 12)[:, None],
                     (c['dprev'].float().clamp(-12, 12) / 12)[:, None]], 1)
    P = {'G1 (opener x incoming pair memory)': m.G1(q1), 'G2 (previous member x incoming pair memory)': m.G2(q2)}
    Wl = m.gl.weight; o = 0
    for name, w in GIN_GROUPS:
        P['gl: ' + name] = gin[:, o:o + w] @ Wl[:, o:o + w].T; o += w
    bias = m.gl.bias[None].expand(len(gin), -1).clone()
    diag = dict(q1=q1, q2=q2, qs=qs, addr=addr, Dr=Dr, g=g, logits=logits)
    if m.stack and 'gate' in c:
        gi = torch.nonzero(c['gate'])[:, 0]
        N = len(c['xt'])
        z = lambda: torch.zeros(N, NG, device=qs.device)
        for k in ('G3 (stack summary x incoming)', 'G4 (type x incoming x next word)', 'G5 (type x incoming x word after next)'): P[k] = z()
        for dest in ('X', 'H'):
            for f in FEATS: P['gs: %s in %s' % (f, dest)] = z()
        if len(gi):
            cc = {k: v[gi] for k, v in c.items() if torch.is_tensor(v) and v.dim() >= 1 and len(v) == N}
            SX = m.summary(cc['xt'], cc['ko'], cc['kprev'], cc['child_X'], cc['empty'], 0)
            SH = m.summary(cc['xt_H'], cc['ko_H'], cc['kprev_H'], cc['child_H'], cc['empty_H'], 1)
            SA = m.summary(cc['xt_A'], cc['ko_A'], cc['last_A'], cc['child_A'], cc['empty_A'], 2)
            qst = SX + SH + SA; qst = qst / qst.abs().clamp_min(1e-6)
            q = qs[gi]; t = tX[gi]
            q3 = qst * q; q4 = t * q * cc['kn1'][:, m.rho[5]]; q5 = t * q * cc['kn2'][:, m.rho[6]]
            P['G3 (stack summary x incoming)'][gi] = m.G3(q3); P['G4 (type x incoming x next word)'][gi] = m.G4(q4)
            P['G5 (type x incoming x word after next)'][gi] = m.G5(q5)
            diag.update(q3=q3, q4=q4, gi=gi)
            kap_s = cc['ks'] * m.T[4].conj(); feats = []
            Rc = m.R.conj().T / math.sqrt(m.D)
            for dest in ('X', 'H'):
                sfx = '' if dest == 'X' else '_H'
                xt = cc['xt' + sfx]; ok = xt != XNONE; xtc = torch.where(ok, xt, torch.full_like(xt, 4))
                base = dict(ko=cc['ko' + sfx], kprev=cc['kprev' + sfx], Rprev=cc['Rprev' + sfx], dpos=cc['dpos' + sfx], dprev=cc['dprev' + sfx],
                            pathpre=cc['pathpre' + sfx], empty=cc['empty' + sfx] & ok[:, None], pis=cc['pis'], piYs=torch.zeros_like(cc['piYs']),
                            claimed=torch.zeros_like(cc['claimed']), xt=xtc)
                for tau in (4, 0, 1, 3):
                    al = (m.dom[xtc] & (m.wkey[None] if tau == 4 else m.comp[tau][None])) & ok[:, None]
                    d = dict(base, ks=m.T[tau] * kap_s, st=torch.full_like(xtc, tau), allowed=al)
                    lg, _, Drx, _, _, _, _, _ = m.route(d)
                    valid = al.any(1)
                    lsm = torch.log_softmax(lg, -1); top = lsm.topk(2, -1).values
                    best = top[:, 0]; marg = (top[:, 0] - top[:, 1]).clamp(max=10)
                    ds = ((Drx @ Rc).real.masked_fill(~al[:, None, :], -10)).max(-1).values.clamp(min=-1)
                    feats.append(torch.cat([best[:, None] / 5, marg[:, None] / 5, ds], 1) * valid[:, None])
            F = torch.cat(feats, 1)            # (n, 8 blocks x 7)
            Ws = m.gs.weight
            for bi in range(8):
                dest = 'X' if bi < 4 else 'H'
                for fi, f in enumerate(FEATS):
                    col = bi * 7 + fi
                    P['gs: %s in %s' % (f, dest)][gi] += F[:, col:col + 1] * Ws[:, col][None]
            gb = torch.zeros(N, NG, device=qs.device); gb[gi] = m.gs.bias[None]; bias = bias + gb
    if m.coord and 'coordrec' in c:
        P['G6 (coordination drawing)'] = m.coord_gates(c)
    return P, bias, diag


def batches(EV, dev, bs=64, limit=0):
    n = EV.n if not limit else min(EV.n, limit)
    for s in range(0, n, bs):
        ms = np.arange(s, min(n, s + bs))
        yield ms, EV.batch(ms, dev, evals=False)


def contexts(m, b):
    kap, pi = m.kinds(b['wid'], b['left'], b['right'], b['post'], b['gb'], b['ga'])
    piY = m.child_kinds(b, kap)
    c = m.resolve(b, kap, pi, piY)
    return kap, pi, piY, c
