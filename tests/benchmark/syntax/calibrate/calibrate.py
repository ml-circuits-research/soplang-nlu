"""Calibration step 5: how often the judge accepts a spaCy circuit, by verifier score, agreement with rVSS and state.

  /home/salboaie/nlp-venv/bin/python tests/benchmark/syntax/calibrate/calibrate.py

Reads $SOP_NLU_LOCAL_DATA/calibrate/messages.jsonl (the population), $SOP_NLU_RUNS/2026-11-28-calibration/sample.jsonl (the
stratified sample with its cells) and the verdicts parts/*.verdicts.jsonl (accepted = grade L8); for the rVSS
comparison parts-rvss/*.verdicts.jsonl and scored-rvss.jsonl. Writes calibration.json and calibration.md beside the
sample.

Cell sizes: a group (score bin x state) has a known size; the share of it where spaCy and rVSS agree is estimated from
the messages rVSS has decoded so far (a random subset of every group, order.mjs), exact once all are decoded; its
uncertainty enters the draws below.

Estimates: a cell (score bin x agree x state) is a simple random sample of its population, so its share accepted has
the posterior Beta(a + 1/2, n - a + 1/2) (Jeffreys prior). Any union of cells (a rule) has the share
sum(N_c p_c) / sum(N_c); its interval comes from 20,000 draws of the cell posteriors (2.5% and 97.5%; the one-sided
lower bound is the 5% quantile). Rules are unions of whole cells, so their thresholds lie on the bin edges.
Monotone calibration: weighted isotonic regression (pool adjacent violators) of accepted on the score, and a weighted
logistic (Platt) fit on logit(score), agree and state.
"""
import os as _os, sys as _sys
_sys.path.insert(0, _os.path.join(_os.path.dirname(_os.path.abspath(__file__)), '../../../../lib'))
from local_paths import LOCAL_DATA, RUNS  # noqa: E402  (lib/local_paths.py: the local data and runs folders)
import argparse, glob, json, math, os
import numpy as np

here = os.path.dirname(os.path.abspath(__file__))
root = os.path.normpath(os.path.join(here, '../../../..'))
parser = argparse.ArgumentParser()
parser.add_argument('--draws', type=int, default=20000)
args = parser.parse_args()
res = os.path.join(RUNS, '2026-11-28-calibration')
strata = json.load(open(os.path.join(res, 'strata.json')))
EDGES = strata['edges']; BINS = len(EDGES) - 1
rng = np.random.default_rng(20261128)

def bin_of(s):
    for b in range(BINS - 1, -1, -1):
        if s >= EDGES[b]: return b
    return 0

def state_of(m):
    return 'unlabelled' if m['state'] == 'unlabelled' else ('agreement-same' if m['labelIsSpacy'] else 'agreement-other')

STATES = ['unlabelled', 'agreement-same', 'agreement-other']
AGREE = ['agree', 'disagree']
binname = lambda b: f"{EDGES[b]:.3f}-{min(EDGES[b + 1], 1):.3f}"

# ---- population cells
# A group (score bin x state) has a known size N_g. rVSS may not have decoded all of it yet: the decoded messages of a
# group are a random subset (order.mjs), so the share that agrees is estimated from them (Beta posterior, exact when
# the whole group is decoded) and a cell's size is N_g times that share.
group_n, group_dec, group_agree, scores_by_cell = {}, {}, {}, {}
for line in open(os.path.join(LOCAL_DATA, 'calibrate/messages.jsonl')):
    m = json.loads(line)
    g = (bin_of(m['spacyScore']), state_of(m))
    group_n[g] = group_n.get(g, 0) + 1
    if m['agree'] is None: continue
    group_dec[g] = group_dec.get(g, 0) + 1
    group_agree[g] = group_agree.get(g, 0) + (1 if m['agree'] else 0)
    scores_by_cell.setdefault((g[0], 'agree' if m['agree'] else 'disagree', g[1]), []).append(m['spacyScore'])
