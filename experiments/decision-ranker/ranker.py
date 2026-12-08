"""A first pronoun CANDIDATE RANKER at the rules' decision point (offline experiment, 2026-12-08).

Input: extract.mjs output (one line per pronoun decision of the rows-by-asking batches, with the rules' candidates and
their features, every earlier mention before the rules' filters ("wide"), and Qwen's agreed answer, two orders).
Options of a decision: the rules' candidates, optionally the mentions the rules filtered out, and OUT (not in this text,
or no referent). A conditional logit (one linear score per option, softmax over the options of the decision) or a small
MLP scorer; trained with L2 on CPU. Measured by 5-fold cross-validation grouped by text (no text in two folds) and by
training on the earlier batches and testing on the last one, against the rules' own choice on the same decisions.

  python ranker.py --data ref-decisions.jsonl --out res.json [--trunk <brainVSS model dir>]
"""
import argparse, json, os, random, sys
from collections import Counter, defaultdict
import numpy as np
import torch, torch.nn as nn, torch.nn.functional as F

ROLES = ['subject', 'complement', 'relation', 'other', 'attachment']
PCLASS = {'it': 'it', 'its': 'it', 'itself': 'it', 'they': 'they', 'them': 'they', 'their': 'they', 'theirs': 'they', 'themselves': 'they',
          'he': 'he', 'him': 'he', 'his': 'he', 'himself': 'he', 'she': 'she', 'her': 'she', 'hers': 'she', 'herself': 'she',
          'this': 'dem', 'that': 'dem', 'these': 'dem', 'those': 'dem'}
PCL = ['it', 'they', 'he', 'she', 'dem']
PNUM = {'it': 'singular', 'he': 'singular', 'she': 'singular', 'they': 'plural'}
POSSESSIVE = {'its', 'their', 'theirs', 'his', 'her', 'hers'}


def onehot(v, vals): return [float(v == x) for x in vals]


def options(r, wide):
    """the options of a decision: [(feature dict source, is gold)], the last is OUT"""
    opts = []
    for i, c in enumerate(r['cands']): opts.append(dict(c, inRules=1, rulesIndex=i))
    if wide:
        for c in r['wide']:
            if c['rules'] < 0: opts.append(dict(c, inRules=0, rulesIndex=-1, weight=0, chain=0, person=c.get('personLike') or c.get('personHint') or c.get('personEvidence')))
    return opts


def feats(r, opts):
    w = r['word'].lower(); pc = PCLASS.get(w, 'it'); pn = PNUM.get(pc)
    ref_part = max([c['part'] for c in opts if c.get('part') is not None] + [0])
    piece_part = None
    for c in r['cands'] + r['wide']:
        if c.get('piece') == r['piece']: piece_part = c['part']
    weights = sorted([c['weight'] for c in r['cands']], reverse=True)
    rank = {id(c): k for k, c in enumerate(sorted([c for c in opts if c['inRules']], key=lambda c: -c['weight']))}
    recency = {id(c): k for k, c in enumerate(sorted(opts, key=lambda c: (-(c.get('part') or 0), -(c.get('position') or 0))))}
    X = []
    for c in opts:
        dist = (piece_part - c['part']) if piece_part is not None and c.get('part') is not None else 3
        num = c.get('number'); agree = float(pn is not None and num == pn) if not c.get('group') else float(pn == 'plural')
        person = float(bool(c.get('person')))
        base = [1.0, float(c['inRules']), c.get('weight', 0) / 100, float(c['rulesIndex'] == r['chosenIndex'] and c['inRules'] == 1),
                *onehot(min(rank.get(id(c), 5), 5), range(6)), float(c.get('chain', 0) > 0), person,
                *onehot(c.get('role'), ROLES), *onehot(min(max(dist, 0), 3), range(4)), *onehot(min(recency[id(c)], 4), range(5)),
                agree, float(num is None), float(bool(c.get('group'))), float(c.get('kind') == 'ref'), float(c.get('kind') == 'event' or bool(c.get('clause'))),
                float(bool(c.get('name'))), float(bool(c.get('outsideLike'))), float(bool(c.get('sameClause'))), float(bool(c.get('subjectOfOwn')))]
        # the pronoun's class crossed with the main signs
        cross = []
        for k in PCL:
            on = float(pc == k)
            cross += [on * person, on * agree, on * float(bool(c.get('name'))), on * float(c.get('role') == 'subject'), on * float(dist == 0), on * float(c['inRules'])]
        X.append(base + cross + [0.0] * (len(PCL) + 7))
    # OUT
    nr = len(r['cands'])
    out = [0.0] * (len(X[0]) if X else 0)
    tail = onehot(pc, PCL) + [float(r['chosenIndex'] < 0), *onehot(min(nr, 3), range(4)), weights[0] / 100 if weights else 0, float(w in POSSESSIVE)]
    if X:
        out[-len(tail):] = tail
    else:
        out = None
    return X, out, tail


