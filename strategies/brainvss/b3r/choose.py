"""brainVSS B3r steps 2-3: oracle@k, and the choice among the candidates by the verifiers and by a reranker.

Data (all under $SOP_NLU_LOCAL_DATA/brainvss/b3r/, see README):
  pool-<set>.jsonl           candidates per message (candidates.mjs, regpool.mjs)
  feat/<set>.jsonl           B2's twelve guided-score features per candidate (strategies/brainvss/b2/features.py, rb-noA)
  mb-e5-<set>.jsonl          ModernBERT holdout-e5 (score.py)
  mb-noA/scores-<set>.jsonl  ModernBERT trained on set B only (mb-noA), or mb-noA-<set>.jsonl from score.py
Sets: fresh-f (test), fresh-e (dev split for the operating points: spaCy back-off margin, selective rule), regA
(registry set A and A-dev: the reranker's training groups and the dev split of its own choices).

Candidate lists of a message (order = the reader's order; ties in a choice go to the earlier candidate):
  S2   spaCy's and a19b's circuits only (one when they agree)
  S    spaCy, a19b (beam 4), then a19b's beam-10 n-best in rank order, deduplicated, at most 10
  SV   the first 8 of S, then up to 2 one-edit variants of spaCy's or a19b's circuit, those B2 scores highest
  pool every candidate (S plus every variant)

Choosers: spaCy alone; a19b alone; ModernBERT holdout-e5; B2 (calibrated guided score); the mean of the two
probabilities; the reranker (listwise logistic over the verifiers' features, trained on regA set A, l2 and feature
set chosen on A-dev); spaCy back-off (spaCy unless the chooser's best beats spaCy's score by a margin chosen on fresh e).
  python choose.py [--out strategies/brainvss/b3r/results/b3r.json]
"""
import os as _os, sys as _sys
_sys.path.insert(0, _os.path.join(_os.path.dirname(_os.path.abspath(__file__)), '../../../lib'))
from local_paths import LOCAL_DATA  # noqa: E402  (lib/local_paths.py: the local data and runs folders)
import argparse, json, math, os, sys
import numpy as np, torch
ROOT = '/home/salboaie/work/sopworlds/soplang-nlu'
O = LOCAL_DATA + '/brainvss/b3r'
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
    R = jl(LOCAL_DATA + '/brainvss/b2/feat/registry.jsonl')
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
    if 'mb_e5' in mb_files and 'mb_e5' not in mbs and name in ('fresh-f', 'fresh-e'):
        # fallback: holdout-e5 scored on the CPU for the candidates of lists S and SV only (cpu-e5-out*.jsonl)
        mbs['mb_e5'] = {o['cid']: float(o['score']) for i in range(3) if os.path.exists(f'{O}/cpu-e5-out{i}.jsonl')
                        for o in jl(f'{O}/cpu-e5-out{i}.jsonl') if o.get('set') == name}
    for m in pool:
        for c in m['cands']:
            cid = f"{m['n']}:{c['c']}"
            c['f'] = np.array(feat[cid], float)
            for k, s in mbs.items(): c[k] = s.get(cid, 0.0)
        F = np.array([c['f'] for c in m['cands']])
        for c, p in zip(m['cands'], b2(F)): c['b2'] = float(p)
        if 'src' in m['cands'][0]:
            top = max([c['lp'] for c in m['cands'] if c.get('lp') is not None], default=0.0)
            for c in m['cands']:
                nbr = min([int(x[2:]) for x in c['src'] if x.startswith('nb')], default=0)
                c['srcf'] = [float('spacy' in c['src']), float('a19b' in c['src']), float(nbr == 1), float(nbr == 2), float(3 <= nbr <= 4),
                             float(nbr >= 5), float(len([x for x in c['src'] if not x.startswith('var')])),
                             max(c['lp'] - top, -30.0) if c.get('lp') is not None else -30.0, float(not is_src(c))]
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
    two = [c for c in srcs if 'spacy' in c['src'] or 'a19b' in c['src']]
    return {'S2': two, 'S': srcs[:10], 'SV': srcs[:8] + var[:2], 'pool': srcs + var}


# ---- the reranker: listwise logistic (softmax over a message's candidates; positives share the probability)
def phi(c, mb, kind):
    base = [logit(c[mb]), logit(c['b2'])]
    if kind == 'scores': return base
    if kind == 'scores+inter': return base + [logit(c[mb]) * logit(c['b2'])]
    if kind.endswith('+sources'):
        inner = kind[:-len('+sources')]
        return phi(c, mb, inner) + list(c['srcf'])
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


