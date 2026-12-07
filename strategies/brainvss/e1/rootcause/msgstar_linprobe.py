"""brainVSS E1 --msg-star, the direct probe: do the whole-message context stars predict the decisions the frozen model gets
wrong, read straight into each decision (not through the kinds)? (RUNS.md, "Whole-message context")

Frozen model, teacher forcing, CPU only. For every PLACE (a word's key), CLOSE, OPEN and FORM record of a training sample
and of the dev split (msgs[:, 8] == 1), the frozen logits and the context stars of the record's word (model.msg_context:
the word placed for PLACE, the incoming word for the gates, the word after the close for FORM) are dumped; then a
zero-start correction logits + b[X type] + Re(F . conj(U)) is fitted on the training sample (Adam, L2) and dev errors
are counted, fixed / broken against the frozen model, per decision and per error group. Feature sets:
  none   only the bias per X type (a recalibration control)
  local3 right and left context capped at 3 words (what the kind window already spans)
  full   right and left context over the whole message and the message star

  python msgstar_linprobe.py dump <run dir> <records prefix> <out dir> [--n 4000] [--threads 8]
  python msgstar_linprobe.py fit <out dir> [--l2 1e-3] [--epochs 8]
CPU only (CUDA_VISIBLE_DEVICES="")."""
import os as _os, sys as _sys
_sys.path.insert(0, _os.path.join(_os.path.dirname(_os.path.abspath(__file__)), '../../../../lib'))
from local_paths import RUNS  # noqa: E402  (lib/local_paths.py: the local data and runs folders)
import argparse, json, os, sys, time
os.environ['CUDA_VISIBLE_DEVICES'] = ''
import numpy as np, torch, torch.nn as nn
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, os.path.dirname(HERE)); sys.path.insert(0, HERE)
import train as T
from plateau import MapData
from msgstar_probe import build
from prep import K, KEYS, XT, OPEN_LAB, C_KIND, C_LAB, C_XT, C_STOK, C_CUR

DEC = ('PLACE', 'CLOSE', 'OPEN', 'FORM')


def dump(a):
    D = MapData(a.records); torch.set_num_threads(a.threads)
    ck = torch.load(os.path.join(a.run, 'model.pt'), map_location='cpu', weights_only=False)
    m = build(ck, D, True, 0.8, 0); m.eval()
    sets = {'dev': np.nonzero(D.msgs[:, 8] == 1)[0],
            'train': np.sort(np.random.default_rng(20261201).permutation(np.nonzero(D.msgs[:, 8] == 0)[0])[:a.n])}
    os.makedirs(a.out, exist_ok=True)
    for name, ms in sets.items():
        R = {d: {k: [] for k in ('z', 'lab', 'tok', 'xt', 'len')} for d in DEC}; Ff, Fl = [], []; t0 = 0
        with torch.no_grad():
            for s in range(0, len(ms), 64):
                bm = ms[s:s + 64]; b = D.batch(bm, 'cpu'); o = T.forward(m, b, want_cos=False)
                wid, left, right, ga = b['wid'], b['left'], b['right'], b['ga']
                m.msg_max = 0; Ff.append(m.msg_context(wid, left, right, ga).permute(1, 0, 2).reshape(len(wid), -1))
                m.msg_max = 3; Fl.append(m.msg_context(wid, left, right, ga)[:2].permute(1, 0, 2).reshape(len(wid), -1)); m.msg_max = 0
                rec = b['rec']; kind = rec[:, C_KIND]; lab = rec[:, C_LAB]; ln = torch.as_tensor(D.msgs[bm, 1] - 1)[b['rmsg']]
                fr = o['form_idx']
                for d in DEC:
                    if d == 'FORM': idx = fr; z = o['form']; tok = rec[idx, C_CUR]
                    else:
                        idx = torch.nonzero((kind == K[d]) & (lab >= 0))[:, 0]
                        z = {'PLACE': o['logits'], 'CLOSE': o['gates'][:, :1], 'OPEN': o['open']}[d][idx]
                        tok = rec[idx, C_STOK if d == 'PLACE' else C_CUR]
                    if d == 'FORM': keep = lab[idx] >= 0; idx, z, tok = idx[keep], z[keep], tok[keep]
                    R[d]['z'].append(z.clamp_min(-1e4)); R[d]['lab'].append(lab[idx]); R[d]['tok'].append(tok + t0)
                    R[d]['xt'].append(rec[idx, C_XT]); R[d]['len'].append(ln[idx])
                t0 += len(wid)
        def c2r(x): return torch.view_as_real(torch.cat(x)).flatten(1).half().numpy()
        np.save(os.path.join(a.out, name + '.full.npy'), c2r(Ff)); np.save(os.path.join(a.out, name + '.local3.npy'), c2r(Fl))
        np.savez(os.path.join(a.out, name + '.dec.npz'), **{d + '.' + k: torch.cat(v).numpy() for d in DEC for k, v in R[d].items()})
        print(name, 'tokens', t0, {d: len(torch.cat(R[d]['lab'])) for d in DEC}, flush=True)


