"""Bulk labelling, step 4b: how often Codex accepts spaCy's circuit on the bulk corpora, by corpus, agreement with
rVSS and verifier score, and the auto-labelling rule.

  /home/salboaie/nlp-venv/bin/python tests/benchmark/syntax/bulk/calibrate.py [--target 0.98] [--draws 20000]

Reads $SOP_NLU_LOCAL_DATA/bulk-general/population.jsonl (corpus sizes), chunks/messages-XX.jsonl (the messages read and scored
so far), $SOP_NLU_RUNS/2026-11-29-bulk-general/calibration/{strata.json, sample.jsonl, parts/*.verdicts.jsonl,
parts-rvss/*.verdicts.jsonl}. Writes calibration.json and calibration.md there.

Cell sizes: a cell is corpus x agree x score bin. The messages of a corpus read so far are the first ones by a random
rank (population.mjs), so the share of the corpus in a cell is estimated from them (exact once all are read) and the
cell size is the corpus size times that share. Messages without a valid spaCy circuit are outside every cell (they go
to Codex).
Estimates: a judged cell is a simple random sample of the cell; its share accepted (grade L8) has the posterior
Beta(a + k m, n - a + k (1 - m)), an empirical-Bayes prior: m is the pooled share of the cell's agree x score bin over
all corpora, k = --strength (default 20 judged rows); a union of cells (a rule) has the share sum(N_c p_c) / sum(N_c), interval from
draws (2.5%-97.5%), one-sided 95% lower bound = the 5% quantile. A row without a valid verdict counts as rejected.
Rules: unions of whole agreeing cells; (A) one threshold for all corpora; (B) one threshold per corpus, chosen greedily:
cells are added top bin first in each corpus, always the cell with the highest posterior mean among the next ones,
as long as the union's lower bound stays >= --target. Choosing among cells on the same sample is optimistic: a fresh
random check of the chosen rule's messages (check.mjs) guards against it.
"""
import os as _os, sys as _sys
_sys.path.insert(0, _os.path.join(_os.path.dirname(_os.path.abspath(__file__)), '../../../../lib'))
from local_paths import LOCAL_DATA, RUNS  # noqa: E402  (lib/local_paths.py: the local data and runs folders)
import argparse, glob, json, os
import numpy as np

here = os.path.dirname(os.path.abspath(__file__))
root = os.path.normpath(os.path.join(here, '../../../..'))
parser = argparse.ArgumentParser()
parser.add_argument('--draws', type=int, default=20000)
parser.add_argument('--target', type=float, default=0.98)
parser.add_argument('--strength', type=float, default=20, help='weight of the empirical-Bayes prior, in judged rows')
parser.add_argument('--final', action='store_true', help='judging is over: a sample row without a valid verdict counts as rejected (otherwise it is left out)')
args = parser.parse_args()
res = os.path.join(RUNS, '2026-11-29-bulk-general/calibration')
data = os.path.join(LOCAL_DATA, 'bulk-general')
strata = json.load(open(os.path.join(res, 'strata.json')))
EDGES = {'agree': strata['agreeEdges'], 'disagree': strata['disagreeEdges']}
rng = np.random.default_rng(20261129)


def bin_of(s, ag):
    e = EDGES[ag]
    for b in range(len(e) - 2, -1, -1):
        if (s or 0) >= e[b]: return b
    return 0


binname = lambda ag, b: f"{EDGES[ag][b]:.3f}-{min(EDGES[ag][b + 1], 1):.3f}"
corpus_size = {}
for line in open(os.path.join(data, 'population.jsonl')):
    c = json.loads(line)['corpus']; corpus_size[c] = corpus_size.get(c, 0) + 1
