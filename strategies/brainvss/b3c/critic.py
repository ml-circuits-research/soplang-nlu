"""brainVSS B3c: the constellation critic, P(real | group star, context star, size features), and its controls.

  python critic.py <groups dir> <out dir> [--variants vsa-mlp,bow-mlp,...] [--seeds 1,2,3] [--epochs 4]

Inputs per group (groups.py): the group star and the context star as D = 1024 phases each, given to the classifier as
cos and sin (4,096 reals), plus the 8 size features (log(1 + x)). Variants:
  vsa-mlp     the critic: one hidden layer of 256 ReLU units over [group star, context star, sizes] -> one logit
              (4,104 x 256 + 256 + 256 + 1 = 1,051,137 weights)
  bow-mlp     the control of DESIGN B3c: the same classifier over bags of word stars without binding (no keys, no
              order, no positions), same sizes
  size-mlp    the same classifier over the size features alone (8 x 256 + 256 + 257 = 2,561 weights)
  vsa-lr, bow-lr   logistic regression over the same inputs (4,105 weights)
Training: the groups of every message not in fresh f; 3% of those messages (by message index) are a development set
that picks the epoch (lowest loss); binary cross-entropy, unweighted (so P is calibrated to the generated mix),
Adam lr 1e-3, batch 1,024. Measurement: fresh f only (never used for any choice).
Output: out/<variant>-s<seed>/{model.pt, fresh.npy (P per fresh-f group), result.json}.
"""
import argparse, glob, json, os, time
import numpy as np, torch
import torch.nn as nn

KINDS = ['pos', 'rejected', 'add', 'remove', 'merge', 'split', 'random']


def load(gdir, names):
    shards = sorted(glob.glob(os.path.join(gdir, 'shard*.meta.npy')))
    out = {}
    for k in names + ['size', 'meta']:
        out[k] = np.concatenate([np.load(s.replace('meta.npy', k + '.npy'), mmap_mode='r') for s in shards])
    return out


class Critic(nn.Module):
    def __init__(self, nin, hidden):
        super().__init__()
        self.net = nn.Sequential(nn.Linear(nin, hidden), nn.ReLU(), nn.Linear(hidden, 1)) if hidden else nn.Linear(nin, 1)

    def forward(self, x):
        return self.net(x).squeeze(-1)


def features(stars, size, idx, dev):
    """stars: list of uint8 tensors on dev (N x D); size: float tensor (N x 8)"""
    parts = []
    for s in stars:
        a = s[idx].float() * (2 * np.pi / 256) - np.pi
        parts += [torch.cos(a), torch.sin(a)]
    parts.append(size[idx])
    return torch.cat(parts, 1)


def auc(p, y):
    """Mann-Whitney AUC with ties: P(score of a positive > score of a negative)"""
    p = np.asarray(p, np.float64); y = np.asarray(y, bool)
    npos, nneg = y.sum(), (~y).sum()
    if not npos or not nneg: return None
    order = np.argsort(p, kind='mergesort'); ranks = np.empty(len(p)); sp = p[order]
    i = 0; r = np.arange(1, len(p) + 1, dtype=np.float64)
    # average ranks of ties
    uniq, start, cnt = np.unique(sp, return_index=True, return_counts=True)
    avg = start + (cnt + 1) / 2.0
    ranks[order] = np.repeat(avg, cnt)
    return float((ranks[y].sum() - npos * (npos + 1) / 2) / (npos * nneg))


def measure(p, meta):
    kind, depth, area = meta[:, 1], meta[:, 2], meta[:, 4]
    pos = kind == 0
    res = {'groups': int(len(p)), 'positives': int(pos.sum()), 'auc all': auc(p, pos),
           'auc all but random': auc(p[kind != 6], pos[kind != 6])}
    res['auc by kind'] = {}
    for k in range(1, len(KINDS)):
        sel = pos | (kind == k)
        res['auc by kind'][KINDS[k]] = {'negatives': int((kind == k).sum()), 'auc': auc(p[sel], pos[sel])}
    sel = pos | (kind == 2) | (kind == 3)
    res['auc by kind']['add+remove'] = {'negatives': int(((kind == 2) | (kind == 3)).sum()), 'auc': auc(p[sel], pos[sel])}
    res['auc by depth'] = {}
    for d in sorted(set(depth.tolist())):
        if d == 0: continue
        dd = '>=5' if d >= 5 else str(d)
        sel = (np.minimum(depth, 5) == min(d, 5)) & (kind != 6)
        if dd in res['auc by depth']: continue
        res['auc by depth'][dd] = {'positives': int((sel & pos).sum()), 'negatives': int((sel & ~pos).sum()), 'auc': auc(p[sel], pos[sel])}
    res['auc by area'] = {name: auc(p[area == v], pos[area == v]) for v, name in ((0, 'webmeet'), (1, 'general'))}
    bins = np.linspace(0, 1, 11); cal = []
    for lo, hi in zip(bins[:-1], bins[1:]):
        sel = (p >= lo) & ((p < hi) if hi < 1 else (p <= hi))
        if sel.sum(): cal.append({'bin': '%.1f-%.1f' % (lo, hi), 'groups': int(sel.sum()), 'mean P': round(float(p[sel].mean()), 4), 'observed real': round(float(pos[sel].mean()), 4)})
    res['calibration'] = cal
    res['ece'] = round(float(sum(c['groups'] * abs(c['mean P'] - c['observed real']) for c in cal) / len(p)), 4)
    res['brier'] = round(float(np.mean((p - pos) ** 2)), 4)
    return res


