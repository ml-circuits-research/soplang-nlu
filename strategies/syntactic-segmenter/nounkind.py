"""A learned person sign of nouns (coordinator request 2026-12-08, after docs/results/2026-12-08-ref-filters): per word,
the kind of the thing a noun or name stands for: person, animal, group (an organisation), thing. Labels: the human
coreference corpora of webmeet-dataset corpus-annotations (hints-data-corpus.mjs nounkind: GUM and LitBank entity types,
GAP names, a chain check with he/she/it). The rules may not name nouns; this head gives them the sign.

Same recipe as the hint heads (hints.py): the frozen syntacticSegmenter trunk that brainVSS carries, one own transformer
layer, a linear head; saved apart (nounkind.pt) with the trunk's SHA-1.

  python nounkind.py train   --trunk <dir> --data nounkind/data.jsonl --out DIR [--epochs 40]
  python nounkind.py measure --trunk <dir> --head DIR/nounkind.pt --data nounkind/data.jsonl --out res.json
  python nounkind.py decisions --trunk <dir> --head DIR/nounkind.pt --data <ref-filters decisions.jsonl> --out res.json
      the gold antecedent nouns of the pronoun decisions (semantic-goal ref-filters): "he"/"she"/... -> person,
      "it"/"its"/"itself" -> no person; how often the head says person
  python nounkind.py serve --trunk <dir> --head DIR/nounkind.pt [--hints hints.pt] [--time DIR/timekind.pt] [--threads 2]
      JSON lines in and out, for the goal rules (strategies/goal-rules/nounkind.mjs)

The time class (2026-12-08, docs/results/2026-12-08-rules-stack): a second small output on the same trunk pass, p(time)
per word: the word belongs to a time, a duration or a frequency ("this weekend", "one day", "2-3 years", "every
Monday"); and p(physical): a place or a physical thing ("on the cheek", "in the kitchen"; GUM place/object/substance/
plant, LitBank FAC/LOC/GPE/VEH, corpus location/source/destination spans), against other (abstract things, events,
persons, groups). Its own layer and linear output (timekind.pt), so the person/animal/group/thing reading of n1 stays exactly the
same. Labels: corpus-annotations train/ only: the `roles` spans of the dialogue and NLU corpora (rolehint-data.mjs
data.jsonl, sources corpus/*: time, duration, frequency -> time; every other role -> other) and the GUM mentions of entity
type time (hints-data-corpus.mjs nounkind, field `time`). The corpora mix time, duration and frequency ("snooze for 10
minutes" is labelled time), so they are one class; the rules tell a duration by its linking word.
  python nounkind.py build-time --data nounkind-t.jsonl --roles rolehint/data.jsonl --out timekind/data.jsonl
  python nounkind.py train --field time --trunk <dir> --data timekind/data.jsonl --out DIR [--epochs 12]
  python nounkind.py measure-time --trunk <dir> --head DIR/timekind.pt --data timekind/data.jsonl --out res.json
"""
import argparse, json, math, os, random, sys, time
from collections import Counter, defaultdict
import torch, torch.nn as nn, torch.nn.functional as F
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import hints as Hm                      # noqa: E402  (trunk_ck, trunk_sha, encode_all, class_weights)
import segmenter as S                   # noqa: E402

KINDS = ['person', 'animal', 'group', 'thing']
ARCH = 'segmenter-nounkind'
TIME_KINDS = ['other', 'time', 'physical']
TIME_ARCH = 'segmenter-timekind'


class NounKind(nn.Module):
    def __init__(self, d=192, layers=1, heads=4, ff=512, drop=0.1, n=len(KINDS)):
        super().__init__()
        layer = nn.TransformerEncoderLayer(d, heads, ff, drop, batch_first=True, norm_first=True, activation='gelu')
        self.enc = nn.TransformerEncoder(layer, layers, enable_nested_tensor=False) if layers else None
        self.norm = nn.LayerNorm(d); self.kind = nn.Linear(d, n)

    def forward(self, h, mask):
        x = self.enc(h, src_key_padding_mask=~mask) if self.enc is not None else h
        return self.kind(self.norm(x))


