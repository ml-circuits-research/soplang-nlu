"""Learning curve and capacity of the segmenter hint heads (strategies/syntactic-segmenter/hints.py), 2026-12-08.

Same recipe as hints.py train (frozen trunk, own transformer layer(s), 40 epochs, 1,024 tokens a batch, lr 1e-3, class
weights ^0.5, act + 0.5 person + ref loss), trained on a fraction of the training pieces (whole source ids, nested:
the 12.5% set is inside the 25% set and so on for one seed) and measured on every held-out piece (split eval).
Capacity variants: --layers 2, and --unfreeze 1 (a trainable copy of the trunk's last layer and final norm, lr x0.1,
under the heads; the trunk itself is not changed, so this would cost one more layer at reading time).

  python curve.py --trunk <model dir> --data <data.jsonl> --frac 0.25 --seed 1 [--layers 1] [--unfreeze 0] --out res.json
"""
import argparse, copy, json, math, os, random, sys, time
from collections import Counter
import torch, torch.nn.functional as F

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE, '..', '..', 'strategies', 'syntactic-segmenter'))
import hints as Hm                      # noqa: E402
import segmenter as S                   # noqa: E402

IQT = {Hm.ACTS.index(x) for x in ('info', 'query', 'task')}


def pre_last(m, fz, rows, unfreeze, bs=64):
    """per row the trunk states fed to the heads: the encoder output (frozen), or the input of the last layer (unfreeze)"""
    out = [None] * len(rows); order = sorted(range(len(rows)), key=lambda i: len(rows[i]['words']))
    with torch.no_grad():
        for s in range(0, len(order), bs):
            idx = order[s:s + bs]
            wid, shp, gidx, goff, gb, ga, mask = fz.batch([fz.message(rows[i]['words'], rows[i]['gaps']) for i in idx], 'cpu')
            if not unfreeze: h = m.encode(wid, shp, gidx, goff, gb, ga, mask)
            else:
                B, L = wid.shape
                e = m.word(wid) + m.shape(shp) + m.grams(gidx, goff).view(B, L, -1) + m.gb(gb) + m.ga(ga)
                h = e + m.pos(torch.arange(L).clamp(max=S.MAXPOS - 1))[None]
                for lay in m.enc.layers[:-1]: h = lay(h, src_key_padding_mask=~mask)
            for b, i in enumerate(idx): out[i] = h[b, :len(rows[i]['words'])].half()
    return out


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--trunk', required=True); ap.add_argument('--data', required=True); ap.add_argument('--out', required=True)
    ap.add_argument('--frac', type=float, default=1.0); ap.add_argument('--seed', type=int, default=1)
    ap.add_argument('--layers', type=int, default=1); ap.add_argument('--unfreeze', type=int, default=0)
    ap.add_argument('--epochs', type=int, default=40); ap.add_argument('--lr', type=float, default=1e-3)
    ap.add_argument('--tokens', type=int, default=1024); ap.add_argument('--threads', type=int, default=5)
    a = ap.parse_args(); torch.set_num_threads(a.threads); random.seed(a.seed); torch.manual_seed(a.seed)
    t0 = time.time()
    ck = Hm.trunk_ck(a.trunk); m, fz = S.from_ck(ck, 'cpu')
    for p in m.parameters(): p.requires_grad = False
    tr_all = Hm.read(a.data, 'train'); ev = Hm.read(a.data, 'eval')
    # the dev pieces (300, only for the log) are the same in every run; the rest is cut by whole source ids
    r0 = random.Random(0); sids = sorted({r['sid'] for r in tr_all}); r0.shuffle(sids)
    dev_sids, n = set(), 0
    for s in sids:
        if n >= 300: break
        dev_sids.add(s); n += sum(1 for r in tr_all if r['sid'] == s)
    pool = [s for s in sids if s not in dev_sids]
    random.Random(1000 + a.seed).shuffle(pool)
    by = {}
    for r in tr_all: by.setdefault(r['sid'], []).append(r)
    total = sum(len(by[s]) for s in pool); tr = []
    for s in pool:
        if len(tr) >= a.frac * total: break
        tr += by[s]
    dv = [r for s in dev_sids for r in by[s]]
    Htr = pre_last(m, fz, tr, a.unfreeze); Hdv = pre_last(m, fz, dv, a.unfreeze); Hev = pre_last(m, fz, ev, a.unfreeze)
    Ytr = [Hm.labels(r) for r in tr]; Ydv = [Hm.labels(r) for r in dv]; Yev = [Hm.labels(r) for r in ev]
    print(f'frac {a.frac} seed {a.seed}: train {len(tr)} pieces ({len({r["sid"] for r in tr})} sources) dev {len(dv)} eval {len(ev)}; encoded {time.time()-t0:.0f}s', flush=True)
    d = ck['cfg']['d']
    cfg = dict(d=d, layers=a.layers, heads=4, ff=d * 8 // 3, drop=0.1, dk=64)
    hm = Hm.Hints(**cfg)
    top = None
    if a.unfreeze:
        top = torch.nn.ModuleDict(dict(layer=copy.deepcopy(m.enc.layers[-1]), norm=copy.deepcopy(m.norm)))
        for p in top.parameters(): p.requires_grad = True
        top.train()
    def run(h, mask):
        if top is not None: h = top['norm'](top['layer'](h, src_key_padding_mask=~mask))
        return hm(h, mask)
    wa = Hm.class_weights(Ytr, 'act', len(Hm.ACTS), 0.5); wp = Hm.class_weights(Ytr, 'person', len(Hm.PERSONS), 0.5)
    groups = [dict(params=hm.parameters(), lr=a.lr)] + ([dict(params=top.parameters(), lr=a.lr * 0.1)] if top is not None else [])
    opt = torch.optim.AdamW(groups, weight_decay=0.01)
    def batches():
        idx = sorted(range(len(tr)), key=lambda i: (Htr[i].shape[0], random.random())); bl, cur, tok = [], [], 0
        for i in idx:
            cur.append(i); tok += Htr[i].shape[0]
            if tok >= a.tokens: bl.append(cur); cur, tok = [], 0
        if cur: bl.append(cur)
        random.shuffle(bl); return bl
    steps = len(batches()) * a.epochs
    sched = torch.optim.lr_scheduler.LambdaLR(opt, lambda s: min(1, s / 100) * 0.5 * (1 + math.cos(math.pi * min(1, s / steps))))
    def ce(o, y, w=None):
        k = y != -100
        return F.cross_entropy(o[k].float(), y[k], weight=w) if k.any() else o.sum() * 0
    def evaluate(H, Y, rows, full=False):
        hm.eval(); top is not None and top.eval(); C = Counter(); per = Counter(); nll = Counter()
        with torch.no_grad():
            for s in range(0, len(rows), 64):
                idx = list(range(s, min(len(rows), s + 64))); h, mask, ys = Hm.batch_of(H, Y, idx, 'cpu'); o = run(h, mask)
                for k in ('act', 'person', 'ref'):
                    sel = ys[k] != -100
                    if not sel.any(): continue
                    lo = o[k][sel].float(); y = ys[k][sel]; p = lo.argmax(-1)
                    C[k + ' n'] += int(sel.sum()); C[k + ' ok'] += int((p == y).sum())
                    nll[k] += float(F.cross_entropy(lo, y, reduction='sum'))
                    if k == 'act':
                        for yy, pp in zip(y.tolist(), p.tolist()):
                            g = 'iqt' if yy in IQT else 'rare'; C[g + ' n'] += 1; C[g + ' ok'] += yy == pp
                            per[(Hm.ACTS[yy], 'n')] += 1; per[(Hm.ACTS[yy], 'ok')] += yy == pp
                    if k == 'ref':
                        for yy, pp in zip(y.tolist(), p.tolist()):
                            g = 'none' if yy == 0 else 'outside' if yy == 1 else 'pointer'; C['ref ' + g + ' n'] += 1; C['ref ' + g + ' ok'] += yy == pp
        hm.train(); top is not None and top.train()
        f = lambda k: round(C[k + ' ok'] / max(1, C[k + ' n']), 4)
        res = {k: f(k) for k in ('act', 'iqt', 'rare', 'ref', 'ref pointer', 'ref outside', 'ref none', 'person')}
        if full:
            res['counts'] = {k: C[k + ' n'] for k in ('act', 'iqt', 'rare', 'ref', 'ref pointer', 'ref outside', 'ref none', 'person')}
            res['nll'] = {k: round(nll[k] / max(1, C[k + ' n']), 4) for k in ('act', 'person', 'ref')}
            res['per type'] = {t: [per[(t, 'n')], per[(t, 'ok')]] for t in Hm.ACTS if per[(t, 'n')]}
        return res
    step = 0; curve = []
    for ep in range(a.epochs):
        tot = c = 0
        for bi in batches():
            h, mask, ys = Hm.batch_of(Htr, Ytr, bi, 'cpu'); o = run(h, mask)
            loss = ce(o['act'], ys['act'], wa) + 0.5 * ce(o['person'], ys['person'], wp) + ce(o['ref'], ys['ref'])
            opt.zero_grad(); loss.backward()
            torch.nn.utils.clip_grad_norm_(list(hm.parameters()) + (list(top.parameters()) if top is not None else []), 1.0)
            opt.step(); sched.step(); step += 1; tot += loss.item(); c += 1
        if (ep + 1) % 10 == 0 or ep + 1 == a.epochs:
            e = evaluate(Hev, Yev, ev); curve.append(dict(epoch=ep + 1, loss=round(tot / max(1, c), 4), eval=e))
            print(f'ep {ep+1} step {step}/{steps} loss {tot/max(1,c):.4f} eval {e} {time.time()-t0:.0f}s', flush=True)
    res = dict(frac=a.frac, seed=a.seed, layers=a.layers, unfreeze=a.unfreeze, epochs=a.epochs, steps=steps,
               train_pieces=len(tr), train_sources=len({r['sid'] for r in tr}),
               train_labels=dict(act=sum(x >= 0 for r in tr for x in r['act']), ref=sum(x != -1 for r in tr for x in r['ref']), person=sum(x >= 0 for r in tr for x in r['person'])),
               params=sum(p.numel() for p in hm.parameters()) + (sum(p.numel() for p in top.parameters()) if top is not None else 0),
               train_fit=evaluate(Htr, Ytr, tr), dev=evaluate(Hdv, Ydv, dv), eval=evaluate(Hev, Yev, ev, True), curve=curve, seconds=round(time.time() - t0))
    os.makedirs(os.path.dirname(os.path.abspath(a.out)), exist_ok=True)
    json.dump(res, open(a.out, 'w'), indent=1); print(json.dumps(res['eval']))


if __name__ == '__main__':
    main()
