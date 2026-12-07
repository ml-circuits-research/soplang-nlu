"""Measures the verifier on a held-out run: how many bad circuits it catches when it flags a given share of all circuits.

  python evaluate.py --scores $SOP_NLU_LOCAL_DATA/verifier/models/holdout   (reads scores-spacy.jsonl and scores-rvss.jsonl)

Bad = rejected by a judge. A circuit that is not valid (rVSS L0) is always flagged and counted as bad.
"Disagree" = the spaCy and rVSS circuits of the message have different cores (the baseline flag).
Prints a Markdown table; with --json writes the numbers too.
"""
import argparse
import json
import os

from model import read_jsonl

parser = argparse.ArgumentParser()
parser.add_argument('--scores', required=True)
parser.add_argument('--json')
args = parser.parse_args()

sets = {name: {row['id']: row for row in read_jsonl(os.path.join(args.scores, f'scores-{name}.jsonl'))}
        for name in ('spacy', 'rvss')}
ids = list(sets['spacy'])
disagree = {i: sets['spacy'][i]['core'] != sets['rvss'][i]['core'] for i in ids}


def auc(scores, bad):
    """Probability that a bad circuit scores lower than a good one."""
    pairs = sorted(zip(scores, bad))
    good_total = sum(1 for b in bad if not b)
    bad_total = len(bad) - good_total
    rank_sum, index = 0.0, 0
    while index < len(pairs):
        end = index
        while end < len(pairs) and pairs[end][0] == pairs[index][0]:
            end += 1
        rank_sum += sum(1 for k in range(index, end) if not pairs[k][1]) * (index + end + 1) / 2
        index = end
    return (rank_sum - good_total * (good_total + 1) / 2) / (good_total * bad_total)


def measure(name, population):
    rows = [sets[name][i] for i in population]
    bad = [row['label'] == 0 or not row['valid'] for row in rows]
    score = [row['score'] if row['valid'] else -1.0 for row in rows]
    total_bad = sum(bad)
    order = sorted(range(len(rows)), key=lambda k: score[k])
    result = {'circuits': len(rows), 'bad': total_bad, 'auc': auc(score, bad)}

    def at_rate(rate):
        flagged = set(order[:round(rate * len(rows))])
        return sum(1 for k in flagged if bad[k])

    for rate in (0.20, 0.30, 0.43):
        result[f'caught_at_{round(rate * 100)}'] = at_rate(rate)
    dis = [disagree[i] for i in population]
    result['disagree_rate'] = sum(dis) / len(rows)
    result['disagree_caught'] = sum(1 for k in range(len(rows)) if dis[k] and bad[k])
    result['verifier_at_disagree_rate'] = at_rate(result['disagree_rate'])
    # disagree OR score below a threshold; thresholds chosen to add 5 / 10 / 15 points of flag rate
    combos = []
    agreed = sorted((score[k], k) for k in range(len(rows)) if not dis[k])
    for extra in (0.05, 0.10, 0.15):
        added = {k for _, k in agreed[:round(extra * len(rows))]}
        flagged = {k for k in range(len(rows)) if dis[k]} | added
        threshold = agreed[len(added) - 1][0] if added else None
        combos.append({'flag_rate': len(flagged) / len(rows), 'caught': sum(1 for k in flagged if bad[k]),
                       'threshold': threshold})
    # the bad circuits that the two strategies wrote alike: only the verifier can find them
    result['bad_when_agree'] = sum(1 for k in range(len(rows)) if not dis[k] and bad[k])
    result['combo'] = combos
    return result


report = {}
for name in ('spacy', 'rvss'):
    # the circuits equal to the label the message had before the run went to no judge (level L9)
    report[name] = {'all': measure(name, ids), 'judged': measure(name, [i for i in ids if not sets[name][i]['isLabel']])}

pct = lambda part, whole: f'{100 * part / whole:.1f}%'
head = ['| Circuits of | Bad | AUC | Caught at 20% flagged | at 30% | at 43% | Disagree: flagged, caught | Verifier at the same flag rate | Disagree OR low score: flagged → caught |',
        '| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | --- |']
for population, title in (('all', 'All circuits of the run'), ('judged', 'Circuits that went to a judge (no L9)')):
    lines = [f'{title}:', ''] + head
    for name, parts in report.items():
        r = parts[population]
        combo = '; '.join(f"{pct(c['flag_rate'], 1)} → {c['caught']} ({pct(c['caught'], r['bad'])})" for c in r['combo'])
        lines.append(f"| {name} ({r['circuits']}) | {r['bad']} | {r['auc']:.3f} | {r['caught_at_20']} ({pct(r['caught_at_20'], r['bad'])}) | "
                     f"{r['caught_at_30']} ({pct(r['caught_at_30'], r['bad'])}) | {r['caught_at_43']} ({pct(r['caught_at_43'], r['bad'])}) | "
                     f"{pct(r['disagree_rate'], 1)}, {r['disagree_caught']} ({pct(r['disagree_caught'], r['bad'])}) | "
                     f"{r['verifier_at_disagree_rate']} ({pct(r['verifier_at_disagree_rate'], r['bad'])}) | {combo} |")
    print('\n'.join(lines) + '\n')
for name, parts in report.items():
    print(f"{name}: bad circuits written alike by spaCy and rVSS (disagree cannot see them): {parts['all']['bad_when_agree']}")
if args.json:
    with open(args.json, 'w') as handle:
        json.dump(report, handle, indent=1)
