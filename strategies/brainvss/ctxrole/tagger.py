"""The contextual word-role tagger of brainVSS (--ctx-role): a small transformer encoder that gives every word of a message
its role in the syntax circuit, decided in context: the type of the wire whose value holds the word and the key
("nominal.head", "clause.auxiliary", "relation.marker", ...), the clause form for a clause's verb ("clause.verb.nonfinite"),
and whether the word starts a value. brainVSS's word kinds are otherwise made from a context-free per-word row (--kind-lex)
and a 7-word window; this tagger reads the whole message (docs/results/2026-12-05-c17ns-diagnosis: part-of-speech and
clause-form errors decidable from the words around).

Input: the reader's own input, the words and the gap atoms (the first 3 characters of the punctuation before each word and
after the last: prep.py gap_atom), so the records (prep.py's vocabulary and gap vocabulary) and the reader (decode.py
prepare) give the tagger the same thing. A word is the sum of: its lower-cased form (words seen at least --min-count times;
others share one row), its letter-case shape, hashed character n-grams (3-5 of "<word>", prefixes 1-3, suffixes 1-4; an
EmbeddingBag, so rare and misspelt words still get a representation), the gap atoms before and after it.

Output per word (the channel brainVSS reads): the role distribution (len(TAGS) numbers) and the probability that the word
starts a value; the pseudo-word </s> gets zeros.

Folds (stacking): the text's fold is sha1(normalised text) mod 2. A tagger trained on fold f annotates the brainVSS training
records of the other fold, so brainVSS learns how far to trust tags on text the tagger never saw; the reader's tagger is
the fold-0 tagger (the same kind of tags as in training).

  python tagger.py train --data data.jsonl --fold 0 --out DIR [--epochs 3]        # trains on the texts of fold 0
  python tagger.py measure --ckpt DIR --data data.jsonl [--fold 1] [--src general/real-segments]
  python tagger.py annotate --records PREFIX --ckpt0 DIR0 --ckpt1 DIR1 [--reader DIR0]   # writes PREFIX.ctxrole.npy/.json
  python tagger.py annotate --records PREFIX --reader DIR0                              # eval sets: the reader's tagger only
  python tagger.py annotate --records PREFIX --model BRAINVSS_RUN                      # by the tagger saved in a brainVSS model.pt
  python tagger.py sample --ckpt DIR --data sample-tags.jsonl [--out res.json]          # on the rejected c17ns pieces
"""
import argparse, hashlib, json, math, os, random, re, sys, time, zlib
from functools import lru_cache
import numpy as np
import torch, torch.nn as nn, torch.nn.functional as F

TAGS = ['clause.verb.declarative', 'clause.verb.imperative', 'clause.verb.interrogative', 'clause.verb.nonfinite',
        'clause.verb.fragment', 'clause.auxiliary', 'clause.negation', 'clause.modifier', 'clause.discourse',
        'nominal.head', 'nominal.dependent', 'relation.marker', 'relation.negation', 'coordination.conjunction']
TI = {t: i for i, t in enumerate(TAGS)}
NOUT = len(TAGS) + 1            # the channel: role distribution + start probability
MAXPOS = 256
NHASH = 20011
SHAPES = 8


def norm_text(s):
    """the normalised text of eval-texts.mjs / build-data.mjs (lower case, letters and digits, single spaces)"""
    s = s.lower().replace('\\n', ' ').replace('\\t', ' ')
    return ' '.join(re.sub(r'[^\w]|_', ' ', s).split())


def fold_of(text):
    return hashlib.sha1(norm_text(text).encode('utf-8')).digest()[0] % 2


def shape_of(w):
    if any(c.isdigit() for c in w): return 1 if all(c.isdigit() or c in '.,' for c in w) else 2
    if not any(c.isalpha() for c in w): return 3
    if w.isupper() and len(w) > 1: return 4
    if w[:1].isupper(): return 5 if w[1:].islower() or len(w) == 1 else 6
    return 7 if w.islower() else 0


@lru_cache(maxsize=500000)
def grams_of(lw):
    s = '<' + lw + '>'; g = []
    for n in (3, 4, 5):
        for i in range(len(s) - n + 1): g.append(s[i:i + n])
    for k in (1, 2, 3): g.append('P:' + lw[:k])
    for k in (1, 2, 3, 4): g.append('S:' + lw[-k:])
    return tuple(sorted({zlib.crc32(x.encode('utf-8')) % NHASH for x in g}))


