"""The tiny cutter: a small transformer encoder that tags every word of a text with
  - role: joint (a linking word in no piece) or word (a word of a piece);
  - anchor: a pointer to the first word of its piece (joint words included), so a piece with a gap is one piece;
  - kind: the piece kind, read at the anchor word (main, sub, rel, nonfinite, paren, literal);
  - attach: at the anchor word, a pointer to the word of another piece it attaches to, or to position 0 = none.
Input: the text's words (wordsOf of lib/syntax.mjs, given as character spans) with the punctuation and line breaks
between them as extra units, split into subwords by a small BPE trained on the training texts.

  python model.py train --data <dir with train/dev.jsonl> --out <ckpt dir> [--epochs 60]
  python model.py predict --ckpt <ckpt dir> --input <rows.jsonl: id, text, spans> --output <out.jsonl>
Output rows: {id, cut: ["P1 main words=1-4", ...], attach: {"P2": 4 | "none"}}.
"""
import argparse, json, math, os, random, time
import torch, torch.nn as nn, torch.nn.functional as F
from tokenizers import Tokenizer, models, trainers, pre_tokenizers

KINDS = ['main', 'sub', 'rel', 'nonfinite', 'paren', 'literal']
STYLES = ['<qwen4-35b-a3b>', '<deepseek-flash>']  # the writer of the labels, given as the first unit: the cut style to imitate
MAXTOK = 512


def units_of(text, spans):
    """Units: the marks between words (one unit per mark, a line break as ⏎) and the words. Returns (units, word_unit_index)."""
    units, idx, prev = [], [], 0
    for s, e in spans:
        gap = text[prev:s]
        marks = []
        for ch in gap:
            if ch == '\n':
                if not marks or marks[-1] != '⏎': marks.append('⏎')
            elif not ch.isspace(): marks.append(ch)
        units.extend(marks[:4])
        idx.append(len(units)); units.append(text[s:e])
        prev = e
    tail = [ch for ch in text[prev:] if not ch.isspace()][:2]
    units.extend(tail)
    return units, idx


def parse_ranges(nums):
    nums = sorted(nums); out = []
    for n in nums:
        if out and n == out[-1][1] + 1: out[-1][1] = n
        else: out.append([n, n])
    return ','.join(f'{a}' if a == b else f'{a}-{b}' for a, b in out)


def labels_of(row):
    n = len(row['spans'])
    role, anchor, kind, attach = [0] * n, [0] * n, [-100] * n, [-100] * n
    for p in row['pieces']:
        allw = p['joint'] + p['words']; a = min(allw)
        for i in p['joint']: role[i - 1] = 1
        for i in allw: anchor[i - 1] = a  # 1-based anchor word
        kind[a - 1] = KINDS.index(p['kind'])
        t = row['attachments'].get(p['id'])
        attach[a - 1] = t if isinstance(t, int) else 0
    return role, anchor, kind, attach


class Cutter(nn.Module):
    def __init__(self, vocab, d=192, layers=4, heads=4, ff=512, drop=0.1):
        super().__init__()
        self.emb = nn.Embedding(vocab, d); self.pos = nn.Embedding(MAXTOK + 1, d)
        layer = nn.TransformerEncoderLayer(d, heads, ff, drop, batch_first=True, norm_first=True, activation='gelu')
        self.enc = nn.TransformerEncoder(layer, layers, enable_nested_tensor=False)
        self.norm = nn.LayerNorm(d)
        self.role = nn.Linear(d, 2); self.kind = nn.Linear(d, len(KINDS))
        self.aq, self.ak = nn.Linear(d, d), nn.Linear(d, d)
        self.tq, self.tk = nn.Linear(d, d), nn.Linear(d, d)

    def forward(self, tok, tmask, widx, wmask):
        # tok [B,T] (position 0 = BOS); widx [B,W+1] token index of each word, widx[:,0] = 0 (BOS = none)
        pos = torch.arange(tok.size(1), device=tok.device)[None]
        h = self.enc(self.emb(tok) + self.pos(pos), src_key_padding_mask=~tmask)
        h = self.norm(h)
        hw = torch.gather(h, 1, widx[..., None].expand(-1, -1, h.size(-1)))  # [B,W+1,d]
        d = h.size(-1)
        a = torch.einsum('bid,bjd->bij', self.aq(hw), self.ak(hw)) / math.sqrt(d)
        t = torch.einsum('bid,bjd->bij', self.tq(hw), self.tk(hw)) / math.sqrt(d)
        W = hw.size(1)
        tri = torch.ones(W, W, dtype=torch.bool, device=tok.device).tril()
        tri[:, 0] = False  # the anchor is a word (1..i), never BOS
        a = a.masked_fill(~(tri[None] & wmask[:, None, :]), -1e4)
        t = t.masked_fill(~wmask[:, None, :], -1e4)
        return self.role(hw), self.kind(hw), a, t


