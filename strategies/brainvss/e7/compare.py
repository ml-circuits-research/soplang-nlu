"""brainVSS E7: the choosers and verifiers on identical locked pools of a held-out set (pool.mjs).

Lists of a message: S2 = spaCy's and the held-out rVSS's circuits (one when they agree); pool = S2 plus every valid
one-edit variant of each. Choosers: always spaCy, always rVSS, E7 (the candidate whose S* is closest to the text's
star), ModernBERT holdout-e5, brainVSS B2 (calibrated guided score), the mean of ModernBERT and B2. Ties go to the
earlier candidate (spaCy, rVSS, then variants in pool order).
A pick is "accepted" when its core is an accepted reading of the message (labels and their variants, or the registry's
accepted lines), "rejected" when the registry rejects it, "unknown" otherwise (judged later by Codex, judged.jsonl).
Verifier: pooled AUC over the candidates with a known verdict, and the per-text share of (accepted, rejected) pairs
ordered right, averaged over texts. E7's confidence: the margin between its best and second candidate.
  python compare.py <pool.jsonl> <e7 scores.jsonl> <out.json> [--mb <score.py out>] [--b2 <features.py out>]
                    [--judged <verdicts jsonl {mid, core, verdict}>] [--unknown-out <jsonl of unknown picks>]
"""
import os as _os, sys as _sys
_sys.path.insert(0, _os.path.join(_os.path.dirname(_os.path.abspath(__file__)), '../../../lib'))
from local_paths import LOCAL_DATA  # noqa: E402  (lib/local_paths.py: the local data and runs folders)
import argparse, json, os, sys
import numpy as np
ROOT = '/home/salboaie/work/sopworlds/soplang-nlu'
sys.path.insert(0, ROOT + '/strategies/brainvss/b2')


def jl(p):
    return [json.loads(l) for l in open(p) if l.strip()]


def auc(pos, neg):
    if not len(pos) or not len(neg): return None
    s = np.concatenate([pos, neg]); order = np.argsort(s, kind='mergesort'); r = np.empty(len(s)); r[order] = np.arange(1, len(s) + 1)
    _, inv, cnt = np.unique(s, return_inverse=True, return_counts=True); sums = np.zeros(len(cnt)); np.add.at(sums, inv, r); r = (sums / cnt)[inv]
    return float((r[:len(pos)].sum() - len(pos) * (len(pos) + 1) / 2) / (len(pos) * len(neg)))


def b2_model():
    import calibrate as CAL
    R = jl(LOCAL_DATA + '/brainvss/b2/feat/registry.jsonl')
    X = np.array([o['features'] for o in R], float); y = np.array([o['label'] for o in R], float)
    tr = np.array([o['set'] == 'A' for o in R])
    return CAL.fit(X[tr], y[tr])[0]


