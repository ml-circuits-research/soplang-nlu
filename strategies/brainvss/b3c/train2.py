"""brainVSS B3c v2: the span critic trained over whole groupings (structured hinge loss with loss-augmented chart
decoding in the loop, as Stern, Andreas and Klein 2017 and Kitaev and Klein 2018), exact chart decoding.

  python train2.py <data prefix> <out dir> --runs name:opts[;name:opts...]
    opts (comma-separated): loss=hinge|bce, aux=<weight of the per-span BCE beside the hinge>, epochs=N, jw=<weight of
    a message whose label a judge accepted (needs data from prep2.py with accepted-by.json)>,
    init=<run dir with model.pt> | init=v1:<v1 critic run dir>, feat=vsa|vsa2|bow, seed=N, lr=x, hidden=N

Span stars (every contiguous span [i, j] of a message; B1's word stars f(w), T_word, exact positions Z^d, D = 1024).
Unlike v1, a span's star does not depend on the groups chosen inside it, so the chart is exact:
  group    phase( sum_{p=i..j} T_word Z^(p-i) f(w_p) [+ V_cap T_word Z^(p-i)]  +  sum_{gaps g=i+1..j} T_mark Z^(g-1/2-i) f(mark) )
  context  phase( words left of i at Z^(p-i), right of j at Z^(p-j), marks the same way,
                  + T_bos Z^(-1-i) + T_eos Z^(n-j) )   (the message's two edges, so a context is never empty and the
                  distance to each edge is in it: the remedy for whole-message spans scored with an empty context)
  control (feat=bow): the same sums with no position and no binding (the edges as two fixed terms)
  feat=vsa2: also the group read from its right edge, phase(sum ... Z^(p - j) ...), so the last word sits at a fixed
           place as the first does (span parsers read both fenceposts)
  sizes    log(1 + x) of span words, words left, words right, message words
All of it from prefix sums over the message (a span's sum is a difference of two prefix sums, rotated by Z^-i).
Critic: MLP 4,100 -> 256 ReLU -> 1 logit s(i, j) (1,050,113 weights).

Decoding (exact, `decode`): the set of spans that are nested or disjoint, with every word inside some chosen span at
the top, with the largest sum of s; inside a chosen span, words not in a chosen sub-span are its own words. Dynamic
programming over (start, end) by width: G(i, e) the best cover of [i, e) by pieces that are not [i, e) itself (a word
left as an own word, or a chosen span); V(i, e) = s + G; P(i, e) = max(G, V); top: chosen spans only.

Losses: hinge (per message): max(0, max_T [score(T) + Hamming(T, T*)] - score(T*)), the max found by decoding with
s + 1 - 2 [span in T*] (Hamming loss over spans decomposes over spans); bce: binary cross-entropy of every span (label:
in T*); aux = weight of the bce beside the hinge. Trained on the messages whose label groups are all contiguous (the
label T* is then a set of spans), out of fresh f and out of the development split (line % 100 < 3). The epoch kept is
the one with the best exact grouping on the development messages (never fresh f).
"""
import argparse, json, os, sys, time
import numpy as np, torch
import torch.nn as nn
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.dirname(HERE))
from stars import seeded

D = 1024
NEG = -1e18