N_ALL = sum(group_n.values())
DECODED = sum(group_dec.values())
share_point, share_draw = {}, {}
for g, N in group_n.items():
    m, a = group_dec.get(g, 0), group_agree.get(g, 0)
    share_point[g] = a / m if m else 0.5
    share_draw[g] = np.full(args.draws, share_point[g]) if m == N else rng.beta(a + 0.5, m - a + 0.5, args.draws)
pop, pop_draw = {}, {}
for g, N in group_n.items():
    for ag in AGREE:
        k = (g[0], ag, g[1]); sp = share_point[g] if ag == 'agree' else 1 - share_point[g]
        sd = share_draw[g] if ag == 'agree' else 1 - share_draw[g]
        if group_dec.get(g, 0) and sp == 0: continue
        pop[k] = N * sp; pop_draw[k] = N * sd

# ---- sample and verdicts
sample = [json.loads(l) for l in open(os.path.join(res, 'sample.jsonl'))]
verdict = {}
for f in sorted(glob.glob(os.path.join(res, 'parts', '*.verdicts.jsonl'))):
    for l in open(f):
        if l.strip():
            v = json.loads(l); verdict[v['n']] = v
rows = []
for r in sample:
    v = verdict.get(r['n'])
    # a row Codex judged twice without giving a valid verdict (a rejection whose correction failed validateSyntax) is
    # counted as rejected: the cautious choice
    if v is None: v = {'grade': 'none'}
    key = (r['bin'], 'agree' if r['agree'] else 'disagree', r['state'])
    rows.append({**r, 'key': key, 'acc': 1 if v['grade'] == 'L8' else 0, 'grade': v['grade']})
judged = {}
for r in rows:
    a, n = judged.get(r['key'], (0, 0)); judged[r['key']] = (a + r['acc'], n + 1)
# the sampling weight of a judged row: its cell's size in the whole decoded population over the rows judged in the cell
for r in rows:
    r['weight'] = pop[r['key']] / judged[r['key']][1]

def draws_of(key):
    a, n = judged.get(key, (0, 0))
    return rng.beta(a + 0.5, n - a + 0.5, args.draws)

DRAWS = {k: draws_of(k) for k in pop}

def union(keys):
    keys = [k for k in keys if k in pop]
    Ntot = sum(pop[k] for k in keys)
    if not Ntot: return None
    Nd = sum(pop_draw[k] for k in keys)
    a = sum(judged.get(k, (0, 0))[0] for k in keys); n = sum(judged.get(k, (0, 0))[1] for k in keys)
    observed = sum(pop[k] * judged[k][0] / judged[k][1] for k in keys if judged.get(k, (0, 0))[1]) / max(1e-9, sum(pop[k] for k in keys if judged.get(k, (0, 0))[1]))
    d = sum(pop_draw[k] * DRAWS[k] for k in keys) / Nd
    point = float(d.mean())
    return {'N': Ntot, 'N95': [float(np.quantile(Nd, 0.025)), float(np.quantile(Nd, 0.975))], 'n': n, 'accepted': a, 'share': point, 'observed': observed, 'lo95': float(np.quantile(d, 0.025)), 'hi95': float(np.quantile(d, 0.975)),
            'lower5': float(np.quantile(d, 0.05)), 'mean': float(d.mean())}

pct = lambda x: f"{100 * x:.1f}%"
fmt_iv = lambda u: f"{pct(u['share'])} ({pct(u['lo95'])}-{pct(u['hi95'])})"
out = {'kind': 'spacy', 'population': N_ALL, 'decodedByRvss': DECODED, 'judged': len(rows), 'accepted': sum(r['acc'] for r in rows), 'noVerdict': sum(1 for r in rows if r['grade'] == 'none')}
md = []

# ---- cells
md.append('## Cells (score bin x agree x state)\n')
md.append('| Score bin | Agree | State | Population | Judged | Accepted | Share (95%) |')
md.append('| --- | --- | --- | --- | --- | --- | --- |')
out['cells'] = []
for b in range(BINS):
    for ag in AGREE:
        for st in STATES:
            k = (b, ag, st)
            if k not in pop: continue
            u = union([k])
            out['cells'].append({'bin': binname(b), 'agree': ag, 'state': st, **u})
            md.append(f"| {binname(b)} | {ag} | {st} | {u['N']:,.0f} | {u['n']} | {u['accepted']} | {fmt_iv(u) if u['n'] else '-'} |")