def encode(tokzr, units, idx):
    enc = tokzr.encode(units, is_pretokenized=True)
    ids, wid = enc.ids, enc.word_ids
    first = {}
    for k, u in enumerate(wid):
        if u is not None and u not in first: first[u] = k
    tok = [1] + ids  # 1 = [BOS]
    widx = [0] + [first.get(u, 0) + 1 for u in idx]
    return tok, widx


def train_tokenizer(rows, path, vocab=6000):
    tk = Tokenizer(models.BPE(unk_token='[UNK]'))
    tk.pre_tokenizer = pre_tokenizers.Sequence([])
    tr = trainers.BpeTrainer(vocab_size=vocab, special_tokens=['[PAD]', '[BOS]', '[UNK]'] + STYLES, min_frequency=2)
    def it():
        for r in rows:
            u, _ = units_of(r['text'], r['spans'])
            yield from u
    tk.train_from_iterator(it(), tr)
    tk.save(path)
    return tk


def mem_available_gb():
    for line in open('/proc/meminfo'):
        if line.startswith('MemAvailable:'): return int(line.split()[1]) / 1048576
    return 1e9


def concat(a, b):
    """Two rows joined into one text (a blank line between), labels shifted."""
    text = a['text'] + '\n\n' + b['text']; off, wo = len(a['text']) + 2, len(a['spans'])
    spans = a['spans'] + [[s + off, e + off] for s, e in b['spans']]
    pieces = [dict(p) for p in a['pieces']]
    att = dict(a['attachments'])
    k = len(pieces)
    for j, p in enumerate(b['pieces']):
        pid = f'P{k + j + 1}'
        pieces.append({'id': pid, 'kind': p['kind'], 'joint': [i + wo for i in p['joint']], 'words': [i + wo for i in p['words']]})
        t = b['attachments'].get(p['id'])
        if t is not None: att[pid] = t + wo if isinstance(t, int) else t
    return {'text': text, 'spans': spans, 'pieces': pieces, 'attachments': att, 'writer': a.get('writer')}


def batchify(items, device):
    B = len(items); T = max(len(x[0]) for x in items); W = max(len(x[1]) for x in items)
    tok = torch.zeros(B, T, dtype=torch.long); tm = torch.zeros(B, T, dtype=torch.bool)
    widx = torch.zeros(B, W, dtype=torch.long); wm = torch.zeros(B, W, dtype=torch.bool)
    lab = [torch.full((B, W), v, dtype=torch.long) for v in (-100, -100, -100, -100)]
    for b, x in enumerate(items):
        tok[b, :len(x[0])] = torch.tensor(x[0]); tm[b, :len(x[0])] = True
        widx[b, :len(x[1])] = torch.tensor(x[1]); wm[b, :len(x[1])] = True
        if len(x) > 2:
            for li, l in enumerate(x[2]): lab[li][b, 1:1 + len(l)] = torch.tensor(l)
    wm_none = wm.clone()  # BOS (position 0) stays allowed as attach target 'none'
    return [t.to(device) for t in (tok, tm, widx, wm_none)], [l.to(device) for l in lab]


