"""brainVSS B3c v2s: v1's structured constellation stars, trained over whole groupings with the chart in the loop.

  python train3.py <data prefix (prep2.py)> <out dir> --runs name:opts[;...]
  python train3.py <data prefix> <out dir> --runs x --evaluate run[,run] --K 1,2,4,8   (measure again, K-best chart)
    opts: init=v1:<v1 critic run dir> | init=<run dir>, epochs=N, lr=x, seed=N, limit=N (training messages per epoch),
          jw=<weight of a message whose label a judge accepted; needs prep2 data with accepted-by.json>, K=<K-best chart>

The group star of a span is v1's (stars3c.Message.star): own words T_word Z^(p-i) f(w) (+ capitals), marks between
its words that are not inside a child, and each child group (a chosen sub-span) as T_group Z^(a-i) c(child), condensed
with the permutation rho, so a span's star depends on the groups chosen inside it. The context star is v2's (the rest
of the message from the span's edges, plus the two edges of the message, T_bos Z^(-1-i) and T_eos Z^(n-j), so it is
never empty). Sizes as v1 (span words, own words, children, height, words left, words right, holes = 0, message
words), so v1's critic (vsa-mlp-s1, 1,051,137 weights) is the starting point.

Decoding: v1's chart (search.py), computed width by width for a whole batch of messages on the GPU: a span's inside is
the best cover found for it (its pieces), the span is scored with that structure, V = s + G, P = max(G, V); this is
exact only for scores that do not depend on the inside (an approximation here, as in v1).
Training: structured hinge per message, max(0, score(T^) + Hamming(T^, T*) - score(T*)), T^ decoded with s + 1 - 2 [span
in T*] (loss-augmented), score(T) = sum of the critic's logits of T's spans each with its structure in T; the label's
structure: children = its largest label sub-spans. Only messages whose label groups are all contiguous are trained on.
The epoch kept is the one with the best exact grouping on the development messages.
"""
import argparse, json, os, sys, time
import numpy as np, torch
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE); sys.path.insert(0, os.path.dirname(HERE))
from stars import seeded, Space
import train2 as T2

D = T2.D; NEG = T2.NEG


class Ctx:
    """the prefix sums of one batch of messages, on the device"""
    def __init__(self, data, ks):
        self.data, self.ks = data, ks; dev = data.dev; c = data.c; phi = data.phi
        m = data.msgs[ks]; self.t0s, self.ns, self.g0s = m[:, 0], m[:, 1], m[:, 2]
        self.tstart = np.concatenate([[0], np.cumsum(self.ns)[:-1]]); self.gstart = np.concatenate([[0], np.cumsum(self.ns + 1)[:-1]])
        tid = np.concatenate([np.arange(a, a + n) for a, n in zip(self.t0s, self.ns)])
        pos = np.concatenate([np.arange(n) for n in self.ns])
        gid = np.concatenate([np.arange(a, a + n + 1) for a, n in zip(self.g0s, self.ns)])
        gpos = np.concatenate([np.arange(n + 1) for n in self.ns]) - 0.5
        f32 = lambda x: torch.as_tensor(np.asarray(x, np.float32)).to(dev)
        words = torch.as_tensor(data.toks[tid]).to(dev); cap = f32(data.caps[tid])[:, None]
        marks = data.gaps[gid]; mk = f32(marks >= 0)[:, None]; mids = torch.as_tensor(np.maximum(marks, 0)).to(dev)
        pw = f32(pos)[:, None] * phi[None]; pg = f32(gpos)[:, None] * phi[None]
        aw = c['type:word'][None] + data.W[words] + pw; ac = (c['value:capital'] + c['type:word'])[None] + pw
        am = c['type:mark'][None] + data.M[mids] + pg
        z = torch.zeros(1, D, device=dev)
        self.PWr = torch.cat([z, (torch.cos(aw) + cap * torch.cos(ac)).cumsum(0)]); self.PWi = torch.cat([z, (torch.sin(aw) + cap * torch.sin(ac)).cumsum(0)])
        self.PMr = torch.cat([z, (mk * torch.cos(am)).cumsum(0)]); self.PMi = torch.cat([z, (mk * torch.sin(am)).cumsum(0)])
        self.f32 = f32

    def raw(self, b, i, j):
        """words of [i, j] and marks between them (gaps i+1..j), unrotated (absolute positions): (re, im)"""
        dev = self.data.dev; L = lambda x: torch.as_tensor(x).to(dev)
        tb, gb = self.tstart[b], self.gstart[b]
        r = self.PWr[L(tb + j + 1)] - self.PWr[L(tb + i)] + self.PMr[L(gb + j + 1)] - self.PMr[L(gb + i + 1)]
        m = self.PWi[L(tb + j + 1)] - self.PWi[L(tb + i)] + self.PMi[L(gb + j + 1)] - self.PMi[L(gb + i + 1)]
        return r, m

    def context(self, b, i, j):
        dev = self.data.dev; L = lambda x: torch.as_tensor(x).to(dev); phi = self.data.phi; c = self.data.c; f32 = self.f32
        tb, gb, n = self.tstart[b], self.gstart[b], self.ns[b]
        lr = self.PWr[L(tb + i)] - self.PWr[L(tb)] + self.PMr[L(gb + i + 1)] - self.PMr[L(gb)]
        li = self.PWi[L(tb + i)] - self.PWi[L(tb)] + self.PMi[L(gb + i + 1)] - self.PMi[L(gb)]
        rr = self.PWr[L(tb + n)] - self.PWr[L(tb + j + 1)] + self.PMr[L(gb + n + 1)] - self.PMr[L(gb + j + 1)]
        ri = self.PWi[L(tb + n)] - self.PWi[L(tb + j + 1)] + self.PMi[L(gb + n + 1)] - self.PMi[L(gb + j + 1)]
        lr, li = rot(lr, li, f32(i), phi); rr, ri = rot(rr, ri, f32(j), phi)
        ab = c['type:bos'][None] + f32(-1 - i)[:, None] * phi[None]; ae = c['type:eos'][None] + f32(n - j)[:, None] * phi[None]
        return unit(lr + rr + torch.cos(ab) + torch.cos(ae), li + ri + torch.sin(ab) + torch.sin(ae))


