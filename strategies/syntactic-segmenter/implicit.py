"""Implicit-parts head (2026-12-08; docs/results/2026-12-08-implicit-parts-head). At the word of an action's verb:
  doer  who does it: a word of the piece (a pointer) or ABSENT (no doer), OUTSIDE (not in this piece), USER (the
        speaker), ASSISTANT (the one addressed);
  obj   what it is done to, coded the same way;
and at the first word of a piece:
  elided  whether the piece states or asks something with no verb ("On Tuesday", "How about Portuguese food?").
Labels: implicit-data.mjs (made by code from accepted goal circuits, their repairs and the corpora's labels). Same recipe
as the other hint heads (hints.py, rolehint.py): the frozen syntacticSegmenter trunk that brainVSS carries, one own
transformer layer, pointer heads with learned special keys (as hints.py `ref`); saved apart (implicit.pt) with the
trunk's SHA-1.

  python implicit.py train   --trunk <dir> --data data.jsonl --out DIR [--epochs 20] [--device cuda]
  python implicit.py measure --trunk <dir> --head DIR/implicit.pt --data data.jsonl --out res.json
  python implicit.py serve   --trunk <dir> --head DIR/implicit.pt     # JSON lines, for strategies/goal-rules/implicit.mjs
"""
import argparse, json, math, os, random, sys, time
from collections import Counter, defaultdict
import torch, torch.nn as nn, torch.nn.functional as F
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import hints as Hm                      # noqa: E402  (trunk_ck, trunk_sha, encode_all)
import segmenter as S                   # noqa: E402

SPECIALS = ['absent', 'outside', 'user', 'assistant']     # the data's codes -2, -3, -4, -5
CODE = {-2: 0, -3: 1, -4: 2, -5: 3}
ARCH = 'segmenter-implicit'
NS = len(SPECIALS)


class Implicit(nn.Module):
    def __init__(self, d=192, layers=1, heads=4, ff=512, drop=0.1, dk=64):
        super().__init__()
        layer = nn.TransformerEncoderLayer(d, heads, ff, drop, batch_first=True, norm_first=True, activation='gelu')
        self.enc = nn.TransformerEncoder(layer, layers, enable_nested_tensor=False) if layers else None
        self.norm = nn.LayerNorm(d); self.dk = dk
        self.ptr = nn.Linear(d, 4 * dk)                       # doer q, doer k, obj q, obj k
        self.special = nn.Parameter(torch.zeros(2, NS, dk))
        self.elided = nn.Linear(d, 2)

    def forward(self, h, mask):
        x = self.enc(h, src_key_padding_mask=~mask) if self.enc is not None else h
        x = self.norm(x)
        B, L, _ = x.shape
        qd, kd, qo, ko = self.ptr(x).view(B, L, 4, self.dk).unbind(2)
        s = 1 / math.sqrt(self.dk)
        def head(q, k, sp):
            words = (torch.einsum('bid,bjd->bij', q, k) * s).masked_fill(~mask[:, None, :], -1e4)
            eye = torch.eye(L, dtype=torch.bool, device=x.device)[None]
            words = words.masked_fill(eye, -1e4)               # a verb is never its own doer or object
            return torch.cat([torch.einsum('bid,sd->bis', q, sp) * s, words], -1)
        return dict(doer=head(qd, kd, self.special[0]), obj=head(qo, ko, self.special[1]), elided=self.elided(x))


def load_head(path, trunk, dev='cpu'):
    hk = torch.load(path, map_location='cpu', weights_only=False)
    assert hk.get('arch') == ARCH, 'not an implicit checkpoint: ' + path
    if hk['trunk_sha'] != Hm.trunk_sha(trunk): raise ValueError('implicit head trained on another trunk')
    hm = Implicit(**hk['cfg']); hm.load_state_dict({k: v.float() for k, v in hk['state'].items()}); return hm.eval().to(dev)


def read(path, split):
    return [r for r in (json.loads(l) for l in open(path) if l.strip()) if r['split'] == split and len(r['words']) <= S.MAXPOS]


def code(x):
    return -100 if x == -1 else CODE[x] if x < 0 else x + NS


def labels(r):
    return dict(doer=[code(x) for x in r['doer']], obj=[code(x) for x in r['obj']], elided=[x if x >= 0 else -100 for x in r['elided']])