STYLE = None  # set by predict --style; in training the row's writer


def prep(tokzr, row, with_labels=True):
    u, idx = units_of(row['text'], row['spans'])
    style = STYLE or ('<%s>' % row['writer'] if row.get('writer') else None)
    if style in STYLES: u, idx = [style] + u, [i + 1 for i in idx]
    tok, widx = encode(tokzr, u, idx)
    if len(tok) > MAXTOK: return None
    if not with_labels: return (tok, widx)
    return (tok, widx, labels_of(row))


def loss_of(model, inputs, labs):
    role, kind, a, t = model(*inputs)
    lr, la, lk, lt = labs
    return (F.cross_entropy(role.reshape(-1, 2), lr.reshape(-1), ignore_index=-100) +
            F.cross_entropy(a.reshape(-1, a.size(-1)), la.reshape(-1), ignore_index=-100) +
            F.cross_entropy(kind.reshape(-1, len(KINDS)), lk.reshape(-1), ignore_index=-100) +
            F.cross_entropy(t.reshape(-1, t.size(-1)), lt.reshape(-1), ignore_index=-100))


def decode(role, kind, a, t, n):
    """Per text: cut lines and attach answers from the head outputs (word positions 1..n)."""
    anc = [0] * (n + 1)
    for i in range(1, n + 1):
        j = int(a[i, 1:i + 1].argmax()) + 1
        anc[i] = anc[j] if j < i else i
    groups = {}
    for i in range(1, n + 1): groups.setdefault(anc[i], []).append(i)
    pieces = []
    for k, (a0, ws) in enumerate(sorted(groups.items())):
        kd = KINDS[int(kind[a0].argmax())]
        joint = [i for i in ws if role[i].argmax() == 1]
        words = [i for i in ws if i not in joint]
        if not words: words, joint = joint, []
        if kd == 'literal': words, joint = sorted(ws), []
        pieces.append((a0, kd, joint, words))
    pieces = repair(pieces)
    lines, att = [], {}
    for k, (a0, kd, joint, words) in enumerate(pieces):
        pid = f'P{k + 1}'
        lines.append(f'{pid} {kd}' + (f' joint={parse_ranges(joint)}' if joint else '') + f' words={parse_ranges(words)}')
        own = set(joint) | set(words)
        sc = t[a0].clone(); sc[list(own)] = -1e9
        j = int(sc[:n + 1].argmax())
        att[pid] = 'none' if j == 0 else j
    return lines, att


def repair(pieces):
    """Make a decoded cut pass the code check (cut-then-read checkCut): a literal is one run; a joint is the run right
    before the piece's first word (other joint words become words); a piece that crosses another piece's gap is merged
    into it. pieces: [(anchor, kind, joint, words)], returned in the order of their first word."""
    ps = [[k, sorted(j), sorted(w)] for _, k, j, w in pieces]
    for _ in range(20):
        changed = False
        for p in ps:
            k, j, w = p
            if k == 'literal' and (j or w[-1] - w[0] + 1 != len(w)):
                p[0] = 'main' if j or w[-1] - w[0] + 1 != len(w) else k
                if j: p[2] = sorted(j + w); p[1] = []
                changed = True; continue
            if j:
                first = w[0]; run = []
                x = first - 1
                while x in j: run.insert(0, x); x -= 1
                if run != j:
                    p[1] = run; p[2] = sorted(set(w) | (set(j) - set(run))); changed = True
        # gaps
        merged = False
        for p in ps:
            w = p[2]
            for a, b in zip(w, w[1:]):
                if b == a + 1: continue
                lo, hi = a + 1, b - 1
                for q in ps:
                    if q is p: continue
                    allq = q[1] + q[2]
                    inside = [x for x in allq if lo <= x <= hi]
                    if inside and len(inside) != len(allq):
                        p[2] = sorted(set(p[2]) | set(allq)); ps.remove(q); merged = True; break
                if merged: break
            if merged: break
        if not changed and not merged: break
    ps.sort(key=lambda p: min(p[1] + p[2]))
    return [(min(p[1] + p[2]), p[0], p[1], p[2]) for p in ps]


