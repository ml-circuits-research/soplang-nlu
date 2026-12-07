"""brainVSS root cause: the owner's hypotheses H1 and H2 measured under teacher forcing on fresh f (E1c).

H1 (cleanup or normalisation wrong in reading -> noisy gate signals): how sharp the signals are (kind posteriors, gate
memory attention, the size of the kind stars), and what happens to every decision when the cleanup is made hard or the
vectors are brought to unit modulus at reading time:
  hard-kinds        every word's kind star snapped to its nearest kind star (both levels), instead of the soft mixture
  hard-ckinds       every closed constellation's kind snapped to its nearest constellation-kind star
  unit-kinds        the kind stars brought to unit modulus (phase)
  unit-queries      the gate memories' queries brought to unit modulus
H2 (reading bundles more than the compile): the reading's constellation C~_X against the compiled C*_X, with the vote as
it is, with one drawing removed at a time, and with the voted address cleaned up to its named key star before binding
(what the compile does); and whether the gates read any of it (the gates' only use of the drawings: the vote numbers gs).
  no-<drawing>      the vote without that drawing (opener, pair, path, backward, beacon)
  clean-address     addr := the named key star of the voted key
Gate parts switched off one at a time (which part carries the open and close decisions): no-G1 .. no-G5, no-gs.

  python tf_ablate.py <run dir> <out.json> [--limit N] [--only a,b,...]
"""
import os as _os, sys as _sys
_sys.path.insert(0, _os.path.join(_os.path.dirname(_os.path.abspath(__file__)), '../../../../lib'))
from local_paths import LOCAL_DATA  # noqa: E402  (lib/local_paths.py: the local data and runs folders)
import sys, json, argparse, math
import numpy as np, torch
sys.path.insert(0, 'strategies/rvss/model'); sys.path.insert(0, 'strategies/brainvss/e1')
import train as T
import model as Mo
from model import E1, Data, word_stars, gap_stars, polar, DRAW
from prep import K, C_KIND, C_LAB