def fit(a):
    torch.set_num_threads(a.threads); torch.manual_seed(1)
    tr, dv = np.load(os.path.join(a.out, 'train.dec.npz')), np.load(os.path.join(a.out, 'dev.dec.npz'))
    res = {}
    for fs in ('none', 'local3', 'full'):
        Ft = None if fs == 'none' else np.load(os.path.join(a.out, 'train.%s.npy' % fs), mmap_mode='r')
        Fd = None if fs == 'none' else np.load(os.path.join(a.out, 'dev.%s.npy' % fs), mmap_mode='r')
        for d in DEC:
            z, lab, tok, xt = (torch.as_tensor(tr[d + '.' + k]) for k in ('z', 'lab', 'tok', 'xt'))
            zd, labd, tokd, xtd, lnd = (torch.as_tensor(dv[d + '.' + k]) for k in ('z', 'lab', 'tok', 'xt', 'len'))
            bin_ = d == 'CLOSE'; nout = z.shape[1]
            b = nn.Parameter(torch.zeros(5, nout)); ps = [b]
            if fs != 'none':
                X = torch.as_tensor(np.asarray(Ft[tok.numpy()], np.float32)); Xd = torch.as_tensor(np.asarray(Fd[tokd.numpy()], np.float32))
                U = nn.Parameter(torch.zeros(X.shape[1], nout)); ps.append(U)
            opt = torch.optim.Adam(ps, lr=a.lr); n = len(lab)
            def logits(zz, xx, tt, XX):
                c = b[xx] + (XX @ U / np.sqrt(XX.shape[1] / 2) if fs != 'none' else 0)
                return zz + c
            def loss_of(lg, y):
                if bin_: return nn.functional.binary_cross_entropy_with_logits(lg[:, 0], y.float())
                return nn.functional.cross_entropy(lg, y)
            for ep in range(a.epochs):
                perm = torch.randperm(n)
                for s in range(0, n, 4096):
                    i = perm[s:s + 4096]
                    lg = logits(z[i], xt[i], tok[i], X[i] if fs != 'none' else None)
                    l = loss_of(lg, lab[i]) + (a.l2 * U.pow(2).sum() if fs != 'none' else 0)
                    opt.zero_grad(); l.backward(); opt.step()
            with torch.no_grad():
                lg = logits(zd, xtd, tokd, Xd if fs != 'none' else None)
                pn = (lg[:, 0] > 0).long() if bin_ else lg.argmax(1)
                p0 = (zd[:, 0] > 0).long() if bin_ else zd.argmax(1)
            r0, rn = p0 == labd, pn == labd
            grp = {'all': torch.ones_like(r0)}
            if d == 'PLACE':
                ki = lambda s: KEYS.index(s)
                grp['auxiliary/verb gold'] = (labd == ki('auxiliary')) | (labd == ki('verb'))
                grp['nominal head/dependent gold'] = ((labd == ki('head')) | (labd == ki('dependent'))) & (xtd == 0)
            if d == 'OPEN': grp['gold clause or nominal'] = (labd == OPEN_LAB.index('clause')) | (labd == OPEN_LAB.index('nominal'))
            if d in ('CLOSE', 'FORM'):
                grp['in a nominal'] = xtd == 0; grp['in a clause'] = xtd == 3; grp['in a relation'] = xtd == 1
            grp['message 21+ words'] = lnd >= 21
            for g, mk in grp.items():
                res['%s | %s | %s' % (fs, d, g)] = dict(n=int(mk.sum()), frozen=int((~r0 & mk).sum()), errors=int((~rn & mk).sum()),
                                                       fixed=int((~r0 & rn & mk).sum()), broken=int((r0 & ~rn & mk).sum()))
                print(fs, d, g, res['%s | %s | %s' % (fs, d, g)], flush=True)
    json.dump(dict(args=vars(a), table=res), open(os.path.join(a.out, 'fit-l2%g.json' % a.l2), 'w'), indent=1)


if __name__ == '__main__':
    ap = argparse.ArgumentParser(); sp = ap.add_subparsers(dest='cmd')
    p = sp.add_parser('dump'); p.add_argument('run'); p.add_argument('records'); p.add_argument('out'); p.add_argument('--n', type=int, default=4000)
    p.add_argument('--threads', type=int, default=8)
    p = sp.add_parser('fit'); p.add_argument('out'); p.add_argument('--l2', type=float, default=1e-3); p.add_argument('--epochs', type=int, default=8)
    p.add_argument('--lr', type=float, default=0.003); p.add_argument('--threads', type=int, default=8)
    a = ap.parse_args(); {'dump': dump, 'fit': fit}[a.cmd](a)