def main():
    ap = argparse.ArgumentParser(); ap.add_argument('pool'); ap.add_argument('e7'); ap.add_argument('out')
    ap.add_argument('--mb'); ap.add_argument('--b2'); ap.add_argument('--judged'); ap.add_argument('--unknown-out'); ap.add_argument('--labels')
    ap.add_argument('--mids', help='only the messages of this inputs file')
    a = ap.parse_args()
    pool = jl(a.pool); e7 = {o['mid']: o for o in jl(a.e7)}
    mb = {o['cid']: float(o['score']) for o in jl(a.mb)} if a.mb else {}
    b2 = {}
    if a.b2:
        f = b2_model(); F = jl(a.b2)
        X = np.array([o['features'] for o in F], float); p = f(X)
        b2 = {o.get('cid'): float(v) for o, v in zip(F, p)}
    lab_cores = set()
    if a.labels:
        for o in jl(a.labels): lab_cores.add((o['mid'], o['core']))
    if a.mids:
        keep = {o['mid'] for o in jl(a.mids)}; pool = [m for m in pool if m['mid'] in keep]
    judged = {}
    if a.judged:
        for o in jl(a.judged): judged[(o['mid'], o['core'])] = 1 if o['verdict'] == 'accepted' else 0
    choosers = ['spaCy', 'rVSS', 'E7'] + (['ModernBERT'] if mb else []) + (['B2'] if b2 else []) + (['mean MB+B2'] if mb and b2 else [])
    res = {}; unknown = {}
    for lname in ('S2', 'pool'):
        R = {c: {'accepted': 0, 'rejected': 0, 'unknown': 0, 'exact': 0, 'judged now acc': 0, 'judged now rej': 0} for c in choosers}; covx = 0
        n = cov = 0; byarea = {}; byna = {}
        P, N, pairs = {c: [] for c in choosers}, {c: [] for c in choosers}, {c: [] for c in choosers}
        margins = []
        for m in pool:
            mid = m['mid']; C = m['cands']
            idx = [i for i, c in enumerate(C) if lname == 'pool' or c['src'] & 3]
            if not idx or e7.get(mid, {}).get('cos') is None: continue
            labs, now = [], []
            for i in idx:
                l = C[i]['lab']; nj = False
                if l == -1:
                    l = judged.get((mid, C[i]['core']), -1); nj = l != -1
                labs.append(l); now.append(nj)
            labs = np.array(labs)
            n += 1; covered = bool((labs == 1).any()); cov += covered
            exact = np.array([(mid, C[i]['core']) in lab_cores for i in idx]); covx += bool(exact.any())
            sc = {'E7': np.array([e7[mid]['cos'][i] for i in idx])}
            sp = [j for j, i in enumerate(idx) if C[i]['src'] & 1]; rv = [j for j, i in enumerate(idx) if C[i]['src'] & 2]
            if mb: sc['ModernBERT'] = np.array([mb.get(f'{mid}:{i}', 0.0) for i in idx])
            if b2: sc['B2'] = np.array([b2.get(f'{mid}:{i}', 0.0) for i in idx])
            if mb and b2: sc['mean MB+B2'] = (sc['ModernBERT'] + sc['B2']) / 2
            pick = {'spaCy': sp[0] if sp else 0, 'rVSS': rv[0] if rv else 0}
            for c, s in sc.items(): pick[c] = int(np.argmax(s))
            for c in choosers:
                l = labs[pick[c]]
                if now[pick[c]]: R[c]['judged now acc' if l == 1 else 'judged now rej'] += 1
                R[c]['accepted' if l == 1 else 'rejected' if l == 0 else 'unknown'] += 1; R[c]['exact'] += int(exact[pick[c]])
                ar = byarea.setdefault(m['area'], {}).setdefault(c, [0, 0]); ar[0] += int(l == 1); ar[1] += 1
                na = byna.setdefault(str(min(m.get('nacc', 1), 3)), {}).setdefault(c, [0, 0]); na[0] += int(l == 1); na[1] += 1
                if l == -1: unknown.setdefault((mid, C[idx[pick[c]]]['core']), (m['text'], idx[pick[c]], set()))[2].add(f'{lname}:{c}')
                if c in sc:
                    s = sc[c]; pos, neg = s[labs == 1], s[labs == 0]
                    P[c] += list(pos); N[c] += list(neg)
                    if len(pos) and len(neg): pairs[c].append(float((pos[:, None] > neg[None, :]).mean()))
            s = np.sort(sc['E7'])[::-1]
            margins.append((float(s[0] - s[1]) if len(s) > 1 else 1.0, labs[pick['E7']]))
        out = {'messages': n, 'accepted reading among the candidates (coverage)': round(cov / max(1, n), 4), 'label among the candidates': round(covx / max(1, n), 4)}
        for c in choosers:
            r = R[c]
            out[c] = {'pick is the label (exact)': round(r['exact'] / n, 4), 'pick accepted': round(r['accepted'] / n, 4), 'pick rejected': round(r['rejected'] / n, 4), 'pick unknown': round(r['unknown'] / n, 4),
                      'accepted given coverage': round(r['accepted'] / max(1, cov), 4),
                      'by area': {k: round(v[c][0] / v[c][1], 4) for k, v in sorted(byarea.items()) if c in v},
                      'pick accepted by accepted readings of the message (0, 1, 2, 3+)': {k: [round(v[c][0] / v[c][1], 4), v[c][1]] for k, v in sorted(byna.items()) if c in v}}
            jn = r['judged now acc'] + r['judged now rej']
            if jn:      # picks no judge had seen, judged now (all, or a random sample): the acceptance rate of the sample
                rate = r['judged now acc'] / jn         # extends to the picks still unknown
                out[c]['picks judged now (accepted / judged)'] = [r['judged now acc'], jn]
                out[c]['pick accepted, estimated (unknown picks at the judged rate)'] = round((r['accepted'] + r['unknown'] * rate) / n, 4)
            if c in sc:
                out[c]['verifier AUC (known verdicts)'] = None if auc(np.array(P[c]), np.array(N[c])) is None else round(auc(np.array(P[c]), np.array(N[c])), 4)
                out[c]['per-text pair ordering'] = round(float(np.mean(pairs[c])), 4) if pairs[c] else None
        mg = np.array([x[0] for x in margins]); ok = np.array([x[1] for x in margins])
        qs = np.quantile(mg, [0.25, 0.5, 0.75]) if len(mg) else []
        bins = []
        lo = -1
        for q in list(qs) + [9]:
            sel = (mg > lo) & (mg <= q)
            if sel.any(): bins.append({'margin up to': round(float(q), 4) if q < 9 else 'max', 'messages': int(sel.sum()),
                                       'E7 pick accepted': round(float((ok[sel] == 1).mean()), 4), 'rejected': round(float((ok[sel] == 0).mean()), 4)})
            lo = q
        out['E7 margin (best - second cos) as confidence, quartiles'] = bins
        res[lname] = out
    json.dump(res, open(a.out, 'w'), indent=1); print(json.dumps(res, indent=1))
    if a.unknown_out:
        with open(a.unknown_out, 'w') as f:
            for (mid, core), (text, i, who) in unknown.items():
                f.write(json.dumps({'mid': mid, 'core': core, 'text': text, 'i': i, 'who': sorted(who)}) + '\n')


if __name__ == '__main__':
    main()