def run_predict(model, tokzr, rows, device, bs=32):
    out = []
    model.eval()
    with torch.no_grad():
        for s in range(0, len(rows), bs):
            chunk = rows[s:s + bs]
            items = []
            for r in chunk:
                x = prep(tokzr, r, with_labels=False)
                if x is None:  # too long: keep the first MAXTOK tokens' words
                    u, idx = units_of(r['text'], r['spans']); tok, widx = encode(tokzr, u, idx)
                    keep = [w for w in widx if w < MAXTOK]; x = (tok[:MAXTOK], keep)
                items.append(x)
            inputs, _ = batchify(items, device)
            role, kind, a, t = model(*inputs)
            for b, r in enumerate(chunk):
                n = len(items[b][1]) - 1
                lines, att = decode(role[b].float().cpu(), kind[b].float().cpu(), a[b].float().cpu(), t[b].float().cpu(), n)
                out.append({'id': r['id'], 'cut': lines, 'attach': att, 'words_read': n})
    return out


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('cmd'); ap.add_argument('--data'); ap.add_argument('--out'); ap.add_argument('--ckpt')
    ap.add_argument('--input'); ap.add_argument('--output'); ap.add_argument('--epochs', type=int, default=60)
    ap.add_argument('--d', type=int, default=192); ap.add_argument('--layers', type=int, default=4); ap.add_argument('--vocab', type=int, default=6000)
    ap.add_argument('--lr', type=float, default=5e-4); ap.add_argument('--bs', type=int, default=32); ap.add_argument('--concat', type=float, default=0.5)
    ap.add_argument('--drop', type=float, default=0.1); ap.add_argument('--init', default=None); ap.add_argument('--cutdata', default=None)
    ap.add_argument('--style', default=None)
    ap.add_argument('--device', default='cuda' if torch.cuda.is_available() else 'cpu'); ap.add_argument('--seed', type=int, default=1)
    args = ap.parse_args()
    # the dataset's rule (soplang-nlu lib/dataset-paths.mjs): a folder named eval or legacy never reaches training
    if args.cmd in ('train', 'pretrain'):
        for path in (args.data, args.cutdata):
            if path and {'eval', 'legacy'} & set(os.path.normpath(os.path.abspath(path)).split(os.sep)):
                raise SystemExit(f'evaluation or legacy data may not be read for training: {path}')
    dev = torch.device(args.device)
    if args.cmd == 'train':
        random.seed(args.seed); torch.manual_seed(args.seed)
        load = lambda f: [json.loads(l) for l in open(os.path.join(args.data, f)) if l.strip()]
        train, dv = load('train.jsonl'), load('dev.jsonl')
        os.makedirs(args.out, exist_ok=True)
        if args.init:
            import shutil
            shutil.copy(os.path.join(args.init, 'tokenizer.json'), os.path.join(args.out, 'tokenizer.json'))
            tokzr = Tokenizer.from_file(os.path.join(args.out, 'tokenizer.json'))
            ck = torch.load(os.path.join(args.init, 'encoder.pt'), map_location='cpu')
            cfg = dict(ck['cfg']); cfg['drop'] = args.drop
            model = Cutter(**cfg)
            missing = model.load_state_dict({k: v.float() for k, v in ck['state'].items() if not k.startswith(('rolehead', 'starthead'))}, strict=False)
            print(f'encoder from {args.init}; new heads: {len(missing.missing_keys)} tensors', flush=True)
            model.to(dev)
        else:
            tokzr = train_tokenizer(train, os.path.join(args.out, 'tokenizer.json'), args.vocab)
            cfg = dict(vocab=tokzr.get_vocab_size(), d=args.d, layers=args.layers, heads=4, ff=args.d * 8 // 3, drop=args.drop)
            model = Cutter(**cfg).to(dev)
        nparam = sum(p.numel() for p in model.parameters())
        print(f'params {nparam/1e6:.2f}M; train {len(train)} dev {len(dv)}', flush=True)
        opt = torch.optim.AdamW(model.parameters(), lr=args.lr, weight_decay=0.01)
        steps_per = math.ceil(len(train) / args.bs); total = steps_per * args.epochs
        sched = torch.optim.lr_scheduler.LambdaLR(opt, lambda s: min(1, s / 200) * 0.5 * (1 + math.cos(math.pi * min(1, s / total))))
        devitems = [prep(tokzr, r) for r in dv]
        best, t0 = -1, time.time()
        for ep in range(args.epochs):
            model.train(); random.shuffle(train)
            tot = 0
            for s in range(0, len(train), args.bs):
                rows = train[s:s + args.bs]
                rows = [concat(r, random.choice(train)) if random.random() < args.concat else r for r in rows]
                items = [x for x in (prep(tokzr, r) for r in rows) if x is not None]
                inputs, labs = batchify(items, dev)
                loss = loss_of(model, inputs, labs)
                opt.zero_grad(); loss.backward(); torch.nn.utils.clip_grad_norm_(model.parameters(), 1.0); opt.step(); sched.step()
                tot += loss.item() * len(items)
                if s % (args.bs * 50) == 0 and mem_available_gb() < 10:
                    raise SystemExit(f'MemAvailable {mem_available_gb():.1f} GB < 10 GB: training stopped')
            # dev: exact cut and attach on the anchor words
            pred = run_predict(model, tokzr, dv, dev)
            ex = sum(1 for p, r in zip(pred, dv) if p['cut'] == cut_lines(r)) / len(dv)
            model.eval()
            with torch.no_grad():
                dl = sum(loss_of(model, *batchify(devitems[i:i + 64], dev)).item() * len(devitems[i:i + 64]) for i in range(0, len(devitems), 64)) / len(devitems)
            print(f'ep {ep+1} train {tot/len(train):.3f} dev loss {dl:.3f} exact {ex:.3f} {time.time()-t0:.0f}s', flush=True)
            if ex > best:
                best = ex
                torch.save({'cfg': cfg, 'state': {k: v.half() for k, v in model.state_dict().items()}}, os.path.join(args.out, 'model.pt'))
        print(f'best dev exact {best:.3f}; model.pt {os.path.getsize(os.path.join(args.out, "model.pt"))/1e6:.1f} MB', flush=True)
    elif args.cmd == 'pretrain':
        pretrain(args, dev)
    elif args.cmd == 'predict':
        global STYLE
        STYLE = ('<%s>' % args.style) if args.style else None
        ck = torch.load(os.path.join(args.ckpt, 'model.pt'), map_location='cpu')
        model = Cutter(**ck['cfg']); model.load_state_dict({k: v.float() for k, v in ck['state'].items()}); model.to(dev)
        tokzr = Tokenizer.from_file(os.path.join(args.ckpt, 'tokenizer.json'))
        rows = [json.loads(l) for l in open(args.input) if l.strip()]
        t0 = time.time()
        out = run_predict(model, tokzr, rows, dev)
        dt = time.time() - t0
        with open(args.output, 'w') as f:
            for o in out: f.write(json.dumps(o) + '\n')
        print(f'predicted {len(rows)} texts in {dt:.2f}s on {args.device} ({1000*dt/max(1,len(rows)):.1f} ms per text)')


def pretrain(args, dev):
    """Encoder pretraining on syntax labels: per word, the wire type and key that place it (rolehead) and whether it
    starts a new wire (starthead). --data: pretrain.jsonl of pretrain-data.mjs; --cutdata: the rephrasing folder (its
    train texts join the tokenizer's training texts). Saves <out>/tokenizer.json and <out>/encoder.pt."""
    random.seed(args.seed); torch.manual_seed(args.seed)
    rows = [json.loads(l) for l in open(args.data) if l.strip()]
    cut = [json.loads(l) for l in open(os.path.join(args.cutdata, 'train.jsonl')) if l.strip()]
    os.makedirs(args.out, exist_ok=True)
    tokzr = train_tokenizer(cut + rows, os.path.join(args.out, 'tokenizer.json'), args.vocab)
    roles = sorted({r for x in rows for r in x['roles']}); ri = {r: i for i, r in enumerate(roles)}
    cfg = dict(vocab=tokzr.get_vocab_size(), d=args.d, layers=args.layers, heads=4, ff=args.d * 8 // 3, drop=args.drop)
    model = Cutter(**cfg); d = args.d
    model.rolehead = nn.Linear(d, len(roles)); model.starthead = nn.Linear(d, 2); model.to(dev)
    print(f'pretrain: {len(rows)} messages, {len(roles)} roles, vocab {cfg["vocab"]}', flush=True)
    items = []
    for x in rows:
        u, idx = units_of(x['text'], x['spans']); tok, widx = encode(tokzr, u, idx)
        if len(tok) <= MAXTOK: items.append((tok, widx, ([ri[r] for r in x['roles']], x['starts'], [], [])))
    opt = torch.optim.AdamW(model.parameters(), lr=args.lr, weight_decay=0.01)
    total = math.ceil(len(items) / args.bs) * args.epochs
    sched = torch.optim.lr_scheduler.LambdaLR(opt, lambda s: min(1, s / 300) * 0.5 * (1 + math.cos(math.pi * min(1, s / total))))
    t0 = time.time(); step = 0
    for ep in range(args.epochs):
        random.shuffle(items); model.train(); tot = 0; acc = 0; n = 0
        for s0 in range(0, len(items), args.bs):
            b = items[s0:s0 + args.bs]
            inputs, labs = batchify(b, dev)
            tok, tm, widx, wm = inputs
            pos = torch.arange(tok.size(1), device=dev)[None]
            h = model.norm(model.enc(model.emb(tok) + model.pos(pos), src_key_padding_mask=~tm))
            hw = torch.gather(h, 1, widx[..., None].expand(-1, -1, h.size(-1)))
            lr_, ls_ = labs[0], labs[1]
            out_r = model.rolehead(hw); out_s = model.starthead(hw)
            loss = F.cross_entropy(out_r.reshape(-1, len(roles)), lr_.reshape(-1), ignore_index=-100) + F.cross_entropy(out_s.reshape(-1, 2), ls_.reshape(-1), ignore_index=-100)
            opt.zero_grad(); loss.backward(); torch.nn.utils.clip_grad_norm_(model.parameters(), 1.0); opt.step(); sched.step(); step += 1
            m = lr_ != -100; acc += (out_r.argmax(-1)[m] == lr_[m]).sum().item(); n += m.sum().item(); tot += loss.item()
            if step % 500 == 0:
                print(f'ep {ep+1} step {step}/{total} loss {tot/500:.3f} role acc {acc/max(1,n):.3f} {time.time()-t0:.0f}s', flush=True); tot = acc = n = 0
                if mem_available_gb() < 10: raise SystemExit('MemAvailable < 10 GB: stopped')
    torch.save({'cfg': cfg, 'roles': roles, 'state': {k: v.half() for k, v in model.state_dict().items()}}, os.path.join(args.out, 'encoder.pt'))
    print(f'saved encoder.pt; {time.time()-t0:.0f}s', flush=True)


def cut_lines(r):
    return [f"{p['id']} {p['kind']}" + (f" joint={parse_ranges(p['joint'])}" if p['joint'] else '') + f" words={parse_ranges(p['words'])}" for p in r['pieces']]


if __name__ == '__main__':
    main()
