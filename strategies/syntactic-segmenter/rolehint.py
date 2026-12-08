"""Role and act hints learned from the human labels of the public corpora (2026-12-08; docs/semantic-goal/corpus-role-labels.md,
docs/results/2026-12-08-corpus-labels-hints). Per word:
  role  the kind of value the word belongs to (ROLE_CLASSES: time, duration, frequency, location, source, destination,
        topic, theme, person, instrument, quantity, cause, exception), learned from the slot and argument spans of
        TOPv2, SMCalFlow, SGD, TreeDST, MultiWOZ, Taskmaster, SNIPS, NLU++, PRESTO, the 2019 multilingual set and MASSIVE;
  act   the corpus goal type of the turn at its main word (query, task, answer, agreement, disagreement, correction,
        expressive, opinion, acknowledgement; the 20 types of hints.py ACTS are kept as the output list).
Labels: rolehint-data.mjs. Same recipe as the other hint heads (hints.py, nounkind.py): the frozen syntacticSegmenter trunk
that brainVSS carries, one own transformer layer, linear heads; saved apart (rolehint.pt) with the trunk's SHA-1.

  python rolehint.py train   --trunk <dir> --data rolehint/data.jsonl --out DIR [--epochs 20] [--device cuda]
  python rolehint.py measure --trunk <dir> --head DIR/rolehint.pt --data rolehint/data.jsonl --out res.json
  python rolehint.py serve   --trunk <dir> --head DIR/rolehint.pt        # JSON lines, for strategies/goal-rules/rolehint.mjs
"""
import argparse, json, math, os, random, sys, time
from collections import Counter, defaultdict
import torch, torch.nn as nn, torch.nn.functional as F
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import hints as Hm                      # noqa: E402  (trunk_ck, trunk_sha, encode_all, class_weights, ACTS)
import segmenter as S                   # noqa: E402

ROLE_CLASSES = ['time', 'duration', 'frequency', 'location', 'source', 'destination', 'topic', 'theme', 'person',
                'instrument', 'quantity', 'cause', 'exception']
ACTS = Hm.ACTS
ARCH = 'segmenter-rolehint'
HERE_DS = os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../../webmeet-dataset')


class RoleHint(nn.Module):
    def __init__(self, d=192, layers=1, heads=4, ff=512, drop=0.1):
        super().__init__()
        layer = nn.TransformerEncoderLayer(d, heads, ff, drop, batch_first=True, norm_first=True, activation='gelu')
        self.enc = nn.TransformerEncoder(layer, layers, enable_nested_tensor=False) if layers else None
        self.norm = nn.LayerNorm(d); self.role = nn.Linear(d, len(ROLE_CLASSES)); self.act = nn.Linear(d, len(ACTS))

    def forward(self, h, mask):
        x = self.enc(h, src_key_padding_mask=~mask) if self.enc is not None else h
        x = self.norm(x)
        return dict(role=self.role(x), act=self.act(x))


def load_head(path, trunk, dev='cpu'):
    hk = torch.load(path, map_location='cpu', weights_only=False)
    assert hk.get('arch') == ARCH, 'not a rolehint checkpoint: ' + path
    if hk['trunk_sha'] != Hm.trunk_sha(trunk): raise ValueError('rolehint head trained on another trunk')
    hm = RoleHint(**hk['cfg']); hm.load_state_dict({k: v.float() for k, v in hk['state'].items()}); return hm.eval().to(dev)


def read(path, split):
    return [r for r in (json.loads(l) for l in open(path) if l.strip()) if r['split'] == split and len(r['words']) <= S.MAXPOS]


def labels(r):
    return dict(role=[x if x >= 0 else -100 for x in r['role']], act=[x if x >= 0 else -100 for x in r['act']])


def batch(H, Y, idx, dev):
    L = max(H[i].shape[0] for i in idx); d = H[idx[0]].shape[1]
    h = torch.zeros(len(idx), L, d); mask = torch.zeros(len(idx), L, dtype=torch.bool)
    ys = {k: torch.full((len(idx), L), -100, dtype=torch.long) for k in ('role', 'act')}
    for b, i in enumerate(idx):
        n = H[i].shape[0]; h[b, :n] = H[i].float(); mask[b, :n] = True
        for k in ys: ys[k][b, :n] = torch.tensor(Y[i][k])
    return h.to(dev), mask.to(dev), {k: v.to(dev) for k, v in ys.items()}


