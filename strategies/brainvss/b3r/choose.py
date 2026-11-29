"""brainVSS B3r steps 2-3: oracle@k, and the choice among the candidates by the verifiers and by a reranker.

Data (all under .local-data/brainvss/b3r/, see README):
  pool-<set>.jsonl           candidates per message (candidates.mjs, regpool.mjs)
  feat/<set>.jsonl           B2's twelve guided-score features per candidate (strategies/brainvss/b2/features.py, rb-noA)
  mb-e5-<set>.jsonl          ModernBERT holdout-e5 (score.py)
  mb-noA/scores-<set>.jsonl  ModernBERT trained on set B only (mb-noA), or mb-noA-<set>.jsonl from score.py
Sets: fresh-f (test), fresh-e (dev split for the operating points: spaCy back-off margin, selective rule), regA
(registry set A and A-dev: the reranker's training groups and the dev split of its own choices).

Candidate lists of a message (order = the reader's order; ties in a choice go to the earlier candidate):
  S    spaCy, a19b (beam 4), then a19b's beam-10 n-best in rank order, deduplicated, at most 10
  SV   the first 8 of S, then up to 2 one-edit variants of spaCy's or a19b's circuit, those B2 scores highest
  pool every candidate (S plus every variant)

Choosers: spaCy alone; a19b alone; ModernBERT holdout-e5; B2 (calibrated guided score); the mean of the two
probabilities; the reranker (listwise logistic over the verifiers' features, trained on regA set A, l2 and feature
set chosen on A-dev); spaCy back-off (spaCy unless the chooser's best beats spaCy's score by a margin chosen on fresh e).
  python choose.py [--out strategies/brainvss/b3r/results/b3r.json]
"""
import argparse, json, math, os, sys
import numpy as np, torch
ROOT = '/home/salboaie/work/sopworlds/soplang-nlu'
O = ROOT + '/.local-data/brainvss/b3r'
sys.path.insert(0, ROOT + '/strategies/brainvss/b2')
import calibrate as CAL

FEATS = ['derivable', 'cos_min', 'cos_mean', 'lp_min', 'lp_mean', 'n_diff', 'sh_diff', 'gap_max', 'agree_min', 'resid_max', 'n_wires', 'log_words']
EPS = 1e-4


def jl(path):
    with open(path) as f:
        return [json.loads(l) for l in f if l.strip()]


def logit(p):
    p = np.clip(np.asarray(p, float), EPS, 1 - EPS)
    return np.log(p / (1 - p))


def b2_model():
    """B2's calibration exactly as b2/calibrate.py fits it (set A of B2's registry features, rb-noA)"""
    R = jl(ROOT + '/.local-data/brainvss/b2/feat/registry.jsonl')
    X = np.array([o['features'] for o in R], float); y = np.array([o['label'] for o in R], float)
    tr = np.array([o['set'] == 'A' for o in R])
    model, _ = CAL.fit(X[tr], y[tr])
    return model


def scores_by_cid(path, key='cid'):
    out = {}
    for o in jl(path):
        out[o.get(key) or o.get('id')] = float(o['score'])
    return out


def load(name, b2, mb_files):
    """messages with their candidates; every candidate gets 'f' (B2 features), 'b2', and one entry per ModernBERT"""
    pool = jl(f'{O}/pool-{name}.jsonl')
    feat = {o['cid']: o['features'] for o in jl(f'{O}/feat/{name}.jsonl')}
    mbs = {k: scores_by_cid(p) for k, p in mb_files.items() if p and os.path.exists(p)}
    for m in pool:
        for c in m['cands']:
            cid = f"{m['n']}:{c['c']}"
            c['f'] = np.array(feat[cid], float)
            for k, s in mbs.items(): c[k] = s.get(cid, 0.0)
        F = np.array([c['f'] for c in m['cands']])
        for c, p in zip(m['cands'], b2(F)): c['b2'] = float(p)
    return pool


# ---- candidate lists
def is_src(c):
    return any(s in ('spacy', 'a19b') or s.startswith('nb') for s in c['src'])


def src_rank(c):
    r = []
    for s in c['src']:
        if s == 'spacy': r.append(0)
        elif s == 'a19b': r.append(1)
        elif s.startswith('nb'): r.append(1 + int(s[2:]))
    return min(r) if r else 99


def lists_of(m):
    srcs = sorted([c for c in m['cands'] if is_src(c)], key=src_rank)
    var = sorted([c for c in m['cands'] if not is_src(c)], key=lambda c: -c['b2'])
    return {'S': srcs[:10], 'SV': srcs[:8] + var[:2], 'pool': srcs + var}


