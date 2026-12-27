"""model.py: syntacticChunker, the small model that writes the syntactic-chunk wires of a message straight from its words, with no reading before it.
It is the encoder of syntacticSegmenter (strategies/syntactic-segmenter/segmenter.py, 9.5 million numbers), trained further, with other
heads. For each word (rows of model-data.mjs):
  first, kind, negated, form, role, request     a class
  verb, near, marker                            the word it points at, or none
A key that the vote left open has no label there and teaches nothing; the rest of the message teaches. `verb` points at the verb a group
belongs to, `near` at the nearest group, which may be a nominal: both are learned, so that the choice between them can be measured.
  model.py pack OUT.npz CKPT DATA.jsonl...             the rows as arrays; words become numbers as in the segmenter CKPT (a folder with tagger.pt)
  model.py train OUT CKPT PACK.npz... [--passes 4] [--held 2000] [--tokens 8192] [--steps N]      N steps are a trial; OUT is a folder
  model.py measure CKPT PACK.npz [--show N]            by key and whole messages, decoded, against the labels
  model.py write CKPT DATA.jsonl OUT.jsonl             {text, chunks} for each row, the wires as text"""
import argparse, json, math, os, sys, time
from pathlib import Path
import numpy as np, torch
from torch import nn
import torch.nn.functional as F
HERE = Path(__file__).resolve().parent; sys.path.insert(0, str(HERE.parent/'syntactic-segmenter'))
import segmenter as sg
CT = sg.CT
KIND = ['verb', 'nominal', 'auxiliary', 'modifier', 'negation', 'marker', 'conjunction', 'discourse', 'symbol']; FORM = ['', 'imperative', 'declarative', 'interrogative', 'nonfinite']; ROLE = ['', 'subject', 'complement']
CLASSES = dict(first=2, kind=len(KIND), negated=2, form=len(FORM), role=len(ROLE), request=2); POINTERS = ('verb', 'near', 'marker'); KEYS = (*CLASSES, *POINTERS); WIDE = 64
WEIGHT = dict(first=.5, kind=1., negated=.5, form=.5, role=1., request=.5, verb=1., near=1., marker=.5)

def pack(out, ckpt, files):
    ck = torch.load(Path(ckpt)/'tagger.pt', map_location='cpu', weights_only=False); fz = CT.Featurizer(ck['words'], ck['gaps']); types, sources = {}, {}; word, gb, ga, lens, src, copies = [], [], [], [], [], []; y = {k: [] for k in KEYS}
    from array import array
    word, gb, ga = array('i'), array('h'), array('h'); y = {k: array('h') for k in KEYS}; texts = []
    for f in files:
        for l in open(f):
            r = json.loads(l); n = len(r['words']); lens.append(n); src.append(sources.setdefault(r['src'], len(sources))); copies.append(r.get('copies', 1)); texts.append(r['text'])
            word.extend(types.setdefault(w, len(types)) for w in r['words']); g = [fz.gi.get(x, 1) for x in r['gaps']]; gb.extend(g[:n]); ga.extend(g[1:n+1])
            for k in KEYS: y[k].extend(r.get(k) or [-1]*n)   # rows without labels, for `write`
    said = list(types); grams = [CT.grams_of(w.lower()) for w in said]; size = np.array([len(g) for g in grams], np.int64)
    np.savez(out, word=np.frombuffer(word, np.int32), gb=np.frombuffer(gb, np.int16), ga=np.frombuffer(ga, np.int16), lens=np.array(lens, np.int64), src=np.array(src, np.int16), copies=np.array(copies, np.int32), wid=np.array([fz.wi.get(w.lower(), 1) for w in said], np.int64),
             shp=np.array([CT.shape_of(w) for w in said], np.int64), gram=np.array([x for g in grams for x in g], np.int64), grams=size, **{'y_'+k: np.frombuffer(v, np.int16) for k, v in y.items()})
    Path(out).with_suffix('.texts.json').write_text(json.dumps(dict(texts=texts, sources=list(sources)), ensure_ascii=False)); print(json.dumps(dict(messages=len(lens), words=len(word), forms=len(said), unknown=sum(fz.wi.get(w.lower(), 1) == 1 for w in said))))

