"""brainVSS E1 root cause (Opus), step 1: the anatomy of the gate decisions under teacher forcing.

For every CLOSE and OPEN record of a prep.py set (the label's moves replayed; every context as it stands at the
decision), writes each gate term's contribution (olib.gate_parts), the label, and the vector diagnostics of
hypothesis 1 (norms of the incoming kind and of the pair codes, entropy of the kind cleanup, sharpness of the gate
memories' attention), plus position facts (wire depth, stack depth, message length, cascade index at the word).
  python anatomy.py <run dir> <data prefix> <out.npz> [--limit N] [--threads 2]
"""
import argparse, os, sys, time
import numpy as np, torch
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from olib import load, gate_parts, attn_stats, batches, contexts, K, C_KIND, C_X, C_LAB, C_XT, C_CUR, C_NB, C_DPOS, C_HXT, C_AXT, XNONE, e1train

ap = argparse.ArgumentParser(); ap.add_argument('run'); ap.add_argument('data'); ap.add_argument('out')
ap.add_argument('--limit', type=int, default=0); ap.add_argument('--threads', type=int, default=2); ap.add_argument('--bs', type=int, default=48)
a = ap.parse_args()
torch.set_num_threads(a.threads); dev = torch.device('cpu')
m, EV = load(a.run, a.data, dev)
rows = {}; names = None; t0 = time.time(); maxerr = 0.0


def push(k, v):
    rows.setdefault(k, []).append(v.detach().cpu().numpy() if torch.is_tensor(v) else np.asarray(v))


with torch.no_grad():
    for ms, b in batches(EV, dev, a.bs, a.limit):
        kap, pi, piY, c = contexts(m, b)
        P, bias, dg = gate_parts(m, c)
        _, _, gates, _, _ = m.core(c)
        tot = bias + sum(P.values())
        maxerr = max(maxerr, float((tot - gates).abs().max()))
        if names is None: names = list(P)
        rec = b['rec']; kind = rec[:, C_KIND]
        sel = torch.nonzero(((kind == K['CLOSE']) | (kind == K['OPEN'])) & (rec[:, C_LAB] >= 0))[:, 0]
        om = e1train.open_mask(b)
        # cascade index: how many CLOSE records precede this one at the same word of the same message
        key = (b['rmsg'] * 10000 + rec[:, C_CUR]).numpy(); kd = kind.numpy()
        casc = np.zeros(len(key), np.int64); last = None; cnt = 0
        for i in range(len(key)):
            if key[i] != last: last = key[i]; cnt = 0
            if kd[i] == K['CLOSE']: casc[i] = cnt; cnt += 1
            else: casc[i] = cnt
        X = rec[:, C_X]
        wdepth = torch.where(X >= 0, b['wdepth'][X.clamp_min(0)], torch.zeros_like(X))
        sdepth = 1 + (rec[:, C_HXT] != XNONE).long() + (rec[:, C_AXT] != XNONE).long()
        nt = torch.as_tensor(EV.msgs[ms][:, 1] - 1)[b['rmsg']]
        ks = c['ks']
        ent = -(c['pis'] * c['pis'].clamp_min(1e-12).log()).sum(1)
        g1t, g1e = attn_stats(m.G1, dg['q1']); g2t, g2e = attn_stats(m.G2, dg['q2'])
        g3t = torch.full((len(rec),), float('nan')); g3e = g3t.clone()
        if 'q3' in dg and len(dg['gi']):
            t3, e3 = attn_stats(m.G3, dg['q3']); g3t[dg['gi']] = t3; g3e[dg['gi']] = e3
        push('msg', torch.as_tensor(ms)[b['rmsg']][sel]); push('kind', kind[sel]); push('lab', rec[sel, C_LAB]); push('xt', rec[sel, C_XT])
        push('nb', rec[sel, C_NB]); push('dpos', rec[sel, C_DPOS]); push('casc', casc[sel.numpy()]); push('wdepth', wdepth[sel]); push('sdepth', sdepth[sel])
        push('nt', nt[sel]); push('openmask', om[sel])
        push('ks_rms', ks.abs().pow(2).mean(1).sqrt()[sel]); push('pi_ent', ent[sel]); push('pi_max', c['pis'].max(1).values[sel])
        push('q1_rms', dg['q1'].abs().pow(2).mean(1).sqrt()[sel]); push('q2_rms', dg['q2'].abs().pow(2).mean(1).sqrt()[sel])
        push('ko_rms', c['ko'].abs().pow(2).mean(1).sqrt()[sel]); push('kprev_rms', c['kprev'].abs().pow(2).mean(1).sqrt()[sel])
        push('g1_top', g1t[sel]); push('g1_eff', g1e[sel]); push('g2_top', g2t[sel]); push('g2_eff', g2e[sel]); push('g3_top', g3t[sel]); push('g3_eff', g3e[sel])
        push('bias', bias[sel]); push('gates', gates[sel])
        push('parts', torch.stack([P[n][sel] for n in names], 1))
        print(f'{ms[-1] + 1} messages, {time.time() - t0:.0f}s, max |sum of parts - gates| {maxerr:.2e}', flush=True)
out = {k: np.concatenate(v) for k, v in rows.items()}
np.savez_compressed(a.out, names=np.array(names), **out)
print('wrote', a.out, {k: v.shape for k, v in out.items()})