_CACHE = {}


def selective_stats(pool, lname, fn, confn, th, area='all'):
    M = [m for m in pool if m['label'] and (area == 'all' or m['area'] == area)]
    n = len(M); ans = one = one_wrong = multi = multi_wrong = right = nread = 0
    for m in M:
        key = (id(fn), id(m), lname)
        if key not in _CACHE:
            L = lists_of(m)[lname]; _CACHE[key] = (L, fn(L) if L else None, confn(L) if L else None)
        L, s, cf = _CACHE[key]
        if not L: continue
        idx = readings(L, s, cf, *th)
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


def half_of(text):
    import hashlib
    return 'train' if hashlib.sha1(text.encode()).digest()[0] % 2 == 0 else 'dev'


def main():
    ap = argparse.ArgumentParser(); ap.add_argument('--out', default=ROOT + '/strategies/brainvss/b3r/results/b3r.json')
    a = ap.parse_args()
    b2 = b2_model()
    mbf = lambda s: {'mb_e5': f'{O}/mb-e5-{s}.jsonl', 'mb_noA': f'{O}/mb-noA/scores-{s}.jsonl' if os.path.exists(f'{O}/mb-noA/scores-{s}.jsonl') else f'{O}/mb-noA-{s}.jsonl'}
    test = load('fresh-f', b2, mbf('fresh'))
    fe = load('fresh-e', b2, mbf('fresh-e'))
    fe_train = [m for m in fe if half_of(m['text']) == 'train']
    dev = [m for m in fe if half_of(m['text']) == 'dev']
    res = {'note': "fresh f: every text was in rVSS a19b's training set (its n-best is read on seen texts); B2 (rb-noA) and "
                   "mb-noA never saw them; ModernBERT holdout-e5 saw older judgements of 60 of them. Fresh e (dev): a19b saw "
                   "its texts too; holdout-e5 never did; rb-noA and mb-noA saw the half of them in set B"}
    res['oracle@k (reader order)'] = {l: oracle_at_k(test, l) for l in ('S', 'SV', 'pool')}
    res['oracle@k on fresh e (reader order)'] = {'S': oracle_at_k(fe, 'S')}
    res['pool size'] = {'mean candidates': round(float(np.mean([len(m['cands']) for m in test])), 2),
                        'mean S': round(float(np.mean([len(lists_of(m)['S']) for m in test])), 2),
                        'mean SV': round(float(np.mean([len(lists_of(m)['SV']) for m in test])), 2)}
    # 1. the reranker over the verifiers' features: registry set A (fresh-e texts left out), choices on A-dev
    have_reg = os.path.exists(f'{O}/mb-noA/scores-regA.jsonl')
    full = os.path.exists(f'{O}/mb-e5-fresh.jsonl')          # holdout-e5 on every candidate (GPU); else lists S, SV only
    LISTS = ('S2', 'S', 'SV', 'pool') if full else ('S2', 'S', 'SV')
    res['ModernBERT scores'] = 'every candidate (GPU)' if full else 'lists S and SV only (holdout-e5 on the CPU); the pool waits for the GPU'
    rr = None
    if not have_reg: res['reranker (registry)'] = 'waiting for mb-noA (GPU queue)'
    reg = load('regA', b2, {'mb_e5': f'{O}/mb-e5-regA.jsonl', 'mb_noA': f'{O}/mb-noA/scores-regA.jsonl'}) if have_reg else []
    fe_texts = {m['text'] for m in fe}
    trn = [g for g in reg if g['set'] == 'A' and g['text'] not in fe_texts]
    dv = [g for g in reg if g['set'] == 'A-dev' and g['text'] not in fe_texts]
    sel = {}
    for kind in (('scores', 'scores+inter', 'scores+features') if have_reg else ()):
        for l2 in (1e-4, 1e-3, 1e-2):
            rr = Reranker(kind, l2).fit(trn)
            sel[f'{kind}, l2={l2}'] = (round(100 * float(np.mean([g['cands'][pick(rr.score(g['cands']))]['label'] for g in dv])), 2), rr)
    if have_reg:
        best = max(sel, key=lambda k: sel[k][0]); rr = sel[best][1]
        ref = {name: round(100 * float(np.mean([g['cands'][pick(fn(g['cands']))]['label'] for g in dv])), 2)
               for name, fn in choosers(None).items() if 'alone' not in name}
        res['reranker (registry)'] = {'training groups (set A)': len(trn), 'A-dev groups': len(dv), 'fresh-e texts left out': len(fe_texts),
                                      'A-dev top-1 (an accepted circuit chosen) %': {k: v[0] for k, v in sel.items()}, 'chosen': best,
                                      'weights (standardised)': [round(float(x), 3) for x in rr.w], 'A-dev top-1 of the plain verifiers %': ref}
    # 2. the reranker with the reader's own evidence (source, n-best rank, beam score): trained on the training half
    #    of fresh e's candidate lists S (registry messages; label = the current label), l2 and features on the dev half
    groups = lambda M: [{'cands': [dict(c, label=int(c['core'] == m['label'])) for c in lists_of(m)['S']]} for m in M
                        if m['label'] and any(c['core'] == m['label'] for c in lists_of(m)['S'])]
    gtr, gdv = groups(fe_train), groups(dev)
    sel2 = {}
    for kind in ('scores+sources', 'scores+features+sources'):
        for l2 in (1e-3, 1e-2, 1e-1):
            r2 = Reranker(kind, l2, mb='mb_e5').fit(gtr)
            sel2[f'{kind}, l2={l2}'] = (round(100 * float(np.mean([g['cands'][pick(r2.score(g['cands']))]['label'] for g in gdv])), 2), r2)
    best2 = max(sel2, key=lambda k: sel2[k][0]); r2 = sel2[best2][1]
    res['reranker with the reader\'s evidence (fresh e)'] = {'training lists': len(gtr), 'dev lists': len(gdv),
        'dev top-1 %': {k: v[0] for k, v in sel2.items()}, 'chosen': best2, 'weights (standardised)': [round(float(x), 3) for x in r2.w]}
    fns = choosers(rr)
    fns['reranker with the reader\'s evidence'] = lambda L: list(r2.score(L))
    # 3. spaCy back-off margins, chosen on the dev half of fresh e (exact against its labels), never on fresh f
    margins = {}
    for base in ('ModernBERT holdout-e5', 'mean of ModernBERT and B2') + (('reranker (mb-noA features)',) if rr else ()):
        f = fns[base]; grid = np.linspace(0, 0.9, 19) if 'reranker' not in base else np.linspace(0, 6, 25)
        accs = [(np.mean([lists_of(m)['S'][pick(backoff(lists_of(m)['S'], f(lists_of(m)['S']), mg))]['core'] == m['label']
                          for m in dev if m['label'] and lists_of(m)['S']]), mg) for mg in grid]
        margins[base] = max(accs)[1]
    res['spaCy back-off margins (chosen on the dev half of fresh e)'] = {k: round(float(v), 3) for k, v in margins.items()}
    extra = fns['reranker with the reader\'s evidence']
    fns = choosers(rr, margins); fns['reranker with the reader\'s evidence'] = extra
    res['fresh e dev half: choice'] = evaluate(dev, ('S2', 'S'), fns)
    res['fresh f: choice'] = evaluate(test, LISTS, fns)
    res['oracle@k (order of the chooser)'] = {name: oracle_at_k(test, 'S', order=fns[name]) for name in
                                              ('ModernBERT holdout-e5', 'mean of ModernBERT and B2', 'reranker (mb-noA features)', 'reranker with the reader\'s evidence') if name in fns}
    # 4. the selective rule (owner, 2026-11-29): thresholds on the dev half of fresh e, measured on fresh f
    sres = {}
    conf_mean = lambda L: [(c['mb_e5'] + c['b2']) / 2 for c in L]
    cands_sel = [('reranker with the reader\'s evidence', fns['reranker with the reader\'s evidence'])]
    if rr: cands_sel.append(('reranker (mb-noA features)', fns['reranker (mb-noA features)']))
    cands_sel.append(('mean of ModernBERT and B2', lambda L: list(logit(conf_mean(L)))))
    for name, fn in cands_sel:
        b = choose_selective(dev, 'S', fn, conf_mean)
        if not b: sres[name] = 'no thresholds meet the constraints on the dev half of fresh e'; continue
        sres[name] = {'thresholds: ask below mean-verifier confidence, one reading at softmax >=, smallest set of 2-3 reaching': b[1],
                      'fresh e dev half': b[2], 'fresh f': {ar: selective_stats(test, 'S', fn, conf_mean, b[1], ar) for ar in ('all', 'webmeet', 'general')}}
    res['selective rule'] = sres
    os.makedirs(os.path.dirname(a.out), exist_ok=True)
    json.dump(res, open(a.out, 'w'), indent=1, default=lambda x: x.tolist() if hasattr(x, 'tolist') else str(x))
    print(json.dumps(res, indent=1, default=str)[:30000])


if __name__ == '__main__':
    main()