# ---- the reranker: listwise logistic (softmax over a message's candidates; positives share the probability)
def phi(c, mb, kind):
    base = [logit(c[mb]), logit(c['b2'])]
    if kind == 'scores': return base
    if kind == 'scores+inter': return base + [logit(c[mb]) * logit(c['b2'])]
    f = c['f']
    raw = [f[0], f[1], f[2], max(f[3], -30), max(f[4], -30), math.log1p(f[5]), f[6], min(f[7], 30), max(f[8], -30), f[9]]
    return base + raw


class Reranker:
    def __init__(self, kind, l2, mb='mb_noA'):
        self.kind, self.l2, self.mb = kind, l2, mb

    def fit(self, groups):
        X = [np.array([phi(c, self.mb, self.kind) for c in g['cands']], float) for g in groups]
        allX = np.concatenate(X); self.mu, self.sd = allX.mean(0), allX.std(0) + 1e-6
        Xt = torch.tensor((allX - self.mu) / self.sd, dtype=torch.float64)
        y = torch.tensor(np.concatenate([[c['label'] for c in g['cands']] for g in groups]), dtype=torch.float64)
        gid = torch.tensor(np.concatenate([[i] * len(x) for i, x in enumerate(X)]), dtype=torch.long)
        G = len(X)
        w = torch.zeros(Xt.shape[1], dtype=torch.float64, requires_grad=True)
        opt = torch.optim.LBFGS([w], max_iter=300, line_search_fn='strong_wolfe')

        def seg_lse(z):
            mx = torch.zeros(G, dtype=torch.float64).scatter_reduce(0, gid, z, 'amax', include_self=False)
            return mx + torch.log(torch.zeros(G, dtype=torch.float64).index_add(0, gid, torch.exp(z - mx[gid])))

        def closure():
            opt.zero_grad(); z = Xt @ w
            pos = torch.where(y > 0, z, torch.full_like(z, -1e9))
            loss = (seg_lse(z) - seg_lse(pos)).mean() + self.l2 * (w * w).sum(); loss.backward(); return loss
        opt.step(closure)
        self.w = w.detach().numpy()
        return self

    def score(self, cands, mb=None):
        mb = mb or self.mb
        X = np.array([phi(c, mb, self.kind) for c in cands], float)
        return ((X - self.mu) / self.sd) @ self.w


# ---- measures
def pick(scores):
    """index of the best score, the earliest on ties"""
    s = np.asarray(scores, float); return int(np.flatnonzero(s == s.max())[0])


def ranking(scores):
    return list(np.argsort(-np.asarray(scores, float), kind='mergesort'))


def pct(a, b):
    return round(100 * a / b, 2) if b else None


def choosers(rr, margins=None):
    """name -> function(list of candidates) -> scores (higher = chosen); spaCy and a19b give 1 to their circuit"""
    out = {
        'spaCy alone': lambda L: [1.0 if 'spacy' in c['src'] else 0.0 for c in L],
        'a19b alone': lambda L: [1.0 if 'a19b' in c['src'] else 0.0 for c in L],
        'ModernBERT holdout-e5': lambda L: [c['mb_e5'] for c in L],
        'brainVSS B2': lambda L: [c['b2'] for c in L],
        'mean of ModernBERT and B2': lambda L: [(c['mb_e5'] + c['b2']) / 2 for c in L],
    }
    if rr is not None:
        out['reranker (mb-noA features)'] = lambda L: list(rr.score(L))
        out['reranker (holdout-e5 in place of mb-noA)'] = lambda L: list(rr.score(L, 'mb_e5'))
    if margins:
        for base, m in margins.items():
            f = out[base]
            out[f'spaCy back-off: {base} (margin {m:.3f})'] = (lambda f, m: lambda L: backoff(L, f(L), m))(f, m)
    return out


def backoff(L, s, m):
    """spaCy's circuit unless the best other candidate scores more than m above it"""
    s = np.asarray(s, float); sp = [i for i, c in enumerate(L) if 'spacy' in c['src']]
    if not sp: return s
    i = sp[0]; j = pick(s)
    out = np.zeros(len(L)); out[j if (j != i and s[j] - s[i] > m) else i] = 1.0
    return out


def evaluate(pool, lists, fns, areas=('all', 'webmeet', 'general')):
    res = {}
    for lname in lists:
        res[lname] = {}
        for name, fn in fns.items():
            e = {}
            for area in areas:
                M = [m for m in pool if m['label'] and (area == 'all' or m['area'] == area)]
                n = len(M); right = top2 = top3 = acc_other = in_list = 0
                for m in M:
                    L = lists_of(m)[lname]
                    if not L: continue
                    s = fn(L); r = ranking(s); j = pick(s)
                    ok = [c['core'] == m['label'] for c in L]
                    in_list += any(ok)
                    right += ok[j]; top2 += any(ok[i] for i in r[:2]); top3 += any(ok[i] for i in r[:3])
                    if not ok[j] and L[j].get('inRegistry') == 'accepted': acc_other += 1
                e[area] = {'messages': n, 'exact %': pct(right, n), 'top-2 %': pct(top2, n), 'top-3 %': pct(top3, n),
                           'wrong but accepted in registry': acc_other, 'label in list %': pct(in_list, n)}
            res[lname][name] = e
    return res


