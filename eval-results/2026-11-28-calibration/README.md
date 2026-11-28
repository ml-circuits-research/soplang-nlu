# Calibration of the circuit verifier (2026-11-28)

How sure can we be that a spaCy circuit is right, from the verifier's score and from rVSS writing the same circuit,
so that the webmeet messages no judge has seen can be labelled safely? A stratified sample of 3,002 spaCy
circuits was judged by Codex (full mode); the share accepted is estimated for the whole population, by score, by
agreement with rVSS and by the state of the message's label. **No label was written into the dataset.**

## Summary

| Question | Answer |
| --- | --- |
| Population | 152,503 webmeet messages (`syntactic/` outside `general/`): 72,491 without a label, 80,012 labelled by agreement (no judge) |
| Agreement labels equal to spaCy's circuit | 42,978 of 80,012; the other 37,034 were written by other strategies (mostly `spacy-direct+hmm-rules` and `hmm-rules`) |
| spaCy and rVSS agree (same core) | 99,258 messages (65.1%) |
| spaCy circuits right, whole population | 85.2% (84.1%-86.4%) |
| Right when spaCy and rVSS agree / disagree | 93.6% (92.5%-94.6%) / 69.7% (66.9%-72.6%) |
| Unlabelled / agreement label = spaCy / other agreement label | 73.9% (71.5%-76.2%) / 97.1% (96.1%-97.9%) / 93.8% (92.3%-95.1%) |
| Verifier AUC on the judged sample (weighted) | 0.826 |
| Rule for >= 98% | **spaCy and rVSS agree, and either the agreement label already is spaCy's circuit and the score is >= 0.9, or the label is another circuit and the score is >= 0.99** (rule B) |
| What rule B labels without a judge | 51,283 messages, estimated right 98.9% (98.0%-99.5%), one-sided 95% lower bound 98.2% |
| Left for Codex | 101,220, among them all 72,491 unlabelled messages |
| Rule for >= 99% | no rule reaches 99% with a 95% lower bound; rule D (agree, label = spaCy, score >= 0.97) estimates 99.1% (98.1%-99.8%) on 30,894 messages |
| Codex | 3,657 rows sent in 52 calls (3,032 spaCy circuits + 625 rVSS circuits, retries included), about 29 minutes of wall time at 4 parallel |

Unlabelled messages never reach 98%: even where spaCy and rVSS agree and the score is >= 0.99 the estimate is
96.0% (92.7%-98.3%). They are the messages the earlier rounds left without a label, harder than the rest; they all go to Codex.

## Population and circuits

| Item | What |
| --- | --- |
| Labels | `readLabels(webmeet-dataset/syntactic)`, dataset at commit `e23c423`; messages found by text. Codex pass 3 (dataset `6e49a6a`, published during this run) has since labelled 154 of the unlabelled messages (137 written, 17 judged) |
| spaCy circuit | the newest spaCy writer: commit `3f13f69` (no change to `strategies/spacy` since) on the `en_core_web_trf` 3.8.0 parses made at `0f20f16` (`.local-data/rvss/spacy-run-0f20f16/rewritten-3f13f69.jsonl`, and `spacy-run-new-3f13f69/run.jsonl` for the newer messages); every population message has a valid one |
| rVSS circuit | model `vsa2k2hmm-a19b` (`.local-data/rvss/model/current`), beam 4 as its `reading.json` says, decoded on the CPU with `strategies/rvss/model/decode.py` (2-3 workers), chunk by chunk (`decode-chunks.sh`) |
| Agree | spaCy's and rVSS's circuits have the same core (`normalForm`); a missing or invalid rVSS circuit disagrees |
| Score | the verifier `.local-data/verifier/models/final/` (`tests/benchmark/syntax/verifier/score.py`, GPU through `tools/gpu-run.sh`): 152,503 spaCy circuits, 37,034 agreement labels that differ from spaCy, 3,000 rVSS circuits of the sample |
| Verifier training overlap | 1,242 population texts have some judged circuit in the verifier's training data (another circuit of the same text); 24 of them are in the sample |
| Cell sizes | rVSS had decoded 19,800 of the 152,503 messages when these tables were made (a random subset of every score bin x state group); the cell sizes where spaCy and rVSS agree or disagree are estimated from them, and that uncertainty is inside the intervals. |

## Sample