# ---- reliability: by bin, weighted to the population
def reliability(select, title):
    md.append(f'\n## Reliability: {title}\n')
    md.append('| Score bin | Mean score | Population | Judged | Accepted (weighted share, 95%) |')
    md.append('| --- | --- | --- | --- | --- |')
    table = []
    for b in range(BINS):
        keys = [k for k in pop if k[0] == b and select(k)]
        u = union(keys)
        if not u: continue
        allscores = [s for k in keys for s in scores_by_cell.get(k, [])]
        u['meanScore'] = float(np.mean(allscores)); u['bin'] = binname(b)
        table.append(u)
        md.append(f"| {binname(b)} | {u['meanScore']:.3f} | {u['N']:,.0f} | {u['n']} | {fmt_iv(u)} |")
    return table

out['reliability'] = {
    'all': reliability(lambda k: True, 'all spaCy circuits of the population'),
    'agree': reliability(lambda k: k[1] == 'agree', 'spaCy and rVSS agree'),
    'disagree': reliability(lambda k: k[1] == 'disagree', 'spaCy and rVSS disagree'),
    'unlabelled': reliability(lambda k: k[2] == 'unlabelled', 'unlabelled messages'),
    'agreement': reliability(lambda k: k[2] != 'unlabelled', 'agreement-labelled messages'),
}
md.append('\n## Groups (all score bins)\n')
md.append('| Group | Population | Judged | Accepted (weighted share, 95%) |')
md.append('| --- | --- | --- | --- |')
out['groups'] = {}
for name, sel in [('all', lambda k: True), ('agree', lambda k: k[1] == 'agree'), ('disagree', lambda k: k[1] == 'disagree')] + \
        [(st, (lambda s: lambda k: k[2] == s)(st)) for st in STATES] + \
        [(f'{ag} {st}', (lambda a, s: lambda k: k[1] == a and k[2] == s)(ag, st)) for ag in AGREE for st in STATES]:
    u = union([k for k in pop if sel(k)])
    if u:
        out['groups'][name] = u
        md.append(f"| {name} | {u['N']:,.0f} | {u['n']} | {fmt_iv(u)} |")

# ---- monotone calibration of the score
def pav(x, y, w):
    o = np.argsort(x); x, y, w = x[o], y[o], w[o]
    blocks = []  # [sum wy, sum w, xmin, xmax]
    for xi, yi, wi in zip(x, y, w):
        blocks.append([wi * yi, wi, xi, xi])
        while len(blocks) > 1 and blocks[-2][0] / blocks[-2][1] > blocks[-1][0] / blocks[-1][1]:
            b2 = blocks.pop(); b1 = blocks[-1]; b1[0] += b2[0]; b1[1] += b2[1]; b1[3] = b2[3]
    return [(b[2], b[3], b[0] / b[1], b[1]) for b in blocks]

def logistic(X, y, w, iters=50, l2=1e-3):
    beta = np.zeros(X.shape[1])
    for _ in range(iters):
        p = 1 / (1 + np.exp(-X @ beta)); g = X.T @ (w * (y - p)) - l2 * beta
        H = -(X * (w * p * (1 - p))[:, None]).T @ X - l2 * np.eye(X.shape[1])
        step = np.linalg.solve(H, g); beta -= step
        if np.abs(step).max() < 1e-8: break
    return beta