# ---------------------------------------------------------------- data and span stars
class Data:
    def __init__(self, prefix, dev):
        z = np.load(prefix + '.npz')
        self.msgs, self.toks, self.caps, self.gaps, self.spans = z['msgs'], z['toks'], z['caps'], z['gaps'], z['spans']
        self.fresh = json.load(open(prefix + '.fresh.json'))
        self.dev = dev
        ang = lambda s: torch.as_tensor(np.angle(seeded(s, D)).astype(np.float32))
        self.W = torch.as_tensor(z['W']).to(dev); self.M = torch.as_tensor(z['M']).to(dev)
        self.c = {k: ang('sop-stars-v1:' + k).to(dev) for k in ('type:word', 'type:mark', 'value:capital', 'type:bos', 'type:eos')}
        self.phi = ang('sop-stars-v1:position').to(dev)
        m = self.msgs
        self.train_ix = np.nonzero((m[:, 6] == 0) & (m[:, 5] % 100 >= 3) & (m[:, 8] == 1))[0]
        self.dev_ix = np.nonzero((m[:, 6] == 0) & (m[:, 5] % 100 < 3))[0]
        self.fresh_ix = np.nonzero((m[:, 6] == 1) & (m[:, 9] == 1))[0]

    def gold(self, k):
        s0, ns = self.msgs[k, 3], self.msgs[k, 4]
        return {(int(i), int(j)) for i, j in self.spans[s0:s0 + ns]}

    def batches(self, ix, max_spans=24000, max_msgs=256, shuffle=None):
        n = self.msgs[ix, 1]; order = ix[np.argsort(n, kind='stable')]
        out, cur, cs = [], [], 0
        for k in order:
            s = self.msgs[k, 1] * (self.msgs[k, 1] + 1) // 2
            if cur and (cs + s > max_spans or len(cur) >= max_msgs): out.append(cur); cur, cs = [], 0
            cur.append(k); cs += s
        if cur: out.append(cur)
        if shuffle is not None: shuffle.shuffle(out)
        return out

    def features(self, ks, feat):
        """all spans of messages ks: (X [S x 4100], list of (k, n, offset into S))"""
        dev = self.dev; c = self.c; phi = self.phi
        t0s, ns, g0s = self.msgs[ks, 0], self.msgs[ks, 1], self.msgs[ks, 2]
        tid = np.concatenate([np.arange(a, a + n) for a, n in zip(t0s, ns)])
        pos = np.concatenate([np.arange(n) for n in ns])
        gid = np.concatenate([np.arange(a, a + n + 1) for a, n in zip(g0s, ns)])
        gpos = np.concatenate([np.arange(n + 1) for n in ns]) - 0.5
        T = torch.as_tensor; f32 = lambda x: T(np.asarray(x, np.float32)).to(dev)
        words = T(self.toks[tid]).to(dev); cap = f32(self.caps[tid])[:, None]
        marks = self.gaps[gid]; mk = f32(marks >= 0)[:, None]; mids = T(np.maximum(marks, 0)).to(dev)
        pos_on = feat in ('vsa', 'vsa2')
        if pos_on:
            pw = f32(pos)[:, None] * phi[None]; pg = f32(gpos)[:, None] * phi[None]
        else:
            pw = torch.zeros(len(pos), 1, device=dev); pg = torch.zeros(len(gpos), 1, device=dev)
        aw = c['type:word'][None] * pos_on + self.W[words] + pw
        ac = (c['value:capital'] + c['type:word'] * pos_on)[None] + pw
        am = c['type:mark'][None] * pos_on + self.M[mids] + pg
        Wr = torch.cos(aw) + cap * torch.cos(ac); Wi = torch.sin(aw) + cap * torch.sin(ac)
        Mr = mk * torch.cos(am); Mi = mk * torch.sin(am)
        z = torch.zeros(1, D, device=dev)
        PWr, PWi = torch.cat([z, Wr.cumsum(0)]), torch.cat([z, Wi.cumsum(0)])
        PMr, PMi = torch.cat([z, Mr.cumsum(0)]), torch.cat([z, Mi.cumsum(0)])
        # spans
        I, J, tb, gb, nb, info, off = [], [], [], [], [], [], 0
        tstart = np.concatenate([[0], np.cumsum(ns)[:-1]]); gstart = np.concatenate([[0], np.cumsum(ns + 1)[:-1]])
        for k, n, a, g in zip(ks, ns, tstart, gstart):
            ii, jj = np.triu_indices(n)
            I.append(ii); J.append(jj); tb.append(np.full(len(ii), a)); gb.append(np.full(len(ii), g)); nb.append(np.full(len(ii), n))
            info.append((k, n, off)); off += len(ii)
        I, J, tb, gb, nb = [np.concatenate(x) for x in (I, J, tb, gb, nb)]
        L = lambda x: T(x).to(dev)
        def rng(Pr, Pi, a, b): return Pr[L(b)] - Pr[L(a)], Pi[L(b)] - Pi[L(a)]
        gr, gi = rng(PWr, PWi, tb + I, tb + J + 1); hr, hi = rng(PMr, PMi, gb + I + 1, gb + J + 1); gr, gi = gr + hr, gi + hi
        lr, li = rng(PWr, PWi, tb, tb + I); hr, hi = rng(PMr, PMi, gb, gb + I + 1); lr, li = lr + hr, li + hi
        rr, ri = rng(PWr, PWi, tb + J + 1, tb + nb); hr, hi = rng(PMr, PMi, gb + J + 1, gb + nb + 1); rr, ri = rr + hr, ri + hi
        def rot(xr, xi, d):     # multiply by exp(-i d phi)
            if not pos_on: return xr, xi
            a = f32(d)[:, None] * phi[None]; ca, sa = torch.cos(a), torch.sin(a)
            return xr * ca + xi * sa, xi * ca - xr * sa
        if feat == 'vsa2': g2r, g2i = rot(gr, gi, J)        # the group read from its right edge: Z^(p - j)
        gr, gi = rot(gr, gi, I); lr, li = rot(lr, li, I); rr, ri = rot(rr, ri, J)
        if pos_on:
            ab = c['type:bos'][None] + f32(-1 - I)[:, None] * phi[None]; ae = c['type:eos'][None] + f32(nb - J)[:, None] * phi[None]
        else:
            ab = c['type:bos'][None].expand(len(I), D); ae = c['type:eos'][None].expand(len(I), D)
        cr = lr + rr + torch.cos(ab) + torch.cos(ae); ci = li + ri + torch.sin(ab) + torch.sin(ae)
        def unit(xr, xi):
            a = torch.sqrt(xr * xr + xi * xi); ok = a > 1e-6
            return torch.where(ok, xr / a.clamp_min(1e-6), torch.ones_like(xr)), torch.where(ok, xi / a.clamp_min(1e-6), torch.zeros_like(xi))
        gr, gi = unit(gr, gi); cr, ci = unit(cr, ci)
        size = torch.log1p(f32(np.stack([J - I + 1, I, nb - 1 - J, nb], 1)))
        if feat == 'vsa2':
            g2r, g2i = unit(g2r, g2i)
            return torch.cat([gr, gi, g2r, g2i, cr, ci, size], 1), info
        return torch.cat([gr, gi, cr, ci, size], 1), info