def main():
    ap = argparse.ArgumentParser(); ap.add_argument('run'); ap.add_argument('out'); ap.add_argument('--limit', type=int, default=0); ap.add_argument('--only', default='')
    ap.add_argument('--threads', type=int, default=2); ap.add_argument('--no-signals', action='store_true', help='only the variants (the signal statistics and the per-class pass were run before)')
    a_ = ap.parse_args()
    torch.set_num_threads(a_.threads)
    E = LOCAL_DATA + '/brainvss/e1'
    ck = torch.load(a_.run + '/model.pt', map_location='cpu', weights_only=False); a = ck['args']
    EV = Data(E + '/v3/fresh-f'); W = torch.as_tensor(word_stars(EV.vocab, 1024)); G = torch.as_tensor(gap_stars(EV.gvocab, 1024))
    m = E1(1024, W, G, holder=a.get('holder', False), stack=a.get('stack', False), coord=a.get('coord', False))
    m.load_state_dict({k: v for k, v in ck['state'].items() if k not in ('W', 'G')}, strict=False); m.eval()
    orig_kinds, orig_ck, orig_core = m.kinds, m.const_kind, m.core
    orig_gm = Mo.GateMem.forward

    def kinds_v(hard=False, unit=False):
        def f(wid, left, right, post, gb, ga):
            self = m
            hv = post.to(torch.complex64) @ self.Hs
            n = len(wid); ar = torch.arange(n, device=wid.device)
            x = self.lamg[0] * self.G[gb][:, self.rho[2]] + self.lamg[1] * self.G[ga][:, self.rho[4]]
            oks = []
            for j, d in enumerate(range(-3, 4)):
                ok = ((left >= -d) if d < 0 else (right >= d) if d > 0 else torch.ones_like(left, dtype=torch.bool))[:, None]; oks.append(ok)
                idx = (ar + d).clamp(0, n - 1)
                x = x + self.lam[j] * self.W[wid[idx]][:, self.rho[j]] * ok + self.lamh[j] * hv[idx][:, self.rho[j]] * ok
            x = x / x.abs().clamp_min(1e-6)
            Kc = polar(self.K)
            pi = torch.softmax(self.beta_k * (x @ Kc.conj().T).real / self.D, -1)
            if hard: pi = torch.nn.functional.one_hot(pi.argmax(1), pi.shape[1]).float()
            kap = pi.to(torch.complex64) @ Kc
            x2 = 0
            for j, d in enumerate(range(-3, 4)):
                idx = (ar + d).clamp(0, n - 1)
                x2 = x2 + self.lam2[j] * kap[idx][:, self.rho[j]] * oks[j]
            x2 = x2 / x2.abs().clamp_min(1e-6)
            K2c = polar(self.K2)
            pi2 = torch.softmax(self.beta_k2 * (x2 @ K2c.conj().T).real / self.D, -1)
            if hard: pi2 = torch.nn.functional.one_hot(pi2.argmax(1), pi2.shape[1]).float()
            out = kap + self.g2 * (pi2.to(torch.complex64) @ K2c)
            if unit: out = out / out.abs().clamp_min(1e-6)
            return out, pi
        return f

    def hard_ck(terms):
        p = orig_ck(terms); return torch.nn.functional.one_hot(p.argmax(1), p.shape[1]).float()

    def unit_gm(self, q):
        return orig_gm(self, q / q.abs().clamp_min(1e-6))

    def clean_core(c):
        logits, addr, gates, Dr, g = orig_core(c)
        return logits, m.R[logits.argmax(1)], gates, Dr, g

    saved = {}
    def zero(name):
        p = getattr(m, name); t = p.V if hasattr(p, 'V') else None
        if t is not None: saved[name] = t.data.clone(); t.data.zero_()
        else: saved[name] = (p.weight.data.clone(), p.bias.data.clone()); p.weight.data.zero_(); p.bias.data.zero_()
    def restore():
        for name, v in saved.items():
            p = getattr(m, name)
            if isinstance(v, tuple): p.weight.data.copy_(v[0]); p.bias.data.copy_(v[1])
            else: p.V.data.copy_(v)
        saved.clear()
        m.kinds, m.const_kind, m.core = orig_kinds, orig_ck, orig_core; Mo.GateMem.forward = orig_gm

    variants = ['base', 'hard-kinds', 'hard-ckinds', 'unit-kinds', 'unit-queries', 'clean-address'] + ['no-' + d for d in DRAW] + ['no-G1', 'no-G2', 'no-G3', 'no-G4', 'no-G5', 'no-gs']
    if a_.only: variants = [v for v in variants if v in a_.only.split(',')]
    res = {}
    # ---- how sharp the signals are (first 160 messages)
    with torch.no_grad():
      if not a_.no_signals:
          b = EV.batch(np.arange(0, min(160, EV.n)), "cpu")
          out = T.forward(m, b, want_cos=True)
          pi = out['pi']; kap = out['kap']; c = out['c']; rec = b['rec']; kind = rec[:, C_KIND]
          gate = (kind == K['CLOSE']) | (kind == K['OPEN'])
          tX = m.TX[c['xt']]; qs = c['ks'][:, m.qperm]
          q1 = tX * c['ko'] * qs * m.Zs(c['dpos']); q2 = tX * c['kprev'] * qs * m.Zs(c['dprev'])
          def att(mem, q):
              s = (q @ polar(mem.Q).conj().T).real / math.sqrt(m.D)
              al = torch.softmax(mem.beta * s, -1); top = al.max(1).values
              return dict(top_weight_mean=float(top.mean()), share_top_over_0_9=float((top > 0.9).float().mean()),
                          best_key_similarity_mean=float((s.max(1).values / (q.abs().pow(2).sum(1).sqrt())).mean() * 1.0),
                          beta=float(mem.beta))
          sharp = {'word kind posterior: mean of the largest probability': float(pi.max(1).values.mean()),
                   'word kind posterior: share of words with largest probability over 0.9': float((pi.max(1).values > 0.9).float().mean()),
                   'word kind posterior: share under 0.5': float((pi.max(1).values < 0.5).float().mean()),
                   'kind star modulus per dimension: mean, 5th and 95th percentile': [float(kap.abs().mean()), float(kap.abs().flatten().quantile(0.05)), float(kap.abs().flatten().quantile(0.95))],
                   'constellation kind posterior: mean of the largest probability': float(out['piY'].max(1).values.mean()),
                   'constellation kind posterior: share over 0.9': float((out['piY'].max(1).values > 0.9).float().mean()),
                   'gate memory G1 (opener, incoming) attention on gate records': att(m.G1, q1[gate]),
                   'gate memory G2 (previous member, incoming) attention on gate records': att(m.G2, q2[gate])}
          # the voted address against the named key star, on placements with a label
          key = ((kind == K['PLACE']) | (kind == K['CHILD'])) & (rec[:, C_LAB] >= 0) & (rec[:, C_LAB] < 16)
          Rg = m.R[rec[key, C_LAB].clamp(0, 15)]
          sim = (out['addr'][key] * Rg.conj()).real.sum(1) / m.D
          sharp['voted address against the label key star (placements): mean similarity'] = float(sim.mean())
          sharp['voted address: share with similarity over 0.5'] = float((sim > 0.5).float().mean())
          res['signals'] = sharp
          print(json.dumps(sharp, indent=1), flush=True)
    # ---- teacher forcing, every move of a message right, by class of message (message-class.json of this folder's data)
    mc = json.load(open(LOCAL_DATA + '/brainvss/rootcause/message-class.json')); texts = json.load(open(E + '/v3/fresh-f.texts.json'))
    cls = {}
    with torch.no_grad():
        for s0 in range(0, 0 if a_.no_signals else EV.n, 64):
            ms = np.arange(s0, min(EV.n, s0 + 64)); b = EV.batch(ms, 'cpu', evals=True)
            out = T.forward(m, b); right = T.record_right(out, b)
            qr = b['q_rec']; ok = torch.where(qr >= 0, right[qr.clamp_min(0)], torch.zeros_like(qr, dtype=torch.bool))
            bad = torch.zeros(b['nev']).index_add(0, b['q_ev'], (~ok).float())
            wrong = torch.zeros(b['nmsg']).index_add(0, b['ev_msg'], (bad > 0).float())
            for i, mi in enumerate(ms):
                c_ = cls.setdefault(mc[texts[mi]], [0, 0]); c_[0] += int(wrong[i] == 0); c_[1] += 1
    res['teacher forcing: messages with every move right, by class'] = {k: dict(right=v[0], n=v[1]) for k, v in sorted(cls.items())}
    print(json.dumps(res['teacher forcing: messages with every move right, by class'], indent=1), flush=True)
    for v in variants:
        restore()
        if v == 'hard-kinds': m.kinds = kinds_v(hard=True)
        elif v == 'unit-kinds': m.kinds = kinds_v(unit=True)
        elif v == 'hard-ckinds': m.const_kind = hard_ck
        elif v == 'unit-queries': Mo.GateMem.forward = unit_gm
        elif v == 'clean-address': m.core = clean_core
        elif v.startswith('no-G') or v == 'no-gs': zero(v[3:])
        elif v.startswith('no-'):
            d = DRAW.index(v[3:]); saved['g'] = (m.g.weight.data.clone(), m.g.bias.data.clone()); m.g.bias.data[d] = -1e9
        r = T.evaluate(m, EV, 'cpu', bs=64, limit=a_.limit)
        rr = r['records']
        res[v] = {'close gate, label close': rr['CLOSE, gold close'], 'close gate, label stay': rr['CLOSE, gold stay'], 'close gate': rr['CLOSE | all'],
                  'open gate, label none': rr['OPEN, gold none'], 'open gate, label opens': rr['OPEN, gold opens'], 'open gate': rr['OPEN | all'],
                  'word key': rr['PLACE | all'], 'closed wire place or aside': rr['CHILD | all'], 'close atoms': rr['FORM | all'],
                  'all moves': r['moves (as rVSS counts decisions)']['all | all'], 'messages with every move right': r['messages with every move right'],
                  'mean per-wire cosine': r['mean per-wire cos']}
        x = res[v]
        print('%-14s close %.4f (close %.4f stay %.4f) open %.4f (none %.4f opens %.4f) key %.4f child %.4f moves %.4f msgs %.4f cos %.4f' % (
            v, x['close gate']['acc'], x['close gate, label close']['acc'], x['close gate, label stay']['acc'], x['open gate']['acc'], x['open gate, label none']['acc'],
            x['open gate, label opens']['acc'], x['word key']['acc'], x['closed wire place or aside']['acc'], x['all moves']['acc'], x['messages with every move right']['acc'],
            x['mean per-wire cosine']), flush=True)
        json.dump(res, open(a_.out, 'w'), indent=1)
    restore()


if __name__ == '__main__':
    main()
