"""syntacticSegmenter: one small neural model for syntax hints (owner decision 2026-12-06). A shared transformer encoder
reads a whole message and several output heads give, per word, scores that the readers use as hints. It replaces the
contextual role tagger of brainVSS (strategies/brainvss/ctxrole) and the tiny clause cutter (strategies/cutter). Its
outputs are only scores: brainVSS builds and validates the circuit, and it never decides a circuit alone.

Every label is computed by code from the gold circuits of webmeet-dataset syntactic/ (labels.mjs, build-data.mjs):
  role + start   the wire type and key of the value that holds the word, a verb with its clause form (14 roles), and
                 whether the word starts a value: the ctxrole task;
  np             noun-phrase boundaries: outside / begins / inside a nominal;
  slot           at the word that stands for a nominal, clause or coordination: how another wire points to it (none,
                 subject, complement, relation end, conjunct, other);
  tie            at a linking word (the first word of a relation marker or of a coordination conjunction): pointers to
                 the words that stand for the two wires it ties (from / to; first conjunct / next conjunct);
  cut            the tiny cutter's task, in its format (strategies/cutter/model.py): joint or piece word, a pointer to
                 the first word of the word's piece, the piece kind, and the word the piece attaches to (or none).

Input: the reader's own input, the words and gap atoms (the first 3 characters of the punctuation around each word),
with the word representation of the ctxrole tagger (tagger.py Featurizer: lower-cased form, letter-case shape, hashed
character n-grams, gap atoms before and after).

The ctxrole interface is kept: a fold checkpoint is saved as <dir>/tagger.pt with the fields tagger.py reads plus
arch='syntactic-segmenter'; tagger.py from_ck builds this model for it, and Segmenter.forward returns the role and start
logits as Tagger.forward does. So brainVSS switches with one flag (--ctx-role <segmenter fold dir>) and tagger.py
annotate / channel work unchanged.

  python segmenter.py train --data data.jsonl --fold 0 --out DIR          # trains on the texts of fold 0 (sha1 of the text)
  python segmenter.py train --data data.jsonl --split train --out DIR     # trains on the tiny cutter's train split (comparison model)
  python segmenter.py train --data data.jsonl --fold 0 --out DIR --pretrain CORPUS_DIR --pre-steps N   # plan step 9: masked-word
        pretraining of the encoder on plain prose (pretrain-corpus.mjs) first, then the same labelled training
  python segmenter.py train --data data.jsonl --fold 0 --out DIR --init-pretrained DIR0/pretrained.pt   # the labelled training
        from an encoder already pretrained (the same vocabulary is checked)
  python segmenter.py measure --ckpt DIR --data data.jsonl [--baseline $SOP_NLU_LOCAL_DATA/brainvss/ctxrole/f0] --out res.json --cut-out PREFIX
  python segmenter.py predict-cut --ckpt DIR --input rows.jsonl --output out.jsonl    # rows {id, words, gaps} -> {id, cut, attach}
  python segmenter.py train-links --init-ckpt DIR0 --links-data links.jsonl --data data.jsonl --out DIR   # plan step 10: the links
        heads (role, relation, polarity of each linking word; links-data.mjs) added to a trained fold model, short training
  python segmenter.py measure-links --ckpt DIR --links-data links.jsonl --out res.json   # their accuracy on the other fold
"""
import argparse, json, math, os, random, sys, time
import numpy as np
import torch, torch.nn as nn, torch.nn.functional as F
from torch.utils.data import IterableDataset, DataLoader, get_worker_info

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE, '..', 'brainvss', 'ctxrole'))
sys.path.insert(0, os.path.join(HERE, '..', 'cutter'))
import tagger as CT                     # TAGS, Featurizer, fold_of, shape_of, grams_of, NHASH, SHAPES, MAXPOS

TAGS, TI, NOUT, MAXPOS = CT.TAGS, CT.TI, CT.NOUT, CT.MAXPOS
KINDS = ['main', 'sub', 'rel', 'nonfinite', 'paren', 'literal']
SLOTS = ['none', 'subject', 'complement', 'to', 'conjunct', 'other']
ARCH = 'syntactic-segmenter'
# plan step 10: the `links` column (docs/results/2026-12-06-links-column; the lists of strategies/links-column/core.mjs): at the
# first word of a relation's marker or a coordination's conjunction, its semantic role, the order/position relation, polarity
LINK_ROLES = ['agent', 'theme', 'recipient', 'possessor', 'location', 'time', 'source', 'destination', 'beneficiary',
              'instrument', 'manner', 'cause', 'purpose', 'condition', 'topic', 'duration', 'frequency', 'accompanier', 'whole',
              'concession', 'standard', 'exception', 'unit', 'rate', 'property', 'addition', 'either', 'contrast', 'unclear']
LINK_RELS = ['none', 'before', 'after', 'until', 'since', 'during', 'within', 'between', 'around', 'near', 'inside',
             'outside', 'above', 'below', 'behind', 'across', 'along', 'against', 'beyond', 'toward', 'through']


def link_parts(v):
    """a links value (`role[:relation][+negative]` or `unclear`) -> (role, relation, negative) indices, or None"""
    neg = v.endswith('+negative'); v = v[:-len('+negative')] if neg else v
    role, _, rel = v.partition(':')
    if role not in LINK_ROLES or (rel or 'none') not in LINK_RELS: return None
    return LINK_ROLES.index(role), LINK_RELS.index(rel or 'none'), int(neg)