def rot(xr, xi, d, phi):
    a = d[:, None] * phi[None]; ca, sa = torch.cos(a), torch.sin(a)
    return xr * ca + xi * sa, xi * ca - xr * sa


def unit(xr, xi):
    a = torch.sqrt(xr * xr + xi * xi); ok = a > 1e-6
    return torch.where(ok, xr / a.clamp_min(1e-6), torch.ones_like(xr)), torch.where(ok, xi / a.clamp_min(1e-6), torch.zeros_like(xi))


class StarTable:
    """the condensed stars of spans scored so far in a batch (rows), with their heights"""
    def __init__(self, dev):
        self.re, self.im, self.height, self.n = [], [], [], 0
        self.dev = dev

    def add(self, re, im, heights):
        base = self.n; self.re.append(re); self.im.append(im); self.height += list(heights); self.n += len(heights)
        self._cat = None
        return base

    def get(self, rows):
        if self._cat is None: self._cat = (torch.cat(self.re), torch.cat(self.im))
        idx = torch.as_tensor(rows, device=self.dev, dtype=torch.long)
        return self._cat[0][idx], self._cat[1][idx]


def score_spans(ctx, model, table, items, perm):
    """items: [(b, i, j, own_count, children [(row in table, a, b)])]; computes the group stars (with the children's
    stars from the table), the context stars and sizes, scores them, adds the stars to the table. Returns (scores, rows)"""
    dev = ctx.data.dev; phi = ctx.data.phi; f32 = ctx.f32
    B = np.array([x[0] for x in items]); I = np.array([x[1] for x in items]); J = np.array([x[2] for x in items])
    gr, gi = ctx.raw(B, I, J)
    pr, ca, cb, crow = [], [], [], []
    for r, x in enumerate(items):
        for row, a, b2 in x[4]: pr.append(r); ca.append(a); cb.append(b2); crow.append(row)
    if pr:
        pr_t = torch.as_tensor(pr, device=dev)
        cr, ci = ctx.raw(B[pr], np.array(ca), np.array(cb))
        gr = gr.index_add(0, pr_t, -cr); gi = gi.index_add(0, pr_t, -ci)
    gr, gi = rot(gr, gi, f32(I), phi)
    if pr:
        sr, si = table.get(crow)
        ang = ctx.data.c['type:group'][None] + f32(np.array(ca) - I[pr])[:, None] * phi[None]
        cr2, ci2 = torch.cos(ang), torch.sin(ang)
        gr = gr.index_add(0, pr_t, cr2 * sr - ci2 * si); gi = gi.index_add(0, pr_t, cr2 * si + ci2 * sr)
    gr, gi = unit(gr, gi); gr, gi = gr[:, perm], gi[:, perm]
    xr, xi = ctx.context(B, I, J)
    heights = [1 + max([table.height[row] for row, _, _ in x[4]], default=0) for x in items]
    n = ctx.ns[B]
    size = torch.log1p(f32(np.stack([J - I + 1, [x[3] for x in items], [len(x[4]) for x in items], heights, I, n - 1 - J, np.zeros(len(I)), n], 1)))
    s = model(torch.cat([gr, gi, xr, xi, size], 1))
    rows = table.add(gr, gi, heights)
    return s, list(range(rows, rows + len(items)))