def oracle_at_k(pool, lname, areas=('all', 'webmeet', 'general'), order=None):
    out = {}
    for area in areas:
        M = [m for m in pool if m['label'] and (area == 'all' or m['area'] == area)]
        row = {}
        for k in range(1, 11):
            hit = 0
            for m in M:
                L = lists_of(m)[lname]
                if order: L = [L[i] for i in ranking(order(L))]
                hit += any(c['core'] == m['label'] for c in L[:k])
            row[k] = pct(hit, len(M))
        out[area] = {'messages': len(M), **row}
    return out


# ---- the selective rule: 1 reading when confident, 2-3 when close, ask when none is confident
def readings(L, s, conf, t_ask, t_one, t_set):
    """s: chooser scores (logits), conf: absolute confidence of each candidate (probability). Returns indices or []"""
    r = ranking(s); p = np.exp(np.asarray(s, float) - max(s)); p = p / p.sum()
    if conf[r[0]] < t_ask: return []
    if p[r[0]] >= t_one: return r[:1]
    cum = 0.0
    for k in range(min(3, len(r))):
        cum += p[r[k]]
        if cum >= t_set: return r[:k + 1]
    return []


def selective_stats(pool, lname, fn, confn, th, area='all'):
    M = [m for m in pool if m['label'] and (area == 'all' or m['area'] == area)]
    n = len(M); ans = one = one_wrong = multi = multi_wrong = right = nread = 0
    for m in M:
        L = lists_of(m)[lname]
        if not L: continue
        s = fn(L); idx = readings(L, s, confn(L), *th)
        if not idx: continue
        ans += 1; nread += len(idx)
        hit = any(L[i]['core'] == m['label'] for i in idx); right += hit
        if len(idx) == 1: one += 1; one_wrong += not hit
        else: multi += 1; multi_wrong += not hit
    return {'messages': n, 'coverage %': pct(ans, n), 'ask %': pct(n - ans, n), 'accuracy of answered %': pct(right, ans),
            'read (label among the readings) % of all': pct(right, n), 'mean readings when answered': round(nread / ans, 3) if ans else None,
            'single-reading answers': one, 'single-reading wrong %': pct(one_wrong, one), 'multi-reading answers': multi,
            'multi-reading wrong %': pct(multi_wrong, multi)}


def choose_selective(dev, lname, fn, confn, max_one_wrong=2.0, max_multi_wrong=5.0):
    """thresholds on the dev split: single-reading answers wrong <= 2%, 2-3 readings miss <= 5%; most coverage, then
    fewest readings"""
    best = None
    for t_ask in (0.0, 0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9):
        for t_one in (0.5, 0.6, 0.7, 0.8, 0.85, 0.9, 0.95, 0.97, 0.99):
            for t_set in (0.5, 0.6, 0.7, 0.8, 0.9, 0.95, 0.99):
                st = selective_stats(dev, lname, fn, confn, (t_ask, t_one, t_set))
                if st['coverage %'] is None or st['coverage %'] == 0: continue
                if (st['single-reading wrong %'] or 0) > max_one_wrong or (st['multi-reading wrong %'] or 0) > max_multi_wrong: continue
                key = (st['coverage %'], -(st['mean readings when answered'] or 9))
                if best is None or key > best[0]: best = (key, (t_ask, t_one, t_set), st)
    return best