def train(a):
    dev = torch.device(a.device); random.seed(a.seed); torch.manual_seed(a.seed)
    ck = Hm.trunk_ck(a.trunk); m, fz = S.from_ck(ck, dev)
    for p in m.parameters(): p.requires_grad = False
    tr = read(a.data, 'train'); random.shuffle(tr); dv = tr[:1000]; tr = tr[1000:]
    t0 = time.time(); Htr = Hm.encode_all(m, fz, tr, dev); Hdv = Hm.encode_all(m, fz, dv, dev)
    Ytr = [labels(r) for r in tr]; Ydv = [labels(r) for r in dv]
    print(f'train {len(tr)} dev {len(dv)} pieces; encoded in {time.time()-t0:.0f}s', flush=True)
    cfg = dict(d=ck['cfg']['d'], layers=a.layers, heads=4, ff=ck['cfg']['d'] * 8 // 3, drop=0.1)
    hm = RoleHint(**cfg).to(dev)
    wr = Hm.class_weights(Ytr, 'role', len(ROLE_CLASSES), a.balance).to(dev); wa = Hm.class_weights(Ytr, 'act', len(ACTS), a.balance).to(dev)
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
    def ce(o, y, w):
        k = y != -100
        return F.cross_entropy(o[k].float(), y[k], weight=w) if k.any() else o.sum() * 0
    def evaluate():
        hm.eval(); C = {k: [0, 0] for k in ('role', 'act')}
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
            loss = ce(o['role'], ys['role'], wr) + ce(o['act'], ys['act'], wa)
            opt.zero_grad(); loss.backward(); torch.nn.utils.clip_grad_norm_(hm.parameters(), 1.0); opt.step(); sched.step(); tot += loss.item(); c += 1
        print(f'ep {ep+1} loss {tot/max(1,c):.4f} dev {evaluate()} {time.time()-t0:.0f}s', flush=True)
    os.makedirs(a.out, exist_ok=True)
    hk = dict(arch=ARCH, cfg=cfg, roles=ROLE_CLASSES, acts=ACTS, state={k: v.half() for k, v in hm.state_dict().items()}, trunk_sha=Hm.trunk_sha(ck),
              trunk=os.path.abspath(a.trunk), data=os.path.abspath(a.data), train_pieces=len(tr), epochs=a.epochs, lr=a.lr, balance=a.balance, dev=evaluate())
    path = os.path.join(a.out, 'rolehint.pt'); torch.save(hk, path)
    print(f'saved {path}; {os.path.getsize(path)/1e6:.2f} MB; {time.time()-t0:.0f}s', flush=True)


def measure(a):
    """held-out (split eval: 1 in 10 source ids) accuracy per class and per source, against a baseline: the class the word
    has most often in training (else the most frequent class)"""
    dev = torch.device(a.device); ck = Hm.trunk_ck(a.trunk); m, fz = S.from_ck(ck, dev); hm = load_head(a.head, ck, dev)
    tr = read(a.base or a.data, 'train'); ev = read(a.data, 'eval')
    wr, wa, allR, allA = defaultdict(Counter), defaultdict(Counter), Counter(), Counter()
    for r in tr:
        for w, x in zip(r['words'], r['role']):
            if x >= 0: wr[w.lower()][x] += 1; allR[x] += 1
        for w, x in zip(r['words'], r['act']):
            if x >= 0: wa[w.lower()][x] += 1; allA[x] += 1
    topR, topA = (allR.most_common(1) or [(0, 0)])[0][0], (allA.most_common(1) or [(0, 0)])[0][0]
    H = Hm.encode_all(m, fz, ev, dev); Y = [labels(r) for r in ev]
    C = Counter(); per = {'role': defaultdict(lambda: [0, 0, 0]), 'act': defaultdict(lambda: [0, 0, 0])}; bysrc = defaultdict(Counter); conf = Counter()
    sure = Counter()
    with torch.no_grad():
        for s in range(0, len(ev), 128):
            idx = list(range(s, min(len(ev), s + 128))); h, mask, ys = batch(H, Y, idx, dev); o = hm(h, mask)
            pr = torch.softmax(o['role'].float(), -1); pa = torch.softmax(o['act'].float(), -1)
            for b, i in enumerate(idx):
                r = ev[i]
                for j, w in enumerate(r['words']):
                    yr, ya = Y[i]['role'][j], Y[i]['act'][j]
                    if yr != -100:
                        q = int(pr[b, j].argmax()); ok = q == yr; p = float(pr[b, j, q])
                        C['role n'] += 1; C['role ok'] += ok; C['role base ok'] += (wr[w.lower()].most_common(1)[0][0] if wr[w.lower()] else topR) == yr
                        per['role'][ROLE_CLASSES[yr]][0] += 1; per['role'][ROLE_CLASSES[yr]][1] += ok; per['role'][ROLE_CLASSES[q]][2] += 1
                        bysrc[r['src']]['role n'] += 1; bysrc[r['src']]['role ok'] += ok
                        if not ok: conf[f'{ROLE_CLASSES[yr]} -> {ROLE_CLASSES[q]}'] += 1
                        if p >= 0.6: sure['n'] += 1; sure['ok'] += ok
                    if ya != -100:
                        q = int(pa[b, j].argmax()); ok = q == ya
                        C['act n'] += 1; C['act ok'] += ok; C['act base ok'] += (wa[w.lower()].most_common(1)[0][0] if wa[w.lower()] else topA) == ya
                        per['act'][ACTS[ya]][0] += 1; per['act'][ACTS[ya]][1] += ok; per['act'][ACTS[q]][2] += 1
                        bysrc[r['src']]['act n'] += 1; bysrc[r['src']]['act ok'] += ok
    f = lambda k: round(C[k + ' ok'] / max(1, C[k + ' n']), 4)
    res = {'held-out pieces': len(ev), 'role: labelled words': C['role n'], 'role accuracy': f('role'), 'role baseline (the word\'s most frequent class)': f('role base'),
           'role when p >= 0.6: share of words, accuracy': [round(sure['n'] / max(1, C['role n']), 4), round(sure['ok'] / max(1, sure['n']), 4)],
           'role per class [labelled, right, predicted]': dict(sorted(per['role'].items(), key=lambda z: -z[1][0])),
           'top role confusions': [f'{k}: {v}' for k, v in conf.most_common(15)],
           'act: labelled words': C['act n'], 'act accuracy': f('act'), 'act baseline (the word\'s most frequent type)': f('act base'),
           'act per type [labelled, right, predicted]': dict(sorted(per['act'].items(), key=lambda z: -z[1][0])),
           'per source': {s: {k: (round(v[k + ' ok'] / v[k + ' n'], 4), v[k + ' n']) for k in ('role', 'act') if v[k + ' n']} for s, v in sorted(bysrc.items())}}
    print(json.dumps(res, indent=1))
    if a.out: json.dump(res, open(a.out, 'w'), indent=1)


# rolehint.mjs SUPPORT: which head kinds support a candidate role of linking.sop
SUPPORT = {'time': ['time'], 'duration': ['duration'], 'frequency': ['frequency'], 'location': ['location', 'source', 'destination'],
           'destination': ['destination'], 'source': ['source'], 'topic': ['topic', 'theme'], 'theme': ['theme'],
           'beneficiary': ['person'], 'accompanier': ['person'], 'recipient': ['person'], 'agent': ['person'],
           'instrument': ['instrument'], 'cause': ['cause'], 'exception': ['exception']}


def open_rows(path):
    """linking.sop: word -> the `may=` candidates of its rows with no condition (the rules' open decision)"""
    import re
    out = {}
    for l in open(path):
        if not l.startswith('@') or 'when=' in l or 'may=' not in l: continue
        w = re.search(r'word="([^"]+)"', l).group(1)
        out.setdefault(w, []).extend(re.findall(r'may=(\w+)', l))
    return out


def measure_link(a):
    """The decision the head informs: the role of a linking word whose table rows leave several roles open (linking.sop
    may=). Items: a labelled word of a held-out piece whose nearest linking word before it (at most 4 words back, the
    words between it and the word inside the same labelled span or determiners) has open rows, and whose gold class
    supports at least one candidate. Rules: the first candidate (what linkRole takes); head: the candidate with the
    highest support if >= LINK_MIN (0.6), else the first. Right when the gold class supports the chosen candidate."""
    dev = torch.device(a.device); ck = Hm.trunk_ck(a.trunk); m, fz = S.from_ck(ck, dev); hm = load_head(a.head, ck, dev)
    rows = open_rows(a.linking); C = defaultdict(Counter); ex = []
    for path in a.data.split(','):
        ev = read(path, 'eval'); H = Hm.encode_all(m, fz, ev, dev); Y = [labels(r) for r in ev]
        with torch.no_grad():
            for s in range(0, len(ev), 128):
                idx = list(range(s, min(len(ev), s + 128))); h, mask, ys = batch(H, Y, idx, dev)
                pr = torch.softmax(hm(h, mask)['role'].float(), -1).cpu()
                for b, i in enumerate(idx):
                    r = ev[i]; w = [x.lower() for x in r['words']]
                    for j, y in enumerate(r['role']):
                        if y < 0 or (j + 1 < len(w) and r['role'][j + 1] == y): continue   # the last word of a labelled run (its head)
                        k = j - 1
                        while k >= 0 and j - k <= 4 and w[k] not in rows and (r['role'][k] == y or w[k] in ('the', 'a', 'an', 'my', 'your', 'this', 'that', 'his', 'her', 'their', 'our', 'its')): k -= 1
                        if k < 0 or w[k] not in rows: continue
                        cands = list(dict.fromkeys(rows[w[k]])); gold = ROLE_CLASSES[y]
                        ok = lambda c: gold in SUPPORT.get(c, [])
                        if not any(ok(c) for c in cands) or len(cands) < 2: continue
                        sc = [(c, sum(float(pr[b, j, ROLE_CLASSES.index(x)]) for x in SUPPORT.get(c, []))) for c in cands]
                        best = max(sc, key=lambda z: z[1]); pick = best[0] if best[1] >= 0.6 else cands[0]
                        src = r['src'].split('/')[0]
                        for key in (src, 'all', 'word ' + w[k]):
                            C[key]['n'] += 1; C[key]['rules'] += ok(cands[0]); C[key]['head'] += ok(pick)
                        if len(ex) < 40 and ok(pick) != ok(cands[0]): ex.append(f"{r['text'][:90]} | {w[k]} {r['words'][j]}: gold {gold}, rules {cands[0]}, head {pick}")
    res = {k: {'items': v['n'], 'rules right': round(v['rules'] / v['n'], 4), 'head right': round(v['head'] / v['n'], 4)} for k, v in sorted(C.items(), key=lambda z: -z[1]['n'])}
    res['examples where they differ'] = ex
    print(json.dumps(res, indent=1))
    if a.out: json.dump(res, open(a.out, 'w'), indent=1)


def serve(a):
    """for the goal rules (strategies/goal-rules/rolehint.mjs): loaded once, CPU; one JSON line in per piece {id, words, gaps}
    (lib/syntax.mjs readerInput), one line out {id, role: [[p per class] per word], act: [[type, p] per word]}. A piece longer
    than the segmenter's positions gets empty lists."""
    ck = Hm.trunk_ck(a.trunk); m, fz = S.from_ck(ck, 'cpu'); hm = load_head(a.head, ck)
    print(json.dumps({'ready': True, 'head': os.path.abspath(a.head), 'roles': ROLE_CLASSES}), flush=True)
    for l in sys.stdin:
        if not l.strip(): continue
        r = json.loads(l); words = r.get('words') or []; out = {'id': r.get('id'), 'role': [], 'act': []}
        if words and len(words) <= S.MAXPOS:
            with torch.no_grad():
                inp = fz.batch([fz.message(list(words), [(g or '')[:3] for g in r['gaps']])], 'cpu')
                o = hm(m.encode(*inp), inp[-1]); n = len(words)
                pr = torch.softmax(o['role'][0, :n].float(), -1); pa = torch.softmax(o['act'][0, :n].float(), -1)
                out['role'] = [[round(float(x), 3) for x in q] for q in pr]
                out['act'] = [[ACTS[int(q.argmax())], round(float(q.max()), 3)] for q in pa]
        sys.stdout.write(json.dumps(out) + '\n'); sys.stdout.flush()


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('cmd'); ap.add_argument('--trunk', required=True); ap.add_argument('--data'); ap.add_argument('--out'); ap.add_argument('--head')
    ap.add_argument('--epochs', type=int, default=20); ap.add_argument('--lr', type=float, default=1e-3); ap.add_argument('--layers', type=int, default=1)
    ap.add_argument('--tokens', type=int, default=4096); ap.add_argument('--seed', type=int, default=1); ap.add_argument('--balance', type=float, default=0.5)
    ap.add_argument('--threads', type=int, default=4); ap.add_argument('--base'); ap.add_argument('--linking', default=os.path.join(HERE_DS, 'lexicon/en.goal/linking.sop'))
    ap.add_argument('--device', default='cuda' if torch.cuda.is_available() else 'cpu')
    a = ap.parse_args(); torch.set_num_threads(a.threads)
    {'train': train, 'measure': measure, 'measure-link': measure_link, 'serve': serve}[a.cmd](a)


if __name__ == '__main__':
    main()