class Segmenter(nn.Module):
    def __init__(self, nword, ngap, d=192, layers=6, heads=4, ff=512, drop=0.1, links=False):
        super().__init__()
        self.links = links
        if links: self.lk, self.lr, self.ln = nn.Linear(d, len(LINK_ROLES)), nn.Linear(d, len(LINK_RELS)), nn.Linear(d, 2)
        self.word = nn.Embedding(nword, d); self.shape = nn.Embedding(CT.SHAPES, d)
        self.grams = nn.EmbeddingBag(CT.NHASH, d, mode='mean')
        self.gb, self.ga = nn.Embedding(ngap, d), nn.Embedding(ngap, d)
        self.pos = nn.Embedding(MAXPOS, d)
        layer = nn.TransformerEncoderLayer(d, heads, ff, drop, batch_first=True, norm_first=True, activation='gelu')
        self.enc = nn.TransformerEncoder(layer, layers, enable_nested_tensor=False)
        self.norm = nn.LayerNorm(d)
        self.tag = nn.Linear(d, len(TAGS)); self.start = nn.Linear(d, 2)
        self.np = nn.Linear(d, 3); self.slot = nn.Linear(d, len(SLOTS))
        self.role = nn.Linear(d, 2); self.kind = nn.Linear(d, len(KINDS))
        dk = 64
        self.ptr = nn.Linear(d, dk * 8)     # query and key of four pointer heads: anchor, attach, tie from, tie to
        self.none = nn.Parameter(torch.zeros(dk))   # the attach key of "none"
        self.dk = dk

    def encode(self, wid, shp, gidx, goff, gb, ga, mask):
        B, L = wid.shape
        e = self.word(wid) + self.shape(shp) + self.grams(gidx, goff).view(B, L, -1) + self.gb(gb) + self.ga(ga)
        e = e + self.pos(torch.arange(L, device=wid.device).clamp(max=MAXPOS - 1))[None]
        return self.norm(self.enc(e, src_key_padding_mask=~mask))

    def forward(self, wid, shp, gidx, goff, gb, ga, mask):
        """the ctxrole interface (tagger.py channel): role and start logits"""
        h = self.encode(wid, shp, gidx, goff, gb, ga, mask)
        return self.tag(h), self.start(h)

    def heads(self, wid, shp, gidx, goff, gb, ga, mask):
        """every head. Pointers: anchor [B,L,L] over words j <= i; attach [B,L,L+1], index 0 = none, word j = j + 1;
        tie from / to [B,L,L] over words"""
        h = self.encode(wid, shp, gidx, goff, gb, ga, mask)
        B, L, _ = h.shape
        q = self.ptr(h).view(B, L, 8, self.dk)
        s = 1 / math.sqrt(self.dk)
        pair = lambda a, b: torch.einsum('bid,bjd->bij', q[:, :, a], q[:, :, b]) * s
        anc, att, tf, tt = pair(0, 1), pair(2, 3), pair(4, 5), pair(6, 7)
        tri = torch.ones(L, L, dtype=torch.bool, device=h.device).tril()
        anc = anc.masked_fill(~(tri[None] & mask[:, None, :]), -1e4)
        att = att.masked_fill(~mask[:, None, :], -1e4)
        none = torch.einsum('bid,d->bi', q[:, :, 2], self.none) * s
        att = torch.cat([none[..., None], att], -1)
        tf = tf.masked_fill(~mask[:, None, :], -1e4); tt = tt.masked_fill(~mask[:, None, :], -1e4)
        out = dict(tag=self.tag(h), start=self.start(h), np=self.np(h), slot=self.slot(h), role=self.role(h), kind=self.kind(h),
                   anchor=anc, attach=att, tf=tf, tt=tt)
        if self.links: out.update(lk=self.lk(h), lr=self.lr(h), ln=self.ln(h))
        return out


def from_ck(ck, dev='cpu'):
    """a segmenter and its featurizer from a checkpoint dict (tagger.pt with arch=syntactic-segmenter)"""
    assert ck.get('arch') == ARCH and ck['tags'] == TAGS
    m = Segmenter(len(ck['words']), len(ck['gaps']), **ck['cfg']); m.load_state_dict({k: v.float() for k, v in ck['state'].items()}); m.eval().to(dev)
    return m, CT.Featurizer(ck['words'], ck['gaps'])


def load(ckdir, dev='cpu'):
    return from_ck(torch.load(os.path.join(ckdir, 'tagger.pt'), map_location='cpu', weights_only=False), dev)


# ---------- labels ----------
def labels_of(r):
    """per-word label lists of a data row (-100 = no label)"""
    n = len(r['words'])
    y = dict(tag=[TI[t] for t in r['tags']], start=list(r['starts']), np=list(r['np']),
             slot=[s if s >= 0 else -100 for s in r['slot']], tf=[t if t >= 0 else -100 for t in r['tf']], tt=[t if t >= 0 else -100 for t in r['tt']],
             role=[-100] * n, anchor=[-100] * n, kind=[-100] * n, attach=[-100] * n, lk=[-100] * n, lr=[-100] * n, ln=[-100] * n)
    for i, v in enumerate(r.get('links') or []):
        lp = link_parts(v) if v else None
        if lp: y['lk'][i], y['lr'][i], y['ln'][i] = lp
    if r.get('cut'):
        y['role'] = [0] * n
        for p in r['cut']:
            allw = p['j'] + p['w']; a = min(allw) - 1
            for i in p['j']: y['role'][i - 1] = 1
            for i in allw: y['anchor'][i - 1] = a
            y['kind'][a] = KINDS.index(p['k'])
            t = p.get('a')
            y['attach'][a] = t if isinstance(t, int) else 0      # 1-based word = pointer index; none / untied = 0
    return y


def concat(a, b):
    """two rows as one message (the cutter's augmentation): labels shifted"""
    na = len(a['words']); sh = lambda v: [x + na if x >= 0 else x for x in v]
    gaps = a['gaps'][:-1] + [(a['gaps'][-1] + b['gaps'][0])[:3]] + b['gaps'][1:]
    cut = None
    if a.get('cut') and b.get('cut'):
        cut = [dict(p) for p in a['cut']] + [{'k': p['k'], 'j': [i + na for i in p['j']], 'w': [i + na for i in p['w']],
                                                **({'a': p['a'] + na if isinstance(p['a'], int) else p['a']} if 'a' in p else {})} for p in b['cut']]
    return dict(text=a['text'] + ' ' + b['text'], words=a['words'] + b['words'], gaps=gaps, tags=a['tags'] + b['tags'],
                starts=a['starts'] + b['starts'], np=a['np'] + b['np'], slot=a['slot'] + b['slot'], tf=a['tf'] + sh(b['tf']),
                tt=a['tt'] + sh(b['tt']), cut=cut, src=a['src'],
                **({'links': (a.get('links') or [None] * na) + (b.get('links') or [None] * len(b['words']))} if a.get('links') or b.get('links') else {}))