def build(R, wide):
    D = []
    for r in R:
        opts = options(r, wide); X, out, tail = feats(r, opts)
        if out is None:
            dim = None; X = []; out = tail   # fixed later
        gold = [k for k, c in enumerate(opts) if c['gold']]
        if r['goldOut']: gold = [len(opts)] + [k for k, c in enumerate(opts) if c.get('outsideLike')]
        rules_pick = None
        if r['chosenIndex'] >= 0:
            rules_pick = r['chosenIndex'] if not r['cands'][r['chosenIndex']].get('outsideLike') else len(opts)
        else: rules_pick = len(opts)
        D.append(dict(X=X, out=out, gold=gold, rules=rules_pick, r=r, opts=opts))
    dim = max(len(d['X'][0]) for d in D if d['X'])
    ntail = len(D[0]['out']) if not D[0]['X'] else None
    for d in D:
        if not d['X']:
            o = [0.0] * dim; o[-len(d['out']):] = d['out']; d['out'] = o
        d['M'] = torch.tensor(d['X'] + [d['out']], dtype=torch.float)
    return D, dim


class Scorer(nn.Module):
    def __init__(self, dim, hidden=0, emb=0):
        super().__init__()
        self.lin = nn.Linear(dim, 1, bias=False)
        self.mlp = nn.Sequential(nn.Linear(dim, hidden), nn.ReLU(), nn.Linear(hidden, 1)) if hidden else None
        self.emb = nn.Bilinear(emb, emb, 1, bias=False) if emb else None

    def forward(self, M, E=None):
        """M [B, K, dim]; E (pronoun [B, e], options [B, K, e]) -> scores [B, K]"""
        s = self.lin(M).squeeze(-1)
        if self.mlp is not None: s = s + self.mlp(M).squeeze(-1)
        if self.emb is not None and E is not None:
            ep, ec = E; s = s + self.emb(ep[:, None, :].expand(-1, ec.shape[1], -1).contiguous(), ec.contiguous()).squeeze(-1)
        return s


def pack(D, idx, emb):
    """padded tensors of the decisions idx: M [B, K, dim], valid [B, K], gold [B, K], rules pick [B], E"""
    K = max(D[i]['M'].shape[0] for i in idx); dim = D[idx[0]]['M'].shape[1]; B = len(idx)
    M = torch.zeros(B, K, dim); valid = torch.zeros(B, K, dtype=torch.bool); gold = torch.zeros(B, K, dtype=torch.bool); rules = torch.zeros(B, dtype=torch.long)
    E = (torch.zeros(B, emb), torch.zeros(B, K, emb)) if emb else None
    for b, i in enumerate(idx):
        d = D[i]; k = d['M'].shape[0]; M[b, :k] = d['M']; valid[b, :k] = True; rules[b] = d['rules']
        for g in d['gold']: gold[b, g] = True
        if emb: E[0][b] = d['E'][0][0]; E[1][b, :k] = d['E'][1]
    return M, valid, gold, rules, E


