"""brainVSS E1d step 2: the small two-way attachment scorer, trained on the boundaries attach.py extracted from training
messages (E1's training set, every 8th message, dev split and fresh f left out), measured on the dev split and on fresh f
against E1c's own decisions at the same boundaries.

Scorer: for each destination d in {X (the nominal), H (its holder)}, s(d) = MLP([d's evidence, shared evidence, lexical
embeddings of d's head and opener and of the incoming and next word]); P(H) = softmax(s(X), s(H))[H]; loss: two-way
cross-entropy. Inputs:
  e1c    E1c's evidence (attach.py: Xn/Hn, Sn and the lexical ids)
  rvss   the same plus rVSS's extra evidence (Xr/Hr, Sr: stations, last closed wire, held-aside items)
  rvss-no-<group>   ablations of the rVSS input (stations / last / held)
Baselines on the same boundaries: E1c's close gate (closes = holder), E1c's two whole paths (attach.py path_scores).
Hidden 64, ReLU, Adam 1e-3, batch 512, up to 12 epochs, the epoch chosen on 10% of the training messages; 3 seeds.

  python attach_fit.py <attach dir> <out.json> [--inputs e1c,rvss,...] [--seeds 1,2,3]
Writes <out.json>, and for each input set the seed-1 model (<attach dir>/scorer-<inputs>.pt) and its per-boundary
score differences s(H) - s(X) on dev and fresh f (<attach dir>/scores-<inputs>-<set>.npy).
"""
import argparse, glob, json, os
import numpy as np, torch, torch.nn as nn

LEX = (1 << 14) + 1
# rVSS extra evidence: per destination Xr/Hr = [stations of head 25, of opener 25, held at its level 1, last closed is its child 1];
# shared Sr = [stations of s, s+1, s+2, next content word 4*25, last closed wire 4+17+4, held items by type 4]
GROUPS = {'stations': (list(range(0, 50)), list(range(0, 100))), 'last': ([51], list(range(100, 125))), 'held': ([50], list(range(125, 129)))}


def load(files):
    zs = [np.load(f) for f in files]
    out = {k: np.concatenate([z[k] for z in zs]) for k in zs[0].files}
    # message ids made unique across shards
    if len(zs) > 1:
        off, msg = 0, []
        for z in zs: msg.append(z['msg'] + off); off += int(z['msg'].max()) + 1 if len(z['msg']) else 0
        out['msg'] = np.concatenate(msg)
    return out


class Scorer(nn.Module):
    def __init__(self, nd, ns, emb=8, hid=64):
        super().__init__()
        self.E = nn.Embedding(LEX, emb)
        self.f = nn.Sequential(nn.Linear(nd + ns + 4 * emb, hid), nn.ReLU(), nn.Linear(hid, 1))
    def one(self, dn, dl, sn, sl):
        e = self.E(torch.cat([dl, sl], 1)).flatten(1)
        return self.f(torch.cat([dn, sn, e], 1))[:, 0]
    def forward(self, b):
        return self.one(b['Xn'], b['Xl'], b['Sn'], b['Sl']), self.one(b['Hn'], b['Hl'], b['Sn'], b['Sl'])


def inputs(z, how):
    Xn, Hn, Sn = z['Xn'], z['Hn'], z['Sn']
    if how.startswith('rvss'):
        Xr, Hr, Sr = z['Xr'].copy(), z['Hr'].copy(), z['Sr'].copy()
        if how.startswith('rvss-no-'):
            dg, sg = GROUPS[how[len('rvss-no-'):]]
            Xr[:, dg] = 0; Hr[:, dg] = 0; Sr[:, sg] = 0
        Xn = np.concatenate([Xn, Xr], 1); Hn = np.concatenate([Hn, Hr], 1); Sn = np.concatenate([Sn, Sr], 1)
    t = lambda a, dt=torch.float32: torch.as_tensor(a, dtype=dt)
    return {'Xn': t(Xn), 'Hn': t(Hn), 'Sn': t(Sn), 'Xl': t(z['Xl'], torch.long), 'Hl': t(z['Hl'], torch.long), 'Sl': t(z['Sl'], torch.long),
            'y': t((z['k'] > 0).astype(np.int64), torch.long)}


def sub(b, idx):
    return {k: v[idx] for k, v in b.items()}


def diff(model, b):
    with torch.no_grad():
        sx, sh = model(b)
    return (sh - sx).numpy()


