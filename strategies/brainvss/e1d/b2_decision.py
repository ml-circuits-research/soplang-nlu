"""brainVSS E1d step 1: B2's value on the real spaCy / held-out rVSS decision (Astra's review of E1c, item 1).

Every circuit is judged (levels from circuits.mjs: the registry, the run's verdicts, labels a judge accepted or wrote, and
this experiment's Codex verdicts for the circuits nobody had judged). Acceptable = level L8, L9 or L10.

(a) Choosing one reading where spaCy and the second reader disagree: always spaCy; B2 alone (the guided score,
    calibrated as b2/calibrate.py: one logistic regression fit on set A of the registry); ModernBERT holdout-e5 alone;
    B2 + ModernBERT (mean of the two probabilities). spaCy mistakes rescued (spaCy unacceptable, the chosen second
    reading acceptable), acceptable spaCy readings displaced (the converse), net top-one gain = rescued - displaced.
(b) "One reading suffices": on a disagreement, emit only the chosen reading when a confidence model says it is
    acceptable with probability >= t. The confidence model (logistic regression over the two circuits' scores) and t are
    fit on a held-out split of judged messages that is not fresh f: fresh sample e, messages whose texts are in set A
    (the B2 route book never trained on them; ModernBERT holdout-e5 was trained without fresh e). t is the lowest
    threshold whose disagreement singles are at most 2% unacceptable on that split. Frozen, then audited on fresh f:
    unacceptable singles / all emitted singles, singleton coverage (messages answered with one reading), set coverage
    (an acceptable circuit among the readings), mean readings; by area.

  python b2_decision.py <e1d b2 dir> <out.json>
"""
import os as _os, sys as _sys
_sys.path.insert(0, _os.path.join(_os.path.dirname(_os.path.abspath(__file__)), '../../../lib'))
from local_paths import LOCAL_DATA  # noqa: E402  (lib/local_paths.py: the local data and runs folders)
import json, sys, importlib.util
import numpy as np

ROOT = '/home/salboaie/work/sopworlds/soplang-nlu/'
spec = importlib.util.spec_from_file_location('cal', ROOT + 'strategies/brainvss/b2/calibrate.py'); cal = importlib.util.module_from_spec(spec); spec.loader.exec_module(cal)
GOAL = {'L8', 'L9', 'L10'}


def load(p):
    return [json.loads(l) for l in open(p)]