CORPORA = sorted(corpus_size, key=lambda c: -corpus_size[c])
read_n, cell_read, noc = {}, {}, {}
for f in sorted(glob.glob(os.path.join(data, 'chunks/messages-*.jsonl'))):
    for line in open(f):
        m = json.loads(line); c = m['corpus']
        read_n[c] = read_n.get(c, 0) + 1
        if not m['spacy']: noc[c] = noc.get(c, 0) + 1; continue
        ag = 'agree' if m['agree'] else 'disagree'
        k = (c, ag, bin_of(m['spacyScore'], ag)); cell_read[k] = cell_read.get(k, 0) + 1
pop = {k: corpus_size[k[0]] * n / read_n[k[0]] for k, n in cell_read.items()}
READ = sum(read_n.values()); N_ALL = sum(corpus_size.values())

sample = [json.loads(l) for l in open(os.path.join(res, 'sample.jsonl'))]


def verdicts(folder):
    v = {}
    for f in sorted(glob.glob(os.path.join(res, folder, '*.verdicts.jsonl'))):
        for l in open(f):
            if l.strip(): x = json.loads(l); v[x['n']] = x
    return v


V, VR = verdicts('parts'), verdicts('parts-rvss')
judged, grades = {}, {}
rows = []
for r in sample:
    if r['n'] not in V and not args.final: continue
    v = V.get(r['n'], {'grade': 'none'})
    ag = 'agree' if r['agree'] else 'disagree'
    k = (r['corpus'], ag, r['bin'])
    acc = 1 if v['grade'] == 'L8' else 0
    a, n = judged.get(k, (0, 0)); judged[k] = (a + acc, n + 1)
    grades[v['grade']] = grades.get(v['grade'], 0) + 1
    rows.append({**r, 'key': k, 'acc': acc, 'grade': v['grade']})
# empirical-Bayes prior: a cell's share starts from the pooled share of its agree x score bin over all corpora, with the
# weight of --strength judged rows (cells are small: 4-30 rows; independent Jeffreys priors would pull every small cell
# towards 50% and make any union of many cells look worse than its rows say)
pooled = {}
for (c, ag, b), (a, n) in judged.items():
    pa, pn = pooled.get((ag, b), (0, 0)); pooled[(ag, b)] = (pa + a, pn + n)
prior = {g: (a + 0.5) / (n + 1) for g, (a, n) in pooled.items()}
DRAWS = {k: rng.beta(a + args.strength * prior[(k[1], k[2])], n - a + args.strength * (1 - prior[(k[1], k[2])]), args.draws) for k, (a, n) in judged.items()}


def union(keys):
    keys = [k for k in keys if k in pop]
    Ntot = sum(pop[k] for k in keys)
    if not Ntot: return None
    unjudged = [k for k in keys if k not in judged]
    jk = [k for k in keys if k in judged]
    Nj = sum(pop[k] for k in jk)
    a = sum(judged[k][0] for k in jk); n = sum(judged[k][1] for k in jk)
    if not jk: return {'N': Ntot, 'Nunjudged': Ntot, 'n': 0, 'accepted': 0}
    d = sum(pop[k] * DRAWS[k] for k in jk) / Nj
    return {'N': Ntot, 'Nunjudged': sum(pop[k] for k in unjudged), 'n': n, 'accepted': a, 'share': float(d.mean()),
            'lo95': float(np.quantile(d, 0.025)), 'hi95': float(np.quantile(d, 0.975)), 'lower5': float(np.quantile(d, 0.05))}


pct = lambda x: f"{100 * x:.1f}%"
iv = lambda u: f"{pct(u['share'])} ({pct(u['lo95'])}-{pct(u['hi95'])})" if u and u.get('n') else '-'
out = {'prior': {'strength': args.strength, 'binShares': {f'{g[0]} {binname(g[0], g[1])}': v for g, v in prior.items()}}, 'population': N_ALL, 'read': READ, 'withoutSpacyCircuit': sum(noc.values()), 'judged': len(rows), 'accepted': sum(r['acc'] for r in rows), 'grades': grades}
md = [f"Population {N_ALL:,}; read and scored so far {READ:,} (cell sizes estimated from them); judged {len(rows):,}, accepted {out['accepted']:,}.\n"]