class Chunker(nn.Module):
    def __init__(self, words, gaps, d=192, layers=6, heads=4, ff=512, drop=.1):
        super().__init__(); self.body = sg.Segmenter(words, gaps, d, layers, heads, ff, drop)
        for name in ('tag', 'start', 'np', 'slot', 'role', 'kind', 'ptr', 'none'): delattr(self.body, name)
        self.say = nn.Linear(d, sum(CLASSES.values())); self.point = nn.Linear(d, 2*WIDE*len(POINTERS)); self.none = nn.Parameter(torch.zeros(len(POINTERS), WIDE))
    def forward(self, wid, shp, gram, begin, which, gb, ga, mask):
        """The words of a batch by their different forms: wid, shp, gram and begin of each form, which form stands at each place."""
        b = self.body; e = (b.word(wid)+b.shape(shp)+b.grams(gram, begin))[which]+b.gb(gb)+b.ga(ga); L = e.shape[1]
        h = b.norm(b.enc(e+b.pos(torch.arange(L, device=e.device).clamp(max=sg.MAXPOS-1))[None], src_key_padding_mask=~mask)); out = dict(zip(CLASSES, self.say(h).split(list(CLASSES.values()), -1)))
        q, k = self.point(h).view(*h.shape[:2], len(POINTERS), 2, WIDE).unbind(3)
        for n, name in enumerate(POINTERS): out[name] = torch.cat((q[:, :, n] @ self.none[n][None, :, None], (q[:, :, n] @ k[:, :, n].transpose(1, 2)).masked_fill(~mask[:, None], -1e4)), -1)/WIDE**.5
        return out

class Rows:
    def __init__(self, file, dev):
        with np.load(file) as z: a = {k: z[k] for k in z.files}
        self.dev, self.lens = dev, a['lens']; self.starts = np.cumsum(self.lens)-self.lens; self.src, self.copies = a['src'], a['copies']; T = lambda x: torch.from_numpy(x.copy()).to(dev)
        self.word, self.gb, self.ga = T(a['word']).long(), T(a['gb']).long(), T(a['ga']).long(); self.wid, self.shp, self.gram, self.grams = T(a['wid']), T(a['shp']), T(a['gram']), T(a['grams']); self.first = self.grams.cumsum(0)-self.grams
        self.y = {k: T(a['y_'+k]) for k in KEYS}; self.file = file
    def batch(self, lines):
        """lines: for each line one row, or two that are read as one message."""
        many = [len(l) for l in lines]; rows = np.array([r for l in lines for r in l]); n = self.lens[rows]; line = np.repeat(np.arange(len(lines)), many); total = np.bincount(line, n).astype(np.int64); before = np.cumsum(n)-n; shift = before-before[np.searchsorted(line, line)]
        inside = np.arange(n.sum())-np.repeat(before, n); at = torch.from_numpy(np.repeat(self.starts[rows], n)+inside).to(self.dev); r = torch.from_numpy(np.repeat(line, n)).to(self.dev); s = torch.from_numpy(np.repeat(shift, n)).to(self.dev); c = s+torch.from_numpy(inside).to(self.dev); shape = (len(lines), int(total.max()))
        put = lambda v, fill=0: torch.full(shape, fill, dtype=torch.long, device=self.dev).index_put_((r, c), v); gb, ga = put(self.gb[at]), put(self.ga[at])
        joint = torch.from_numpy(np.flatnonzero(shift)).to(self.dev)
        if len(joint):
            r2, c2 = torch.from_numpy(line).to(self.dev)[joint], torch.from_numpy(shift).to(self.dev)[joint]; mark = torch.where(ga[r2, c2-1] > 0, ga[r2, c2-1], gb[r2, c2]); gb[r2, c2] = mark; ga[r2, c2-1] = mark
        forms, back = self.word[at].unique(return_inverse=True); g = self.grams[forms]; begin = g.cumsum(0)-g; flat = self.gram[torch.repeat_interleave(self.first[forms]-begin, g)+torch.arange(int(g.sum()), device=self.dev)]
        y = {}
        for k in KEYS: v = self.y[k][at].long(); v = torch.where(v > 0, v+s, v) if k in POINTERS else v; y[k] = put(torch.where(v < 0, -100, v), -100)
        return (self.wid[forms], self.shp[forms], flat, begin, put(back), gb, ga, put(torch.ones_like(at)) > 0), y