def chart_batch(ctx, model, perm, aug=None, K=1):
    """v1's chart for every message of the batch, width by width. aug: per message a set of label spans (adds
    1 - 2 [span in label] to every score: loss-augmented decoding). K: the K best covers of every span's inside are
    kept (K-best lists over the chart, as a beam over partial constellations) and the span is scored with each; its
    value is the best of them. K = 1 is v1's chart. Returns per message (spans, score)"""
    nb = len(ctx.ks); ns = ctx.ns; table = StarTable(ctx.data.dev)
    st = []
    for b in range(nb):
        n = ns[b]
        st.append(dict(V=np.full((n + 1, n + 1), NEG), Gk={}, Pk={(i, i): [(0.0, [])] for i in range(n + 1)}, row={}, kids={}))
    for w in range(1, max(ns) + 1):
        items, where = [], []
        for b in range(nb):
            n = ns[b]
            if w > n: continue
            S = st[b]; V, Pk = S['V'], S['Pk']
            for i in range(n - w + 1):
                e = i + w
                cand = [(v, pc + [('w', e - 1)]) for v, pc in Pk[(i, e - 1)]]
                for k in range(i + 1, e):
                    if V[k, e] <= NEG / 2: continue
                    cand += [(v + V[k, e], pc + [('s', k, e)]) for v, pc in Pk[(i, k)]]
                cand.sort(key=lambda x: -x[0]); cand = cand[:K]
                S['Gk'][(i, e)] = cand
                for ci, (v, pieces) in enumerate(cand):
                    own = [p[1] for p in pieces if p[0] == 'w']; kids = [(p[1], p[2]) for p in pieces if p[0] == 's']
                    items.append((b, i, e - 1, len(own), [(S['row'][kk], kk[0], kk[1] - 1) for kk in kids])); where.append((b, i, e, ci, kids))
        with torch.no_grad():
            s, rows = score_spans(ctx, model, table, items, perm)
        s = s.double().cpu().numpy()
        for (b, i, e, ci, kids), sc, row in zip(where, s, rows):
            S = st[b]
            if aug is not None: sc = sc + (1 - 2 * ((i, e - 1) in aug[b]))
            v = sc + S['Gk'][(i, e)][ci][0]
            if ci == 0 or v > S['V'][i, e]: S['V'][i, e] = v; S['row'][(i, e)] = row; S['kids'][(i, e)] = kids
        for b in range(nb):
            n = ns[b]
            if w > n: continue
            S = st[b]
            for i in range(n - w + 1):
                e = i + w
                pk = [(S['V'][i, e], [('s', i, e)])] + S['Gk'][(i, e)]
                pk.sort(key=lambda x: -x[0]); S['Pk'][(i, e)] = pk[:K]
    out = []
    for b in range(nb):
        n = ns[b]; S = st[b]; V = S['V']
        top = np.full(n + 1, NEG); top[0] = 0; tb = np.zeros(n + 1, np.int64)
        for t in range(1, n + 1):
            c = top[:t] + V[:t, t]; k = int(c.argmax()); top[t] = c[k]; tb[t] = k
        chosen, stack, t = set(), [], n
        while t > 0:
            k = int(tb[t]); stack.append((k, t)); t = k
        while stack:
            a, e = stack.pop(); chosen.add((int(a), int(e) - 1))
            stack += S['kids'][(a, e)]
        out.append((chosen, float(top[n])))
    return out


def structure_of(spans):
    """children of each span of a laminar set: its largest sub-spans in the set; own words: the rest"""
    sp = sorted(spans, key=lambda x: (x[1] - x[0], x[0]))
    out = {}
    for (i, j) in sp:
        inner = [s for s in spans if s != (i, j) and s[0] >= i and s[1] <= j]
        kids = sorted(s for s in inner if not any(t != s and t[0] <= s[0] and s[1] <= t[1] for t in inner))
        cov = sum(b - a + 1 for a, b in kids)
        out[(i, j)] = (j - i + 1 - cov, kids)
    return out


