"""brainVSS B2: the learned calibration (one logistic regression over the guided score's features, DESIGN section 5) and
the measurement on the judged circuits of fresh f, beside the ModernBERT holdout verifier and the baseline "spaCy and
rVSS disagree".

Calibration: trained on set A of the registry (judged circuits accepted 1 / rejected 0, and one-edit corrupted copies
of accepted circuits 0; texts the B2 route book never saw), L2, full batch; thresholds chosen on A-dev (its score
quantiles); nothing is chosen on fresh f. Reference: the same regression over the symbolic features only (derivable,
number of wires, length), to show what the route book adds.

  python calibrate.py <registry features.jsonl> <fresh features.jsonl> <modernbert scores.jsonl> <out.json> [<texts.jsonl>]
  texts.jsonl: texts whose circuits the ModernBERT holdout model saw judged in training; every scorer is also measured
  without them. Per-circuit scores are written to <out>.scores.jsonl.
"""
import json, sys
import numpy as np, torch

SYMBOLIC = [0, 10, 11]


def auc(score, bad):
    """chance that a bad circuit scores below a good one (ties count half)"""
    s = np.asarray(score, float); b = np.asarray(bad, bool)
    order = np.argsort(s, kind='mergesort'); ranks = np.empty(len(s)); ranks[order] = np.arange(1, len(s) + 1)
    _, inv, cnt = np.unique(s, return_inverse=True, return_counts=True)       # average ranks for ties
    sums = np.zeros(len(cnt)); np.add.at(sums, inv, ranks); ranks = (sums / cnt)[inv]
    nb, ng = b.sum(), (~b).sum()
    return float((ranks[~b].sum() - ng * (ng + 1) / 2) / (nb * ng)) if nb and ng else float('nan')


def fit(X, y, l2=1e-3, steps=300):
    mu, sd = X.mean(0), X.std(0) + 1e-6
    Xt = torch.tensor((X - mu) / sd, dtype=torch.float64); yt = torch.tensor(y, dtype=torch.float64)
    w = torch.zeros(X.shape[1], dtype=torch.float64, requires_grad=True); c = torch.zeros(1, dtype=torch.float64, requires_grad=True)
    opt = torch.optim.LBFGS([w, c], max_iter=steps, line_search_fn='strong_wolfe')
    def closure():
        opt.zero_grad(); z = Xt @ w + c
        loss = torch.nn.functional.binary_cross_entropy_with_logits(z, yt) + l2 * (w * w).sum(); loss.backward(); return loss
    opt.step(closure)
    W, C = w.detach().numpy(), float(c.detach())
    return lambda Z: 1 / (1 + np.exp(-(((Z - mu) / sd) @ W + C))), dict(zip(range(X.shape[1]), np.round(W, 3).tolist()))


def load(path):
    return [json.loads(l) for l in open(path)]


def rule(flag, bad):
    flag = np.asarray(flag, bool); bad = np.asarray(bad, bool)
    return {'flagged': int(flag.sum()), 'flagged %': round(100 * flag.mean(), 1), 'caught': int((flag & bad).sum()), 'of bad': int(bad.sum()),
            'caught %': round(100 * (flag & bad).sum() / max(1, bad.sum()), 1)}


def lowest(score, share):
    k = int(round(share * len(score))); flag = np.zeros(len(score), bool)
    flag[np.argsort(np.asarray(score), kind='mergesort')[:k]] = True
    return flag