def train(D, idx, dim, hidden=0, l2=1e-3, epochs=300, emb=0, seed=1):
    torch.manual_seed(seed)
    m = Scorer(dim, hidden, emb); opt = torch.optim.Adam(m.parameters(), lr=0.03 if not hidden else 0.01)
    idx = [i for i in idx if D[i]['gold']]   # a decision whose answer is no option teaches nothing
    M, valid, gold, _, E = pack(D, idx, emb)
    for ep in range(epochs):
        sc = m(M, E).masked_fill(~valid, -1e4)
        loss = -(torch.logsumexp(sc.masked_fill(~gold, -1e4), 1) - torch.logsumexp(sc, 1)).mean() + l2 * sum((p ** 2).sum() for p in m.parameters())
        opt.zero_grad(); loss.backward(); opt.step()
    return m


def evaluate(D, idx, m, emb=0):
    C = Counter()
    M, valid, gold, rules, E = pack(D, idx, emb)
    with torch.no_grad(): pick = m(M, E).masked_fill(~valid, -1e4).argmax(1)
    for b, i in enumerate(idx):
        d = D[i]; kind = 'out' if d['r']['goldOut'] else ('in rules list' if d['r']['reachable'] else 'filtered out')
        ok = bool(gold[b, pick[b]]); rok = bool(gold[b, rules[b]])
        C['n'] += 1; C['ranker'] += ok; C['rules'] += rok; C[kind + ' n'] += 1; C[kind + ' ranker'] += ok; C[kind + ' rules'] += rok
        C['fixed'] += ok and not rok; C['broken'] += rok and not ok
    return C


def folds(D, k=5, seed=7):
    texts = sorted({d['r']['text'] for d in D}); random.Random(seed).shuffle(texts)
    f = {t: i % k for i, t in enumerate(texts)}
    return [[i for i, d in enumerate(D) if f[d['r']['text']] == j] for j in range(k)]


def summarise(C):
    pct = lambda a, b: round(100 * a / max(1, b), 1)
    out = dict(decisions=C['n'], rules=pct(C['rules'], C['n']), ranker=pct(C['ranker'], C['n']), fixed=C['fixed'], broken=C['broken'])
    for k in ('in rules list', 'filtered out', 'out'):
        out[k] = dict(n=C[k + ' n'], rules=pct(C[k + ' rules'], C[k + ' n']), ranker=pct(C[k + ' ranker'], C[k + ' n']))
    return out


def add_embeddings(D, trunk, pcs=16):
    """the segmenter trunk's state at the pronoun and at each option's head word, reduced to `pcs` dimensions (PCA)"""
    sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'strategies', 'syntactic-segmenter'))
    import hints as Hm, segmenter as S
    ck = Hm.trunk_ck(trunk); m, fz = S.from_ck(ck, 'cpu'); cache = {}
    def states(words, gaps):
        key = (tuple(words), tuple(gaps))
        if key not in cache:
            if not words or len(words) > S.MAXPOS: cache[key] = None
            else:
                with torch.no_grad():
                    inp = fz.batch([fz.message(list(words), [(g or '')[:3] for g in gaps])], 'cpu'); cache[key] = m.encode(*inp)[0, :len(words)].clone()
        return cache[key]
    def at(words, gaps, index, label=None):
        h = states(words, gaps)
        if h is None: return None
        if index < 0 and label:
            head = str(label).split()[-1].lower(); stem = head[:max(3, len(head) - 2)]
            hits = [i for i, w in enumerate(words) if w.lower().startswith(stem)]
            index = hits[-1] if hits else -1
        return h[index] if 0 <= index < h.shape[0] else None
    raw = []
    for d in D:
        p = d['r']['pronoun']; hp = at(p['words'], p['gaps'], p['index'])
        hc = [at(c.get('words', []), c.get('gaps', []), c.get('index', -1), c.get('label')) for c in d['opts']]
        d['_e'] = (hp, hc); raw += [x for x in [hp] + hc if x is not None]
    A = torch.stack(raw); mu = A.mean(0); U, Sv, V = torch.pca_lowrank(A - mu, q=pcs, center=False)
    P = V[:, :pcs]
    for d in D:
        hp, hc = d['_e']; z = torch.zeros(pcs)
        ep = ((hp - mu) @ P) / Sv[:pcs].clamp(min=1e-3) * len(raw) ** 0.5 if hp is not None else z
        ec = [((h - mu) @ P) / Sv[:pcs].clamp(min=1e-3) * len(raw) ** 0.5 if h is not None else z for h in hc] + [z]   # OUT: zero
        d['E'] = (ep[None], torch.stack(ec)); del d['_e']
    print(f'embeddings: {len(cache)} pieces encoded', flush=True)