def loss_of(out, y): return sum(WEIGHT[k]*F.cross_entropy(out[k].flatten(0, 1).float(), y[k].flatten(), ignore_index=-100) for k in KEYS if (y[k] >= 0).any())

def decode(out, n):
    """The marks of one message from its scores (n words), as numbers in the form of the labels: groups first, then the keys of each group from all its words."""
    p = {k: v[:n].log_softmax(-1).cpu().numpy() for k, v in out.items()}; first = p['first'].argmax(-1) == 1; first[0] = True; begin = np.flatnonzero(first); end = np.append(begin[1:], n); of = np.repeat(np.arange(len(begin)), end-begin)
    total = lambda k: np.add.reduceat(p[k], begin, 0); kind = total('kind').argmax(-1); marks = {'first': first.astype(int), 'kind': kind[of], 'request': p['request'].argmax(-1)*first}; marks['request'][0] = 1
    marks['negated'] = total('negated').argmax(-1)[of]; form = total('form'); marks['form'] = np.where(kind == 0, form.argmax(-1), 0)[of]; marks['role'] = np.where((kind < 2) | (kind == 8), total('role').argmax(-1), 0)[of]
    for k in POINTERS:
        # Only a group of the right kind may be pointed at, never one's own; a walk upwards must end.
        t = total(k)[:, :n+1]; fits = kind == 0 if k == 'verb' else kind < 2 if k == 'near' else kind == 5; score = np.full((len(begin), len(begin)+1), -1e9); score[:, 0] = t[:, 0]; score[:, 1:] = np.where(fits[None], t[:, begin+1], -1e9); score[np.arange(len(begin)), np.arange(len(begin))+1] = -1e9
        to = score.argmax(-1); sure = score.max(-1)
        if k != 'marker':
            for g in range(len(begin)):
                path, h = [], g
                while h >= 0 and h not in path: path.append(h); h = to[h]-1
                if h >= 0: ring = path[path.index(h):]; to[min(ring, key=lambda x: sure[x])] = 0
        marks[k] = np.where(to > 0, begin[np.maximum(to, 1)-1]+1, 0)[of]
    return marks

@torch.no_grad()
def marks_of(model, rows, which, size=256):
    model.eval(); order = sorted(range(len(which)), key=lambda i: rows.lens[which[i]]); out = [None]*len(which)
    for s in range(0, len(order), size):
        some = order[s:s+size]; x, _ = rows.batch([[which[i]] for i in some])
        with torch.autocast(rows.dev, dtype=torch.bfloat16, enabled=rows.dev == 'cuda'): got = model(*x)
        got = {k: v.float().cpu() for k, v in got.items()}
        for j, i in enumerate(some): out[i] = decode({k: v[j] for k, v in got.items()}, int(rows.lens[which[i]]))
    model.train(); return out