def score_trees(ctx, model, perm, trees):
    """trees: per message a laminar set of spans; returns per message the sum of the critic's logits of its spans,
    each with its structure in the tree (with gradient)"""
    table = StarTable(ctx.data.dev); rowof = {}; total = [0] * len(trees)
    strs = [structure_of(t) for t in trees]
    maxw = max([j - i + 1 for t in trees for i, j in t], default=0)
    for w in range(1, maxw + 1):
        items, keys = [], []
        for b, stt in enumerate(strs):
            for (i, j), (own, kids) in stt.items():
                if j - i + 1 != w: continue
                items.append((b, i, j, own, [(rowof[(b, a, c)], a, c) for a, c in kids])); keys.append((b, i, j))
        if not items: continue
        s, rows = score_spans(ctx, model, table, items, perm)
        for (b, i, j), r, k in zip(keys, rows, range(len(keys))):
            rowof[(b, i, j)] = r; total[b] = total[b] + s[k]
    return total


def evaluate(data, model, perm, ix, K=1):
    model.eval(); res = []
    with torch.no_grad():
        for ks in data.batches(ix, max_spans=40000, max_msgs=256):
            ks = np.array(ks); ctx = Ctx(data, ks)
            out = chart_batch(ctx, model, perm, K=K)
            golds = [data.gold(k) if data.msgs[k, 8] else set() for k in ks]
            gsc = score_trees(ctx, model, perm, golds)
            for k, (pred, sc), g, gs in zip(ks, out, golds, gsc):
                res.append((k, pred, sc, None, float(gs) if g else None))
    model.train()
    return res


def train_run(data, name, o, out_dir):
    dev = data.dev; seed = int(o.get('seed', 1)); torch.manual_seed(seed); rs = np.random.default_rng(seed)
    perm = torch.as_tensor(Space(D).perm).to(dev)
    model = T2.Critic(nin=4 * D + 8, hidden=256).to(dev)
    init = o.get('init', '')
    if init.startswith('v1:'):
        st = torch.load(os.path.join(init[3:], 'model.pt'), map_location=dev)['state']; model.load_state_dict(st)
    elif init:
        model.load_state_dict(torch.load(os.path.join(init, 'model.pt'), map_location=dev)['state'])
    opt = torch.optim.Adam(model.parameters(), lr=float(o.get('lr', 1e-4)))
    od = os.path.join(out_dir, name); os.makedirs(od, exist_ok=True)
    limit = int(o.get('limit', 0)); epochs = int(o.get('epochs', 3))
    K = int(o.get('K', 1))           # K-best chart, in training (loss-augmented) and in measurement
    jw = float(o.get('jw', 1))       # weight of a message whose label a judge accepted (DESIGN 6: judged circuits weigh 3)
    wmsg = lambda k: jw if data.msgs.shape[1] > 10 and data.msgs[k, 10] else 1.0
    r = T2.metrics(data, evaluate(data, model, perm, data.dev_ix, K), False)['all']['critic']
    log = [{'epoch': 0, 'dev': r}]; print(name, log[-1], flush=True)
    best, best_state = r['exact'], {k: v.detach().clone() for k, v in model.state_dict().items()}
    t0 = time.time()
    for ep in range(1, epochs + 1):
        ix = data.train_ix if not limit else rs.choice(data.train_ix, limit, replace=False)
        tot = {'msgs': 0, 'violations': 0, 'hinge': 0.0, 'search misses': 0}
        for ks in data.batches(ix, max_spans=30000, max_msgs=256, shuffle=rs):
            ks = np.array(ks); ctx = Ctx(data, ks)
            golds = [data.gold(k) for k in ks]
            model.eval(); out = chart_batch(ctx, model, perm, aug=golds, K=K); model.train()
            vio = [b for b, ((pred, _), g) in enumerate(zip(out, golds)) if pred != g]
            tot['msgs'] += len(ks)
            if not vio: continue
            sub = ks[vio]; ctx2 = Ctx(data, sub)
            preds = [out[b][0] for b in vio]; gs = [golds[b] for b in vio]
            sp = score_trees(ctx2, model, perm, preds); sg = score_trees(ctx2, model, perm, gs)
            loss = 0; nv = 0
            for p, g, a, c, k in zip(preds, gs, sp, sg, sub):
                h = a + (len(p - g) + len(g - p)) - c
                if float(h.detach()) > 0: loss = loss + wmsg(k) * h; nv += 1
                else: tot['search misses'] += 1
            tot['violations'] += nv
            if nv:
                tot['hinge'] += float(loss.detach())
                opt.zero_grad(); (loss / len(ks)).backward(); opt.step()
        r = T2.metrics(data, evaluate(data, model, perm, data.dev_ix, K), False)['all']['critic']
        log.append({'epoch': ep, 'train messages': tot['msgs'], 'train violations': tot['violations'], 'search misses': tot['search misses'],
                    'train hinge per msg': round(tot['hinge'] / max(tot['msgs'], 1), 4), 'dev': r, 'seconds': round(time.time() - t0)})
        print(name, log[-1], flush=True)
        if r['exact'] > best: best, best_state = r['exact'], {k: v.detach().clone() for k, v in model.state_dict().items()}
    model.load_state_dict(best_state)
    torch.save({'state': best_state, 'opts': o}, os.path.join(od, 'model.pt'))
    res = evaluate(data, model, perm, data.fresh_ix, K)
    fm = T2.metrics(data, res, True); devm = T2.metrics(data, evaluate(data, model, perm, data.dev_ix, K), False)
    json.dump({'run': name, 'opts': o, 'log': log, 'dev': devm, 'fresh f': fm}, open(os.path.join(od, 'result.json'), 'w'), indent=1, default=int)
    with open(os.path.join(od, 'fresh.per-message.jsonl'), 'w') as fh:
        for k, pred, sc, _, gs in res: fh.write(json.dumps({'line': int(data.msgs[k, 5]), 'pred': sorted(pred), 'score': sc, 'label score': gs}) + '\n')
    print(name, 'FRESH', json.dumps({a: fm[a]['critic'] for a in ('webmeet', 'general', 'all') if a in fm}), flush=True)
    del model
    if dev == 'cuda': torch.cuda.empty_cache()