def run(variant, seed, data, out, epochs, dev):
    torch.manual_seed(seed); np.random.seed(seed)
    feat, form = variant.split('-')
    names = {'vsa': ['g', 'c'], 'bow': ['bg', 'bc'], 'size': []}[feat]
    meta = data['meta']; heldout = meta[:, 3] == 1
    devmsg = (meta[:, 0] % 100) < 3
    tr = np.nonzero(~heldout & ~devmsg)[0]; dv = np.nonzero(~heldout & devmsg)[0]; fr = np.nonzero(heldout)[0]
    stars = [torch.from_numpy(np.ascontiguousarray(data[k])).to(dev) for k in names]
    size = torch.from_numpy(np.asarray(data['size'], np.float32)).to(dev)
    y = torch.from_numpy((meta[:, 1] == 0).astype(np.float32)).to(dev)
    nin = 2 * 1024 * len(names) + size.shape[1]
    model = Critic(nin, 256 if form == 'mlp' else 0).to(dev)
    nparam = sum(p.numel() for p in model.parameters())
    opt = torch.optim.Adam(model.parameters(), lr=1e-3)
    lossf = nn.BCEWithLogitsLoss()
    def predict(ix):
        model.eval(); ps = []
        with torch.no_grad():
            for s in range(0, len(ix), 8192):
                b = torch.from_numpy(ix[s:s + 8192]).to(dev)
                ps.append(torch.sigmoid(model(features(stars, size, b, dev))))
        model.train(); return torch.cat(ps)
    best, best_state, log = 1e9, None, []
    t0 = time.time()
    for ep in range(epochs):
        perm = np.random.permutation(tr)
        for s in range(0, len(perm), 1024):
            b = torch.from_numpy(perm[s:s + 1024]).to(dev)
            loss = lossf(model(features(stars, size, b, dev)), y[b])
            opt.zero_grad(); loss.backward(); opt.step()
        pd = predict(dv).clamp(1e-6, 1 - 1e-6); yd = y[torch.from_numpy(dv).to(dev)]
        dl = float(-(yd * pd.log() + (1 - yd) * (1 - pd).log()).mean())
        dauc = auc(pd.cpu().numpy(), yd.cpu().numpy() > 0.5)
        log.append({'epoch': ep + 1, 'dev loss': round(dl, 4), 'dev auc': round(dauc, 4), 'seconds': round(time.time() - t0)})
        print(variant, seed, log[-1], flush=True)
        if dl < best: best = dl; best_state = {k: v.detach().clone() for k, v in model.state_dict().items()}
    model.load_state_dict(best_state)
    pf = predict(fr).cpu().numpy()
    res = {'variant': variant, 'seed': seed, 'parameters': nparam, 'inputs': nin, 'train groups': int(len(tr)),
           'dev groups': int(len(dv)), 'log': log, 'fresh f': measure(pf, np.asarray(meta[fr]))}
    od = os.path.join(out, '%s-s%d' % (variant, seed)); os.makedirs(od, exist_ok=True)
    torch.save({'state': best_state, 'nin': nin, 'hidden': 256 if form == 'mlp' else 0, 'variant': variant}, os.path.join(od, 'model.pt'))
    np.save(os.path.join(od, 'fresh.npy'), pf)
    json.dump(res, open(os.path.join(od, 'result.json'), 'w'), indent=1)
    fm = res['fresh f']
    print(variant, seed, 'fresh f auc', round(fm['auc all'], 4), {k: round(v['auc'], 4) for k, v in fm['auc by kind'].items()}, flush=True)
    del stars, size, y, model
    if dev == 'cuda': torch.cuda.empty_cache()


def main():
    ap = argparse.ArgumentParser(); ap.add_argument('groups'); ap.add_argument('out')
    ap.add_argument('--variants', default='vsa-mlp,bow-mlp,size-mlp,vsa-lr,bow-lr')
    ap.add_argument('--seeds', default='1'); ap.add_argument('--epochs', type=int, default=4)
    a = ap.parse_args()
    dev = 'cuda' if torch.cuda.is_available() else 'cpu'
    vs = a.variants.split(',')
    need = sorted({k for v in vs for k in {'vsa': ['g', 'c'], 'bow': ['bg', 'bc'], 'size': []}[v.split('-')[0]]})
    data = load(a.groups, need)
    for v in vs:
        for s in [int(x) for x in a.seeds.split(',')]:
            run(v, s, data, a.out, a.epochs, dev)


if __name__ == '__main__':
    main()