def count(model, rows, which):
    """Right among the settled words, for each key; and the messages with every settled key right, first without `near`, then without `verb`."""
    right, known, whole, wrong = dict.fromkeys(KEYS, 0), dict.fromkeys(KEYS, 0), [0, 0], []
    for r, m in zip(which, marks_of(model, rows, which)):
        a, b = rows.starts[r], rows.starts[r]+rows.lens[r]; bad = set()
        for k in KEYS: y = rows.y[k][a:b].cpu().numpy(); settled = y >= 0; ok = (m[k] == y) & settled; right[k] += int(ok.sum()); known[k] += int(settled.sum()); bad |= {k} if ok.sum() < settled.sum() else set()
        whole[0] += not bad-{'near'}; whole[1] += not bad-{'verb'}; wrong.append((int(r), m, bad))
    return {k: round(100*right[k]/max(1, known[k]), 2) for k in KEYS} | dict(whole=round(100*whole[0]/len(which), 2), wholeNear=round(100*whole[1]/len(which), 2), messages=len(which)), wrong

def load(folder, dev):
    ck = torch.load(Path(folder)/'chunker.pt', map_location='cpu', weights_only=False); model = Chunker(len(ck['words']), len(ck['gaps']), **ck['cfg']); model.load_state_dict({k: v.float() for k, v in ck['state'].items()}); return model.to(dev), ck