# ---------------------------------------------------------------- exact chart decoding
def decode(S):
    """S: n x n (S[i, j] the score of span [i, j]); returns (set of (i, j), total score)"""
    n = S.shape[0]
    V = np.full((n + 1, n + 1), NEG); G = np.full((n + 1, n + 1), NEG); P = np.zeros((n + 1, n + 1)); A = np.zeros((n + 1, n + 1), np.int64)
    for w in range(1, n + 1):
        I = np.arange(n - w + 1); E = I + w
        best = P[I, E - 1].copy(); arg = np.zeros(len(I), np.int64)        # last word left as an own word
        if w > 1:
            Mm = np.arange(1, w)[:, None]
            cand = P[I[None], I[None] + Mm] + V[I[None] + Mm, E[None]]
            j = cand.argmax(0); cb = cand[j, np.arange(len(I))]
            take = cb > best; best = np.where(take, cb, best); arg = np.where(take, j + 1, 0)
        G[I, E] = best; A[I, E] = arg
        V[I, E] = S[I, E - 1] + best
        P[I, E] = np.maximum(best, V[I, E])
    top = np.full(n + 1, NEG); top[0] = 0; tb = np.zeros(n + 1, np.int64)
    for t in range(1, n + 1):
        c = top[:t] + V[:t, t]; k = int(c.argmax()); top[t] = c[k]; tb[t] = k
    chosen = set(); stack = []
    t = n
    while t > 0:
        k = tb[t]; chosen.add((k, t - 1)); stack.append((k, t, True)); t = k
    while stack:
        a, e, inside = stack.pop()
        if e <= a: continue
        if not inside and V[a, e] >= G[a, e]:
            chosen.add((a, e - 1)); stack.append((a, e, True)); continue
        m = A[a, e]
        if m == 0: stack.append((a, e - 1, False))
        else: stack.append((a, a + m, False)); chosen.add((a + m, e - 1)); stack.append((a + m, e, True))
    return {(int(i), int(j)) for i, j in chosen}, float(top[n])


def span_matrix(scores, n):
    S = np.full((n, n), NEG); ii, jj = np.triu_indices(n); S[ii, jj] = scores
    return S


# ---------------------------------------------------------------- model, training, measurement
class Critic(nn.Module):
    def __init__(self, nin=4 * D + 4, hidden=256):
        super().__init__()
        self.net = nn.Sequential(nn.Linear(nin, hidden), nn.ReLU(), nn.Linear(hidden, 1))

    def forward(self, x):
        return self.net(x).squeeze(-1)


def init_from_v1(model, path):
    """v1 critic (vsa-mlp): inputs [group cos, group sin, context cos, context sin, 8 sizes]; v2 keeps the stars'
    columns and the sizes that exist for a flat span (span words, words left, words right, message words)"""
    st = torch.load(os.path.join(path, 'model.pt'), map_location='cpu')['state']
    w = st['net.0.weight']; new = torch.cat([w[:, :4 * D], w[:, 4 * D:][:, [0, 4, 5, 7]]], 1)
    model.net[0].weight.data.copy_(new); model.net[0].bias.data.copy_(st['net.0.bias'])
    model.net[2].weight.data.copy_(st['net.2.weight']); model.net[2].bias.data.copy_(st['net.2.bias'])