def load_head(path, trunk, arch=ARCH):
    hk = torch.load(path, map_location='cpu', weights_only=False)
    assert hk.get('arch') == arch, 'not a ' + arch + ' checkpoint: ' + path
    if hk['trunk_sha'] != Hm.trunk_sha(trunk): raise ValueError('nounkind head trained on another trunk')
    hm = NounKind(**hk['cfg']); hm.load_state_dict({k: v.float() for k, v in hk['state'].items()}); return hm.eval()


def read(path, split, field='kind'):
    return [r for r in (json.loads(l) for l in open(path) if l.strip()) if r['split'] == split and len(r['words']) <= S.MAXPOS and field in r]


def batch(H, Y, idx):
    L = max(H[i].shape[0] for i in idx); d = H[idx[0]].shape[1]
    h = torch.zeros(len(idx), L, d); mask = torch.zeros(len(idx), L, dtype=torch.bool); y = torch.full((len(idx), L), -100, dtype=torch.long)
    for b, i in enumerate(idx):
        n = H[i].shape[0]; h[b, :n] = H[i].float(); mask[b, :n] = True; y[b, :n] = torch.tensor(Y[i])
    return h, mask, y


def train(a):
    random.seed(a.seed); torch.manual_seed(a.seed)
    ck = Hm.trunk_ck(a.trunk); m, fz = S.from_ck(ck, 'cpu')
    for p in m.parameters(): p.requires_grad = False
    field = a.field; kinds = KINDS if field == 'kind' else TIME_KINDS; arch = ARCH if field == 'kind' else TIME_ARCH
    tr = read(a.data, 'train', field); random.shuffle(tr); dv = tr[:300]; tr = tr[300:]
    t0 = time.time(); Htr = Hm.encode_all(m, fz, tr, 'cpu'); Hdv = Hm.encode_all(m, fz, dv, 'cpu')
    lab = lambda r: [x if x >= 0 else -100 for x in r[field]]
    Ytr = [lab(r) for r in tr]; Ydv = [lab(r) for r in dv]
    print(f'train {len(tr)} dev {len(dv)} pieces; encoded in {time.time()-t0:.0f}s', flush=True)
    cfg = dict(d=ck['cfg']['d'], layers=a.layers, heads=4, ff=ck['cfg']['d'] * 8 // 3, drop=0.1, n=len(kinds))
    hm = NounKind(**cfg)
    w = Hm.class_weights([{'k': y} for y in Ytr], 'k', len(kinds), a.balance)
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
        hm.eval(); ok = n = 0
        with torch.no_grad():
            for s in range(0, len(dv), 64):
                h, mask, y = batch(Hdv, Ydv, list(range(s, min(len(dv), s + 64)))); o = hm(h, mask); k = y != -100
                ok += (o.argmax(-1)[k] == y[k]).sum().item(); n += k.sum().item()
        hm.train(); return round(ok / max(1, n), 4)
    for ep in range(a.epochs):
        tot = c = 0
        for bi in batches():
            h, mask, y = batch(Htr, Ytr, bi); o = hm(h, mask); k = y != -100
            loss = F.cross_entropy(o[k], y[k], weight=w)
            opt.zero_grad(); loss.backward(); torch.nn.utils.clip_grad_norm_(hm.parameters(), 1.0); opt.step(); sched.step(); tot += loss.item(); c += 1
        print(f'ep {ep+1} loss {tot/max(1,c):.4f} dev {evaluate()} {time.time()-t0:.0f}s', flush=True)
    os.makedirs(a.out, exist_ok=True)
    hk = dict(arch=arch, cfg=cfg, kinds=kinds, state={k: v.half() for k, v in hm.state_dict().items()}, trunk_sha=Hm.trunk_sha(ck),
              trunk=os.path.abspath(a.trunk), data=os.path.abspath(a.data), train_pieces=len(tr), epochs=a.epochs, lr=a.lr, balance=a.balance)
    path = os.path.join(a.out, 'nounkind.pt' if field == 'kind' else 'timekind.pt'); torch.save(hk, path)
    print(f'saved {path}; {os.path.getsize(path)/1e6:.2f} MB', flush=True)


def predict(m, fz, hm, rows):
    H = Hm.encode_all(m, fz, rows, 'cpu'); out = []
    with torch.no_grad():
        for s in range(0, len(rows), 64):
            idx = list(range(s, min(len(rows), s + 64))); h, mask, _ = batch(H, [[-100] * H[i].shape[0] for i in range(len(rows))], idx)
            p = torch.softmax(hm(h, mask), -1)
            for b, i in enumerate(idx): out.append(p[b, :H[i].shape[0]])
    return out


def measure(a):
    ck = Hm.trunk_ck(a.trunk); m, fz = S.from_ck(ck, 'cpu'); hm = load_head(a.head, ck)
    ev = read(a.data, 'eval'); P = predict(m, fz, hm, ev)
    C = defaultdict(lambda: [0, 0]); conf = Counter()
    for r, p in zip(ev, P):
        pred = p.argmax(-1).tolist()
        for j, y in enumerate(r['kind']):
            if y < 0: continue
            common = r['words'][j][:1].islower()
            for key in ('all', 'class ' + KINDS[y], r['src'], 'common nouns (lower case)' if common else 'names (capitalised)',
                        ('common ' if common else 'names ') + 'person vs not person'):
                ok = (pred[j] == y) if 'person vs not' not in key else ((pred[j] == 0) == (y == 0))
                C[key][0] += ok; C[key][1] += 1
            if pred[j] != y: conf[f'{KINDS[y]} -> {KINDS[pred[j]]}'] += 1
    res = {k: [v[0], v[1], round(v[0] / max(1, v[1]), 4)] for k, v in sorted(C.items())}
    res['confusions'] = conf.most_common(10); res['held-out pieces'] = len(ev)
    print(json.dumps(res, indent=1))
    if a.out: json.dump(res, open(a.out, 'w'), indent=1)


PERSON_PRON = {'he', 'him', 'his', 'she', 'her', 'hers', 'himself', 'herself'}
THING_PRON = {'it', 'its', 'itself'}


# Third-person pronouns said as "they" (--mask they; serve does the same): the head reads a noun with the pronouns of
# its piece made neutral, so a "he" near a noun does not make the noun a person (found 2026-12-08: unmasked, the head
# called "politeness", "feeling", "lip" persons in the sentence of the "he"/"she" being decided).
NEUTRAL = {'he': 'they', 'she': 'they', 'it': 'they', 'him': 'them', 'his': 'their', 'her': 'their', 'hers': 'theirs', 'its': 'their',
           'himself': 'themselves', 'herself': 'themselves', 'itself': 'themselves'}


def mask_words(words):
    return [(NEUTRAL[w.lower()].capitalize() if w[:1].isupper() else NEUTRAL[w.lower()]) if w.lower() in NEUTRAL else w for w in words]


def decisions(a):
    """the gold antecedent of each decision with a he/she or it pronoun: does the head say person (p(person) > 0.5)?"""
    ck = Hm.trunk_ck(a.trunk); m, fz = S.from_ck(ck, 'cpu'); hm = load_head(a.head, ck)
    batches = set(a.batches.split(',')) if a.batches else None
    rows, meta = [], []
    for l in open(a.data):
        d = json.loads(l)
        if batches and d['batch'] not in batches: continue
        w = d['word'].lower(); want = 0 if w in PERSON_PRON else 1 if w in THING_PRON else None
        g = [c for c in (d.get('wide') or d.get('cands', [])) if c.get('gold')]     # wide: every mention, also those a filter removed
        if want is None or len(g) != 1 or not g[0].get('words') or len(g[0]['words']) > S.MAXPOS: continue
        c = g[0]
        # the candidate's `index` is not always its word in `words` (27% of the gold ones differ): the occurrence of the
        # label's last word nearest to it
        last = c['label'].split()[-1].lower() if c['label'].split() else ''
        if last in PERSON_PRON | THING_PRON | {'they', 'them', 'their', 'theirs', 'themselves', 'this', 'that', 'these', 'those', 'i', 'me', 'my', 'you', 'your', 'we', 'us', 'our', 'who', 'which'}: continue
        occ = [j for j, x in enumerate(c['words']) if x.lower() == last]
        if not occ: continue
        i = min(occ, key=lambda j: abs(j - c['index']))
        if a.mask == 'alone': rows.append({'words': ['the', c['words'][i]], 'gaps': ['', '', '']}); i = 1
        else: rows.append({'words': mask_words(c['words']) if a.mask == 'they' else c['words'], 'gaps': [(x or '')[:3] for x in c['gaps']]})
        meta.append((want, i, c['label'], c.get('personLike') or c.get('person') or c.get('personHint') or c.get('personEvidence') or c.get('name') or c.get('kind') == 'person', w))
    P = predict(m, fz, hm, rows); C = defaultdict(lambda: [0, 0]); wrong = []
    for (want, i, label, rule_person, w), p in zip(meta, P):
        if i >= p.shape[0]: continue
        says = bool(p[i, 0] > 0.5); ok = says == (want == 0); name = rows and label[:1].isupper()
        for key in ('all', 'gold is a person (he/she ...)' if want == 0 else 'gold is no person (it ...)', 'names' if name else 'common nouns'):
            C[key][0] += ok; C[key][1] += 1
        rk = 'names' if name else 'common nouns'
        C['rules person sign right'][0] += bool(rule_person) == (want == 0); C['rules person sign right'][1] += 1
        C['rules person sign right, ' + rk][0] += bool(rule_person) == (want == 0); C['rules person sign right, ' + rk][1] += 1
        # the head added to the rules: person when the rules have a person sign or the head says person
        C['rules sign or head, ' + rk][0] += (bool(rule_person) or says) == (want == 0); C['rules sign or head, ' + rk][1] += 1
        if not rule_person and want == 0: C['gold person with no rules sign: head says person'][0] += says; C['gold person with no rules sign: head says person'][1] += 1
        if not rule_person and want == 1: C['gold no person, no rules sign: head says no person'][0] += not says; C['gold no person, no rules sign: head says no person'][1] += 1
        if not ok and len(wrong) < 40: wrong.append(f'{w}: {label} p(person)={p[i,0]:.2f}')
    res = {k: [v[0], v[1], round(v[0] / max(1, v[1]), 4)] for k, v in sorted(C.items())}; res['wrong examples'] = wrong
    print(json.dumps(res, indent=1))
    if a.out: json.dump(res, open(a.out, 'w'), indent=1)


def serve(a):
    """the head for the goal rules (strategies/goal-rules/nounkind.mjs, SOP_GOAL_NOUNKIND): loaded once, CPU; one JSON
    line in per piece {id, words, gaps} (lib/syntax.mjs readerInput), one line out {id, person: [p(person) per word],
    kind: [[kind, p] per word], known: [in the trunk's vocabulary per word]} and, with --hints <hints.pt> (measurement of other hint heads without a reader), the
    piece's hints {words, act, person, ref} from the same encoder pass (hints.py decode_hints, as the reader gives them).
    A piece longer than the segmenter's positions gets empty lists. --mask they: the head (and the hints) read the piece
    with its third-person pronouns made "they" (mask_words)."""
    ck = Hm.trunk_ck(a.trunk); m, fz = S.from_ck(ck, 'cpu'); hm = load_head(a.head, ck)
    hh = Hm.load_hints(a.hints, ck, 'cpu') if a.hints else None
    ht = load_head(a.time, ck, TIME_ARCH) if a.time else None
    print(json.dumps({'ready': True, 'head': os.path.abspath(a.head), 'hints': os.path.abspath(a.hints) if a.hints else None,
                      'time': os.path.abspath(a.time) if a.time else None}), flush=True)
    for l in sys.stdin:
        if not l.strip(): continue
        r = json.loads(l); words = r.get('words') or []; out = {'id': r.get('id'), 'person': [], 'kind': []}
        if words and len(words) <= S.MAXPOS:
            with torch.no_grad():
                inp = fz.batch([fz.message(mask_words(words) if a.mask == 'they' else list(words), [(g or '')[:3] for g in r['gaps']])], 'cpu')
                h = m.encode(*inp); p = torch.softmax(hm(h, inp[-1])[0, :len(words)].float(), -1)
                out['person'] = [round(float(x), 3) for x in p[:, 0]]
                out['kind'] = [[KINDS[int(q.argmax())], round(float(q.max()), 3)] for q in p]
                out['known'] = [w.lower() in fz.wi for w in words]     # the word is in the trunk's vocabulary
                if ht is not None:      # --time: p(time) per word (the time class, from the same trunk pass)
                    q = torch.softmax(ht(h, inp[-1])[0, :len(words)].float(), -1)
                    out['time'] = [round(float(x), 3) for x in q[:, 1]]; out['physical'] = [round(float(x), 3) for x in q[:, 2]]
                if a.alone:             # --alone: p(person) of a word read by itself as "the <word>" (no context), for the
                    out['alone'] = [None] * len(words)       # words the piece reads as persons (p >= 0.5) only
                    idx = [i for i, x in enumerate(out['person']) if x >= 0.5]
                    if idx:
                        ia = fz.batch([fz.message(['the', words[i]], ['', '', '']) for i in idx], 'cpu'); ha = m.encode(*ia)
                        for i, x in zip(idx, torch.softmax(hm(ha, ia[-1])[:, 1].float(), -1)[:, 0]): out['alone'][i] = round(float(x), 3)
                if hh is not None:      # the hints read the words as they are (a masked pronoun would change what they point at)
                    if a.mask == 'they': inp = fz.batch([fz.message(list(words), [(g or '')[:3] for g in r['gaps']])], 'cpu'); h = m.encode(*inp)
                    out['hints'] = dict(Hm.decode_hints(hh(h, inp[-1]), len(words)), words=list(words))
        sys.stdout.write(json.dumps(out) + '\n'); sys.stdout.flush()


def build_time(a, cap_time=20000, cap_other=12000):
    """timekind/data.jsonl: the nounkind pieces with their `time` field (GUM time mentions) and the corpus pieces of
    rolehint data.jsonl (sources corpus/* only, corpus-annotations train/; its split `eval` is held out by source id):
    a word in a time, duration or frequency span -> 1, in a span of another role -> 0, else -1. Capped by a hash of the
    text: cap_time pieces with a time span, cap_other with spans of other roles only (per split, the held-out split
    scaled by 1/9)."""
    import hashlib
    h = lambda t: int(hashlib.sha1(t.encode()).hexdigest()[:8], 16)
    out, st = [], Counter()
    for l in open(a.data):
        r = json.loads(l)
        if 'time' not in r: continue
        out.append({k: r[k] for k in ('text', 'words', 'gaps', 'time', 'src', 'sid', 'split')}); st[r['split'] + ' nounkind pieces'] += 1
    timed, other = defaultdict(list), defaultdict(list)
    for l in open(a.roles):
        r = json.loads(l)
        if not r['src'].startswith('corpus/') or not any(x >= 0 for x in r['role']): continue
        # time, duration, frequency -> time; location, source, destination -> physical (a place); the other roles -> other
        t = [1 if x in (0, 1, 2) else 2 if x in (3, 4, 5) else 0 if x >= 0 else -1 for x in r['role']]
        (timed if 1 in t else other)[r['split']].append((h(r['text']), {'text': r['text'], 'words': r['words'], 'gaps': r['gaps'], 'time': t, 'src': r['src'], 'sid': r['sid'], 'split': r['split']}))
    for split, scale in (('train', 1), ('eval', 1 / 9)):
        for pool, cap, name in ((timed, cap_time, 'time'), (other, cap_other, 'other')):
            pick = sorted(pool[split], key=lambda x: x[0])[:int(cap * scale)]
            out += [p for _, p in pick]; st[f'{split} corpus pieces with {name} spans'] += len(pick)
    for r in out:
        for x in r['time']:
            if x >= 0: st[f"{r['split']} words {TIME_KINDS[x]}"] += 1
    with open(a.out, 'w') as f:
        for r in out: f.write(json.dumps(r) + '\n')
    json.dump(dict(st), open(a.out.replace('.jsonl', '') + '.stats.json', 'w'), indent=1); print(json.dumps(dict(st), indent=1))


def measure_time(a):
    """accuracy of the time and physical classes on the held-out split (split `eval` of timekind/data.jsonl: held out of
    corpus-annotations train/ by source id, and the LitBank documents held out of train; the GUM and GAP eval/ pieces
    are left out)."""
    ck = Hm.trunk_ck(a.trunk); m, fz = S.from_ck(ck, 'cpu'); hm = load_head(a.head, ck, TIME_ARCH)
    ev = [r for r in read(a.data, 'eval', 'time') if r['src'] not in ('gum', 'gap')]; P = predict(m, fz, hm, ev)
    C = defaultdict(lambda: [0, 0]); conf = Counter(); ex = []
    for r, p in zip(ev, P):
        for j, y in enumerate(r['time']):
            if y < 0: continue
            pred = int(p[j].argmax())
            for key in ('all', 'class ' + TIME_KINDS[y], r['src'].split('/')[-1]):
                C[key][0] += pred == y; C[key][1] += 1
            if pred != y: conf[f'{TIME_KINDS[y]} -> {TIME_KINDS[pred]}'] += 1
            for c in (1, 2):
                pc = float(p[j, c])
                for thr in (0.5, 0.8):
                    if pc >= thr: C[f'said {TIME_KINDS[c]} at p>={thr}: right'][0] += y == c; C[f'said {TIME_KINDS[c]} at p>={thr}: right'][1] += 1
                    if y == c: C[f'{TIME_KINDS[c]} words found at p>={thr}'][0] += pc >= thr; C[f'{TIME_KINDS[c]} words found at p>={thr}'][1] += 1
            if pred != y and len(ex) < 30: ex.append(f"{r['words'][j]} ({TIME_KINDS[y]} -> {TIME_KINDS[pred]}): {r['text'][:80]}")
    res = {k: [v[0], v[1], round(v[0] / max(1, v[1]), 4)] for k, v in sorted(C.items())}
    res['confusions'] = conf.most_common(10); res['held-out pieces'] = len(ev); res['wrong examples'] = ex
    print(json.dumps(res, indent=1))
    if a.out: json.dump(res, open(a.out, 'w'), indent=1)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('cmd'); ap.add_argument('--trunk'); ap.add_argument('--data'); ap.add_argument('--out'); ap.add_argument('--head')
    ap.add_argument('--epochs', type=int, default=40); ap.add_argument('--lr', type=float, default=1e-3); ap.add_argument('--layers', type=int, default=1)
    ap.add_argument('--tokens', type=int, default=1024); ap.add_argument('--seed', type=int, default=1); ap.add_argument('--balance', type=float, default=0.5)
    ap.add_argument('--threads', type=int, default=6); ap.add_argument('--batches', default=''); ap.add_argument('--hints'); ap.add_argument('--mask', default=''); ap.add_argument('--alone', action='store_true')
    ap.add_argument('--field', default='kind'); ap.add_argument('--time'); ap.add_argument('--roles')
    a = ap.parse_args(); torch.set_num_threads(a.threads)
    {'train': train, 'measure': measure, 'decisions': decisions, 'serve': serve, 'build-time': build_time, 'measure-time': measure_time}[a.cmd](a)


if __name__ == '__main__':
    main()