class Tagger(nn.Module):
    def __init__(self, nword, ngap, d=192, layers=4, heads=4, ff=512, drop=0.1):
        super().__init__()
        self.word = nn.Embedding(nword, d); self.shape = nn.Embedding(SHAPES, d)
        self.grams = nn.EmbeddingBag(NHASH, d, mode='mean')
        self.gb, self.ga = nn.Embedding(ngap, d), nn.Embedding(ngap, d)
        self.pos = nn.Embedding(MAXPOS, d)
        layer = nn.TransformerEncoderLayer(d, heads, ff, drop, batch_first=True, norm_first=True, activation='gelu')
        self.enc = nn.TransformerEncoder(layer, layers, enable_nested_tensor=False)
        self.norm = nn.LayerNorm(d)
        self.tag = nn.Linear(d, len(TAGS)); self.start = nn.Linear(d, 2)

    def forward(self, wid, shp, gidx, goff, gb, ga, mask):
        B, L = wid.shape
        e = self.word(wid) + self.shape(shp) + self.grams(gidx, goff).view(B, L, -1) + self.gb(gb) + self.ga(ga)
        e = e + self.pos(torch.arange(L, device=wid.device).clamp(max=MAXPOS - 1))[None]
        h = self.norm(self.enc(e, src_key_padding_mask=~mask))
        return self.tag(h), self.start(h)


class Featurizer:
    def __init__(self, words, gaps):
        self.words = words; self.gaps = gaps
        self.wi = {w: i for i, w in enumerate(words)}; self.gi = {g: i for i, g in enumerate(gaps)}

    def message(self, words, gaps):
        """words (n), gap atoms (n + 1) -> per-word ids"""
        lw = [w.lower() for w in words]
        return dict(wid=[self.wi.get(w, 1) for w in lw], shp=[shape_of(w) for w in words], grams=[grams_of(w) for w in lw],
                    gb=[self.gi.get(g, 1) for g in gaps[:len(words)]], ga=[self.gi.get(g, 1) for g in gaps[1:len(words) + 1]])

    def batch(self, items, dev):
        B = len(items); L = max(len(x['wid']) for x in items)
        z = lambda: torch.zeros(B, L, dtype=torch.long)
        wid, shp, gb, ga = z(), z(), z(), z(); mask = torch.zeros(B, L, dtype=torch.bool)
        gidx, goff = [], []
        for b, x in enumerate(items):
            n = len(x['wid'])
            wid[b, :n] = torch.tensor(x['wid']); shp[b, :n] = torch.tensor(x['shp']); gb[b, :n] = torch.tensor(x['gb']); ga[b, :n] = torch.tensor(x['ga'])
            mask[b, :n] = True
            for j in range(L):
                goff.append(len(gidx))
                if j < n: gidx.extend(x['grams'][j])
                else: gidx.append(0)
        t = lambda v: v.to(dev)
        return t(wid), t(shp), torch.tensor(gidx, dtype=torch.long, device=dev), torch.tensor(goff, dtype=torch.long, device=dev), t(gb), t(ga), t(mask)


def load(ckdir, dev='cpu'):
    ck = torch.load(os.path.join(ckdir, 'tagger.pt'), map_location='cpu', weights_only=False)
    return from_ck(ck, dev)


def from_ck(ck, dev='cpu'):
    """a tagger and its featurizer from a checkpoint dict (tagger.pt, or the copy brainVSS keeps in its model.pt). A
    syntacticSegmenter checkpoint (arch='syntactic-segmenter', strategies/syntactic-segmenter/segmenter.py) gives the
    segmenter, whose forward returns the same role and start logits: brainVSS switches with --ctx-role alone."""
    if ck.get('arch') == 'syntactic-segmenter':
        sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'syntactic-segmenter'))
        import segmenter
        return segmenter.from_ck(ck, dev)
    assert ck['tags'] == TAGS, 'tag set differs'
    m = Tagger(len(ck['words']), len(ck['gaps']), **ck['cfg']); m.load_state_dict({k: v.float() for k, v in ck['state'].items()}); m.eval().to(dev)
    return m, Featurizer(ck['words'], ck['gaps'])


def channel(m, fz, msgs, dev='cpu', bs=256):
    """msgs: [(words, gap atoms)] -> [np.float16 (n + 1, NOUT)]: per word the role distribution and the start probability,
    a zero row for </s>. Rounded to float16, as the records store it."""
    out = [None] * len(msgs)
    order = sorted(range(len(msgs)), key=lambda i: len(msgs[i][0]))
    with torch.no_grad():
        for s in range(0, len(order), bs):
            idx = [i for i in order[s:s + bs]]
            ne = [i for i in idx if len(msgs[i][0])]
            for i in idx:
                if not len(msgs[i][0]): out[i] = np.zeros((1, NOUT), np.float16)
            if not ne: continue
            items = [fz.message(*msgs[i]) for i in ne]
            tg, st = m(*fz.batch(items, dev))
            p = torch.cat([torch.softmax(tg.float(), -1), torch.softmax(st.float(), -1)[..., 1:]], -1).cpu().numpy()
            for b, i in enumerate(ne):
                n = len(msgs[i][0]); a = np.zeros((n + 1, NOUT), np.float16); a[:n] = p[b, :n]; out[i] = a
    return out