# ---- groups
md.append('## Groups\n')
md.append('| Group | Population (est.) | Judged | Accepted (weighted share, 95%) |')
md.append('| --- | --- | --- | --- |')
out['groups'] = {}
for name, sel in [('all', lambda k: True), ('agree', lambda k: k[1] == 'agree'), ('disagree', lambda k: k[1] == 'disagree')]:
    u = union([k for k in pop if sel(k)]); out['groups'][name] = u
    md.append(f"| {name} | {u['N']:,.0f} | {u['n']} | {iv(u)} |")

# ---- by corpus
md.append('\n## By corpus\n')
md.append('| Corpus | Size | Agree share (read) | Agree: accepted | Agree, top bins (>= 0.99): accepted | Disagree: accepted |')
md.append('| --- | --- | --- | --- | --- | --- |')
out['corpora'] = {}
for c in CORPORA:
    ua = union([k for k in pop if k[0] == c and k[1] == 'agree'])
    ut = union([k for k in pop if k[0] == c and k[1] == 'agree' and EDGES['agree'][k[2]] >= 0.99])
    ud = union([k for k in pop if k[0] == c and k[1] == 'disagree'])
    share = sum(cell_read.get((c, 'agree', b), 0) for b in range(len(EDGES['agree']) - 1)) / max(1, read_n.get(c, 0))
    out['corpora'][c] = {'size': corpus_size[c], 'agreeShare': share, 'agree': ua, 'agreeTop': ut, 'disagree': ud}
    md.append(f"| {c} | {corpus_size[c]:,} | {pct(share)} | {iv(ua)} | {iv(ut)} | {iv(ud)} |")

# ---- reliability by bin (pooled)
for ag in ['agree', 'disagree']:
    md.append(f'\n## Reliability, all corpora: {ag}\n')
    md.append('| Score bin | Population (est.) | Judged | Accepted (weighted share, 95%) |')
    md.append('| --- | --- | --- | --- |')
    for b in range(len(EDGES[ag]) - 1):
        u = union([k for k in pop if k[1] == ag and k[2] == b])
        if u: md.append(f"| {binname(ag, b)} | {u['N']:,.0f} | {u['n']} | {iv(u)} |")

# ---- cells
md.append('\n## Cells (corpus x agree x score bin)\n')
md.append('| Corpus | Agree | Score bin | Population (est.) | Judged | Accepted | Share (95%) |')
md.append('| --- | --- | --- | --- | --- | --- | --- |')
out['cells'] = []
for c in CORPORA:
    for ag in ['agree', 'disagree']:
        for b in range(len(EDGES[ag]) - 1):
            k = (c, ag, b)
            if k not in pop: continue
            u = union([k]); out['cells'].append({'corpus': c, 'agree': ag, 'bin': binname(ag, b), **u})
            md.append(f"| {c} | {ag} | {binname(ag, b)} | {u['N']:,.0f} | {u['n']} | {u['accepted']} | {iv(u)} |")

# ---- rules
md.append('\n## Rules\n')
md.append('| Rule | Labels without a judge (est.) | Judged | Estimated right (95%) | One-sided 95% lower bound |')
md.append('| --- | --- | --- | --- | --- |')
out['rules'] = []


def rule_row(name, keys, extra=None):
    u = union(keys)
    if not u or not u.get('n'): return None
    out['rules'].append({'rule': name, **u, **(extra or {})})
    md.append(f"| {name} | {u['N']:,.0f} | {u['n']} | {iv(u)} | {pct(u['lower5'])} |")
    return u


for b, t in enumerate(EDGES['agree'][:-1]):
    rule_row(f'agree, score >= {t:g} (all corpora)', [k for k in pop if k[1] == 'agree' and k[2] >= b and k in judged])