def item_of(fz, r):
    x = fz.message(r['words'], r['gaps']); x['y'] = labels_of(r); return x


def ystack(bt, key, L, dev):
    y = torch.full((len(bt), L), -100, dtype=torch.long)
    for b, x in enumerate(bt): y[b, :len(x['y'][key])] = torch.tensor(x['y'][key])
    return y.to(dev)


W = dict(tag=1.0, start=0.5, np=0.5, slot=0.5, role=0.5, kind=0.5, anchor=1.0, attach=1.0, tf=0.5, tt=0.5, lk=1.0, lr=0.5, ln=0.5)


def loss_of(out, bt, dev):
    L = out['tag'].shape[1]; tot = 0; parts = {}
    for k, w in W.items():
        if k not in out: continue
        o = out[k]; y = ystack(bt, k, L, dev)
        if (y != -100).any():
            l = F.cross_entropy(o.reshape(-1, o.shape[-1]).float(), y.reshape(-1), ignore_index=-100)
            tot = tot + w * l; parts[k] = l.item()
    return tot, parts


def read_rows(path, fold=None, other=False, split=None):
    rows = []
    for l in open(path):
        if not l.strip(): continue
        r = json.loads(l)
        if split is not None:
            if (r.get('split') == split) != other: rows.append(r)
            continue
        f = CT.fold_of(r['text'])
        if fold is None or (f == fold) != other: rows.append(r)
    return rows


# ---------- masked-word pretraining (plan step 9) ----------
# The encoder learns to guess a hidden word from its context on plain prose, with no labels. The vocabulary, the gap
# atoms and every input feature are the labelled model's own (built from the labelled data exactly as without
# pretraining), so the checkpoint keeps the brainVSS channel interface. 15% of the in-vocabulary words of a unit are
# chosen; of those, 80% are hidden (word id 0, the never-used <pad> row; no letter n-grams; shape 0), 10% replaced by
# a random vocabulary word (its own n-grams and shape), 10% left as they are. The gap atoms (punctuation) stay. The
# prediction is over the word vocabulary, with the output tied to the word embedding (a small transform, a dot product
# scaled by 1/sqrt(width), a bias: the MLM head, which is not saved in tagger.pt). Out-of-vocabulary words are never predicted, but their letter n-grams
# are trained as context.
class MLMHead(nn.Module):
    def __init__(self, d, nword):
        super().__init__()
        self.t = nn.Sequential(nn.Linear(d, d), nn.GELU(), nn.LayerNorm(d)); self.bias = nn.Parameter(torch.zeros(nword))

    def forward(self, h, emb):
        # the word embedding is drawn N(0, 1) (nn.Embedding): scaled by 1/sqrt(d), the logits start near unit size
        return self.t(h) @ emb.t() / math.sqrt(emb.shape[1]) + self.bias


def mask_item(x, fz, rng, p):
    """x: a featurized message (Featurizer.message). Returns it masked in place and the target word ids (-100 = none)"""
    n = len(x['wid']); y = [-100] * n; V = len(fz.words)
    for i in range(n):
        if x['wid'][i] < 2 or rng.random() >= p: continue
        y[i] = x['wid'][i]; r = rng.random()
        if r < 0.8: x['wid'][i] = 0; x['shp'][i] = 0; x['grams'][i] = ()
        elif r < 0.9:
            w = rng.randrange(2, V); x['wid'][i] = w; x['shp'][i] = CT.shape_of(fz.words[w]); x['grams'][i] = CT.grams_of(fz.words[w])
    return x, y


def corpus_files(d):
    fs = sorted(os.path.join(d, f) for f in os.listdir(d) if f.startswith('b') and f.endswith('.jsonl'))
    assert fs, f'no corpus buckets in {d}'
    return fs


class Corpus(IterableDataset):
    """endless batches of masked units from the bucket files (pretrain-corpus.mjs), each worker its own files; the first
    `held` lines of the last bucket are the held-out check and never trained on"""
    def __init__(self, files, words, gaps, tokens, p, seed, held=2000):
        self.files, self.words, self.gaps, self.tokens, self.p, self.seed, self.held = files, words, gaps, tokens, p, seed, held

    def batches(self, buf, fz, rng):
        idx = sorted(range(len(buf)), key=lambda i: (len(buf[i]['w']), rng.random()))
        bl, cur, tok = [], [], 0
        for i in idx:
            cur.append(i); tok += min(len(buf[i]['w']), MAXPOS)
            if tok >= self.tokens: bl.append(cur); cur, tok = [], 0
        if cur: bl.append(cur)
        rng.shuffle(bl)
        for b in bl:
            items, ys = [], []
            for i in b:
                x, y = mask_item(fz.message(buf[i]['w'][:MAXPOS], buf[i]['g'][:MAXPOS + 1]), fz, rng, self.p); items.append(x); ys.append(y)
            L = max(len(y) for y in ys); Y = torch.full((len(ys), L), -100, dtype=torch.long)
            for k, y in enumerate(ys): Y[k, :len(y)] = torch.tensor(y)
            yield fz.batch(items, 'cpu'), Y

    def __iter__(self):
        info = get_worker_info(); wk, nw = (info.id, info.num_workers) if info else (0, 1)
        fz = CT.Featurizer(self.words, self.gaps); rng = random.Random(self.seed * 1000 + wk)
        mine = self.files[wk::nw] or self.files[wk % len(self.files)::len(self.files)]
        while True:
            order = list(mine); rng.shuffle(order)
            for f in order:
                buf = []
                for i, l in enumerate(open(f)):
                    if f == self.files[-1] and i < self.held: continue
                    buf.append(json.loads(l))
                    if len(buf) >= 20000: yield from self.batches(buf, fz, rng); buf = []
                if buf: yield from self.batches(buf, fz, rng)