| Item | What |
| --- | --- |
| Strata | 11 score bins (edges 0, 0.5, 0.8, 0.9, 0.95, 0.97, 0.98, 0.985, 0.99, 0.995, 0.998, 1) x agree / disagree x state (unlabelled; agreement label = spaCy's circuit; other agreement label): 66 cells |
| Allocation | per bin a share growing towards the top bins (weights 0.8 to 1.4), split inside a bin by the square root of the cell sizes, at least 15 rows per cell |
| Two phases | `order.mjs` gave every message a random rank (sha256 of seed and text); rVSS first decoded the 600 first of every bin x state group (19,800 messages), and a cell's sample is the first rows by rank that fall into it: a simple random sample of the cell |
| Weights | cell size / rows judged in the cell (`calibrate.py`); the plan with the estimated sizes is `strata.json`, the rows `sample.jsonl` |
| Judge | `node tests/benchmark/syntax/codex/judge-batch.mjs <part> --mode full --rows 150` (gpt-6.2-sol, medium effort), 21 parts of 143 rows, 4 at a time; accepted = L8 |
| Verdicts | `parts/*.verdicts.jsonl` (with corrected circuits for rejections, checked by `validateSyntax`); grades: L1 83, L2 6, L3 221, L4 11, L5 3, L6 36, L8 2636 |
| No verdict | 6 rows got no valid verdict after two tries each (a rejection whose correction failed `validateSyntax`); they count as rejected |

## Estimates

A cell's share accepted has the Jeffreys posterior Beta(a + 1/2, n - a + 1/2); a union of cells (a rule) has the share
sum(N_c p_c) / sum(N_c). Estimates are posterior means; intervals come from 20,000 draws (2.5% and 97.5%); the
one-sided lower bound is the 5% quantile. Rules are unions of whole cells, so their thresholds lie on the bin edges.

### Reliability: all spaCy circuits of the population

| Score bin | Mean score | Population | Judged | Accepted (weighted share, 95%) |
| --- | --- | --- | --- | --- |
| 0.000-0.500 | 0.176 | 14,936 | 187 | 39.7% (32.4%-47.6%) |
| 0.500-0.800 | 0.680 | 8,898 | 188 | 70.8% (63.8%-77.5%) |
| 0.800-0.900 | 0.859 | 8,679 | 231 | 76.7% (70.8%-82.3%) |
| 0.900-0.950 | 0.930 | 12,117 | 230 | 83.8% (78.8%-88.4%) |
| 0.950-0.970 | 0.961 | 11,819 | 276 | 87.7% (83.7%-91.2%) |
| 0.970-0.980 | 0.976 | 10,804 | 299 | 89.8% (86.2%-92.9%) |
| 0.980-0.985 | 0.983 | 8,023 | 300 | 91.4% (88.0%-94.2%) |
| 0.985-0.990 | 0.988 | 13,927 | 323 | 91.3% (88.2%-94.0%) |
| 0.990-0.995 | 0.993 | 21,245 | 322 | 95.6% (93.4%-97.4%) |
| 0.995-0.998 | 0.997 | 22,342 | 324 | 95.0% (92.6%-97.0%) |
| 0.998-1.000 | 0.999 | 19,713 | 322 | 98.0% (96.5%-99.1%) |

### Reliability: spaCy and rVSS agree

| Score bin | Mean score | Population | Judged | Accepted (weighted share, 95%) |
| --- | --- | --- | --- | --- |
| 0.000-0.500 | 0.213 | 4,134 | 77 | 59.6% (47.9%-70.8%) |
| 0.500-0.800 | 0.680 | 4,232 | 96 | 86.0% (78.1%-92.4%) |
| 0.800-0.900 | 0.859 | 4,728 | 128 | 83.7% (76.5%-89.8%) |
| 0.900-0.950 | 0.930 | 7,303 | 132 | 90.7% (85.3%-95.2%) |
| 0.950-0.970 | 0.961 | 7,684 | 163 | 94.4% (90.4%-97.3%) |
| 0.970-0.980 | 0.976 | 7,017 | 177 | 94.1% (90.4%-97.0%) |
| 0.980-0.985 | 0.983 | 5,575 | 185 | 92.4% (88.5%-95.6%) |
| 0.985-0.990 | 0.988 | 9,760 | 199 | 94.5% (91.2%-97.1%) |
| 0.990-0.995 | 0.993 | 15,615 | 204 | 98.8% (96.9%-99.8%) |
| 0.995-0.998 | 0.997 | 16,619 | 207 | 97.1% (94.5%-98.8%) |
| 0.998-1.000 | 0.999 | 16,590 | 225 | 98.9% (97.3%-99.7%) |

### Reliability: spaCy and rVSS disagree

| Score bin | Mean score | Population | Judged | Accepted (weighted share, 95%) |
| --- | --- | --- | --- | --- |
| 0.000-0.500 | 0.145 | 10,802 | 110 | 32.1% (23.0%-42.0%) |
| 0.500-0.800 | 0.679 | 4,666 | 92 | 57.0% (45.9%-67.9%) |
| 0.800-0.900 | 0.858 | 3,951 | 103 | 68.3% (58.2%-77.8%) |
| 0.900-0.950 | 0.929 | 4,814 | 98 | 73.3% (63.6%-82.2%) |
| 0.950-0.970 | 0.961 | 4,135 | 113 | 75.2% (66.5%-83.2%) |
| 0.970-0.980 | 0.975 | 3,787 | 122 | 81.7% (73.9%-88.5%) |
| 0.980-0.985 | 0.983 | 2,448 | 115 | 89.0% (82.3%-94.2%) |
| 0.985-0.990 | 0.988 | 4,167 | 124 | 83.6% (76.3%-89.9%) |
| 0.990-0.995 | 0.993 | 5,630 | 118 | 86.8% (79.9%-92.4%) |
| 0.995-0.998 | 0.997 | 5,723 | 117 | 89.1% (82.8%-94.2%) |
| 0.998-1.000 | 0.999 | 3,123 | 97 | 93.5% (87.9%-97.4%) |

### Reliability: unlabelled messages

| Score bin | Mean score | Population | Judged | Accepted (weighted share, 95%) |
| --- | --- | --- | --- | --- |
| 0.000-0.500 | 0.132 | 13,154 | 120 | 37.2% (29.0%-46.0%) |
| 0.500-0.800 | 0.678 | 6,891 | 106 | 66.2% (57.5%-74.6%) |
| 0.800-0.900 | 0.857 | 6,063 | 122 | 69.8% (61.7%-77.5%) |
| 0.900-0.950 | 0.929 | 7,179 | 109 | 76.6% (68.6%-83.9%) |
| 0.950-0.970 | 0.961 | 6,022 | 119 | 83.0% (76.2%-88.9%) |
| 0.970-0.980 | 0.976 | 5,259 | 126 | 82.9% (76.0%-88.8%) |
| 0.980-0.985 | 0.983 | 3,602 | 122 | 85.4% (78.7%-91.0%) |
| 0.985-0.990 | 0.988 | 5,823 | 126 | 85.5% (79.2%-91.0%) |
| 0.990-0.995 | 0.993 | 8,103 | 119 | 93.3% (88.5%-96.9%) |
| 0.995-0.998 | 0.997 | 6,891 | 109 | 88.8% (82.7%-93.8%) |
| 0.998-1.000 | 0.999 | 3,504 | 87 | 92.8% (86.9%-97.0%) |

### Reliability: agreement-labelled messages

| Score bin | Mean score | Population | Judged | Accepted (weighted share, 95%) |
| --- | --- | --- | --- | --- |
| 0.000-0.500 | 0.198 | 1,782 | 67 | 57.8% (46.9%-68.3%) |
| 0.500-0.800 | 0.681 | 2,007 | 82 | 86.7% (78.9%-92.8%) |
| 0.800-0.900 | 0.860 | 2,616 | 109 | 92.6% (86.9%-96.7%) |
| 0.900-0.950 | 0.930 | 4,938 | 121 | 94.3% (90.2%-97.3%) |
| 0.950-0.970 | 0.961 | 5,797 | 157 | 92.5% (88.4%-95.8%) |
| 0.970-0.980 | 0.976 | 5,545 | 173 | 96.3% (93.4%-98.4%) |
| 0.980-0.985 | 0.983 | 4,421 | 178 | 96.2% (93.2%-98.4%) |
| 0.985-0.990 | 0.988 | 8,104 | 197 | 95.4% (92.3%-97.7%) |
| 0.990-0.995 | 0.993 | 13,142 | 203 | 97.0% (94.8%-98.6%) |
| 0.995-0.998 | 0.997 | 15,451 | 215 | 97.8% (95.4%-99.3%) |
| 0.998-1.000 | 0.999 | 16,209 | 235 | 99.1% (97.7%-99.8%) |

### Groups

| Group | Population | Judged | Accepted (weighted share, 95%) |
| --- | --- | --- | --- |
| all | 152,503 | 3002 | 85.2% (84.1%-86.4%) |
| agree | 99,258 | 1793 | 93.6% (92.5%-94.6%) |
| disagree | 53,245 | 1209 | 69.7% (66.9%-72.6%) |
| unlabelled | 72,491 | 1265 | 73.9% (71.5%-76.2%) |
| agreement-same | 42,978 | 867 | 97.1% (96.1%-97.9%) |
| agreement-other | 37,034 | 870 | 93.8% (92.3%-95.1%) |
| agree unlabelled | 35,089 | 641 | 86.8% (84.2%-89.2%) |
| agree agreement-same | 38,631 | 640 | 98.1% (97.0%-98.8%) |
| agree agreement-other | 25,538 | 512 | 96.1% (94.5%-97.5%) |
| disagree unlabelled | 37,402 | 624 | 61.7% (57.8%-65.6%) |
| disagree agreement-same | 4,347 | 227 | 88.8% (84.7%-92.3%) |
| disagree agreement-other | 11,496 | 358 | 88.6% (85.4%-91.4%) |

### Monotone calibration of the score

Isotonic regression (weighted pool-adjacent-violators):

| Score | all | agree | disagree |
| --- | --- | --- | --- |
| 0.3 | 52.6% | 79.7% | 44.9% |
| 0.5 | 72.0% | 86.2% | 56.6% |
| 0.8 | 72.0% | 86.5% | 62.4% |
| 0.9 | 83.2% | 87.6% | 74.2% |
| 0.95 | 86.4% | 93.1% | 76.8% |
| 0.97 | 90.1% | 94.3% | 78.0% |
| 0.98 | 91.8% | 94.3% | 86.4% |
| 0.985 | 91.8% | 94.3% | 86.4% |
| 0.99 | 93.8% | 98.5% | 86.4% |
| 0.993 | 96.1% | 98.5% | 86.4% |
| 0.995 | 96.1% | 98.5% | 90.2% |
| 0.997 | 96.6% | 98.5% | 92.8% |
| 0.998 | 98.1% | 99.3% | 92.8% |
| 0.999 | 98.2% | 99.3% | 95.7% |

(The fitted curve is a step function; a value is the step that holds at that score.)

Platt (weighted logistic on logit(score), agree and state):

P(accepted) = sigmoid(0.057 + 0.317 logit(score) + 1.122 agree + 1.607 agreement-same + 0.968 agreement-other)

| Score | disagree, unlabelled | agree, unlabelled | agree, agreement-same | agree, agreement-other |
| --- | --- | --- | --- | --- |
| 0.5 | 51.4% | 76.5% | 94.2% | 89.5% |
| 0.8 | 62.2% | 83.5% | 96.2% | 93.0% |
| 0.9 | 68.0% | 86.7% | 97.0% | 94.5% |
| 0.95 | 72.9% | 89.2% | 97.6% | 95.6% |
| 0.97 | 76.1% | 90.7% | 98.0% | 96.3% |
| 0.98 | 78.4% | 91.8% | 98.2% | 96.7% |
| 0.99 | 82.0% | 93.3% | 98.6% | 97.3% |
| 0.995 | 85.0% | 94.6% | 98.9% | 97.9% |
| 0.999 | 90.4% | 96.7% | 99.3% | 98.7% |

The score helps, but most of the information is in agreement and in the state of the label: at the same score a
circuit both writers agree on and that an earlier agreement already chose is right far more often than an unlabelled
one where spaCy and rVSS disagree.

## Rules

| Rule | Labels without a judge (95%) | Judged | Estimated right (95%) | One-sided 95% lower bound |
| --- | --- | --- | --- | --- |
| A: agree, label = spaCy, score >= 0.9 | 36,014 (35,645-36,309) | 556 | 99.0% (98.0%-99.6%) | 98.2% |
| B: A, or agree, other label, score >= 0.99 | 51,283 (50,696-51,793) | 763 | 98.9% (98.0%-99.5%) | 98.2% |
| C: B, or disagree, any agreement label, score >= 0.995 | 56,124 (55,754-56,447) | 892 | 98.7% (97.9%-99.3%) | 98.0% |
| D: agree, label = spaCy, score >= 0.97 | 30,894 (30,552-31,173) | 455 | 99.1% (98.1%-99.8%) | 98.3% |
| E: agree, label = spaCy (any score) | 38,631 (38,258-38,931) | 640 | 98.1% (97.0%-98.8%) | 97.2% |
| F: agree, unlabelled, score >= 0.99 | 11,442 (11,001-11,868) | 178 | 96.0% (92.7%-98.3%) | 93.4% |
| G: agree, score >= 0.99 (any state) | 48,824 (48,119-49,466) | 636 | 98.2% (97.1%-99.1%) | 97.3% |

Best rules found by search (single threshold per group from the list of groups below, and a separate threshold for each
of the six agree x state groups, all 12^6 combinations):

| Target | Criterion | Rule | Labels without a judge | Estimated right (95%) | Lower bound |
| --- | --- | --- | --- | --- | --- |
| 0.98 | share | agree or agreement-same, score >= 0.99 | 50,504 | 98.1% (97.0%-98.9%) | 97.2% |
| 0.98 | lower5 | agree, agreement-same, score >= 0.9 | 36,014 | 99.0% (98.0%-99.6%) | 98.2% |
| 0.99 | share | agree, agreement-same, score >= 0.97 | 30,894 | 99.1% (98.1%-99.8%) | 98.3% |
| 0.99 lower5 | - | none | 0 | - | - |
| 0.98 | share per-group | agree unlabelled >= 0.99; agree agreement-same >= 0.8; agree agreement-other >= 0.99; disagree agreement-same >= 0.97; disagree agreement-other >= 0.995 | 70,595 | 98.0% (97.2%-98.7%) | 97.3% |
| 0.98 | lower5 per-group | agree agreement-same >= 0.9; agree agreement-other >= 0.99; disagree agreement-same >= 0.995; disagree agreement-other >= 0.995 | 56,124 | 98.7% (97.9%-99.3%) | 98.0% |
| 0.99 | share per-group | agree agreement-same >= 0.97; agree agreement-other >= 0.998; disagree agreement-other >= 0.998 | 36,308 | 99.0% (98.1%-99.7%) | 98.2% |
| 0.99 lower5 per-group | - | none | 0 | - | - |

**Recommended: rule B.** Label with spaCy's circuit, without a judge, the messages where spaCy and rVSS write the same
core and either the agreement label already is spaCy's circuit and the verifier scores it >= 0.9, or the agreement
label is another circuit and the score is >= 0.99. Estimated right 98.9% (98.0%-99.5%), lower bound 98.2%, on
51,283 messages; everything else (101,220) goes to Codex. For the second part the label changes
from the other strategies' circuit to spaCy's (which rVSS also wrote). Rule C adds the disagreeing messages with
an agreement label and a score >= 0.995 (4,842 more, 98.7% (97.9%-99.3%) overall); it rests on two small cells
chosen for their high estimates, so B is the safer choice. Before writing labels, a fresh check of about 300 random
messages from the rule's set would guard against the optimism of choosing among many rules on the same sample.

Full rule table (one threshold for a group):

| Rule | Labels without a judge | Share of population | Judged | Estimated right (95%) | One-sided 95% lower bound |
| --- | --- | --- | --- | --- | --- |
| any, score >= 0 | 152,503 | 100.0% | 3002 | 85.2% (84.1%-86.4%) | 84.3% |
| any, score >= 0.5 | 137,567 | 90.2% | 2815 | 90.2% (89.1%-91.2%) | 89.3% |
| any, score >= 0.8 | 128,669 | 84.4% | 2627 | 91.5% (90.5%-92.5%) | 90.7% |
| any, score >= 0.9 | 119,990 | 78.7% | 2396 | 92.6% (91.6%-93.6%) | 91.8% |
| any, score >= 0.95 | 107,873 | 70.7% | 2166 | 93.6% (92.6%-94.5%) | 92.8% |
| any, score >= 0.97 | 96,054 | 63.0% | 1890 | 94.3% (93.3%-95.2%) | 93.5% |
| any, score >= 0.98 | 85,250 | 55.9% | 1591 | 94.9% (93.9%-95.8%) | 94.0% |
| any, score >= 0.985 | 77,227 | 50.6% | 1291 | 95.3% (94.2%-96.3%) | 94.4% |
| any, score >= 0.99 | 63,300 | 41.5% | 968 | 96.2% (95.0%-97.2%) | 95.2% |
| any, score >= 0.995 | 42,055 | 27.6% | 646 | 96.4% (95.0%-97.6%) | 95.2% |
| any, score >= 0.998 | 19,713 | 12.9% | 322 | 98.0% (96.5%-99.1%) | 96.8% |
| agree, score >= 0 | 99,258 | 65.1% | 1793 | 93.6% (92.5%-94.6%) | 92.7% |
| agree, score >= 0.5 | 95,124 | 62.4% | 1716 | 95.1% (94.1%-95.9%) | 94.2% |
| agree, score >= 0.8 | 90,892 | 59.6% | 1620 | 95.5% (94.5%-96.4%) | 94.7% |
| agree, score >= 0.9 | 86,163 | 56.5% | 1492 | 96.1% (95.2%-97.0%) | 95.3% |
| agree, score >= 0.95 | 78,861 | 51.7% | 1360 | 96.6% (95.7%-97.4%) | 95.9% |
| agree, score >= 0.97 | 71,176 | 46.7% | 1197 | 96.9% (95.9%-97.7%) | 96.1% |
| agree, score >= 0.98 | 64,159 | 42.1% | 1020 | 97.2% (96.2%-98.0%) | 96.3% |
| agree, score >= 0.985 | 58,585 | 38.4% | 835 | 97.6% (96.6%-98.5%) | 96.8% |
| agree, score >= 0.99 | 48,824 | 32.0% | 636 | 98.2% (97.1%-99.1%) | 97.3% |
| agree, score >= 0.995 | 33,209 | 21.8% | 432 | 98.0% (96.5%-99.0%) | 96.8% |
| agree, score >= 0.998 | 16,590 | 10.9% | 225 | 98.9% (97.3%-99.7%) | 97.7% |
| agree, unlabelled, score >= 0 | 35,089 | 23.0% | 641 | 86.8% (84.2%-89.2%) | 84.6% |
| agree, unlabelled, score >= 0.5 | 31,954 | 21.0% | 598 | 89.8% (87.4%-92.1%) | 87.8% |
| agree, unlabelled, score >= 0.8 | 29,071 | 19.1% | 549 | 90.3% (87.8%-92.5%) | 88.3% |
| agree, unlabelled, score >= 0.9 | 26,272 | 17.2% | 490 | 91.7% (89.2%-93.9%) | 89.6% |
| agree, unlabelled, score >= 0.95 | 22,658 | 14.9% | 435 | 92.8% (90.3%-94.9%) | 90.8% |
| agree, unlabelled, score >= 0.97 | 19,407 | 12.7% | 373 | 92.8% (90.1%-95.0%) | 90.6% |
| agree, unlabelled, score >= 0.98 | 16,707 | 11.0% | 309 | 93.5% (90.6%-95.8%) | 91.2% |
| agree, unlabelled, score >= 0.985 | 14,732 | 9.7% | 245 | 94.8% (91.8%-97.1%) | 92.3% |
| agree, unlabelled, score >= 0.99 | 11,442 | 7.5% | 178 | 96.0% (92.7%-98.3%) | 93.4% |
| agree, unlabelled, score >= 0.995 | 6,391 | 4.2% | 111 | 94.6% (89.6%-98.0%) | 90.7% |
| agree, unlabelled, score >= 0.998 | 2,383 | 1.6% | 52 | 95.3% (88.3%-99.2%) | 89.7% |
| agree, agreement-same, score >= 0 | 38,631 | 25.3% | 640 | 98.1% (97.0%-98.8%) | 97.2% |
| agree, agreement-same, score >= 0.5 | 38,024 | 24.9% | 621 | 98.5% (97.5%-99.3%) | 97.7% |
| agree, agreement-same, score >= 0.8 | 37,167 | 24.4% | 594 | 98.7% (97.7%-99.4%) | 97.9% |
| agree, agreement-same, score >= 0.9 | 36,014 | 23.6% | 556 | 99.0% (98.0%-99.6%) | 98.2% |
| agree, agreement-same, score >= 0.95 | 33,736 | 22.1% | 513 | 99.0% (97.9%-99.7%) | 98.2% |
| agree, agreement-same, score >= 0.97 | 30,894 | 20.3% | 455 | 99.1% (98.1%-99.8%) | 98.3% |
| agree, agreement-same, score >= 0.98 | 28,187 | 18.5% | 391 | 99.1% (98.0%-99.8%) | 98.2% |
| agree, agreement-same, score >= 0.985 | 25,959 | 17.0% | 323 | 99.1% (97.9%-99.8%) | 98.1% |
| agree, agreement-same, score >= 0.99 | 22,114 | 14.5% | 251 | 99.1% (97.6%-99.8%) | 97.9% |
| agree, agreement-same, score >= 0.995 | 16,572 | 10.9% | 181 | 99.0% (97.2%-99.9%) | 97.6% |
| agree, agreement-same, score >= 0.998 | 10,453 | 6.9% | 108 | 99.5% (97.8%-100.0%) | 98.3% |
| agree, agreement-other, score >= 0 | 25,538 | 16.7% | 512 | 96.1% (94.5%-97.5%) | 94.8% |
| agree, agreement-other, score >= 0.5 | 25,147 | 16.5% | 497 | 96.4% (94.7%-97.7%) | 95.1% |
| agree, agreement-other, score >= 0.8 | 24,654 | 16.2% | 477 | 96.7% (95.0%-98.0%) | 95.3% |
| agree, agreement-other, score >= 0.9 | 23,877 | 15.7% | 446 | 96.7% (95.0%-98.0%) | 95.3% |
| agree, agreement-other, score >= 0.95 | 22,467 | 14.7% | 412 | 96.9% (95.2%-98.3%) | 95.5% |
| agree, agreement-other, score >= 0.97 | 20,875 | 13.7% | 369 | 97.3% (95.6%-98.6%) | 95.9% |
| agree, agreement-other, score >= 0.98 | 19,265 | 12.6% | 320 | 97.5% (95.7%-98.8%) | 96.0% |
| agree, agreement-other, score >= 0.985 | 17,894 | 11.7% | 267 | 97.8% (95.9%-99.1%) | 96.3% |
| agree, agreement-other, score >= 0.99 | 15,268 | 10.0% | 207 | 98.7% (96.8%-99.8%) | 97.2% |
| agree, agreement-other, score >= 0.995 | 10,246 | 6.7% | 140 | 98.5% (95.8%-99.8%) | 96.4% |
| agree, agreement-other, score >= 0.998 | 3,754 | 2.5% | 65 | 99.2% (96.2%-100.0%) | 97.1% |
| agree or agreement-same, score >= 0 | 103,605 | 67.9% | 2020 | 93.4% (92.3%-94.3%) | 92.5% |
| agree or agreement-same, score >= 0.5 | 99,220 | 65.1% | 1928 | 94.9% (93.9%-95.8%) | 94.1% |
| agree or agreement-same, score >= 0.8 | 94,804 | 62.2% | 1817 | 95.3% (94.4%-96.2%) | 94.5% |
| agree or agreement-same, score >= 0.9 | 89,896 | 58.9% | 1674 | 95.9% (95.0%-96.8%) | 95.2% |
| agree or agreement-same, score >= 0.95 | 82,191 | 53.9% | 1524 | 96.5% (95.6%-97.3%) | 95.7% |
| agree or agreement-same, score >= 0.97 | 74,012 | 48.5% | 1337 | 96.8% (95.8%-97.6%) | 96.0% |
| agree or agreement-same, score >= 0.98 | 66,572 | 43.7% | 1135 | 97.1% (96.1%-97.9%) | 96.3% |
| agree or agreement-same, score >= 0.985 | 60,764 | 39.8% | 928 | 97.5% (96.5%-98.4%) | 96.7% |
| agree or agreement-same, score >= 0.99 | 50,504 | 33.1% | 703 | 98.1% (97.0%-98.9%) | 97.2% |
| agree or agreement-same, score >= 0.995 | 34,168 | 22.4% | 474 | 98.0% (96.5%-99.0%) | 96.8% |
| agree or agreement-same, score >= 0.998 | 16,931 | 11.1% | 244 | 98.8% (97.3%-99.7%) | 97.7% |
| disagree, score >= 0 | 53,245 | 34.9% | 1209 | 69.7% (66.9%-72.6%) | 67.4% |
| disagree, score >= 0.5 | 42,443 | 27.8% | 1099 | 79.3% (76.7%-81.8%) | 77.1% |
| disagree, score >= 0.8 | 37,777 | 24.8% | 1007 | 82.1% (79.5%-84.5%) | 79.9% |
| disagree, score >= 0.9 | 33,827 | 22.2% | 904 | 83.7% (81.1%-86.2%) | 81.5% |
| disagree, score >= 0.95 | 29,012 | 19.0% | 806 | 85.4% (82.8%-87.9%) | 83.2% |
| disagree, score >= 0.97 | 24,878 | 16.3% | 693 | 87.1% (84.3%-89.6%) | 84.8% |
| disagree, score >= 0.98 | 21,091 | 13.8% | 571 | 88.0% (85.1%-90.7%) | 85.6% |
| disagree, score >= 0.985 | 18,642 | 12.2% | 456 | 87.9% (84.7%-90.9%) | 85.2% |
| disagree, score >= 0.99 | 14,476 | 9.5% | 332 | 89.2% (85.4%-92.4%) | 86.1% |
| disagree, score >= 0.995 | 8,846 | 5.8% | 214 | 90.6% (86.2%-94.3%) | 87.0% |
| disagree, score >= 0.998 | 3,123 | 2.0% | 97 | 93.5% (87.9%-97.4%) | 88.9% |

## rVSS circuits, for comparison

Judged: the agreeing rows (spaCy verdict) and 613 disagreeing rows (rVSS circuit judged).

| Group | Population (est.) | Judged | rVSS right (95%) | spaCy right, same rows (95%) |
| --- | --- | --- | --- | --- |
| all | 152,503 | 2406 | 87.5% (85.9%-89.0%) | 86.2% (84.6%-87.7%) |
| disagree | 53,245 | 613 | 74.9% (70.7%-78.9%) | 71.1% (67.1%-75.3%) |
| disagree, rVSS score in 0.000-0.500 | 8,708 | 74 | 41.7% (27.7%-56.4%) | 58.3% (45.3%-71.9%) |
| disagree, rVSS score in 0.500-0.800 | 5,331 | 49 | 68.7% (53.0%-81.6%) | 65.4% (49.4%-80.0%) |
| disagree, rVSS score in 0.800-0.900 | 2,986 | 37 | 78.0% (61.1%-90.4%) | 77.2% (58.4%-97.3%) |
| disagree, rVSS score in 0.900-0.950 | 4,390 | 46 | 83.5% (71.1%-94.3%) | 68.2% (52.2%-84.2%) |
| disagree, rVSS score in 0.950-0.970 | 4,443 | 53 | 84.2% (70.7%-95.6%) | 61.7% (46.3%-79.0%) |
| disagree, rVSS score in 0.970-0.980 | 4,822 | 56 | 80.1% (65.8%-92.0%) | 76.2% (61.6%-89.3%) |
| disagree, rVSS score in 0.980-0.985 | 3,185 | 40 | 82.4% (65.2%-95.7%) | 58.7% (40.5%-79.8%) |
| disagree, rVSS score in 0.985-0.990 | 5,169 | 68 | 76.1% (63.3%-87.7%) | 71.8% (58.4%-85.4%) |
| disagree, rVSS score in 0.990-0.995 | 4,159 | 58 | 86.3% (77.3%-94.1%) | 87.6% (78.8%-95.0%) |
| disagree, rVSS score in 0.995-0.998 | 7,309 | 93 | 90.0% (83.2%-96.2%) | 83.7% (75.0%-91.4%) |
| disagree, rVSS score in 0.998-1.000 | 2,742 | 39 | 83.0% (67.6%-96.3%) | 82.7% (68.3%-96.0%) |

Where they disagree, the circuit the verifier scores higher is right in 80.0% (76.1%-84.0%); at least one of the two is right in 87.2% (83.7%-90.6%).


| rVSS rule: agree, or disagree and rVSS score >= t | Population (est.) | rVSS right among the disagreeing ones (95%) |
| --- | --- | --- |
| disagree, rVSS score >= 0.9 | 36,219 | 83.6% (79.5%-87.4%) (n=453) |
| disagree, rVSS score >= 0.95 | 31,829 | 83.6% (79.3%-87.7%) (n=407) |
| disagree, rVSS score >= 0.98 | 22,564 | 84.2% (79.3%-88.8%) (n=298) |
| disagree, rVSS score >= 0.99 | 14,211 | 87.6% (82.3%-92.2%) (n=190) |
| disagree, rVSS score >= 0.995 | 10,051 | 88.1% (81.4%-94.1%) (n=132) |

Weighted AUC of the verifier score on the judged spaCy circuits: 0.826

## Cells

| Score bin | Agree | State | Population | Judged | Accepted | Share (95%) |
| --- | --- | --- | --- | --- | --- | --- |
| 0.000-0.500 | agree | unlabelled | 3,135 | 43 | 24 | 55.7% (41.1%-69.7%) |
| 0.000-0.500 | agree | agreement-same | 608 | 19 | 13 | 67.6% (46.2%-85.7%) |
| 0.000-0.500 | agree | agreement-other | 391 | 15 | 12 | 78.1% (55.4%-94.0%) |
| 0.000-0.500 | disagree | unlabelled | 10,019 | 77 | 24 | 31.4% (21.8%-42.0%) |
| 0.000-0.500 | disagree | agreement-same | 250 | 15 | 8 | 53.0% (29.0%-76.0%) |
| 0.000-0.500 | disagree | agreement-other | 533 | 18 | 6 | 34.1% (14.9%-56.3%) |
| 0.500-0.800 | agree | unlabelled | 2,883 | 49 | 42 | 85.0% (74.2%-93.3%) |
| 0.500-0.800 | agree | agreement-same | 857 | 27 | 25 | 91.1% (78.4%-98.4%) |
| 0.500-0.800 | agree | agreement-other | 493 | 20 | 17 | 83.3% (65.0%-95.6%) |
| 0.500-0.800 | disagree | unlabelled | 4,008 | 57 | 30 | 52.7% (40.0%-65.3%) |
| 0.500-0.800 | disagree | agreement-same | 184 | 15 | 11 | 71.8% (48.6%-90.3%) |
| 0.500-0.800 | disagree | agreement-other | 473 | 20 | 18 | 88.1% (71.6%-97.8%) |
| 0.800-0.900 | agree | unlabelled | 2,799 | 59 | 46 | 77.5% (66.3%-86.9%) |
| 0.800-0.900 | agree | agreement-same | 1,152 | 38 | 35 | 91.0% (80.3%-97.8%) |
| 0.800-0.900 | agree | agreement-other | 777 | 31 | 30 | 95.3% (86.0%-99.7%) |
| 0.800-0.900 | disagree | unlabelled | 3,264 | 63 | 40 | 63.3% (51.2%-74.7%) |
| 0.800-0.900 | disagree | agreement-same | 180 | 15 | 15 | 96.9% (84.8%-100.0%) |
| 0.800-0.900 | disagree | agreement-other | 507 | 25 | 23 | 90.4% (76.6%-98.3%) |
| 0.900-0.950 | agree | unlabelled | 3,613 | 55 | 47 | 84.8% (74.6%-92.8%) |
| 0.900-0.950 | agree | agreement-same | 2,279 | 43 | 43 | 98.8% (94.1%-100.0%) |
| 0.900-0.950 | agree | agreement-other | 1,411 | 34 | 32 | 92.8% (82.4%-98.7%) |
| 0.900-0.950 | disagree | unlabelled | 3,566 | 54 | 37 | 68.2% (55.5%-79.7%) |
| 0.900-0.950 | disagree | agreement-same | 402 | 18 | 15 | 81.6% (61.8%-95.1%) |
| 0.900-0.950 | disagree | agreement-other | 846 | 26 | 24 | 90.7% (77.6%-98.4%) |
| 0.950-0.970 | agree | unlabelled | 3,252 | 62 | 58 | 92.9% (85.4%-97.8%) |
| 0.950-0.970 | agree | agreement-same | 2,841 | 58 | 57 | 97.5% (92.3%-99.8%) |
| 0.950-0.970 | agree | agreement-other | 1,591 | 43 | 40 | 92.0% (82.3%-98.0%) |
| 0.950-0.970 | disagree | unlabelled | 2,770 | 57 | 41 | 71.5% (59.4%-82.3%) |
| 0.950-0.970 | disagree | agreement-same | 495 | 24 | 20 | 82.0% (65.2%-94.1%) |
| 0.950-0.970 | disagree | agreement-other | 870 | 32 | 27 | 83.4% (69.4%-93.8%) |
| 0.970-0.980 | agree | unlabelled | 2,700 | 64 | 57 | 88.5% (79.7%-94.9%) |
| 0.970-0.980 | agree | agreement-same | 2,707 | 64 | 64 | 99.2% (96.2%-100.0%) |
| 0.970-0.980 | agree | agreement-other | 1,610 | 49 | 47 | 95.0% (87.6%-99.1%) |
| 0.970-0.980 | disagree | unlabelled | 2,559 | 62 | 48 | 77.0% (65.8%-86.5%) |
| 0.970-0.980 | disagree | agreement-same | 423 | 25 | 24 | 94.2% (82.8%-99.6%) |
| 0.970-0.980 | disagree | agreement-other | 805 | 35 | 32 | 90.2% (78.7%-97.5%) |
| 0.980-0.985 | agree | unlabelled | 1,975 | 64 | 54 | 83.9% (74.2%-91.7%) |
| 0.980-0.985 | agree | agreement-same | 2,228 | 68 | 68 | 99.3% (96.4%-100.0%) |
| 0.980-0.985 | agree | agreement-other | 1,371 | 53 | 50 | 93.5% (85.3%-98.4%) |
| 0.980-0.985 | disagree | unlabelled | 1,627 | 58 | 51 | 87.3% (77.8%-94.4%) |
| 0.980-0.985 | disagree | agreement-same | 234 | 22 | 22 | 97.8% (89.2%-100.0%) |
| 0.980-0.985 | disagree | agreement-other | 588 | 35 | 32 | 90.3% (78.8%-97.5%) |
| 0.985-0.990 | agree | unlabelled | 3,290 | 67 | 61 | 90.4% (82.6%-96.2%) |
| 0.985-0.990 | agree | agreement-same | 3,844 | 72 | 72 | 99.3% (96.6%-100.0%) |
| 0.985-0.990 | agree | agreement-other | 2,626 | 60 | 56 | 92.6% (84.9%-97.6%) |
| 0.985-0.990 | disagree | unlabelled | 2,533 | 59 | 47 | 79.2% (68.2%-88.4%) |
| 0.985-0.990 | disagree | agreement-same | 500 | 26 | 25 | 94.4% (83.4%-99.6%) |
| 0.985-0.990 | disagree | agreement-other | 1,134 | 39 | 35 | 88.7% (77.5%-96.4%) |
| 0.990-0.995 | agree | unlabelled | 5,051 | 67 | 66 | 97.8% (93.2%-99.8%) |
| 0.990-0.995 | agree | agreement-same | 5,543 | 70 | 70 | 99.3% (96.5%-100.0%) |
| 0.990-0.995 | agree | agreement-other | 5,022 | 67 | 67 | 99.3% (96.3%-100.0%) |
| 0.990-0.995 | disagree | unlabelled | 3,052 | 52 | 45 | 85.9% (75.3%-93.9%) |
| 0.990-0.995 | disagree | agreement-same | 720 | 25 | 23 | 90.4% (76.6%-98.3%) |
| 0.990-0.995 | disagree | agreement-other | 1,857 | 41 | 36 | 87.0% (75.4%-95.2%) |
| 0.995-0.998 | agree | unlabelled | 4,008 | 59 | 56 | 94.2% (87.1%-98.5%) |
| 0.995-0.998 | agree | agreement-same | 6,119 | 73 | 72 | 98.0% (93.9%-99.9%) |
| 0.995-0.998 | agree | agreement-other | 6,493 | 75 | 74 | 98.0% (94.0%-99.9%) |
| 0.995-0.998 | disagree | unlabelled | 2,883 | 50 | 41 | 81.3% (70.0%-90.8%) |
| 0.995-0.998 | disagree | agreement-same | 617 | 23 | 23 | 97.9% (89.8%-100.0%) |
| 0.995-0.998 | disagree | agreement-other | 2,222 | 44 | 43 | 96.7% (90.0%-99.7%) |
| 0.998-1.000 | agree | unlabelled | 2,383 | 52 | 50 | 95.3% (88.3%-99.2%) |
| 0.998-1.000 | agree | agreement-same | 10,453 | 108 | 108 | 99.5% (97.8%-100.0%) |
| 0.998-1.000 | agree | agreement-other | 3,754 | 65 | 65 | 99.2% (96.2%-100.0%) |
| 0.998-1.000 | disagree | unlabelled | 1,121 | 35 | 31 | 87.6% (75.3%-96.0%) |
| 0.998-1.000 | disagree | agreement-same | 342 | 19 | 19 | 97.5% (87.7%-100.0%) |
| 0.998-1.000 | disagree | agreement-other | 1,660 | 43 | 42 | 96.6% (89.7%-99.8%) |

## Files

| File | What |
| --- | --- |
| `tests/benchmark/syntax/calibrate/population.mjs` | the population, spaCy's circuit, rVSS inputs |
| `order.mjs`, `decode-chunks.sh` | the random order and the chunked rVSS decode (resumable) |
| `join.mjs` | joins circuits and scores into `.local-data/calibrate/messages.jsonl` |
| `sample.mjs`, `sample-rvss.mjs` | the stratified sample and the rVSS comparison rows |
| `judge-all.sh` | Codex on all parts, 4 at a time |
| `calibrate.py`, `report.py` | the estimates (`calibration.md`, `calibration.json`) and this page |
| `parts/`, `parts-rvss/` | the judged parts and Codex's verdicts (not published anywhere) |

Reproduce: `node tests/benchmark/syntax/calibrate/population.mjs`; score `.local-data/calibrate/score-in-spacy-label.jsonl`
with the verifier; `node order.mjs`; `decode-chunks.sh 3`; `node join.mjs messages`; `node sample.mjs --parts 21`;
`judge-all.sh`; `node sample-rvss.mjs`; `judge-all.sh <parts-rvss>`; `node join.mjs rvss` and score it;
`calibrate.py`; `report.py`.