def train(a):
    dev = a.device; torch.manual_seed(a.seed); rng = np.random.default_rng(a.seed); base = torch.load(Path(a.ckpt)/'tagger.pt', map_location='cpu', weights_only=False); model = Chunker(len(base['words']), len(base['gaps']), **base['cfg'])
    lost = model.body.load_state_dict({k: v.float() for k, v in base['state'].items()}, strict=False); assert not lost.missing_keys, lost.missing_keys; model.to(dev); sets = [Rows(p, dev) for p in a.packs]; held, taught = [], []
    for s in sets: order = rng.permutation(len(s.lens)); some = min(a.held, len(order)//10); held.append(np.sort(order[:some])); taught.append(order[some:])
    print(dict(packs=[(Path(s.file).stem, len(t), len(h)) for s, t, h in zip(sets, taught, held)], numbers=sum(p.numel() for p in model.parameters())), flush=True)
    opt = torch.optim.AdamW(model.parameters(), lr=a.rate, weight_decay=.01); words = sum(int(s.lens[t].sum()) for s, t in zip(sets, taught)); total = a.steps or int(words*a.passes/a.tokens)
    sched = torch.optim.lr_scheduler.LambdaLR(opt, lambda n: min(1, (n+1)/200)*.5*(1+math.cos(math.pi*min(1, n/total)))); step, begun, sums = 0, time.time(), []
    def batches():
        # Messages of like length together; one in four is joined with another of its set, as people say two things in one message.
        out = []
        for i, (s, t) in enumerate(zip(sets, taught)):
            t = rng.permutation(t); join = rng.random(len(t)) < .25; lines = [[r, q] if j and s.lens[r]+s.lens[q] <= sg.MAXPOS else [r] for r, q, j in zip(t.tolist(), t[rng.permutation(len(t))].tolist(), join)]
            size = np.array([s.lens[l].sum() for l in lines]); order = np.argsort(size+rng.random(len(size)), kind='stable'); now, wide = [], 0
            for k in order:
                if now and (len(now)+1)*size[k] > a.tokens: out.append((i, now)); now = []
                now.append(lines[k])
            if now: out.append((i, now))
        rng.shuffle(out); return out
    while step < total:
        for i, lines in batches():
            x, y = sets[i].batch(lines)
            with torch.autocast(dev, dtype=torch.bfloat16, enabled=dev == 'cuda'): got = model(*x)
            loss = loss_of(got, y); opt.zero_grad(); loss.backward(); nn.utils.clip_grad_norm_(model.parameters(), 1.); opt.step(); sched.step(); step += 1; sums.append(loss.detach())
            if step % 500 == 0 or step == total: print({'step': step, 'of': total, 'loss': round(torch.stack(sums).mean().item(), 4), 'seconds': round(time.time()-begun)}, flush=True); sums = []
            if step == total or step % 4000 == 0:
                for s, h in zip(sets, held): print({'held': Path(s.file).stem, **count(model, s, h)[0]}, flush=True)
            if step == total: break
    out = Path(a.out); out.mkdir(parents=True, exist_ok=True); torch.save(dict(arch='syntactic-chunker', cfg=base['cfg'], words=base['words'], gaps=base['gaps'], state={k: v.half().cpu() for k, v in model.state_dict().items()}, packs=a.packs, steps=total), out/'chunker.pt'); print(dict(written=str(out/'chunker.pt'), megabytes=round((out/'chunker.pt').stat().st_size/1e6, 1)))

def wires(text, words, marks):
    """The marks of a message as wires, one a line (the form of vote.mjs, wiresOf)."""
    at, spans = 0, []
    for w in words: at = text.index(w, at); spans.append((at, at+len(w))); at += len(w)
    begin = np.flatnonzero(marks['first']); end = np.append(begin[1:], len(words)); name = {int(b): f'k{i+1}' for i, b in enumerate(begin)}; number, out = 0, []
    for b, e in zip(begin, end):
        number += int(marks['request'][b]); m = {k: int(marks[k][b]) for k in KEYS}; mark = m['marker'] and ' '.join(words[m['marker']-1:end[np.searchsorted(begin, m['marker']-1)]]).lower()
        out.append(f"@{name[int(b)]} syntactic-chunk text={json.dumps(text[spans[b][0]:spans[e-1][1]], ensure_ascii=False)} kind={KIND[m['kind']]} request={number}"+(f" verb=${name[m['near']-1]}" if m['near'] else '')+(f" role={ROLE[m['role']]}" if m['role'] else '')+(f' marker={json.dumps(mark, ensure_ascii=False)}' if mark else '')+(' negated=true' if m['negated'] else '')+(f" form={FORM[m['form']]}" if m['form'] else ''))
    return '\n'.join(out)

if __name__ == '__main__':
    p = argparse.ArgumentParser(); p.add_argument('command'); p.add_argument('rest', nargs='+'); p.add_argument('--passes', type=float, default=4); p.add_argument('--held', type=int, default=2000); p.add_argument('--tokens', type=int, default=8192); p.add_argument('--steps', type=int, default=0)
    p.add_argument('--rate', type=float, default=6e-4); p.add_argument('--seed', type=int, default=1); p.add_argument('--show', type=int, default=0); p.add_argument('--device', default='cuda' if torch.cuda.is_available() else 'cpu'); a = p.parse_args()
    if a.command == 'pack': pack(a.rest[0], a.rest[1], a.rest[2:])
    elif a.command == 'train': a.out, a.ckpt, *a.packs = a.rest; train(a)
    elif a.command == 'measure':
        model, _ = load(a.rest[0], a.device); rows = Rows(a.rest[1], a.device); got, wrong = count(model, rows, np.arange(len(rows.lens))); print(got)
        if a.show:
            texts = json.loads(Path(a.rest[1]).with_suffix('.texts.json').read_text())['texts']
            for r, m, bad in [w for w in wrong if w[2]][::max(1, sum(bool(w[2]) for w in wrong)//a.show)][:a.show]: print(texts[r], sorted(bad))
    elif a.command == 'write':
        # Whole file at a time: the rows of model-data.mjs, whose labels are not looked at.
        import tempfile
        model, ck = load(a.rest[0], a.device)
        with tempfile.TemporaryDirectory() as d:
            torch.save(dict(words=ck['words'], gaps=ck['gaps']), Path(d)/'tagger.pt'); pack(Path(d)/'x.npz', d, [a.rest[1]]); rows = Rows(Path(d)/'x.npz', a.device); said = [json.loads(l) for l in open(a.rest[1])]
            with open(a.rest[2], 'w') as f:
                for r, m in zip(said, marks_of(model, rows, np.arange(len(said)))): f.write(json.dumps(dict(text=r['text'], chunks=wires(r['text'], r['words'], m)), ensure_ascii=False)+'\n')