def pretrain(m, fz, a, dev):
    """masked-word pretraining of m's encoder (and input embeddings) for a.pre_steps batches of a.pre_tokens words;
    returns the MLM head. Uses its own random generators, so the labelled phase after it draws as without pretraining."""
    files = corpus_files(a.pretrain)
    head = MLMHead(m.norm.normalized_shape[0], len(fz.words)).to(dev)
    # the held-out check: the first 2000 units of the last bucket, masked once with a fixed generator
    held = []
    with open(files[-1]) as f:
        for i, l in enumerate(f):
            if i >= 2000: break
            held.append(json.loads(l))
    hr = random.Random(7); hv = [mask_item(fz.message(u['w'][:MAXPOS], u['g'][:MAXPOS + 1]), fz, hr, a.pre_mask) for u in held]
    def check():
        m.eval(); head.eval(); ok = n = 0
        with torch.no_grad():
            for s in range(0, len(hv), 128):
                bt = hv[s:s + 128]; inp = fz.batch([x for x, _ in bt], dev)
                L = inp[0].shape[1]; Y = torch.full((len(bt), L), -100, dtype=torch.long)
                for k, (_, y) in enumerate(bt): Y[k, :len(y)] = torch.tensor(y)
                Y = Y.to(dev); sel = Y != -100
                pr = head(m.encode(*inp)[sel], m.word.weight).argmax(-1); ok += (pr == Y[sel]).sum().item(); n += sel.sum().item()
        m.train(); head.train(); return ok / max(1, n)
    params = list(m.parameters()) + list(head.parameters())
    opt = torch.optim.AdamW(params, lr=a.pre_lr, weight_decay=0.01)
    total = a.pre_steps
    sched = torch.optim.lr_scheduler.LambdaLR(opt, lambda s: min(1, s / 1000) * 0.5 * (1 + math.cos(math.pi * min(1, s / total))))
    dl = DataLoader(Corpus(files, fz.words, fz.gaps, a.pre_tokens, a.pre_mask, a.seed), batch_size=None, num_workers=a.pre_workers,
                    pin_memory=dev.type == 'cuda', prefetch_factor=4 if a.pre_workers else None,
                    # spawned workers: a forked worker would inherit (and slowly copy) the labelled rows held in memory
                    multiprocessing_context='spawn' if a.pre_workers else None)
    print(f'pretrain: {len(files)} buckets, {total} steps of {a.pre_tokens} words, mask {a.pre_mask}, lr {a.pre_lr}; held-out acc {check():.4f}', flush=True)
    t0 = time.time(); step = 0; tot = c = 0; words = 0
    m.train(); head.train()
    for inp, Y in dl:
        inp = tuple(t.to(dev, non_blocking=True) for t in inp); Y = Y.to(dev, non_blocking=True); sel = Y != -100
        if not sel.any(): continue
        loss = F.cross_entropy(head(m.encode(*inp)[sel], m.word.weight), Y[sel])
        opt.zero_grad(); loss.backward(); torch.nn.utils.clip_grad_norm_(params, 1.0); opt.step(); sched.step(); step += 1
        tot += loss.item(); c += 1; words += int(inp[-1].sum())
        if step % 1000 == 0 or step == total:
            print(f'pretrain step {step}/{total} loss {tot/c:.4f} held-out acc {check():.4f} words {words/1e6:.1f}M {time.time()-t0:.0f}s', flush=True); tot = c = 0
            if CT.mem_available_gb() < 10: raise SystemExit('MemAvailable < 10 GB: stopped')
        if step >= total: break
    return head, dict(steps=step, words=words, held_out_acc=check(), seconds=round(time.time() - t0))


