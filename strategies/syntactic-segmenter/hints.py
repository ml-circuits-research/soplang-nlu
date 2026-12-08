"""The semantic-goal hint heads of syntacticSegmenter (owner decision 2026-12-06/07): in the same single pass that gives
brainVSS its word-role channel, the segmenter also gives hints for the semantic-goal layer (strategies/goal-rules):
  act     per word, the wire type of the goal wire the word stands for (20 types, docs/semantic-goal/README.md);
  ref     at a pronoun or a pointing word, where it points: a word of the same piece, NONE (no referent) or OUTSIDE (not in
          this piece: an earlier sentence or turn, or outside the text);
  person  the person or group of the referent: speaker, addressee, third, group.
Labels: hints-data.mjs (computed by code from the judged goal circuits of webmeet-dataset semantic-goal/train/).

The trunk (the encoder and every syntax head) is the segmenter that brainVSS's model.pt already carries, frozen: the hint
heads read its encoder states and add one small transformer layer of their own, so every syntax output stays exactly
as it was (parity by construction; checked by `parity`). The heads are saved apart (hints.pt) with the SHA-1 of the
trunk they were trained on; loading them beside another trunk fails.

One pass: `channel_and_hints` runs the encoder once and returns the brainVSS channel, computed exactly as
ctxrole/tagger.py channel computes it, and the hints from the same encoder states (brainvss/e1/decode.py prepare).

  python hints.py train   --trunk <brainVSS model dir or segmenter dir> --data hints/data.jsonl --out DIR [--epochs 30]
  python hints.py measure --trunk ... --hints DIR/hints.pt --data hints/data.jsonl --out res.json
  python hints.py parity  --trunk ... --hints DIR/hints.pt --data hints/data.jsonl     # channel with hints == channel alone
  python hints.py annotate --trunk ... --hints DIR/hints.pt --data pieces.jsonl --out hints.jsonl   # hints of pieces read elsewhere
"""
import argparse, hashlib, json, math, os, random, sys, time
import numpy as np
import torch, torch.nn as nn, torch.nn.functional as F

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
sys.path.insert(0, os.path.join(HERE, '..', 'brainvss', 'ctxrole'))
import segmenter as S                   # noqa: E402
import tagger as CT                     # noqa: E402

ACTS = ['info', 'profile', 'preference', 'constraint', 'desire', 'intention', 'opinion', 'query', 'task', 'suggestion',
        'commitment', 'declaration', 'answer', 'correction', 'agreement', 'disagreement', 'acknowledgement', 'topic', 'expressive', 'attachment']
PERSONS = ['speaker', 'addressee', 'third', 'group']
REF_NONE, REF_OUTSIDE = -2, -3          # the data's codes; pointer index 0 = none, 1 = outside, word j = j + 2
ARCH = 'segmenter-hints'


def trunk_ck(path):
    """the segmenter checkpoint dict: <dir>/tagger.pt, or the ctx_role a brainVSS model.pt carries"""
    if os.path.exists(os.path.join(path, 'tagger.pt')):
        return torch.load(os.path.join(path, 'tagger.pt'), map_location='cpu', weights_only=False)
    ck = torch.load(os.path.join(path, 'model.pt'), map_location='cpu', weights_only=False).get('ctx_role')
    assert ck and ck.get('arch') == S.ARCH, 'no syntacticSegmenter in ' + path
    return ck


def trunk_sha(ck):
    return hashlib.sha1(b''.join(v.cpu().numpy().tobytes() for _, v in sorted(ck['state'].items()))).hexdigest()


class Hints(nn.Module):
    def __init__(self, d=192, layers=1, heads=4, ff=512, drop=0.1, dk=64):
        super().__init__()
        layer = nn.TransformerEncoderLayer(d, heads, ff, drop, batch_first=True, norm_first=True, activation='gelu')
        self.enc = nn.TransformerEncoder(layer, layers, enable_nested_tensor=False) if layers else None
        self.norm = nn.LayerNorm(d)
        self.act = nn.Linear(d, len(ACTS)); self.person = nn.Linear(d, len(PERSONS))
        self.ptr = nn.Linear(d, 2 * dk); self.special = nn.Parameter(torch.zeros(2, dk)); self.dk = dk

    def forward(self, h, mask):
        """h: the trunk's encoder states [B, L, d] -> act [B, L, 20], person [B, L, 4], ref [B, L, L + 2]"""
        x = self.enc(h, src_key_padding_mask=~mask) if self.enc is not None else h
        x = self.norm(x)
        B, L, _ = x.shape
        q, k = self.ptr(x).view(B, L, 2, self.dk).unbind(2)
        s = 1 / math.sqrt(self.dk)
        words = torch.einsum('bid,bjd->bij', q, k) * s
        words = words.masked_fill(~mask[:, None, :], -1e4)
        special = torch.einsum('bid,sd->bis', q, self.special) * s
        return dict(act=self.act(x), person=self.person(x), ref=torch.cat([special, words], -1))