def main():
    ap = argparse.ArgumentParser(); ap.add_argument('--out', default=ROOT + '/strategies/brainvss/b3r/results/b3r.json')
    a = ap.parse_args()
    b2 = b2_model()
    mbf = lambda s: {'mb_e5': f'{O}/mb-e5-{s}.jsonl', 'mb_noA': f'{O}/mb-noA/scores-{s}.jsonl' if os.path.exists(f'{O}/mb-noA/scores-{s}.jsonl') else f'{O}/mb-noA-{s}.jsonl'}
    test = load('fresh-f', b2, mbf('fresh'))
    dev = load('fresh-e', b2, mbf('fresh-e')) if os.path.exists(f'{O}/pool-fresh-e.jsonl') else None
    res = {'note': 'fresh f: every text was in rVSS a19b\'s training set (and a19b\'s n-best is read on seen texts); '
                   'B2 (rb-noA) and mb-noA never saw them; ModernBERT holdout-e5 saw older judgements of 60 of them'}
    res['oracle@k (reader order)'] = {l: oracle_at_k(test, l) for l in ('S', 'SV', 'pool')}
    res['pool size'] = {'mean candidates': round(float(np.mean([len(m['cands']) for m in test])), 2),
                        'mean S': round(float(np.mean([len(lists_of(m)['S']) for m in test])), 2)}
    # the reranker: trained on regA set A (fresh-e texts left out: fresh e is the dev split of the operating points)
    reg = load('regA', b2, {'mb_e5': f'{O}/mb-e5-regA.jsonl', 'mb_noA': f'{O}/mb-noA/scores-regA.jsonl'})
    fe_texts = {json.loads(l)['text'] for l in open(f'{O}/fresh-e-texts.jsonl')} if os.path.exists(f'{O}/fresh-e-texts.jsonl') else set()
    for g in reg:
        for c in g['cands']: c['label'] = 1 if c['kind'] == 'accepted' else 0
    trn = [g for g in reg if g['set'] == 'A' and g['text'] not in fe_texts]
    dv = [g for g in reg if g['set'] == 'A-dev' and g['text'] not in fe_texts]
    sel = {}
    for kind in ('scores', 'scores+inter', 'scores+features'):
        for l2 in (1e-4, 1e-3, 1e-2):
            rr = Reranker(kind, l2).fit(trn)
            acc = np.mean([g['cands'][pick(rr.score(g['cands']))]['label'] for g in dv])
            sel[f'{kind}, l2={l2}'] = (round(100 * float(acc), 2), rr)
    best = max(sel, key=lambda k: sel[k][0]); rr = sel[best][1]
    res['reranker'] = {'training groups (set A)': len(trn), 'A-dev groups': len(dv), 'fresh-e texts left out': len(fe_texts),
                       'A-dev top-1 (an accepted circuit chosen) %': {k: v[0] for k, v in sel.items()}, 'chosen': best,
                       'weights (standardised)': [round(float(x), 3) for x in rr.w]}
    ref = {name: round(100 * float(np.mean([g['cands'][pick(fn(g['cands']))]['label'] for g in dv])), 2)
           for name, fn in choosers(None).items() if 'alone' not in name}
    res['reranker']['A-dev top-1 of the plain verifiers %'] = ref
    fns = choosers(rr)
    # spaCy back-off margins chosen on fresh e (exact against its labels), never on fresh f
    margins = {}
    if dev:
        for base in ('ModernBERT holdout-e5', 'mean of ModernBERT and B2', 'reranker (mb-noA features)'):
            f = fns[base]; grid = np.linspace(0, 0.9, 19) if 'reranker' not in base else np.linspace(0, 6, 25)
            accs = [(np.mean([lists_of(m)['S'][pick(backoff(lists_of(m)['S'], f(lists_of(m)['S']), mg))]['core'] == m['label']
                              for m in dev if m['label'] and lists_of(m)['S']]), mg) for mg in grid]
            margins[base] = max(accs)[1]
        res['spaCy back-off margins (chosen on fresh e)'] = {k: round(float(v), 3) for k, v in margins.items()}
        fns = choosers(rr, margins)
        res['fresh e (dev split): choice'] = evaluate(dev, ('S',), fns)
    res['fresh f: choice'] = evaluate(test, ('S', 'SV', 'pool'), fns)
    res['oracle@k (order of the chooser)'] = {name: oracle_at_k(test, 'S', order=fns[name]) for name in
                                              ('mean of ModernBERT and B2', 'reranker (mb-noA features)')}
    # the selective rule (owner, 2026-11-29): thresholds on fresh e, measured on fresh f
    if dev:
        sres = {}
        conf_mean = lambda L: [(c['mb_e5'] + c['b2']) / 2 for c in L]
        for name, fn in (('reranker (mb-noA features)', fns['reranker (mb-noA features)']),
                         ('mean of ModernBERT and B2', lambda L: list(logit(conf_mean(L))))):
            for lname in ('S',):
                b = choose_selective(dev, lname, fn, conf_mean)
                if not b: sres[name] = 'no thresholds meet the constraints on fresh e'; continue
                th = b[1]
                sres[name] = {'thresholds (ask below confidence, one reading at softmax >=, smallest set of 2-3 reaching)': th,
                              'fresh e (dev)': b[2], 'fresh f': {ar: selective_stats(test, lname, fn, conf_mean, th, ar) for ar in ('all', 'webmeet', 'general')}}
        res['selective rule'] = sres
    os.makedirs(os.path.dirname(a.out), exist_ok=True)
    json.dump(res, open(a.out, 'w'), indent=1, default=lambda x: x.tolist() if hasattr(x, 'tolist') else str(x))
    print(json.dumps(res, indent=1, default=str)[:20000])


if __name__ == '__main__':
    main()