def train(a):
    dev = torch.device(a.device); random.seed(a.seed); torch.manual_seed(a.seed)
    rows = read_rows(a.data, None if a.split else a.fold, split=a.split)
    if a.split: rows = [r for r in rows if not r['src'].endswith('real-segments-pieces')]
    random.shuffle(rows)
    dv = rows[:2000]; tr = rows[2000:]
    cnt = {}; gcnt = {}
    for r in tr:
        for w in r['words']: cnt[w.lower()] = cnt.get(w.lower(), 0) + 1
        for g in r['gaps']: gcnt[g] = gcnt.get(g, 0) + 1
    words = ['<pad>', '<unk>'] + sorted([w for w, c in cnt.items() if c >= a.min_count], key=lambda w: -cnt[w])[:a.max_words]
    gaps = ['', '<unk>'] + sorted([g for g, c in gcnt.items() if c >= 5 and g != ''], key=lambda g: -gcnt[g])
    fz = CT.Featurizer(words, gaps)
    cfg = dict(d=a.d, layers=a.layers, heads=4, ff=a.d * 8 // 3, drop=0.1)
    m = Segmenter(len(words), len(gaps), **cfg).to(dev)
    print(f'{"split " + a.split if a.split else "fold %d" % a.fold}: train {len(tr)} dev {len(dv)} words {len(words)} gaps {len(gaps)} '
          f'params {sum(p.numel() for p in m.parameters())/1e6:.2f}M', flush=True)
    if a.same_vocab:
        ref = torch.load(os.path.join(a.same_vocab, 'tagger.pt'), map_location='cpu', weights_only=False)
        assert ref['words'] == words and ref['gaps'] == gaps and ref['cfg'] == cfg, f'vocabulary differs from {a.same_vocab}'
        print(f'same words, gaps and shape as {a.same_vocab}', flush=True)
    if a.stop_after_pretrain and not a.pretrain: raise SystemExit('--stop-after-pretrain needs --pretrain')
    pre = None
    if a.pretrain or a.init_pretrained:
        # the labelled phase must draw exactly as without pretraining: keep the generators' states and restore them after
        rs = random.getstate(); ts = torch.get_rng_state(); cs = torch.cuda.get_rng_state_all() if torch.cuda.is_available() else None
        if a.init_pretrained:
            pk = torch.load(a.init_pretrained, map_location='cpu', weights_only=False)
            assert pk['words'] == words and pk['gaps'] == gaps and pk['cfg'] == cfg, 'pretrained encoder has another vocabulary or shape'
            m.load_state_dict(pk['state']); pre = dict(pk['pretrain'], init_from=os.path.abspath(a.init_pretrained))
        else:
            torch.manual_seed(a.seed + 1)
            head, pre = pretrain(m, fz, a, dev)
            os.makedirs(a.out, exist_ok=True)
            pre.update(corpus=os.path.abspath(a.pretrain), tokens=a.pre_tokens, mask=a.pre_mask, lr=a.pre_lr)
            torch.save(dict(cfg=cfg, words=words, gaps=gaps, state=m.state_dict(), mlm=head.state_dict(), pretrain=pre), os.path.join(a.out, 'pretrained.pt'))
            del head
        random.setstate(rs); torch.set_rng_state(ts)
        if cs is not None: torch.cuda.set_rng_state_all(cs)
        print(f'pretrained encoder: {pre}', flush=True)
        if a.stop_after_pretrain: return
    tr = [r for r in tr if len(r['words']) <= MAXPOS]
    dvi = [item_of(fz, r) for r in dv]
    opt = torch.optim.AdamW(m.parameters(), lr=a.lr, weight_decay=0.01)
    def batches():
        # rows (some joined with a random other row, --concat), in batches of similar length, shuffled
        its = []
        for r in tr:
            if random.random() < a.concat:
                o = tr[random.randrange(len(tr))]
                if len(r['words']) + len(o['words']) <= MAXPOS: r = concat(r, o)
            its.append(r)
        idx = sorted(range(len(its)), key=lambda i: (len(its[i]['words']), random.random()))
        bl, cur, tok = [], [], 0
        for i in idx:
            cur.append(i); tok += len(its[i]['words'])
            if tok >= a.tokens: bl.append(cur); cur, tok = [], 0
        if cur: bl.append(cur)
        random.shuffle(bl); return its, bl
    nb = int(sum(len(r['words']) for r in tr) * (1 + a.concat) / a.tokens) + 1; total = nb * a.epochs
    sched = torch.optim.lr_scheduler.LambdaLR(opt, lambda s: min(1, s / 500) * 0.5 * (1 + math.cos(math.pi * min(1, s / total))))
    def evaluate():
        m.eval(); ok = n = 0; aok = an = 0
        with torch.no_grad():
            for s in range(0, len(dvi), 128):
                bt = dvi[s:s + 128]; inp = fz.batch(bt, dev); o = m.heads(*inp); L = inp[0].shape[1]
                y = ystack(bt, 'tag', L, dev); k = y != -100; ok += (o['tag'].argmax(-1)[k] == y[k]).sum().item(); n += k.sum().item()
                y = ystack(bt, 'attach', L, dev); k = y != -100; aok += (o['attach'].argmax(-1)[k] == y[k]).sum().item(); an += k.sum().item()
        m.train(); return ok / max(1, n), aok / max(1, an)
    t0 = time.time(); step = 0
    for ep in range(a.epochs):
        m.train(); tot = 0; c = 0; its, bl = batches()
        for bi in bl:
            bt = [item_of(fz, its[i]) for i in bi]; inp = fz.batch(bt, dev)
            loss, parts = loss_of(m.heads(*inp), bt, dev)
            opt.zero_grad(); loss.backward(); torch.nn.utils.clip_grad_norm_(m.parameters(), 1.0); opt.step(); sched.step(); step += 1
            tot += loss.item(); c += 1
            if step % 1000 == 0:
                ta, aa = evaluate()
                print(f'ep {ep+1} step {step}/{total} loss {tot/c:.4f} dev role acc {ta:.4f} attach acc {aa:.4f} {time.time()-t0:.0f}s', flush=True); tot = c = 0
                if CT.mem_available_gb() < 10: raise SystemExit('MemAvailable < 10 GB: stopped')
    ta, aa = evaluate()
    os.makedirs(a.out, exist_ok=True)
    ck = dict(arch=ARCH, cfg=cfg, tags=TAGS, kinds=KINDS, slots=SLOTS, words=words, gaps=gaps, fold=a.fold if not a.split else None, split=a.split,
              state={k: v.half() for k, v in m.state_dict().items()}, data=os.path.abspath(a.data), dev_acc=ta, dev_attach_acc=aa, pretrain=pre)
    torch.save(ck, os.path.join(a.out, 'tagger.pt'))
    print(f'saved; dev role acc {ta:.4f} attach acc {aa:.4f}; {os.path.getsize(os.path.join(a.out, "tagger.pt"))/1e6:.1f} MB; {time.time()-t0:.0f}s', flush=True)


# ---------- plan step 10: the links head (a short training from a trained segmenter) ----------
def norm_text(t):
    """labels.mjs norm (the dataset's text key)"""
    import re
    return ' ' + re.sub(r'[^\w]+|_', ' ', t.lower().replace('\\n', ' ').replace('\\t', ' ')).strip() + ' '


def excluded_texts(paths):
    import csv
    out = set()
    for p in paths:
        with open(p, newline='') as f:
            for r in csv.DictReader(f): out.add(norm_text(r['text']))
    return out


def train_links(a):
    """the links heads added to a trained fold model (--init-ckpt, e.g. p0) and trained briefly with every other head: the
    links rows of the model's own fold (links-data.mjs) mixed with as many (--mix) ordinary rows of that fold (data.jsonl),
    so the syntax heads keep their task. The other fold's links rows are the held-out measure (measure-links)."""
    dev = torch.device(a.device); random.seed(a.seed); torch.manual_seed(a.seed)
    ck = torch.load(os.path.join(a.init_ckpt, 'tagger.pt'), map_location='cpu', weights_only=False)
    fold = ck['fold']; assert fold is not None
    cfg = dict(ck['cfg'], links=True)
    m = Segmenter(len(ck['words']), len(ck['gaps']), **cfg)
    miss = m.load_state_dict({k: v.float() for k, v in ck['state'].items()}, strict=False)
    assert set(miss.missing_keys) == {'lk.weight', 'lk.bias', 'lr.weight', 'lr.bias', 'ln.weight', 'ln.bias'}, miss
    m.to(dev); fz = CT.Featurizer(ck['words'], ck['gaps'])
    ex = excluded_texts(a.exclude_csv or [])
    lrows = [r for r in read_rows(a.links_data, fold) if norm_text(r['text']) not in ex and len(r['words']) <= MAXPOS]
    ltexts = {norm_text(r['text']) for r in lrows}
    drows = [r for r in read_rows(a.data, fold) if norm_text(r['text']) not in ex and norm_text(r['text']) not in ltexts and len(r['words']) <= MAXPOS]
    random.shuffle(drows); drows = drows[:int(len(lrows) * a.mix)]
    tr = lrows + drows
    print(f'fold {fold}: links rows {len(lrows)} + ordinary rows {len(drows)}; excluded texts {len(ex)}', flush=True)
    if a.freeze:      # only the links heads learn: every other head reads exactly as the init (no ordinary rows needed)
        for n_, p_ in m.named_parameters(): p_.requires_grad = n_.split('.')[0] in ('lk', 'lr', 'ln')
        tr = lrows; print('frozen: only the links heads learn', flush=True)
    opt = torch.optim.AdamW([p_ for p_ in m.parameters() if p_.requires_grad], lr=a.lr, weight_decay=0.01)
    def batches():
        idx = sorted(range(len(tr)), key=lambda i: (len(tr[i]['words']), random.random()))
        bl, cur, tok = [], [], 0
        for i in idx:
            cur.append(i); tok += len(tr[i]['words'])
            if tok >= a.tokens: bl.append(cur); cur, tok = [], 0
        if cur: bl.append(cur)
        random.shuffle(bl); return bl
    nb = len(batches()); total = nb * a.epochs
    sched = torch.optim.lr_scheduler.LambdaLR(opt, lambda s: min(1, s / 200) * 0.5 * (1 + math.cos(math.pi * min(1, s / total))))
    t0 = time.time(); step = 0
    for ep in range(a.epochs):
        m.train(); tot = c = 0
        for bi in batches():
            bt = [item_of(fz, tr[i]) for i in bi]; inp = fz.batch(bt, dev)
            loss, parts = loss_of(m.heads(*inp), bt, dev)
            opt.zero_grad(); loss.backward(); torch.nn.utils.clip_grad_norm_(m.parameters(), 1.0); opt.step(); sched.step(); step += 1
            tot += loss.item(); c += 1
            if step % 200 == 0: print(f'ep {ep+1} step {step}/{total} loss {tot/c:.4f} {parts} {time.time()-t0:.0f}s', flush=True); tot = c = 0
    os.makedirs(a.out, exist_ok=True)
    out = dict(ck, cfg=cfg, state={k: v.half() for k, v in m.state_dict().items()}, links_data=os.path.abspath(a.links_data),
               links_train=dict(init=os.path.abspath(a.init_ckpt), links_rows=len(lrows), ordinary_rows=0 if a.freeze else len(drows), frozen=bool(a.freeze), epochs=a.epochs, lr=a.lr, seconds=round(time.time() - t0)),
               link_roles=LINK_ROLES, link_rels=LINK_RELS)
    torch.save(out, os.path.join(a.out, 'tagger.pt'))
    print(f'saved {a.out}; {time.time()-t0:.0f}s', flush=True)


def measure_links(a):
    """held-out accuracy of the links heads: the links rows of the other fold (never trained on, by the segmenter nor by
    the links training). Baseline: the most frequent value of the linking word itself in the training fold's links rows."""
    m, fz = load(a.ckpt, a.device)
    ck = torch.load(os.path.join(a.ckpt, 'tagger.pt'), map_location='cpu', weights_only=False)
    fold = ck['fold']; ex = excluded_texts(a.exclude_csv or [])
    held = [r for r in read_rows(a.links_data, fold, other=True) if norm_text(r['text']) not in ex and len(r['words']) <= MAXPOS]
    base = {}
    for r in read_rows(a.links_data, fold):
        for w, v in zip(r['words'], r['links']):
            if v: base.setdefault(w.lower(), {}).setdefault(v, 0); base[w.lower()][v] += 1
    best = {w: max(c, key=c.get) for w, c in base.items()}
    allv = {}
    for c in base.values():
        for v, k in c.items(): allv[v] = allv.get(v, 0) + k
    top = max(allv, key=allv.get)
    H = run_heads(m, fz, [(r['words'], r['gaps']) for r in held], a.device)
    C = {}
    def add(g, k, ok): x = C.setdefault(g, {}).setdefault(k, [0, 0]); x[0] += int(ok); x[1] += 1
    conf = {}
    for r, h in zip(held, H):
        for i, v in enumerate(r['links']):
            lp = link_parts(v) if v else None
            if not lp: continue
            pk, pr, pn = int(h['lk'][i].argmax()), int(h['lr'][i].argmax()), int(h['ln'][i].argmax())
            word = r['words'][i].lower(); kind = 'conjunction' if r['tags'][i] == 'coordination.conjunction' else 'marker'
            bl = best.get(word, top); blp = link_parts(bl)
            for g in ('all', r['src'] if r['src'].startswith('general/real') else 'other folders', 'kind: ' + kind, 'word seen in training' if word in best else 'word not seen in training'):
                add(g, 'role', pk == lp[0]); add(g, 'relation', pr == lp[1]); add(g, 'negative', pn == lp[2])
                add(g, 'whole value', (pk, pr, pn) == lp); add(g, 'baseline (most frequent value of the word): whole value', blp == lp)
                add(g, 'baseline: role', blp is not None and blp[0] == lp[0])
            if pk != lp[0]: key = f'{LINK_ROLES[lp[0]]} -> {LINK_ROLES[pk]}'; conf[key] = conf.get(key, 0) + 1
    res = {g: dict({k: round(v[0] / max(1, v[1]), 4) for k, v in d.items()}, words=d['role'][1]) for g, d in C.items()}
    res['held-out rows'] = len(held); res['top role confusions'] = [f'{k}: {c}' for k, c in sorted(conf.items(), key=lambda z: -z[1])[:15]]
    print(json.dumps(res, indent=1))
    if a.out: json.dump(res, open(a.out, 'w'), indent=1)


# ---------- prediction ----------
def run_heads(m, fz, msgs, dev='cpu', bs=128):
    """msgs: [(words, gaps)] -> per message a dict of numpy arrays (n words)"""
    out = [None] * len(msgs)
    order = sorted(range(len(msgs)), key=lambda i: len(msgs[i][0]))
    with torch.no_grad():
        for s in range(0, len(order), bs):
            idx = [i for i in order[s:s + bs] if len(msgs[i][0])]
            for i in order[s:s + bs]:
                if not len(msgs[i][0]): out[i] = None
            if not idx: continue
            items = [fz.message(msgs[i][0][:MAXPOS], msgs[i][1][:MAXPOS + 1]) for i in idx]
            o = m.heads(*fz.batch(items, dev))
            o = {k: v.float().cpu().numpy() for k, v in o.items()}
            for b, i in enumerate(idx):
                n = min(len(msgs[i][0]), MAXPOS)
                out[i] = {k: (v[b, :n, :n + 1] if k == 'attach' else v[b, :n, :n] if k in ('anchor', 'tf', 'tt') else v[b, :n]) for k, v in o.items()}
    return out


def cut_of(h, n):
    """the cut from the head outputs, decoded and repaired as the tiny cutter does (strategies/cutter/model.py decode)"""
    import model as CM          # strategies/cutter/model.py
    role = torch.zeros(n + 1, 2); role[1:] = torch.as_tensor(h['role'])
    kind = torch.zeros(n + 1, len(KINDS)); kind[1:] = torch.as_tensor(h['kind'])
    anc = torch.full((n + 1, n + 1), -1e4); anc[1:, 1:] = torch.as_tensor(h['anchor'])
    att = torch.full((n + 1, n + 1), -1e4); att[1:, :] = torch.as_tensor(h['attach'])
    return CM.decode(role, kind, anc, att, n)


def predict_cut(a):
    m, fz = load(a.ckpt, a.device)
    rows = [json.loads(l) for l in open(a.input) if l.strip()]
    t0 = time.time()
    H = run_heads(m, fz, [(r['words'], r['gaps']) for r in rows], a.device)
    with open(a.output, 'w') as f:
        for r, h in zip(rows, H):
            if h is None: f.write(json.dumps({'id': r['id'], 'cut': [], 'attach': {}, 'words_read': 0}) + '\n'); continue
            n = h['tag'].shape[0]; lines, att = cut_of(h, n)
            f.write(json.dumps({'id': r['id'], 'cut': lines, 'attach': att, 'words_read': n}) + '\n')
    dt = time.time() - t0
    print(f'predicted {len(rows)} texts in {dt:.2f}s on {a.device} ({1000*dt/max(1,len(rows)):.1f} ms per text)')


# ---------- measures ----------
def spans_bio(np_tags):
    out, cur = set(), None
    for i, t in enumerate(list(np_tags) + [0]):
        if t != 2 or cur is None:
            if cur is not None: out.add((cur, i - 1))
            cur = i if t in (1, 2) else None
    return out


def spans_from_roles(tags):
    """the noun phrases the role tags alone give (the baseline for the np head): runs of nominal words, a new phrase
    after each head"""
    bio = []
    for i, t in enumerate(tags):
        if not t.startswith('nominal.'): bio.append(0)
        elif i and tags[i - 1].startswith('nominal.') and tags[i - 1] != 'nominal.head': bio.append(2)
        else: bio.append(1)
    return spans_bio(bio)


def measure(a):
    m, fz = load(a.ckpt, a.device)
    ck = torch.load(os.path.join(a.ckpt, 'tagger.pt'), map_location='cpu', weights_only=False)
    rows = read_rows(a.data, ck['fold'], other=True) if ck.get('fold') is not None else read_rows(a.data, split='test')
    base = CT.load(a.baseline, a.device) if a.baseline else None
    groups = {}
    for r in rows:
        g = 'real-segments' if r['src'] == 'general/real-segments' else 'real-segments-pieces' if r['src'] == 'general/real-segments-pieces' else 'syntactic pool'
        groups.setdefault(g, []).append(r)
    rnd = random.Random(20261205); res = {}
    cutref, cutpred = [], []
    for g, rs in sorted(groups.items()):
        rnd.shuffle(rs); rs = rs[:a.limit]
        msgs = [(r['words'], r['gaps']) for r in rs]
        H = run_heads(m, fz, msgs, a.device)
        B = CT.channel(*base, msgs, a.device) if base else None
        C = {}
        def add(k, ok, n=1): C.setdefault(k, [0, 0]); C[k][0] += ok; C[k][1] += n
        conf = {}
        for j, (r, h) in enumerate(zip(rs, H)):
            n = len(r['words'])
            if n > MAXPOS: continue
            tag = h['tag'].argmax(-1); st = h['start'].argmax(-1); npp = h['np'].argmax(-1); sl = h['slot'].argmax(-1)
            ptf = h['tf'].argmax(-1); ptt = h['tt'].argmax(-1)
            for i in range(n):
                gt = r['tags'][i]; ok = TAGS[tag[i]] == gt
                add('role', ok); add('start', int(st[i]) == r['starts'][i]); add('np word (B/I/O)', int(npp[i]) == r['np'][i])
                if not ok: conf[(gt, TAGS[tag[i]])] = conf.get((gt, TAGS[tag[i]]), 0) + 1
                if gt.startswith('clause.verb.'): add('verb with its clause form', ok)
                if r['slot'][i] >= 0: add('slot', int(sl[i]) == r['slot'][i])
                if r['tf'][i] >= 0 or r['tt'][i] >= 0:
                    kind = 'tie of a marker' if gt == 'relation.marker' else 'tie of a conjunction'
                    okf = r['tf'][i] < 0 or int(ptf[i]) == r['tf'][i]; okt = r['tt'][i] < 0 or int(ptt[i]) == r['tt'][i]
                    add(kind + ', from', okf); add(kind + ', to', okt); add(kind + ', both', okf and okt)
                if B is not None:
                    bt = TAGS[int(B[j][i, :len(TAGS)].astype(np.float32).argmax())]
                    add('baseline ctxrole: role', bt == gt); add('baseline ctxrole: start', int(B[j][i, -1] > 0.5) == r['starts'][i])
                    if gt.startswith('clause.verb.'): add('baseline ctxrole: verb with its clause form', bt == gt)
            gs, ps = spans_bio(r['np']), spans_bio(npp)
            add('np spans: tp', len(gs & ps), 0); add('np spans: predicted', len(ps), 0); add('np spans: gold', len(gs), 0)
            if B is not None:
                bs_ = spans_from_roles([TAGS[int(x)] for x in B[j][:n, :len(TAGS)].astype(np.float32).argmax(-1)])
                add('baseline ctxrole np spans: tp', len(gs & bs_), 0); add('baseline ctxrole np spans: predicted', len(bs_), 0)
            add('role, whole message right', all(TAGS[tag[i]] == r['tags'][i] for i in range(n)))
            if r.get('cut'):
                lines, att = cut_of(h, n)
                rid = f'{g}#{j}'
                cutref.append({'id': rid, 'text': r['text'], 'group': g, 'split': r.get('split'),
                               'bucket': '1-10' if n <= 10 else '11-20' if n <= 20 else '21-40' if n <= 40 else '41+',
                               'pieces': [{'id': f'P{k+1}', 'kind': p['k'], 'joint': p['j'], 'words': p['w']} for k, p in enumerate(r['cut'])],
                               'attachments': {f'P{k+1}': p['a'] for k, p in enumerate(r['cut']) if 'a' in p}})
                cutpred.append({'id': rid, 'cut': lines, 'attach': att})
        f1 = lambda tp, p, gld: 2 * tp / max(1, p + gld)
        out = {k: round(v[0] / max(1, v[1]), 4) for k, v in C.items() if not k.startswith(('np spans', 'baseline ctxrole np spans'))}
        out['np spans F1'] = round(f1(C['np spans: tp'][0], C['np spans: predicted'][0], C['np spans: gold'][0]), 4)
        if B is not None: out['baseline ctxrole: np spans F1 (from its role tags)'] = round(f1(C['baseline ctxrole np spans: tp'][0], C['baseline ctxrole np spans: predicted'][0], C['np spans: gold'][0]), 4)
        out['messages'] = len(rs); out['words'] = C['role'][1]
        out['top role confusions'] = [f'{x} -> {y}: {c}' for (x, y), c in sorted(conf.items(), key=lambda z: -z[1])[:10]]
        res[g] = out
    print(json.dumps(res, indent=1))
    if a.out: json.dump(res, open(a.out, 'w'), indent=1)
    if a.cut_out:
        with open(a.cut_out + '-ref.jsonl', 'w') as f:
            for r in cutref: f.write(json.dumps(r) + '\n')
        with open(a.cut_out + '-pred.jsonl', 'w') as f:
            for r in cutpred: f.write(json.dumps(r) + '\n')


def size(a):
    ck = torch.load(os.path.join(a.ckpt, 'tagger.pt'), map_location='cpu', weights_only=False)
    n = sum(v.numel() for v in ck['state'].values())
    print(json.dumps({'params_M': round(n / 1e6, 2), 'MB': round(os.path.getsize(os.path.join(a.ckpt, 'tagger.pt')) / 1e6, 1), 'cfg': ck['cfg'], 'fold': ck.get('fold'), 'split': ck.get('split')}))


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('cmd'); ap.add_argument('--data'); ap.add_argument('--fold', type=int, default=0); ap.add_argument('--split', default=None); ap.add_argument('--out')
    ap.add_argument('--epochs', type=int, default=4); ap.add_argument('--d', type=int, default=192); ap.add_argument('--layers', type=int, default=6)
    ap.add_argument('--lr', type=float, default=1e-3); ap.add_argument('--tokens', type=int, default=4096); ap.add_argument('--seed', type=int, default=1)
    ap.add_argument('--min-count', type=int, default=5); ap.add_argument('--max-words', type=int, default=20000); ap.add_argument('--concat', type=float, default=0.25)
    ap.add_argument('--ckpt'); ap.add_argument('--limit', type=int, default=5000); ap.add_argument('--baseline'); ap.add_argument('--cut-out')
    ap.add_argument('--input'); ap.add_argument('--output')
    ap.add_argument('--threads', type=int, default=8)
    ap.add_argument('--pretrain', help='corpus dir of pretrain-corpus.mjs: masked-word pretraining before the labelled training')
    ap.add_argument('--init-pretrained', help='pretrained.pt of an earlier --pretrain run: skip pretraining, start from it')
    ap.add_argument('--pre-steps', type=int, default=20000); ap.add_argument('--pre-tokens', type=int, default=16384)
    ap.add_argument('--pre-lr', type=float, default=1e-3); ap.add_argument('--pre-mask', type=float, default=0.15)
    ap.add_argument('--pre-workers', type=int, default=6)
    ap.add_argument('--same-vocab', help='a checkpoint dir (e.g. the f0 model): stop unless the vocabulary built is the same')
    ap.add_argument('--stop-after-pretrain', action='store_true', help='save pretrained.pt and stop (smoke tests)')
    ap.add_argument('--init-ckpt', help='train-links: the trained fold model the links heads are added to')
    ap.add_argument('--links-data', help='train-links, measure-links: rows of links-data.mjs')
    ap.add_argument('--mix', type=float, default=1.0, help='train-links: ordinary rows per links row')
    ap.add_argument('--freeze', action='store_true', help='train-links: only the links heads learn (the encoder and other heads frozen)')
    ap.add_argument('--exclude-csv', action='append', help='train-links, measure-links: a CSV with a text column whose texts are never used')
    ap.add_argument('--device', default='cuda' if torch.cuda.is_available() else 'cpu')
    a = ap.parse_args(); torch.set_num_threads(a.threads)
    {'train': train, 'measure': measure, 'predict-cut': predict_cut, 'size': size, 'train-links': train_links, 'measure-links': measure_links}[a.cmd](a)


if __name__ == '__main__':
    main()