if rows:
    x = np.array([r['score'] for r in rows]); y = np.array([r['acc'] for r in rows], float); w = np.array([r['weight'] for r in rows])
    ag = np.array([1.0 if r['agree'] else 0.0 for r in rows])
    out['isotonic'] = {}
    md.append('\n## Isotonic calibration (weighted pool-adjacent-violators fit of accepted on the score)\n')
    points = [0.3, 0.5, 0.8, 0.9, 0.95, 0.97, 0.98, 0.985, 0.99, 0.993, 0.995, 0.997, 0.998, 0.999]
    md.append('| Score | ' + ' | '.join(['all', 'agree', 'disagree']) + ' |')
    md.append('| --- | --- | --- | --- |')
    curves = {}
    for name, sel in [('all', np.ones(len(rows), bool)), ('agree', ag == 1), ('disagree', ag == 0)]:
        steps = pav(x[sel], y[sel], w[sel])
        merged = []
        for a, b, p, ww in steps:
            if merged and abs(merged[-1][2] - p) < 1e-12: merged[-1] = (merged[-1][0], b, p, merged[-1][3] + ww)
            else: merged.append((a, b, p, ww))
        out['isotonic'][name] = [{'from': float(a), 'to': float(b), 'p': float(p), 'weight': float(ww)} for a, b, p, ww in merged]
        def at(s, merged=merged):
            v = merged[0][2]
            for a, b, p, ww in merged:
                if s >= a: v = p
            return v
        curves[name] = at
    for s0 in points:
        md.append(f"| {s0} | " + ' | '.join(pct(curves[n](s0)) for n in ['all', 'agree', 'disagree']) + ' |')
    md.append('\n(The fitted curve is a step function; a value is the step that holds at that score.)\n')
    lg = np.log(np.clip(x, 1e-6, 1 - 1e-6) / (1 - np.clip(x, 1e-6, 1 - 1e-6)))
    st_same = np.array([1.0 if r['state'] == 'agreement-same' else 0.0 for r in rows]); st_other = np.array([1.0 if r['state'] == 'agreement-other' else 0.0 for r in rows])
    X = np.column_stack([np.ones(len(rows)), lg, ag, st_same, st_other]); wn = w / w.mean()
    beta = logistic(X, y, wn)
    out['platt'] = {'intercept': beta[0], 'logit_score': beta[1], 'agree': beta[2], 'agreement_same': beta[3], 'agreement_other': beta[4]}
    md.append('\n## Platt calibration (weighted logistic)\n')
    md.append(f"P(accepted) = sigmoid({beta[0]:.3f} + {beta[1]:.3f} logit(score) + {beta[2]:.3f} agree + {beta[3]:.3f} agreement-same + {beta[4]:.3f} agreement-other)\n")
    md.append('| Score | disagree, unlabelled | agree, unlabelled | agree, agreement-same | agree, agreement-other |')
    md.append('| --- | --- | --- | --- | --- |')
    sig = lambda z: 1 / (1 + math.exp(-z))
    for s in [0.5, 0.8, 0.9, 0.95, 0.97, 0.98, 0.99, 0.995, 0.999]:
        l = math.log(s / (1 - s)); f = lambda a, s1, s2: sig(beta[0] + beta[1] * l + beta[2] * a + beta[3] * s1 + beta[4] * s2)
        md.append(f"| {s} | {pct(f(0, 0, 0))} | {pct(f(1, 0, 0))} | {pct(f(1, 1, 0))} | {pct(f(1, 0, 1))} |")

# ---- rules: unions of cells, thresholds on the bin edges
md.append('\n## Rules: label without a judge when ...\n')
md.append('| Rule | Labels without a judge | Share of population | Judged | Estimated right (95%) | One-sided 95% lower bound |')
md.append('| --- | --- | --- | --- | --- | --- |')
rules = []
groups = {'any': lambda k: True, 'agree': lambda k: k[1] == 'agree', 'agree, unlabelled': lambda k: k[1] == 'agree' and k[2] == 'unlabelled',
          'agree, agreement-same': lambda k: k[1] == 'agree' and k[2] == 'agreement-same', 'agree, agreement-other': lambda k: k[1] == 'agree' and k[2] == 'agreement-other',
          'agree or agreement-same': lambda k: k[1] == 'agree' or k[2] == 'agreement-same', 'disagree': lambda k: k[1] == 'disagree'}
for gname, sel in groups.items():
    for b in range(BINS):
        u = union([k for k in pop if sel(k) and k[0] >= b])
        if not u: continue
        rule = {'group': gname, 'threshold': EDGES[b], **u}
        rules.append(rule)
        md.append(f"| {gname}, score >= {EDGES[b]} | {u['N']:,.0f} | {pct(u['N'] / N_ALL)} | {u['n']} | {fmt_iv(u)} | {pct(u['lower5'])} |")