def main():
    ap = argparse.ArgumentParser(); ap.add_argument('data'); ap.add_argument('out'); ap.add_argument('--runs', required=True)
    ap.add_argument('--cpu', action='store_true')
    ap.add_argument('--evaluate', default='', help='run names (comma-separated) to measure again with the K-best chart, instead of training')
    ap.add_argument('--K', default='1,2,4,8')
    a = ap.parse_args()
    dev = 'cpu' if a.cpu or not torch.cuda.is_available() else 'cuda'
    torch.backends.cuda.matmul.allow_tf32 = True
    data = T2.Data(a.data, dev)
    data.c['type:group'] = torch.as_tensor(np.angle(seeded('sop-stars-v1:type:group', D)).astype(np.float32)).to(dev)
    print('train', len(data.train_ix), 'dev', len(data.dev_ix), 'fresh', len(data.fresh_ix), flush=True)
    if a.evaluate:
        perm = torch.as_tensor(Space(D).perm).to(dev)
        for name in a.evaluate.split(','):
            model = T2.Critic(nin=4 * D + 8, hidden=256).to(dev)
            model.load_state_dict(torch.load(os.path.join(a.out, name, 'model.pt'), map_location=dev)['state'])
            for K in [int(x) for x in a.K.split(',')]:
                t0 = time.time()
                dv = T2.metrics(data, evaluate(data, model, perm, data.dev_ix, K), False)
                res = evaluate(data, model, perm, data.fresh_ix, K); fm = T2.metrics(data, res, True)
                json.dump({'run': name, 'K': K, 'dev': dv, 'fresh f': fm, 'seconds': round(time.time() - t0)},
                          open(os.path.join(a.out, name, 'eval-K%d.json' % K), 'w'), indent=1, default=int)
                with open(os.path.join(a.out, name, 'fresh-K%d.per-message.jsonl' % K), 'w') as fh:
                    for k, pred, sc, _, gs in res: fh.write(json.dumps({'line': int(data.msgs[k, 5]), 'pred': sorted(pred), 'score': sc, 'label score': gs}) + '\n')
                print(name, 'K', K, 'dev', dv['all']['critic']['exact %'], 'fresh', fm['all']['critic']['exact %'], fm['all']['critic']['F1'],
                      'search errors', fm['label scores above the decoded grouping (search errors)'], round(time.time() - t0), 's', flush=True)
        return
    for spec in a.runs.split(';'):
        name, _, opts = spec.partition(':')
        train_run(data, name, dict(kv.split('=', 1) for kv in opts.split(',') if kv), a.out)


if __name__ == '__main__':
    main()