def main():
    reg, fr, mb, outp = sys.argv[1:5]
    seen = {json.loads(l)['text'] for l in open(sys.argv[5])} if len(sys.argv) > 5 else set()
    R = load(reg); Fr = load(fr); M = {(o['n']): o for o in load(mb)}
    X = np.array([o['features'] for o in R], float); y = np.array([o['label'] for o in R], float); sets = np.array([o['set'] for o in R])
    tr, dv = sets == 'A', sets == 'A-dev'
    res = {'calibration data': {'A circuits': int(tr.sum()), 'A accepted': int(y[tr].sum()), 'A-dev circuits': int(dv.sum()),
                                'A synthetic': int(sum(1 for o, t in zip(R, tr) if t and o['kind'] == 'synthetic'))}}
    model, weights = fit(X[tr], y[tr]); sym, _ = fit(X[tr][:, SYMBOLIC], y[tr])
    feats = json.load(open(fr + '.info.json'))['features']
    res['weights (standardised features)'] = {feats[i]: v for i, v in weights.items()}
    res['A-dev AUC'] = {'brainVSS': round(auc(model(X[dv]), y[dv] == 0), 4), 'symbolic only': round(auc(sym(X[dv][:, SYMBOLIC]), y[dv] == 0), 4)}
    qd = model(X[dv]); thr = {q: float(np.quantile(qd, q)) for q in (0.05, 0.10, 0.15, 0.20)}
    res['thresholds from A-dev (score quantile)'] = {str(q): round(t, 4) for q, t in thr.items()}
    Xf = np.array([o['features'] for o in Fr], float); bad = np.array([o['bad'] for o in Fr]); dis = np.array([o['disagree'] for o in Fr])
    bv = model(Xf); sy = sym(Xf[:, SYMBOLIC]); mbs = np.array([M[o['n']]['score'] for o in Fr])
    rank = lambda s: np.argsort(np.argsort(s, kind='mergesort'), kind='mergesort') / (len(s) - 1)
    comb = (bv + mbs) / 2; combr = (rank(bv) + rank(mbs)) / 2
    scorers = {'brainVSS (guided score, calibrated)': bv, 'symbolic features only': sy, 'ModernBERT holdout-e5': mbs,
               'ModernBERT + brainVSS (mean of probabilities)': comb, 'ModernBERT + brainVSS (mean of ranks)': combr}
    share = dis.mean()
    res['fresh f'] = {'circuits': len(Fr), 'bad': int(bad.sum()), 'derivable': int(Xf[:, 0].sum()), 'baseline: disagree': rule(dis, bad)}
    out = {}
    for name, s in scorers.items():
        e = {'AUC': round(auc(s, bad), 4)}
        for sub, sel in (('webmeet', np.array([o['area'] == 'webmeet' for o in Fr])), ('general', np.array([o['area'] == 'general' for o in Fr])),
                         ('spaCy circuits', np.array([o['bySpacy'] for o in Fr])), ('rVSS circuits', np.array([o['byRvss'] for o in Fr])),
                         ('circuits where spaCy and rVSS agree', ~dis)):
            e['AUC, ' + sub] = round(auc(s[sel], bad[sel]), 4) if (bad[sel].any() and (~bad[sel]).any()) else None
        e['at the baseline flag share (%.1f%%)' % (100 * share)] = rule(lowest(s, share), bad)
        for q in (0.05, 0.15): e['disagree OR lowest %d%%' % (100 * q)] = rule(dis | lowest(s, q), bad)
        out[name] = e
    for q, t in thr.items():
        out['brainVSS (guided score, calibrated)']['disagree OR score below the A-dev %d%% quantile (%.3f)' % (100 * q, t)] = rule(dis | (bv < t), bad)
        out['brainVSS (guided score, calibrated)']['score below the A-dev %d%% quantile alone' % (100 * q)] = rule(bv < t, bad)
    out['ModernBERT holdout-e5']['disagree OR score below 0.5 (its threshold)'] = rule(dis | (mbs < 0.5), bad)
    out['ModernBERT holdout-e5']['score below 0.5 alone'] = rule(mbs < 0.5, bad)
    out['ModernBERT + brainVSS (mean of probabilities)']['disagree OR ModernBERT < 0.5 OR brainVSS < A-dev 5% quantile'] = rule(dis | (mbs < 0.5) | (bv < thr[0.05]), bad)
    if seen:
        keep = np.array([o['text'] not in seen for o in Fr])
        res['without the texts ModernBERT holdout-e5 saw judged'] = {'circuits': int(keep.sum()), 'bad': int(bad[keep].sum()),
            'baseline: disagree': rule(dis[keep], bad[keep]),
            **{name: {'AUC': round(auc(s[keep], bad[keep]), 4), 'at the baseline flag share': rule(lowest(s[keep], dis[keep].mean()), bad[keep])} for name, s in scorers.items()}}
    with open(outp.replace('.json', '') + '.scores.jsonl', 'w') as fo:
        for o, a_, b_, c_ in zip(Fr, bv, mbs, comb): fo.write(json.dumps({'n': o['n'], 'bad': bool(o['bad']), 'disagree': bool(o['disagree']), 'brainvss': round(float(a_), 5), 'modernbert': round(float(b_), 5), 'mean': round(float(c_), 5)}) + '\n')
    res['scorers'] = out
    res['single features, AUC on fresh f (higher value = more acceptable)'] = {f: round(auc(Xf[:, i], bad), 4) for i, f in enumerate(feats)}
    print(json.dumps(res, indent=1)); json.dump(res, open(outp, 'w'), indent=1)


if __name__ == '__main__':
    main()