out['rules'] = rules
best = {}
for target in (0.98, 0.99):
    for crit in ('share', 'lower5'):
        ok = [r for r in rules if r[crit] >= target]
        best[f'{target} {crit}'] = max(ok, key=lambda r: r['N']) if ok else None
# combined rule: every group (agree x state) has its own threshold on the bin edges, or takes none of its messages;
# all 12^6 combinations are searched. Estimate = posterior mean (Jeffreys) of the union; the one-sided lower bound is
# checked on the draws for the largest combinations first.
import itertools
GROUPS = [(ag, st) for ag in AGREE for st in STATES]
OPTS = BINS + 1  # option j < BINS: bins >= j; option BINS: none
Ng = np.zeros((len(GROUPS), OPTS)); Mg = np.zeros((len(GROUPS), OPTS))
mean_of = {k: (judged.get(k, (0, 0))[0] + 0.5) / (judged.get(k, (0, 0))[1] + 1) for k in pop}
for gi, (ag, st) in enumerate(GROUPS):
    for j in range(BINS):
        ks = [k for k in pop if k[1] == ag and k[2] == st and k[0] >= j]
        Ng[gi, j] = sum(pop[k] for k in ks); Mg[gi, j] = sum(pop[k] * mean_of[k] for k in ks)
Ntot = np.zeros([OPTS] * 0); Mtot = np.zeros([OPTS] * 0)
Ntot = Ng[0]; Mtot = Mg[0]
for gi in range(1, len(GROUPS)):
    Ntot = np.add.outer(Ntot, Ng[gi]); Mtot = np.add.outer(Mtot, Mg[gi])
Ntot = Ntot.ravel(); Mtot = Mtot.ravel()
with np.errstate(invalid='ignore', divide='ignore'):
    est = np.where(Ntot > 0, Mtot / np.maximum(Ntot, 1e-9), 0)
def combo_keys(index):
    js = np.unravel_index(index, [OPTS] * len(GROUPS))
    return [k for gi, (ag, st) in enumerate(GROUPS) for k in pop if k[1] == ag and k[2] == st and js[gi] < BINS and k[0] >= js[gi]], \
        {f'{ag} {st}': (EDGES[js[gi]] if js[gi] < BINS else None) for gi, (ag, st) in enumerate(GROUPS)}
for target in (0.98, 0.99):
    ok = np.where(est >= target)[0]
    if len(ok):
        i = ok[np.argmax(Ntot[ok])]; keys, th = combo_keys(i)
        best[f'{target} share per-group'] = {**union(keys), 'thresholds': th}
    order = ok[np.argsort(-Ntot[ok])]
    found = None
    for i in order[:200000]:
        keys, th = combo_keys(i)
        u = union(keys)
        if u['lower5'] >= target: found = {**u, 'thresholds': th}; break
    best[f'{target} lower5 per-group'] = found
# named rules: the candidates the README discusses (simple to state, few cells chosen by their own estimates)
NAMED = {
    'A: agree, label = spaCy, score >= 0.9': [((0.9, 'agree', 'agreement-same'))],
    'B: A, or agree, other label, score >= 0.99': [(0.9, 'agree', 'agreement-same'), (0.99, 'agree', 'agreement-other')],
    'C: B, or disagree, any agreement label, score >= 0.995': [(0.9, 'agree', 'agreement-same'), (0.99, 'agree', 'agreement-other'), (0.995, 'disagree', 'agreement-same'), (0.995, 'disagree', 'agreement-other')],
    'D: agree, label = spaCy, score >= 0.97': [(0.97, 'agree', 'agreement-same')],
    'E: agree, label = spaCy (any score)': [(0, 'agree', 'agreement-same')],
    'F: agree, unlabelled, score >= 0.99': [(0.99, 'agree', 'unlabelled')],
    'G: agree, score >= 0.99 (any state)': [(0.99, 'agree', st) for st in STATES],
}
out['named'] = {}
md.append('\n## Named rules\n')
md.append('| Rule | Labels without a judge (95%) | Judged | Estimated right (95%) | One-sided 95% lower bound |')
md.append('| --- | --- | --- | --- | --- |')
for name, parts in NAMED.items():
    keys = [k for k in pop for t, ag, st in parts if k[1] == ag and k[2] == st and EDGES[k[0]] >= t - 1e-12]
    u = union(keys); out['named'][name] = u
    md.append(f"| {name} | {u['N']:,.0f} ({u['N95'][0]:,.0f}-{u['N95'][1]:,.0f}) | {u['n']} | {fmt_iv(u)} | {pct(u['lower5'])} |")