def load_hints(path, trunk, dev='cpu'):
    """the hint heads of hints.pt; trunk: the segmenter checkpoint dict they must sit on"""
    hk = torch.load(path, map_location='cpu', weights_only=False)
    assert hk.get('arch') == ARCH, 'not a hints checkpoint: ' + path
    if hk['trunk_sha'] != trunk_sha(trunk): raise ValueError('hints %s were trained on another segmenter trunk' % path)
    hm = Hints(**hk['cfg']); hm.load_state_dict({k: v.float() for k, v in hk['state'].items()}); hm.eval().to(dev)
    return hm


def channel_and_hints(m, fz, hm, words, gaps, dev='cpu'):
    """one message, one encoder pass: (the brainVSS channel as tagger.py channel gives it, float16 (n + 1, NOUT); the hints
    of the same encoder states, or None without hint heads)"""
    n = len(words)
    if not n: return np.zeros((1, CT.NOUT), np.float16), None
    with torch.no_grad():
        inp = fz.batch([fz.message(words, gaps)], dev)
        h = m.encode(*inp)
        tg, st = m.tag(h), m.start(h)            # Segmenter.forward, exactly
        p = torch.cat([torch.softmax(tg.float(), -1), torch.softmax(st.float(), -1)[..., 1:]], -1).cpu().numpy()
        a = np.zeros((n + 1, CT.NOUT), np.float16); a[:n] = p[0, :n]
        return a, (decode_hints(hm(h, inp[-1]), n) if hm is not None else None)


def decode_hints(o, n, b=0):
    """per word: act [type, p], person [class, p], ref [target, p] (target: a word index, 'none' or 'outside')"""
    act = torch.softmax(o['act'][b, :n].float(), -1); per = torch.softmax(o['person'][b, :n].float(), -1)
    ref = torch.softmax(o['ref'][b, :n, :n + 2].float(), -1)
    out = dict(act=[], person=[], ref=[])
    for i in range(n):
        j = int(act[i].argmax()); out['act'].append([ACTS[j], round(float(act[i, j]), 3)])
        j = int(per[i].argmax()); out['person'].append([PERSONS[j], round(float(per[i, j]), 3)])
        j = int(ref[i].argmax()); out['ref'].append(['none' if j == 0 else 'outside' if j == 1 else j - 2, round(float(ref[i, j]), 3)])
    return out


# ---------- data and training ----------
def read(path, split):
    return [r for r in (json.loads(l) for l in open(path) if l.strip()) if r['split'] == split and len(r['words']) <= S.MAXPOS]


def labels(r):
    ref = [-100 if x == -1 else 0 if x == REF_NONE else 1 if x == REF_OUTSIDE else x + 2 for x in r['ref']]
    return dict(act=[x if x >= 0 else -100 for x in r['act']], person=[x if x >= 0 else -100 for x in r['person']], ref=ref)


def encode_all(m, fz, rows, dev, bs=64):
    """the frozen trunk's encoder states of every row (computed once): list of float16 [n, d] tensors"""
    out = [None] * len(rows); order = sorted(range(len(rows)), key=lambda i: len(rows[i]['words']))
    with torch.no_grad():
        for s in range(0, len(order), bs):
            idx = order[s:s + bs]
            inp = fz.batch([fz.message(rows[i]['words'], rows[i]['gaps']) for i in idx], dev)
            h = m.encode(*inp)
            for b, i in enumerate(idx): out[i] = h[b, :len(rows[i]['words'])].half().cpu()
    return out