def main():
    d, outp = sys.argv[1], sys.argv[2]
    reg = load(LOCAL_DATA + '/brainvss/b2/feat/registry.jsonl')
    X = np.array([o['features'] for o in reg], float); y = np.array([o['label'] for o in reg], float); sets = np.array([o['set'] for o in reg])
    b2model, _ = cal.fit(X[sets == 'A'], y[sets == 'A'])
    mb = {o['n']: o['score'] for o in load(d + '/mb-scores.jsonl')}
    A = {o['text'] for o in load(LOCAL_DATA + '/brainvss/b2/registry-A-texts.jsonl')}
    score = {}
    off = 0
    for s in ('fresh-f', 'fresh-e'):
        circ = load(d + f'/{s}.circuits.jsonl'); feat = load(d + f'/feat-{s}.jsonl')
        assert len(circ) == len(feat)
        b2 = b2model(np.array([o['features'] for o in feat], float))
        for i, (c, f) in enumerate(zip(circ, feat)):
            assert c['text'] == f['text']
            score[(c['text'], c['core'])] = {'b2': float(b2[i]), 'mb': float(mb[off + i])}
        off += len(circ)
    res = {}
    def rows(s, only=None):
        out = []
        for r in load(d + f'/{s}.readings.jsonl'):
            if only is not None and r['text'] not in only: continue
            sp, se = r['spacy'], r['second']
            if sp['level'] == 'waiting' or (se['core'] and se['level'] == 'waiting'): continue
            o = {'text': r['text'], 'area': r['area'], 'agree': sp['core'] == se['core'], 'second_valid': se['core'] is not None,
                 'okS': sp['level'] in GOAL, 'okR': se['level'] in GOAL}
            for k, c in (('S', sp), ('R', se)):
                sc = score.get((r['text'], c['core'])) if c['core'] else None
                o['b2' + k] = sc['b2'] if sc else 0.0; o['mb' + k] = sc['mb'] if sc else 0.0
            o['meanS'] = (o['b2S'] + o['mbS']) / 2; o['meanR'] = (o['b2R'] + o['mbR']) / 2
            out.append(o)
        return out
    F = rows('fresh-f'); Efit = rows('fresh-e', A)
    res['messages'] = {'fresh f (judged, no circuit waiting)': len(F), 'fit split: fresh e, set-A texts': len(Efit),
                       'fresh f waiting (left out)': 2592 - len(F)}
    # (a) choosers on disagreements
    def choose(rs, how):
        pick = []
        for o in rs:
            if not o['second_valid']: pick.append('S'); continue
            if how == 'spacy': pick.append('S')
            elif how == 'oracle': pick.append('R' if (o['okR'] and not o['okS']) else 'S')
            else: pick.append('R' if o[how + 'R'] > o[how + 'S'] else 'S')
        return pick
    A_ = {}
    for name, rs in (('fresh f', F), ('fit split (fresh e, set A)', Efit)):
        tab = {}
        for area in ('all', 'webmeet', 'general'):
            sub = [o for o in rs if (area == 'all' or o['area'] == area) and not o['agree']]
            row = {'disagreements': len(sub), 'spaCy acceptable': sum(o['okS'] for o in sub), 'second acceptable': sum(o['okR'] for o in sub),
                   'both acceptable': sum(o['okS'] and o['okR'] for o in sub), 'neither acceptable': sum(not o['okS'] and not o['okR'] for o in sub)}
            for how, label in (('spacy', 'always spaCy'), ('b2', 'B2 alone'), ('mb', 'ModernBERT holdout-e5'), ('mean', 'B2 + ModernBERT (mean)'), ('oracle', 'oracle (judge)')):
                p = choose(sub, how)
                resc = sum(1 for o, q in zip(sub, p) if q == 'R' and o['okR'] and not o['okS'])
                disp = sum(1 for o, q in zip(sub, p) if q == 'R' and o['okS'] and not o['okR'])
                top = sum(1 for o, q in zip(sub, p) if (o['okR'] if q == 'R' else o['okS']))
                row[label] = {'second chosen': sum(q == 'R' for q in p), 'rescued': resc, 'displaced': disp, 'net': resc - disp,
                              'top-one acceptable': top, 'top-one %': round(100 * top / max(1, len(sub)), 1)}
            alln = [o for o in rs if area == 'all' or o['area'] == area]
            row['all messages'] = len(alln); row['agreements'] = sum(o['agree'] for o in alln)
            row['agreements acceptable'] = sum(o['agree'] and o['okS'] for o in alln)
            tab[area] = row
        A_[name] = tab
    res['(a) choosing one reading on disagreements'] = A_
    # (b) one reading suffices
    feats = {'B2 + ModernBERT': lambda o, c, n: [o['b2' + c], o['b2' + n], o['mb' + c], o['mb' + n], float(c == 'S')],
             'B2 alone': lambda o, c, n: [o['b2' + c], o['b2' + n], float(c == 'S')],
             'ModernBERT alone': lambda o, c, n: [o['mb' + c], o['mb' + n], float(c == 'S')]}
    chooser = {'B2 + ModernBERT': 'mean', 'B2 alone': 'b2', 'ModernBERT alone': 'mb'}
    B = {}
    for name, fx in feats.items():
        how = chooser[name]
        def prep(rs):
            Xs, ys, idx = [], [], []
            for i, o in enumerate(rs):
                if o['agree'] or not o['second_valid']: continue
                c = 'R' if o[how + 'R'] > o[how + 'S'] else 'S'; n = 'S' if c == 'R' else 'R'
                Xs.append(fx(o, c, n)); ys.append(float(o['ok' + c])); idx.append((i, c))
            return np.array(Xs, float), np.array(ys, float), idx
        Xf, yf, _ = prep(Efit)
        model, w = cal.fit(Xf, yf)
        pf = model(Xf)
        # threshold: the lowest t whose disagreement singles on the fit split are at most 2% unacceptable (at least 20 singles)
        cand = sorted(set(np.round(pf, 4).tolist()))
        t_star = 1.01
        for t in cand:
            m = pf >= t
            if m.sum() >= 20 and (1 - yf[m].mean()) <= 0.02: t_star = t; break
        def audit(rs, t):
            Xa, ya, idx = prep(rs)
            pa = model(Xa) if len(Xa) else np.zeros(0)
            single_dis = {i: (c, p >= t) for (i, c), p in zip(idx, pa)}
            out = {}
            for area in ('all', 'webmeet', 'general'):
                x = dict(messages=0, singles=0, bad_singles=0, agree_singles=0, agree_bad=0, dis_singles=0, dis_bad=0, covered=0, readings=0,
                         base_singles=0, base_bad=0, base_covered=0, base_readings=0)
                for i, o in enumerate(rs):
                    if area != 'all' and o['area'] != area: continue
                    x['messages'] += 1
                    # baseline two-reading rule: one reading when they agree (or the second is invalid), else both
                    if o['agree'] or not o['second_valid']:
                        x['base_singles'] += 1; x['base_bad'] += int(not o['okS']); x['base_readings'] += 1; x['base_covered'] += int(o['okS'])
                        x['singles'] += 1; x['bad_singles'] += int(not o['okS']); x['readings'] += 1; x['covered'] += int(o['okS'])
                        x['agree_singles'] += 1; x['agree_bad'] += int(not o['okS'])
                        continue
                    x['base_readings'] += 2; x['base_covered'] += int(o['okS'] or o['okR'])
                    c, one = single_dis[i]
                    if one:
                        ok = o['ok' + c]; x['singles'] += 1; x['dis_singles'] += 1; x['bad_singles'] += int(not ok); x['dis_bad'] += int(not ok)
                        x['readings'] += 1; x['covered'] += int(ok)
                    else:
                        x['readings'] += 2; x['covered'] += int(o['okS'] or o['okR'])
                pc = lambda u, v: round(100 * u / max(1, v), 2)
                out[area] = {'messages': x['messages'],
                             'unacceptable singles / singles %': pc(x['bad_singles'], x['singles']), 'singles': x['singles'],
                             'singleton coverage %': pc(x['singles'], x['messages']),
                             'disagreement singles': x['dis_singles'], 'unacceptable disagreement singles': x['dis_bad'],
                             'set coverage %': pc(x['covered'], x['messages']), 'mean readings': round(x['readings'] / max(1, x['messages']), 3),
                             'baseline (two-reading rule): unacceptable singles %': pc(x['base_bad'], x['base_singles']),
                             'baseline singleton coverage %': pc(x['base_singles'], x['messages']),
                             'baseline set coverage %': pc(x['base_covered'], x['messages']), 'baseline mean readings': round(x['base_readings'] / max(1, x['messages']), 3)}
            return out
        B[name] = {'confidence model weights (standardised)': w, 'fit disagreements': int(len(yf)), 'fit chosen acceptable %': round(100 * yf.mean(), 1),
                   'threshold t (frozen)': t_star, 'fit split': audit(Efit, t_star), 'fresh f (audit)': audit(F, t_star),
                   'fresh f at other thresholds (not chosen)': {str(t): audit(F, t)['all'] for t in (0.9, 0.95, 0.98)}}
    res['(b) one reading suffices'] = B
    json.dump(res, open(outp, 'w'), indent=1)
    print(json.dumps(res, indent=1))


if __name__ == '__main__':
    main()