out['best'] = best
md.append('\n## Best rules\n')
md.append('| Target | Criterion | Rule | Labels without a judge | Estimated right (95%) | Lower bound |')
md.append('| --- | --- | --- | --- | --- | --- |')
for key, r in best.items():
    if not r or 'N' not in r: md.append(f"| {key.split()[0]} | {' '.join(key.split()[1:])} | none | 0 | - | - |"); continue
    desc = f"{r['group']}, score >= {r['threshold']}" if 'group' in r else '; '.join(f"{g} >= {t}" for g, t in r['thresholds'].items() if t is not None)
    md.append(f"| {key.split()[0]} | {' '.join(key.split()[1:])} | {desc} | {r['N']:,.0f} | {fmt_iv(r)} | {pct(r['lower5'])} |")

# ---- rVSS circuits, for comparison: where spaCy and rVSS agree the spaCy verdict holds for rVSS's circuit (same core);
# where they disagree, rVSS's circuit of a random half of the sampled rows was judged (parts-rvss). Shares are weighted
# to the population (cell size over rows judged in the cell); intervals from a stratified bootstrap (2,000 draws).
rv_verdict = {}
for f in sorted(glob.glob(os.path.join(res, 'parts-rvss', '*.verdicts.jsonl'))):
    for l in open(f):
        if l.strip():
            v = json.loads(l); rv_verdict[v['n']] = v
sample_rvss = {json.loads(l)['n'] for l in open(os.path.join(res, 'sample-rvss.jsonl')) if l.strip()} if os.path.exists(os.path.join(res, 'sample-rvss.jsonl')) else set()
rv_score = {}
p_rv = os.path.join(LOCAL_DATA, 'calibrate/scored-rvss.jsonl')
if os.path.exists(p_rv):
    for l in open(p_rv):
        o = json.loads(l); rv_score[o['text']] = o['score']