def batch_of(H, Y, idx, dev):
    L = max(H[i].shape[0] for i in idx); d = H[idx[0]].shape[1]
    h = torch.zeros(len(idx), L, d); mask = torch.zeros(len(idx), L, dtype=torch.bool)
    ys = {k: torch.full((len(idx), L), -100, dtype=torch.long) for k in ('act', 'person', 'ref')}
    for b, i in enumerate(idx):
        n = H[i].shape[0]; h[b, :n] = H[i].float(); mask[b, :n] = True
        for k in ys: ys[k][b, :n] = torch.tensor(Y[i][k])
    return h.to(dev), mask.to(dev), {k: v.to(dev) for k, v in ys.items()}


def class_weights(Y, key, n, power):
    """inverse-frequency weights (to the power given) so rare types are learned too; a class with no example weighs 1"""
    c = np.ones(n)
    for y in Y:
        for x in y[key]:
            if x >= 0: c[x] += 1
    w = (c.sum() / (n * c)) ** power
    return torch.tensor(w / w.mean(), dtype=torch.float)


def train(a):
    dev = torch.device(a.device); random.seed(a.seed); torch.manual_seed(a.seed)
    ck = trunk_ck(a.trunk); m, fz = S.from_ck(ck, dev)
    for p in m.parameters(): p.requires_grad = False
    tr = read(a.data, 'train'); random.shuffle(tr)
    dv = tr[:300]; tr = tr[300:]
    t0 = time.time(); Htr = encode_all(m, fz, tr, dev); Hdv = encode_all(m, fz, dv, dev)
    Ytr = [labels(r) for r in tr]; Ydv = [labels(r) for r in dv]
    print(f'train {len(tr)} dev {len(dv)} rows; encoded in {time.time()-t0:.0f}s', flush=True)
    cfg = dict(d=ck['cfg']['d'], layers=a.layers, heads=4, ff=ck['cfg']['d'] * 8 // 3, drop=0.1, dk=64)
    hm = Hints(**cfg).to(dev)
    wa = class_weights(Ytr, 'act', len(ACTS), a.balance).to(dev); wp = class_weights(Ytr, 'person', len(PERSONS), a.balance).to(dev)
    opt = torch.optim.AdamW(hm.parameters(), lr=a.lr, weight_decay=0.01)
    def batches(n):
        idx = sorted(range(n), key=lambda i: (Htr[i].shape[0], random.random())); bl, cur, tok = [], [], 0
        for i in idx:
            cur.append(i); tok += Htr[i].shape[0]
            if tok >= a.tokens: bl.append(cur); cur, tok = [], 0
        if cur: bl.append(cur)
        random.shuffle(bl); return bl
    total = len(batches(len(tr))) * a.epochs
    sched = torch.optim.lr_scheduler.LambdaLR(opt, lambda s: min(1, s / 100) * 0.5 * (1 + math.cos(math.pi * min(1, s / total))))
    def ce(o, y, w=None):
        k = y != -100
        return F.cross_entropy(o[k].float(), y[k], weight=w) if k.any() else o.sum() * 0
    def evaluate():
        hm.eval(); C = {k: [0, 0] for k in ('act', 'person', 'ref')}
        with torch.no_grad():
            for s in range(0, len(dv), 64):
                idx = list(range(s, min(len(dv), s + 64))); h, mask, ys = batch_of(Hdv, Ydv, idx, dev); o = hm(h, mask)
                for k in C:
                    sel = ys[k] != -100; C[k][0] += (o[k].argmax(-1)[sel] == ys[k][sel]).sum().item(); C[k][1] += sel.sum().item()
        hm.train(); return {k: round(v[0] / max(1, v[1]), 4) for k, v in C.items()}
    step = 0; best = None
    for ep in range(a.epochs):
        tot = c = 0
        for bi in batches(len(tr)):
            h, mask, ys = batch_of(Htr, Ytr, bi, dev); o = hm(h, mask)
            loss = ce(o['act'], ys['act'], wa) + 0.5 * ce(o['person'], ys['person'], wp) + a.ref_weight * ce(o['ref'], ys['ref'])
            opt.zero_grad(); loss.backward(); torch.nn.utils.clip_grad_norm_(hm.parameters(), 1.0); opt.step(); sched.step(); step += 1
            tot += loss.item(); c += 1
        ev = evaluate()
        print(f'ep {ep+1} step {step}/{total} loss {tot/max(1,c):.4f} dev {ev} {time.time()-t0:.0f}s', flush=True)
    os.makedirs(a.out, exist_ok=True)
    hk = dict(arch=ARCH, cfg=cfg, acts=ACTS, persons=PERSONS, state={k: v.half() for k, v in hm.state_dict().items()}, trunk_sha=trunk_sha(ck),
              trunk=os.path.abspath(a.trunk), data=os.path.abspath(a.data), train_rows=len(tr), epochs=a.epochs, lr=a.lr, balance=a.balance, dev=evaluate())
    torch.save(hk, os.path.join(a.out, 'hints.pt'))
    print(f'saved {a.out}/hints.pt; {os.path.getsize(os.path.join(a.out, "hints.pt"))/1e6:.2f} MB; {time.time()-t0:.0f}s', flush=True)


def measure(a):
    """held-out (split eval: 10% of the source ids) accuracy of each head, with simple baselines"""
    dev = torch.device(a.device); ck = trunk_ck(a.trunk); m, fz = S.from_ck(ck, dev); hm = load_hints(a.hints, ck, dev)
    tr = read(a.data, 'train'); ev = read(a.data, 'eval')
    # baselines: act = the type the word has most often in training (else the most frequent type); person = the class the
    # word has most often; ref = OUTSIDE always (the most frequent target)
    from collections import Counter, defaultdict
    wa, wp, allA = defaultdict(Counter), defaultdict(Counter), Counter()
    for r in tr:
        for w, x in zip(r['words'], r['act']):
            if x >= 0: wa[w.lower()][x] += 1; allA[x] += 1
        for w, x in zip(r['words'], r['person']):
            if x >= 0: wp[w.lower()][x] += 1
    topA = allA.most_common(1)[0][0]
    H = encode_all(m, fz, ev, dev); Y = [labels(r) for r in ev]
    C = Counter(); per_type = defaultdict(lambda: [0, 0, 0]); conf = Counter()
    t0 = time.time()
    with torch.no_grad():
        for s in range(0, len(ev), 64):
            idx = list(range(s, min(len(ev), s + 64))); h, mask, ys = batch_of(H, Y, idx, dev); o = hm(h, mask)
            for b, i in enumerate(idx):
                r = ev[i]; n = len(r['words'])
                pa = o['act'][b, :n].argmax(-1).tolist(); pp = o['person'][b, :n].argmax(-1).tolist(); pr = o['ref'][b, :n, :n + 2].argmax(-1).tolist()
                for j in range(n):
                    w = r['words'][j].lower(); ya, yp, yr = Y[i]['act'][j], Y[i]['person'][j], Y[i]['ref'][j]
                    if ya != -100:
                        C['act n'] += 1; C['act ok'] += pa[j] == ya; C['act base ok'] += (wa[w].most_common(1)[0][0] if wa[w] else topA) == ya
                        per_type[ACTS[ya]][0] += 1; per_type[ACTS[ya]][1] += pa[j] == ya
                        per_type[ACTS[pa[j]]][2] += 1
                        if pa[j] != ya: conf[f'{ACTS[ya]} -> {ACTS[pa[j]]}'] += 1
                        g = 'goal types beyond info/query/task' if ACTS[ya] not in ('info', 'query', 'task') else 'info/query/task'
                        C[g + ' n'] += 1; C[g + ' ok'] += pa[j] == ya
                    if yp != -100:
                        C['person n'] += 1; C['person ok'] += pp[j] == yp; C['person base ok'] += (wp[w].most_common(1)[0][0] if wp[w] else 2) == yp
                    if yr != -100:
                        kind = 'none' if yr == 0 else 'outside' if yr == 1 else 'pointer'
                        C['ref n'] += 1; C['ref ok'] += pr[j] == yr; C['ref base ok'] += yr == 1
                        C[f'ref {kind} n'] += 1; C[f'ref {kind} ok'] += pr[j] == yr
    ms = (time.time() - t0) * 1000 / max(1, len(ev))
    f = lambda k: round(C[k + ' ok'] / max(1, C[k + ' n']), 4)
    res = {'held-out pieces': len(ev), 'act: labelled words': C['act n'], 'act accuracy': f('act'), 'act baseline (the word\'s most frequent type)': round(C['act base ok'] / max(1, C['act n']), 4),
           'act on info/query/task words': f('info/query/task'), 'act on the other 17 types': f('goal types beyond info/query/task'),
           'act per type [labelled, right, predicted]': {k: v for k, v in sorted(per_type.items(), key=lambda z: -z[1][0])},
           'top act confusions': [f'{k}: {v}' for k, v in conf.most_common(12)],
           'ref: labelled pronouns': C['ref n'], 'ref accuracy': f('ref'), 'ref baseline (always outside)': round(C['ref base ok'] / max(1, C['ref n']), 4),
           'ref pointer (antecedent in the piece)': [C['ref pointer ok'], C['ref pointer n']], 'ref none': [C['ref none ok'], C['ref none n']], 'ref outside': [C['ref outside ok'], C['ref outside n']],
           'person: labelled words': C['person n'], 'person accuracy': f('person'), 'person baseline (the word\'s most frequent class)': round(C['person base ok'] / max(1, C['person n']), 4),
           'ms per piece (heads only, batched, ' + a.device + ')': round(ms, 3)}
    print(json.dumps(res, indent=1))
    if a.out: json.dump(res, open(a.out, 'w'), indent=1)


def parity(a):
    """the brainVSS channel computed with the hint heads (channel_and_hints) equals tagger.py channel, bit for bit"""
    ck = trunk_ck(a.trunk); m, fz = S.from_ck(ck, 'cpu'); hm = load_hints(a.hints, ck, 'cpu')
    rows = read(a.data, 'eval')[:a.limit]; same = 0; t0 = time.time(); t1 = 0
    for r in rows:
        gaps = r['gaps']
        ref = CT.channel(m, fz, [(r['words'], gaps)])[0]
        s = time.time(); got, hints = channel_and_hints(m, fz, hm, r['words'], gaps); t1 += time.time() - s
        same += int(ref.shape == got.shape and np.array_equal(ref, got) and hints is not None and len(hints['act']) == len(r['words']))
    print(json.dumps({'messages': len(rows), 'channel identical': same, 'ms per message, one pass with hints (CPU)': round(t1 * 1000 / max(1, len(rows)), 2)}))
    if same != len(rows): raise SystemExit('parity failed')


def annotate(a):
    """the hints of pieces read elsewhere: --data JSONL of {text, words, gaps} (lib/syntax.mjs readerInput, as the brainVSS
    worker gets them) -> --out JSONL of {text, hints: [{words, act, person, ref}]}, the record the reader gives with
    SOP_NLU_SEGMENTER_HINTS (decode.py prepare: the same channel_and_hints call, the gaps cut by gap_atom). The encoder
    pass is the brainVSS reading's own, so the hints equal those of a reading with the heads on (parity); a piece longer
    than the segmenter's positions gets none."""
    ck = trunk_ck(a.trunk); m, fz = S.from_ck(ck, 'cpu'); hm = load_hints(a.hints, ck, 'cpu')
    n_in = n_out = 0
    with open(a.out, 'w') as f:
        for l in open(a.data):
            if not l.strip(): continue
            r = json.loads(l); n_in += 1; words = r['words']
            if not words or len(words) > S.MAXPOS: f.write(json.dumps({'text': r['text'], 'hints': []}) + '\n'); continue
            gaps = [(g or '')[:3] for g in r['gaps']]
            _, h = channel_and_hints(m, fz, hm, list(words), gaps)
            f.write(json.dumps({'text': r['text'], 'hints': [dict(h, words=list(words))]}) + '\n'); n_out += 1
    print(json.dumps({'pieces': n_in, 'with hints': n_out}))


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('cmd'); ap.add_argument('--trunk', required=True); ap.add_argument('--data'); ap.add_argument('--out'); ap.add_argument('--hints')
    ap.add_argument('--epochs', type=int, default=30); ap.add_argument('--lr', type=float, default=1e-3); ap.add_argument('--layers', type=int, default=1)
    ap.add_argument('--tokens', type=int, default=4096); ap.add_argument('--seed', type=int, default=1); ap.add_argument('--balance', type=float, default=0.5)
    ap.add_argument('--ref-weight', type=float, default=1.0); ap.add_argument('--limit', type=int, default=300); ap.add_argument('--threads', type=int, default=8)
    ap.add_argument('--device', default='cuda' if torch.cuda.is_available() else 'cpu')
    a = ap.parse_args(); torch.set_num_threads(a.threads)
    {'train': train, 'measure': measure, 'parity': parity, 'annotate': annotate}[a.cmd](a)


if __name__ == '__main__':
    main()