def batch(H, Y, idx, dev):
    L = max(H[i].shape[0] for i in idx); d = H[idx[0]].shape[1]
    h = torch.zeros(len(idx), L, d); mask = torch.zeros(len(idx), L, dtype=torch.bool)
    ys = {k: torch.full((len(idx), L), -100, dtype=torch.long) for k in ('doer', 'obj', 'elided')}
    for b, i in enumerate(idx):
        n = H[i].shape[0]; h[b, :n] = H[i].float(); mask[b, :n] = True
        for k in ys: ys[k][b, :n] = torch.tensor(Y[i][k])
    return h.to(dev), mask.to(dev), {k: v.to(dev) for k, v in ys.items()}


def ce(o, y):
    k = y != -100
    return F.cross_entropy(o[k].float(), y[k]) if k.any() else o.sum() * 0


def train(a):
    dev = torch.device(a.device); random.seed(a.seed); torch.manual_seed(a.seed)
    ck = Hm.trunk_ck(a.trunk); m, fz = S.from_ck(ck, dev)
    for p in m.parameters(): p.requires_grad = False
    tr = read(a.data, 'train'); random.shuffle(tr); dv = tr[:1000]; tr = tr[1000:]
    t0 = time.time(); Htr = Hm.encode_all(m, fz, tr, dev); Hdv = Hm.encode_all(m, fz, dv, dev)
    Ytr = [labels(r) for r in tr]; Ydv = [labels(r) for r in dv]
    print(f'train {len(tr)} dev {len(dv)} pieces; encoded in {time.time()-t0:.0f}s', flush=True)
    cfg = dict(d=ck['cfg']['d'], layers=a.layers, heads=4, ff=ck['cfg']['d'] * 8 // 3, drop=0.1, dk=64)
    hm = Implicit(**cfg).to(dev)
    opt = torch.optim.AdamW(hm.parameters(), lr=a.lr, weight_decay=0.01)
    def batches():
        idx = sorted(range(len(tr)), key=lambda i: (Htr[i].shape[0], random.random())); bl, cur, tok = [], [], 0
        for i in idx:
            cur.append(i); tok += Htr[i].shape[0]
            if tok >= a.tokens: bl.append(cur); cur, tok = [], 0
        if cur: bl.append(cur)
        random.shuffle(bl); return bl
    total = len(batches()) * a.epochs
    sched = torch.optim.lr_scheduler.LambdaLR(opt, lambda s: min(1, s / 100) * 0.5 * (1 + math.cos(math.pi * min(1, s / total))))
    def evaluate():
        hm.eval(); C = {k: [0, 0] for k in ('doer', 'obj', 'elided')}
        with torch.no_grad():
            for s in range(0, len(dv), 128):
                h, mask, ys = batch(Hdv, Ydv, list(range(s, min(len(dv), s + 128))), dev); o = hm(h, mask)
                for k in C:
                    sel = ys[k] != -100; C[k][0] += (o[k].argmax(-1)[sel] == ys[k][sel]).sum().item(); C[k][1] += sel.sum().item()
        hm.train(); return {k: round(v[0] / max(1, v[1]), 4) for k, v in C.items()}
    for ep in range(a.epochs):
        tot = c = 0
        for bi in batches():
            h, mask, ys = batch(Htr, Ytr, bi, dev); o = hm(h, mask)
            loss = ce(o['doer'], ys['doer']) + ce(o['obj'], ys['obj']) + 0.5 * ce(o['elided'], ys['elided'])
            opt.zero_grad(); loss.backward(); torch.nn.utils.clip_grad_norm_(hm.parameters(), 1.0); opt.step(); sched.step(); tot += loss.item(); c += 1
        print(f'ep {ep+1} loss {tot/max(1,c):.4f} dev {evaluate()} {time.time()-t0:.0f}s', flush=True)
    os.makedirs(a.out, exist_ok=True)
    hk = dict(arch=ARCH, cfg=cfg, specials=SPECIALS, state={k: v.half() for k, v in hm.state_dict().items()}, trunk_sha=Hm.trunk_sha(ck),
              trunk=os.path.abspath(a.trunk), data=os.path.abspath(a.data), train_pieces=len(tr), epochs=a.epochs, lr=a.lr, dev=evaluate())
    path = os.path.join(a.out, 'implicit.pt'); torch.save(hk, path)
    print(f'saved {path}; {os.path.getsize(path)/1e6:.2f} MB; {time.time()-t0:.0f}s', flush=True)


def name(c):
    return SPECIALS[c] if c < NS else 'pointer'


def measure(a):
    """held-out pieces (split eval, 1 in 10 source ids): accuracy per label kind and per source; baseline: the label
    kind most frequent in training for the verb word (pointer labels count right only when the kind is a code)"""
    dev = torch.device(a.device); ck = Hm.trunk_ck(a.trunk); m, fz = S.from_ck(ck, dev); hm = load_head(a.head, ck, dev)
    ev = read(a.data, 'eval'); H = Hm.encode_all(m, fz, ev, dev); Y = [labels(r) for r in ev]
    C = defaultdict(Counter); conf = defaultdict(Counter); sure = defaultdict(Counter)
    with torch.no_grad():
        for s in range(0, len(ev), 128):
            idx = list(range(s, min(len(ev), s + 128))); h, mask, ys = batch(H, Y, idx, dev); o = hm(h, mask)
            for k in ('doer', 'obj', 'elided'):
                pr = torch.softmax(o[k].float(), -1)
                for b, i in enumerate(idx):
                    r = ev[i]
                    for j, y in enumerate(Y[i][k]):
                        if y == -100: continue
                        q = int(pr[b, j].argmax()); ok = q == y; p = float(pr[b, j, q])
                        g = ('verb elided' if y == 1 else 'verb said') if k == 'elided' else name(y)
                        for key in (f'{k} all', f'{k} {g}', f'{k} src {r["source"]}/{r["src"].split("/")[0]}'):
                            C[key]['n'] += 1; C[key]['ok'] += ok
                        if r['source'] == 'repair' and r['added'][j]: C[f'{k} added by a repair']['n'] += 1; C[f'{k} added by a repair']['ok'] += ok
                        if k != 'elided': conf[k][f'{name(y)} -> {name(q)}' + (' (other word)' if y >= NS and q >= NS and not ok else '')] += 1
                        for t in (0.5, 0.7, 0.9):
                            if p >= t: sure[f'{k} p>={t}']['n'] += 1; sure[f'{k} p>={t}']['ok'] += ok
    res = {'held-out pieces': len(ev), 'accuracy': {k: [round(v['ok'] / v['n'], 4), v['n']] for k, v in sorted(C.items())},
           'when sure [share kept, accuracy]': {k: v['n'] for k, v in sure.items()},
           'confusions': {k: dict(v.most_common(12)) for k, v in conf.items()}}
    tot = {k: C[f'{k.split()[0]} all']['n'] for k in sure}
    res['when sure [share kept, accuracy]'] = {k: [round(v['n'] / max(1, tot[k]), 4), round(v['ok'] / max(1, v['n']), 4)] for k, v in sure.items()}
    print(json.dumps(res, indent=1))
    if a.out: json.dump(res, open(a.out, 'w'), indent=1)


def serve(a):
    """for strategies/goal-rules/implicit.mjs: one JSON line in per piece {id, words, gaps}; one line out {id, doer, obj,
    elided}: doer/obj per word [target, p] (target a word index or a special name), elided [p] at word 0"""
    ck = Hm.trunk_ck(a.trunk); m, fz = S.from_ck(ck, 'cpu'); hm = load_head(a.head, ck)
    print(json.dumps({'ready': True, 'head': os.path.abspath(a.head)}), flush=True)
    for l in sys.stdin:
        if not l.strip(): continue
        r = json.loads(l); words = r.get('words') or []; out = {'id': r.get('id'), 'doer': [], 'obj': [], 'elided': None}
        if words and len(words) <= S.MAXPOS:
            with torch.no_grad():
                inp = fz.batch([fz.message(list(words), [(g or '')[:3] for g in r['gaps']])], 'cpu')
                o = hm(m.encode(*inp), inp[-1]); n = len(words)
                for k in ('doer', 'obj'):
                    pr = torch.softmax(o[k][0, :n, :NS + n].float(), -1)
                    out[k] = [[(SPECIALS[q] if q < NS else q - NS), round(float(pr[i, q]), 3)] for i in range(n) for q in [int(pr[i].argmax())]]
                out['elided'] = round(float(torch.softmax(o['elided'][0, 0].float(), -1)[1]), 3)
        sys.stdout.write(json.dumps(out) + '\n'); sys.stdout.flush()


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('cmd'); ap.add_argument('--trunk', required=True); ap.add_argument('--data'); ap.add_argument('--out'); ap.add_argument('--head')
    ap.add_argument('--epochs', type=int, default=20); ap.add_argument('--lr', type=float, default=1e-3); ap.add_argument('--layers', type=int, default=1)
    ap.add_argument('--tokens', type=int, default=4096); ap.add_argument('--seed', type=int, default=1); ap.add_argument('--threads', type=int, default=4)
    ap.add_argument('--device', default='cuda' if torch.cuda.is_available() else 'cpu')
    a = ap.parse_args(); torch.set_num_threads(a.threads)
    {'train': train, 'measure': measure, 'serve': serve}[a.cmd](a)


if __name__ == '__main__':
    main()