if rv_verdict and rv_score:
    rv = []
    for r in rows:
        if r['agree']: rv.append({**r, 'rv_acc': r['acc'], 'rv_score': rv_score.get(r['text'], 0.0)})
        elif r['n'] in sample_rvss: rv.append({**r, 'rv_acc': 1 if rv_verdict.get(r['n'], {}).get('grade') == 'L8' else 0, 'rv_score': rv_score.get(r['text'], 0.0)})
    cnt = {}
    for r in rv: cnt[r['key']] = cnt.get(r['key'], 0) + 1
    cells_rv = {}
    for r in rv: cells_rv.setdefault(r['key'], []).append(r)
    def est(sel, B=2000):
        def ratio(groups):
            num = den = 0.0
            for k, rs in groups.items():
                w = pop[k] / len(rs)
                for r in rs:
                    if sel(r): num += w * r['rv_acc']; den += w
            return num / den if den else float('nan'), den
        point, N = ratio(cells_rv)
        boots = []
        for _ in range(B):
            g = {k: [rs[i] for i in rng.integers(0, len(rs), len(rs))] for k, rs in cells_rv.items()}
            boots.append(ratio(g)[0])
        boots = np.array([b for b in boots if b == b])
        n = sum(1 for rs in cells_rv.values() for r in rs if sel(r))
        return {'N': N, 'n': n, 'share': point, 'lo95': float(np.quantile(boots, 0.025)), 'hi95': float(np.quantile(boots, 0.975)), 'lower5': float(np.quantile(boots, 0.05))}
    md.append('\n## rVSS circuits, for comparison\n')
    md.append('Judged: the agreeing rows (spaCy verdict) and ' + str(sum(1 for r in rv if not r['agree'])) + ' disagreeing rows (rVSS circuit judged).\n')
    md.append('| Group | Population (est.) | Judged | rVSS right (95%) | spaCy right, same rows (95%) |')
    md.append('| --- | --- | --- | --- | --- |')
    out['rvss'] = {}
    for name, sel in [('all', lambda r: True), ('disagree', lambda r: not r['agree'])] + [(f'disagree, rVSS score in {binname(b)}', (lambda b: lambda r: not r['agree'] and bin_of(r['rv_score']) == b)(b)) for b in range(BINS)]:
        u = est(sel)
        if u['n'] == 0: continue
        # spaCy on the same rows, the same weights
        saved = [(r, r['rv_acc']) for rs in cells_rv.values() for r in rs]
        for rs in cells_rv.values():
            for r in rs: r['rv_acc'] = r['acc']
        sp = est(sel)
        for r, a in saved: r['rv_acc'] = a
        out['rvss'][name] = {'rvss': u, 'spacy': sp}
        md.append(f"| {name} | {u['N']:,.0f} | {u['n']} | {fmt_iv(u)} | {fmt_iv(sp)} |")
    # when they disagree: take the circuit the verifier scores higher; at least one of the two right
    for r in rv:
        r['_sp'], r['_rv'] = r['acc'], r['rv_acc']
    def est_field(f, sel):
        for r in rv: r['rv_acc'] = f(r)
        u = est(sel)
        for r in rv: r['rv_acc'] = r['_rv']
        return u
    dis = lambda r: not r['agree']
    hi = est_field(lambda r: r['_rv'] if r['rv_score'] > r['score'] else r['_sp'], dis)
    either = est_field(lambda r: max(r['_rv'], r['_sp']), dis)
    out['rvss']['disagree, higher score'] = hi; out['rvss']['disagree, either right'] = either
    md.append(f"\nWhere they disagree, the circuit the verifier scores higher is right in {fmt_iv(hi)}; at least one of the two is right in {fmt_iv(either)}.\n")
    md.append('\n| rVSS rule: agree, or disagree and rVSS score >= t | Population (est.) | rVSS right among the disagreeing ones (95%) |')
    md.append('| --- | --- | --- |')
    for t in [0.9, 0.95, 0.98, 0.99, 0.995]:
        u = est(lambda r: not r['agree'] and r['rv_score'] >= t)
        if u['n']: md.append(f"| disagree, rVSS score >= {t} | {u['N']:,.0f} | {fmt_iv(u)} (n={u['n']}) |")

# ---- how well the score separates (weighted AUC on the judged spaCy rows)
if rows:
    pos = [(r['score'], r['weight']) for r in rows if r['acc']]; neg = [(r['score'], r['weight']) for r in rows if not r['acc']]
    allw = sorted([(s, w, 1) for s, w in pos] + [(s, w, 0) for s, w in neg])
    cum_neg = 0.0; num = 0.0; i = 0
    while i < len(allw):
        j = i; tp = tn = 0.0
        while j < len(allw) and allw[j][0] == allw[i][0]:
            if allw[j][2]: tp += allw[j][1]
            else: tn += allw[j][1]
            j += 1
        num += tp * (cum_neg + tn / 2); cum_neg += tn; i = j
    auc = num / (sum(w for _, w in pos) * sum(w for _, w in neg))
    out['auc'] = auc
    md.append(f"\nWeighted AUC of the verifier score on the judged spaCy circuits: {auc:.3f}\n")

json.dump(out, open(os.path.join(res, 'calibration.json'), 'w'), indent=1, default=float)
open(os.path.join(res, 'calibration.md'), 'w').write('\n'.join(md) + '\n')
print(f"population {N_ALL}, decoded by rVSS {DECODED}, judged {len(rows)}, accepted {out['accepted']}")
for key, r in best.items():
    if r and 'N' in r: print(key, r.get('group'), r.get('threshold'), r.get('thresholds'), round(r['N']), f"{r['share']:.4f} lower5 {r['lower5']:.4f}")