def evaluate(data, model, ix, feat, detail=False):
    model.eval(); res = []
    with torch.no_grad():
        for ks in data.batches(ix, max_spans=60000, max_msgs=512):
            X, info = data.features(np.array(ks), feat)
            s = model(X).double().cpu().numpy()
            for k, n, off in info:
                S = span_matrix(s[off:off + n * (n + 1) // 2], n)
                pred, sc = decode(S)
                res.append((k, pred, sc, S))
    model.train()
    return res


def word_sets(spans):
    return {tuple(range(i, j + 1)) for i, j in spans}


def metrics(data, res, fresh):
    """exact grouping and group P/R/F1 against the label (all its groups, contiguous or not), by area and by whether
    the label's groups are all contiguous; for fresh f also rVSS a19b and spaCy on the same messages"""
    agg = {}
    def add(key, reader, pred, gold):
        a = agg.setdefault(key, {}).setdefault(reader, [0, 0, 0, 0, 0])
        a[0] += 1; a[1] += int(pred == gold)
        if pred is not None: a[2] += len(pred & gold); a[3] += len(pred)
        a[4] += len(gold)
    search_err = 0
    for item in res:          # (k, pred, score of pred, span score matrix or None, score of the label or None)
        k, pred, sc, S = item[:4]
        m = data.msgs[k]; line = int(m[5])
        if fresh:
            f = data.fresh[str(line)]; gold = {tuple(g) for g in f['label']}
            others = {'rvss': f['rvss'], 'spacy': f['spacy']}
        else:
            gold = word_sets(data.gold(k)); others = {}
        cont = 'label contiguous' if m[8] else 'label not contiguous'
        area = 'general' if m[7] else 'webmeet'
        P = word_sets(pred)
        if m[8] and pred != data.gold(k):     # a wrong grouping the label outscores (tolerance: TF32 on the GPU)
            gs = sum(S[i, j] for i, j in data.gold(k)) if S is not None else item[4]
            if gs > sc + 1e-3: search_err += 1
        for key in (area, 'all', cont, area + ', ' + cont):
            add(key, 'critic', P, gold)
            for r, o in others.items(): add(key, r, None if o is None else {tuple(x) for x in o}, gold)
    out = {'label scores above the decoded grouping (search errors)': search_err}
    for key, rd in agg.items():
        out[key] = {}
        for r, (n, ex, hit, pr, gd) in rd.items():
            p, rc = hit / max(pr, 1), hit / max(gd, 1)
            out[key][r] = {'messages': n, 'exact': ex, 'exact %': round(100 * ex / n, 2), 'precision': round(p, 4),
                           'recall': round(rc, 4), 'F1': round(2 * p * rc / max(p + rc, 1e-9), 4)}
    return out


def train_run(data, name, o, out_dir):
    dev = data.dev
    seed = int(o.get('seed', 1)); torch.manual_seed(seed); rs = np.random.default_rng(seed)
    feat = o.get('feat', 'vsa'); loss_kind = o.get('loss', 'hinge'); aux = float(o.get('aux', 0)); epochs = int(o.get('epochs', 3))
    model = Critic(nin=(6 if feat == 'vsa2' else 4) * D + 4, hidden=int(o.get('hidden', 256))).to(dev)
    init = o.get('init')
    if init:
        if init.startswith('v1:'): init_from_v1(model, init[3:])
        else: model.load_state_dict(torch.load(os.path.join(init, 'model.pt'), map_location=dev)['state'])
    opt = torch.optim.Adam(model.parameters(), lr=float(o.get('lr', 1e-3)))
    bce = nn.BCEWithLogitsLoss(reduction='none')
    jw = float(o.get('jw', 1))       # weight of a message whose label a judge accepted (DESIGN 6: judged circuits weigh 3)
    wmsg = lambda k: jw if data.msgs.shape[1] > 10 and data.msgs[k, 10] else 1.0
    od = os.path.join(out_dir, name); os.makedirs(od, exist_ok=True)
    log, best, best_state = [], -1, None
    def dev_score():
        r = metrics(data, evaluate(data, model, data.dev_ix, feat), False)['all']['critic']
        return r
    if init:
        r = dev_score(); log.append({'epoch': 0, 'dev': r}); print(name, 'epoch 0', r, flush=True)
        best, best_state = r['exact'], {k: v.detach().clone() for k, v in model.state_dict().items()}
    t0 = time.time()
    for ep in range(1, epochs + 1):
        tot = {'hinge': 0.0, 'bce': 0.0, 'msgs': 0, 'violations': 0}
        for ks in data.batches(data.train_ix, shuffle=rs):
            X, info = data.features(np.array(ks), feat)
            s = model(X)
            y = torch.zeros(len(s), device=dev); gidx = []; wspan = np.ones(len(s), np.float32)
            for k, n, off in info:
                for i, j in data.gold(k): gidx.append(off + i * n - i * (i - 1) // 2 + (j - i))
                wspan[off:off + n * (n + 1) // 2] = wmsg(k)
            wspan = torch.as_tensor(wspan, device=dev)
            y[torch.as_tensor(gidx, device=dev)] = 1
            loss = 0
            if loss_kind == 'hinge':
                # per violating message: score(pred) + Hamming(pred, gold) - score(gold) (>= 0, since gold is a
                # candidate of the loss-augmented decoding); messages decoded right add nothing
                sn = s.detach().double().cpu().numpy(); yn = y.cpu().numpy(); pidx, vg, pw, gw, delta = [], [], [], [], 0.0
                for k, n, off in info:
                    m = n * (n + 1) // 2
                    pred, _ = decode(span_matrix(sn[off:off + m] + 1 - 2 * yn[off:off + m], n))
                    g = data.gold(k)
                    if pred != g:
                        tot['violations'] += 1
                        pidx += [off + i * n - i * (i - 1) // 2 + (j - i) for i, j in pred]
                        vg += [off + i * n - i * (i - 1) // 2 + (j - i) for i, j in g]
                        pw += [wmsg(k)] * len(pred); gw += [wmsg(k)] * len(g)
                        delta += wmsg(k) * (len(pred - g) + len(g - pred))
                L = lambda ix, w: (s[torch.as_tensor(ix, device=dev, dtype=torch.long)] * torch.as_tensor(w, device=dev)).sum() if ix else s.sum() * 0
                hinge = L(pidx, pw) + delta - L(vg, gw)
                tot['hinge'] += float(hinge.detach())
                loss = hinge / len(info)
            if aux or loss_kind == 'bce':
                b = (bce(s, y) * wspan).sum() / len(info); loss = loss + (b if loss_kind == 'bce' else aux * b); tot['bce'] += float(b) * len(info)
            opt.zero_grad(); loss.backward(); opt.step()
            tot['msgs'] += len(info)
        r = dev_score()
        log.append({'epoch': ep, 'train violations': tot['violations'], 'train hinge per msg': round(tot['hinge'] / max(tot['msgs'], 1), 4), 'train bce per msg': round(tot['bce'] / max(tot['msgs'], 1), 4), 'dev': r, 'seconds': round(time.time() - t0)})
        print(name, log[-1], flush=True)
        if r['exact'] > best: best, best_state = r['exact'], {k: v.detach().clone() for k, v in model.state_dict().items()}
    model.load_state_dict(best_state)
    torch.save({'state': best_state, 'feat': feat, 'opts': o}, os.path.join(od, 'model.pt'))
    res = evaluate(data, model, data.fresh_ix, feat)
    fm = metrics(data, res, True)
    devm = metrics(data, evaluate(data, model, data.dev_ix, feat), False)
    json.dump({'run': name, 'opts': o, 'log': log, 'dev': devm, 'fresh f': fm}, open(os.path.join(od, 'result.json'), 'w'), indent=1, default=int)
    with open(os.path.join(od, 'fresh.per-message.jsonl'), 'w') as fh:
        for k, pred, sc, S in res:
            fh.write(json.dumps({'line': int(data.msgs[k, 5]), 'pred': sorted(pred)}) + '\n')
    print(name, 'FRESH', json.dumps({a: fm[a]['critic'] for a in ('webmeet', 'general', 'all') if a in fm}), flush=True)
    del model
    if dev == 'cuda': torch.cuda.empty_cache()


def main():
    ap = argparse.ArgumentParser(); ap.add_argument('data'); ap.add_argument('out'); ap.add_argument('--runs', required=True)
    a = ap.parse_args()
    dev = 'cuda' if torch.cuda.is_available() else 'cpu'
    torch.backends.cuda.matmul.allow_tf32 = True
    data = Data(a.data, dev)
    print('train', len(data.train_ix), 'dev', len(data.dev_ix), 'fresh', len(data.fresh_ix), flush=True)
    for spec in a.runs.split(';'):
        name, _, opts = spec.partition(':')
        o = dict(kv.split('=', 1) for kv in opts.split(',') if kv)
        train_run(data, name, o, a.out)


if __name__ == '__main__':
    main()