# per-corpus thresholds, greedy: cells join in order of posterior mean (each corpus top bin first); the rule is the
# longest prefix of that order whose union keeps the lower bound >= target
nxt = {c: len(EDGES['agree']) - 2 for c in CORPORA}
order, prefix = [], []
while True:
    options = []
    for c in CORPORA:
        b = nxt[c]
        while b >= 0 and (c, 'agree', b) not in judged: b -= 1
        nxt[c] = b
        if b >= 0:
            a, n = judged[(c, 'agree', b)]; options.append(((a + 0.5) / (n + 1), c, b))
    if not options: break
    mean, c, b = max(options)
    order.append((c, 'agree', b)); nxt[c] = b - 1
    u = union(order)
    prefix.append({'cells': len(order), 'N': u['N'], 'n': u['n'], 'share': u['share'], 'lower5': u['lower5']})
best = max([i for i, p in enumerate(prefix) if p['lower5'] >= args.target], default=-1)
chosen = order[:best + 1]
out['greedyPath'] = [{'corpus': c, 'bin': binname('agree', b), **p} for (c, _, b), p in zip(order, prefix)]
md.append('\n### Greedy path (cells added by posterior mean)\n')
md.append('| Step | Cell added | Labels without a judge | Judged | Estimated right | Lower bound |')
md.append('| --- | --- | --- | --- | --- | --- |')
for i, ((c, _, b), p) in enumerate(zip(order, prefix)):
    if i < 40: md.append(f"| {i + 1} | {c} {binname('agree', b)} | {p['N']:,.0f} | {p['n']} | {pct(p['share'])} | {pct(p['lower5'])} |")
thresholds = {}
for c, _, b in chosen: thresholds[c] = min(thresholds.get(c, 1), EDGES['agree'][b])
desc = '; '.join(f"{c} >= {thresholds[c]:g}" for c in CORPORA if c in thresholds) or 'none'
u = rule_row('agree, per-corpus thresholds (greedy): ' + desc, chosen, {'thresholds': thresholds})
out['chosen'] = {'thresholds': thresholds, 'estimate': u}
md.append(f"\nCorpora without any auto-labelling under the per-corpus rule: {', '.join(c for c in CORPORA if c not in thresholds) or 'none'}.")

# ---- rVSS circuits where they differ
if VR:
    rr = [r for r in sample if not r['agree'] and r['rvss'] and r['n'] in VR]
    acc_r = sum(1 for r in rr if VR[r['n']]['grade'] == 'L8')
    both = [r for r in rr if r['n'] in V]
    sp_only = sum(1 for r in both if V[r['n']]['grade'] == 'L8' and VR[r['n']]['grade'] != 'L8')
    rv_only = sum(1 for r in both if V[r['n']]['grade'] != 'L8' and VR[r['n']]['grade'] == 'L8')
    both_ok = sum(1 for r in both if V[r['n']]['grade'] == 'L8' and VR[r['n']]['grade'] == 'L8')
    out['rvss'] = {'judged': len(rr), 'accepted': acc_r, 'bothAccepted': both_ok, 'spacyOnly': sp_only, 'rvssOnly': rv_only, 'neither': len(both) - both_ok - sp_only - rv_only}
    md.append(f"\n## rVSS where it differs (unweighted)\n\n| Item | Count |\n| --- | --- |\n| rVSS circuits judged | {len(rr)} |\n| rVSS accepted | {acc_r} |\n| both accepted | {both_ok} |\n| only spaCy accepted | {sp_only} |\n| only rVSS accepted | {rv_only} |\n| neither | {out['rvss']['neither']} |")

json.dump(out, open(os.path.join(res, 'calibration.json'), 'w'), indent=1, default=float)
open(os.path.join(res, 'calibration.md'), 'w').write('\n'.join(md) + '\n')
print('\n'.join(md[:40]))