def main():
    ap = argparse.ArgumentParser(); ap.add_argument('--data', required=True); ap.add_argument('--out', required=True); ap.add_argument('--trunk')
    a = ap.parse_args(); torch.set_num_threads(4)
    R = [json.loads(l) for l in open(a.data) if l.strip()]
    res = dict(decisions=len(R), by_batch=Counter(r['batch'] for r in R), variants={})
    for wide in (False, True):
        D, dim = build(R, wide)
        if a.trunk and wide: add_embeddings(D, a.trunk)
        F5 = folds(D)
        variants = [('linear', dict(hidden=0)), ('mlp32', dict(hidden=32, l2=3e-4))]
        if a.trunk and wide: variants.append(('linear+trunk', dict(hidden=0, emb=16)))
        for name, kw in variants:
            C = Counter(); per_fold = []
            for j in range(5):
                tr = [i for k, f in enumerate(F5) if k != j for i in f]; m = train(D, tr, dim, **kw); c = evaluate(D, F5[j], m, kw.get('emb', 0)); C += c
                per_fold.append(round(100 * (c['ranker'] - c['rules']) / max(1, c['n']), 1))
            key = ('wide ' if wide else 'rules list ') + name
            res['variants'][key] = dict(cv=summarise(C), gain_per_fold=per_fold)
            # train on the earlier batches, test on the last
            last = max(r['batch'] for r in R)
            tr = [i for i, d in enumerate(D) if d['r']['batch'] != last]; te = [i for i, d in enumerate(D) if d['r']['batch'] == last]
            m = train(D, tr, dim, **kw); res['variants'][key]['last batch'] = summarise(evaluate(D, te, m, kw.get('emb', 0)))
            # how the gain grows with labels (cross-validated, training folds subsampled by text)
            lc = {}
            for frac in (0.25, 0.5, 1.0):
                C2 = Counter()
                for j in range(5):
                    tr = [i for k, f in enumerate(F5) if k != j for i in f]
                    texts = sorted({D[i]['r']['text'] for i in tr}); random.Random(j).shuffle(texts); keep = set(texts[:int(len(texts) * frac)])
                    m = train(D, [i for i in tr if D[i]['r']['text'] in keep], dim, **kw); C2 += evaluate(D, F5[j], m, kw.get('emb', 0))
                lc[frac] = dict(train_decisions=int(round(frac * len(D) * 0.8)), rules=round(100 * C2['rules'] / C2['n'], 1), ranker=round(100 * C2['ranker'] / C2['n'], 1))
            res['variants'][key]['labels curve'] = lc
            print(key, json.dumps(res['variants'][key]['cv']), 'last batch', json.dumps(res['variants'][key]['last batch']), json.dumps(lc), flush=True)
    json.dump(res, open(a.out, 'w'), indent=1)


if __name__ == '__main__':
    main()