def mem_available_gb():
    for line in open('/proc/meminfo'):
        if line.startswith('MemAvailable:'): return int(line.split()[1]) / 1048576
    return 1e9


def read_rows(path, fold=None, other=False):
    rows = []
    for l in open(path):
        if not l.strip(): continue
        r = json.loads(l); f = fold_of(r['text'])
        if fold is None or (f == fold) != other: rows.append(r)
    return rows


def train(a):
    dev = torch.device(a.device); random.seed(a.seed); torch.manual_seed(a.seed)
    rows = read_rows(a.data, a.fold)
    random.shuffle(rows)
    dv = rows[:2000]; tr = rows[2000:]
    cnt = {}; gcnt = {}
    for r in tr:
        for w in r['words']: cnt[w.lower()] = cnt.get(w.lower(), 0) + 1
        for g in r['gaps']: gcnt[g] = gcnt.get(g, 0) + 1
    words = ['<pad>', '<unk>'] + sorted([w for w, c in cnt.items() if c >= a.min_count], key=lambda w: -cnt[w])[:a.max_words]
    gaps = ['', '<unk>'] + sorted([g for g, c in gcnt.items() if c >= 5 and g != ''], key=lambda g: -gcnt[g])
    fz = Featurizer(words, gaps)
    cfg = dict(d=a.d, layers=a.layers, heads=4, ff=a.d * 8 // 3, drop=0.1)
    m = Tagger(len(words), len(gaps), **cfg).to(dev)
    print(f'fold {a.fold}: train {len(tr)} dev {len(dv)} words {len(words)} gaps {len(gaps)} params {sum(p.numel() for p in m.parameters())/1e6:.2f}M', flush=True)
    items = []
    for r in tr:
        if len(r['words']) > MAXPOS: continue
        x = fz.message(r['words'], r['gaps']); x['y'] = [TI[t] for t in r['tags']]; x['s'] = r['starts']; items.append(x)
    dvi = []
    for r in dv:
        x = fz.message(r['words'], r['gaps']); x['y'] = [TI[t] for t in r['tags']]; x['s'] = r['starts']; dvi.append(x)
    # batches of similar length (fewer pads), shuffled
    opt = torch.optim.AdamW(m.parameters(), lr=a.lr, weight_decay=0.01)
    def batches():
        idx = sorted(range(len(items)), key=lambda i: (len(items[i]['wid']), random.random()))
        bl, cur, tok = [], [], 0
        for i in idx:
            cur.append(i); tok += len(items[i]['wid'])
            if tok >= a.tokens: bl.append(cur); cur, tok = [], 0
        if cur: bl.append(cur)
        random.shuffle(bl); return bl
    nb = len(batches()); total = nb * a.epochs
    sched = torch.optim.lr_scheduler.LambdaLR(opt, lambda s: min(1, s / 500) * 0.5 * (1 + math.cos(math.pi * min(1, s / total))))
    def ys(bt, key, L):
        y = torch.full((len(bt), L), -100, dtype=torch.long)
        for b, x in enumerate(bt): y[b, :len(x[key])] = torch.tensor(x[key])
        return y.to(dev)
    def evaluate():
        m.eval(); ok = n = 0
        with torch.no_grad():
            for s in range(0, len(dvi), 128):
                bt = dvi[s:s + 128]; inp = fz.batch(bt, dev); tg, _ = m(*inp); y = ys(bt, 'y', inp[0].shape[1]); k = y != -100
                ok += (tg.argmax(-1)[k] == y[k]).sum().item(); n += k.sum().item()
        m.train(); return ok / max(1, n)
    t0 = time.time(); step = 0
    for ep in range(a.epochs):
        m.train(); tot = 0; c = 0
        for bi in batches():
            bt = [items[i] for i in bi]; inp = fz.batch(bt, dev); L = inp[0].shape[1]
            tg, st = m(*inp)
            loss = F.cross_entropy(tg.reshape(-1, len(TAGS)), ys(bt, 'y', L).reshape(-1), ignore_index=-100) + \
                0.5 * F.cross_entropy(st.reshape(-1, 2), ys(bt, 's', L).reshape(-1), ignore_index=-100)
            opt.zero_grad(); loss.backward(); torch.nn.utils.clip_grad_norm_(m.parameters(), 1.0); opt.step(); sched.step(); step += 1
            tot += loss.item(); c += 1
            if step % 1000 == 0:
                print(f'ep {ep+1} step {step}/{total} loss {tot/c:.4f} dev tag acc {evaluate():.4f} {time.time()-t0:.0f}s', flush=True); tot = c = 0
                if mem_available_gb() < 10: raise SystemExit('MemAvailable < 10 GB: stopped')
    acc = evaluate()
    os.makedirs(a.out, exist_ok=True)
    ck = dict(cfg=cfg, tags=TAGS, words=words, gaps=gaps, fold=a.fold, state={k: v.half() for k, v in m.state_dict().items()},
              data=os.path.abspath(a.data), dev_acc=acc)
    torch.save(ck, os.path.join(a.out, 'tagger.pt'))
    print(f'saved; dev tag acc {acc:.4f}; {os.path.getsize(os.path.join(a.out, "tagger.pt"))/1e6:.1f} MB; {time.time()-t0:.0f}s', flush=True)


def measure(a):
    m, fz = load(a.ckpt, a.device)
    ck = torch.load(os.path.join(a.ckpt, 'tagger.pt'), map_location='cpu', weights_only=False)
    rows = read_rows(a.data, 1 - ck['fold'])       # held out: the other fold
    groups = {}
    for r in rows:
        g = 'real-segments' if r['src'] == 'general/real-segments' else 'real-segments-pieces' if r['src'] == 'general/real-segments-pieces' else 'other'
        groups.setdefault(g, []).append(r)
    rnd = random.Random(20261205); res = {}
    for g, rs in sorted(groups.items()):
        rnd.shuffle(rs); rs = rs[:a.limit]
        P = channel(m, fz, [(r['words'], r['gaps']) for r in rs], a.device)
        ok = n = sok = 0; conf = {}
        for r, p in zip(rs, P):
            pr = p[:-1, :len(TAGS)].astype(np.float32).argmax(-1)
            for t, q in zip(r['tags'], pr):
                n += 1; ok += TAGS[q] == t
                if TAGS[q] != t: conf[(t, TAGS[q])] = conf.get((t, TAGS[q]), 0) + 1
            sok += sum(int(s == (p[i, -1] > 0.5)) for i, s in enumerate(r['starts']))
            pass
        res[g] = dict(messages=len(rs), words=n, tag_acc=round(ok / max(1, n), 4), start_acc=round(sok / max(1, n), 4),
                      top_confusions=[f'{x} -> {y}: {c}' for (x, y), c in sorted(conf.items(), key=lambda z: -z[1])[:12]])
    print(json.dumps(res, indent=1))
    if a.out: json.dump(res, open(a.out, 'w'), indent=1)


def annotate(a):
    """the brainVSS records PREFIX (prep.py): per token of every message the channel, from the words and gap atoms the
    records hold; fold f's messages by the tagger trained on the other fold (--ckpt0/--ckpt1), or all by --reader"""
    z = np.load(a.records + '.npz', mmap_mode='r')
    msgs, toks, gb = z['msgs'], z['toks'], z['gb']
    vocab = json.load(open(a.records + '.vocab.json')); gvocab = json.load(open(a.records + '.gaps.json'))
    texts = json.load(open(a.records + '.texts.json'))
    assert len(texts) == len(msgs), (len(texts), len(msgs))
    out = np.zeros((len(toks), NOUT), np.float16)
    taggers = {}
    if a.ckpt0: taggers[1] = load(a.ckpt0, a.device)        # fold-1 messages: by the tagger trained on fold 0
    if a.ckpt1: taggers[0] = load(a.ckpt1, a.device)
    reader = load(a.reader, a.device) if a.reader else None
    if a.model:         # a brainVSS model folder: the tagger saved in its model.pt (the reader's own)
        reader = from_ck(torch.load(os.path.join(a.model, 'model.pt'), map_location='cpu', weights_only=False)['ctx_role'], a.device)
    t0 = time.time(); groups = {}
    for mi in range(len(msgs)):
        f = fold_of(texts[mi]) if taggers else -1
        groups.setdefault(f if f in taggers else -1, []).append(mi)
    for f, mis in groups.items():
        m, fz = taggers[f] if f in taggers else reader
        for s in range(0, len(mis), 50000):
            chunk = mis[s:s + 50000]; ms = []
            for mi in chunk:
                t_, n_ = int(msgs[mi, 0]), int(msgs[mi, 1])
                ws = [vocab[i] for i in toks[t_:t_ + n_ - 1]]; gs = [gvocab[i] for i in gb[t_:t_ + n_]]
                ms.append((ws, gs))
            P = channel(m, fz, ms, a.device, bs=512)
            for mi, p in zip(chunk, P):
                t_, n_ = int(msgs[mi, 0]), int(msgs[mi, 1]); out[t_:t_ + n_] = p
            print(f'fold group {f}: {s + len(chunk)}/{len(mis)} {time.time()-t0:.0f}s', flush=True)
    np.save(a.records + '.ctxrole.npy', out)
    sha = lambda d: hashlib.sha1(open(os.path.join(d, 'tagger.pt'), 'rb').read()).hexdigest() if d else None
    json.dump(dict(records=os.path.abspath(a.records), ckpt0=a.ckpt0 and os.path.abspath(a.ckpt0), ckpt1=a.ckpt1 and os.path.abspath(a.ckpt1),
                   reader=a.reader and os.path.abspath(a.reader), reader_sha1=sha(a.reader), model=a.model and os.path.abspath(a.model), messages={str(k): len(v) for k, v in groups.items()},
                   tokens=len(toks), nout=NOUT), open(a.records + '.ctxrole.json', 'w'), indent=1)
    print('saved', a.records + '.ctxrole.npy', out.shape, f'{time.time()-t0:.0f}s', flush=True)


def sample(a):
    """the tagger on the rejected c17ns pieces (sample-tags.mjs): where the judge accepted spaCy's reading, its roles are the
    reference; the words whose c17ns role differs from it are the words c17ns gets wrong (decidable by an accepted reading)"""
    m, fz = load(a.ckpt, a.device)
    rows = [json.loads(l) for l in open(a.data) if l.strip()]
    rows = [r for r in rows if r['spacy'] and r['c17ns'] and len(r['spacy']) == len(r['words'])]
    P = channel(m, fz, [(r['words'], r['gaps']) for r in rows], a.device)
    C = {}
    def add(g, k, v=1): C.setdefault(g, {}); C[g][k] = C[g].get(k, 0) + v
    ex = []
    for r, p in zip(rows, P):
        pr = [TAGS[i] for i in p[:-1, :len(TAGS)].astype(np.float32).argmax(-1)]
        for i, (ref, c, t) in enumerate(zip(r['spacy'], r['c17ns'], pr)):
            add('all words', 'n'); add('all words', 'tagger = reference', t == ref); add('all words', 'c17ns = reference', c == ref)
            if c != ref:
                for g in ('words c17ns gets wrong', 'words c17ns gets wrong, cause: ' + r['cause']):
                    add(g, 'n'); add(g, 'tagger = reference', t == ref); add(g, 'tagger = c17ns', t == c)
                if len(ex) < 40: ex.append(f"{r['words'][i]!r} in {' '.join(r['words'][max(0, i - 4):i + 5])!r}: reference {ref}, c17ns {c}, tagger {t}")
    res = dict(texts=len(rows), counts=C, examples=ex)
    for g, d in C.items():
        for k in list(d):
            if k != 'n': d[k + ' %'] = round(100 * d[k] / max(1, d['n']), 1)
    print(json.dumps(res, indent=1))
    if a.out: json.dump(res, open(a.out, 'w'), indent=1)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('cmd'); ap.add_argument('--data'); ap.add_argument('--fold', type=int, default=0); ap.add_argument('--out')
    ap.add_argument('--epochs', type=int, default=3); ap.add_argument('--d', type=int, default=192); ap.add_argument('--layers', type=int, default=4)
    ap.add_argument('--lr', type=float, default=1e-3); ap.add_argument('--tokens', type=int, default=4096); ap.add_argument('--seed', type=int, default=1)
    ap.add_argument('--min-count', type=int, default=5); ap.add_argument('--max-words', type=int, default=20000)
    ap.add_argument('--ckpt'); ap.add_argument('--limit', type=int, default=5000)
    ap.add_argument('--records'); ap.add_argument('--ckpt0'); ap.add_argument('--ckpt1'); ap.add_argument('--reader'); ap.add_argument('--model')
    ap.add_argument('--threads', type=int, default=8)
    ap.add_argument('--device', default='cuda' if torch.cuda.is_available() else 'cpu')
    a = ap.parse_args(); torch.set_num_threads(a.threads)
    {'train': train, 'measure': measure, 'annotate': annotate, 'sample': sample}[a.cmd](a)


if __name__ == '__main__':
    main()