def measures(pred_h, z):
    y = z['k'] > 0
    right = pred_h == y
    return {'boundaries': int(len(y)), 'right %': round(100 * right.mean(), 2),
            'right % where gold stays in the nominal': round(100 * right[~y].mean(), 2), 'right % where gold goes to the holder': round(100 * right[y].mean(), 2),
            'wrong': int((~right).sum()), 'wrong, gold stays (premature close)': int((~right & ~y).sum()), 'wrong, gold to holder (missed close)': int((~right & y).sum())}


def paired(a, b, z):
    y = z['k'] > 0; ra, rb = a == y, b == y
    return {'scorer right, E1c gate wrong': int((ra & ~rb).sum()), 'scorer wrong, E1c gate right': int((~ra & rb).sum())}


def main():
    ap = argparse.ArgumentParser(); ap.add_argument('dir'); ap.add_argument('out')
    ap.add_argument('--inputs', default='e1c,rvss'); ap.add_argument('--seeds', default='1,2,3'); ap.add_argument('--epochs', type=int, default=12)
    a = ap.parse_args()
    torch.set_num_threads(3)
    tr = load(sorted(glob.glob(os.path.join(a.dir, 'train-*.npz')))); dv = load([os.path.join(a.dir, 'dev.npz')]); ff = load([os.path.join(a.dir, 'fresh-f.npz')])
    res = {'boundaries': {'train': int(len(tr['k'])), 'dev': int(len(dv['k'])), 'fresh f': int(len(ff['k']))},
           'gold to the holder %': {'train': round(100 * (tr['k'] > 0).mean(), 1), 'dev': round(100 * (dv['k'] > 0).mean(), 1), 'fresh f': round(100 * (ff['k'] > 0).mean(), 1)}}
    for name, z in (('dev', dv), ('fresh f', ff)):
        res.setdefault('E1c close gate', {})[name] = measures(z['g'] > 0, z)
        res.setdefault('E1c whole paths', {})[name] = measures(z['pH'] > z['pX'], z)
    rng = np.random.default_rng(0)
    msgs = np.unique(tr['msg']); val_m = set(rng.choice(msgs, size=len(msgs) // 10, replace=False).tolist())
    vmask = np.array([m in val_m for m in tr['msg']])
    for how in a.inputs.split(','):
        B = inputs(tr, how); Bt, Bv = sub(B, np.nonzero(~vmask)[0]), sub(B, np.nonzero(vmask)[0])
        Bd, Bf = inputs(dv, how), inputs(ff, how)
        per = []
        for seed in [int(s) for s in a.seeds.split(',')]:
            torch.manual_seed(seed); np.random.seed(seed)
            m = Scorer(B['Xn'].shape[1], B['Sn'].shape[1]); opt = torch.optim.Adam(m.parameters(), lr=1e-3)
            best, best_state, n = -1, None, len(Bt['y'])
            for ep in range(a.epochs):
                m.train()
                for i in np.array_split(np.random.permutation(n), max(1, n // 512)):
                    b = sub(Bt, torch.as_tensor(i)); sx, sh = m(b)
                    loss = nn.functional.cross_entropy(torch.stack([sx, sh], 1), b['y']); opt.zero_grad(); loss.backward(); opt.step()
                m.eval(); acc = float(((diff(m, Bv) > 0) == Bv['y'].numpy().astype(bool)).mean())
                if acc > best: best, best_state, best_ep = acc, {k: v.clone() for k, v in m.state_dict().items()}, ep
            m.load_state_dict(best_state)
            r = {'seed': seed, 'epoch chosen': best_ep, 'train-val right %': round(100 * best, 2)}
            for name, b, z in (('dev', Bd, dv), ('fresh f', Bf, ff)):
                d = diff(m, b); r[name] = measures(d > 0, z); r[name]['paired with the E1c gate'] = paired(d > 0, z['g'] > 0, z)
                if seed == 1: np.save(os.path.join(a.dir, f'scores-{how}-{name.replace(" ", "-")}.npy'), d)
            if seed == 1: torch.save({'state': best_state, 'how': how, 'nd': B['Xn'].shape[1], 'ns': B['Sn'].shape[1]}, os.path.join(a.dir, f'scorer-{how}.pt'))
            per.append(r); print(how, json.dumps(r), flush=True)
        res['scorer: ' + how] = {'seeds': per, 'mean right % dev': round(float(np.mean([r['dev']['right %'] for r in per])), 2),
                                 'mean right % fresh f': round(float(np.mean([r['fresh f']['right %'] for r in per])), 2)}
    json.dump(res, open(a.out, 'w'), indent=1); print(json.dumps({k: v for k, v in res.items() if not k.startswith('scorer')}, indent=1))


if __name__ == '__main__':
    main()
