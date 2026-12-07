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
| spaCy and rVSS agree (same core) | 98,381 messages (64.5%) |
| spaCy circuits right, whole population | 85.2% (84.0%-86.3%) |
| Right when spaCy and rVSS agree / disagree | 93.5% (92.5%-94.5%) / 69.9% (67.2%-72.8%) |
| Unlabelled / agreement label = spaCy / other agreement label | 73.7% (71.4%-76.0%) / 97.1% (96.1%-98.0%) / 93.8% (92.3%-95.1%) |
| Verifier AUC on the judged sample (weighted) | 0.825 |
| Rule for >= 98% | **spaCy and rVSS agree, and either the agreement label already is spaCy's circuit and the score is >= 0.9, or the label is another circuit and the score is >= 0.99** (rule B) |
| What rule B labels without a judge | 51,231 messages, estimated right 98.9% (98.0%-99.5%), one-sided 95% lower bound 98.2% |
| Left for Codex | 101,272, among them all 72,491 unlabelled messages |
| Rule for >= 99% | no rule reaches 99% with a 95% lower bound; rule D (agree, label = spaCy, score >= 0.97) estimates 99.1% (98.0%-99.8%) on 30,795 messages |
| Codex | 3,657 rows sent in 52 calls (3,032 spaCy circuits + 625 rVSS circuits, retries included), about 29 minutes of wall time at 4 parallel |

Unlabelled messages never reach 98%: even where spaCy and rVSS agree and the score is >= 0.99 the estimate is
95.9% (92.5%-98.3%). They are the messages the earlier rounds left without a label, harder than the rest; they all go to Codex.

## Population and circuits

| Item | What |
| --- | --- |
| Labels | `readLabels(webmeet-dataset/syntax/train)`, dataset at commit `e23c423`; messages found by text. Codex pass 3 (dataset `6e49a6a`, published during this run) has since labelled 154 of the unlabelled messages (137 written, 17 judged) |
| spaCy circuit | the newest spaCy writer: commit `3f13f69` (no change to `strategies/spacy` since) on the `en_core_web_trf` 3.8.0 parses made at `0f20f16` (`$SOP_NLU_LOCAL_DATA/rvss/spacy-run-0f20f16/rewritten-3f13f69.jsonl`, and `spacy-run-new-3f13f69/run.jsonl` for the newer messages); every population message has a valid one |
| rVSS circuit | model `vsa2k2hmm-a19b` (`$SOP_NLU_LOCAL_DATA/rvss/model/current`), beam 4 as its `reading.json` says, decoded on the CPU with `strategies/rvss/model/decode.py` (2-3 workers), chunk by chunk (`decode-chunks.sh`), about 2 h 50 min for all; 152,235 valid circuits, 260 invalid, 8 without a circuit |
| Agree | spaCy's and rVSS's circuits have the same core (`normalForm`); a missing or invalid rVSS circuit disagrees |
| Score | the verifier `$SOP_NLU_LOCAL_DATA/verifier/models/final/` (`tests/benchmark/syntax/verifier/score.py`, GPU through `tools/gpu-run.sh`): 152,503 spaCy circuits, 37,034 agreement labels that differ from spaCy, 3,000 rVSS circuits of the sample |
| Verifier training overlap | 1,242 population texts have some judged circuit in the verifier's training data (another circuit of the same text); 24 of them are in the sample |
| Cell sizes | rVSS decoded the whole population; the cell sizes are exact. |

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
| 0.000-0.500 | 0.143 | 14,936 | 187 | 40.0% (32.6%-47.8%) |
| 0.500-0.800 | 0.677 | 8,898 | 188 | 70.0% (63.1%-76.8%) |
| 0.800-0.900 | 0.858 | 8,679 | 231 | 76.4% (70.5%-82.0%) |
| 0.900-0.950 | 0.929 | 12,117 | 230 | 83.7% (78.6%-88.3%) |
| 0.950-0.970 | 0.961 | 11,819 | 276 | 87.6% (83.6%-91.1%) |
| 0.970-0.980 | 0.976 | 10,804 | 299 | 89.9% (86.4%-93.0%) |
| 0.980-0.985 | 0.983 | 8,023 | 300 | 91.3% (88.0%-94.2%) |
| 0.985-0.990 | 0.988 | 13,927 | 323 | 91.3% (88.2%-94.0%) |
| 0.990-0.995 | 0.993 | 21,245 | 322 | 95.4% (93.1%-97.2%) |
| 0.995-0.998 | 0.997 | 22,342 | 324 | 95.0% (92.7%-97.0%) |
| 0.998-1.000 | 0.999 | 19,713 | 322 | 98.0% (96.5%-99.0%) |

### Reliability: spaCy and rVSS agree

| Score bin | Mean score | Population | Judged | Accepted (weighted share, 95%) |
| --- | --- | --- | --- | --- |
| 0.000-0.500 | 0.184 | 4,308 | 77 | 59.4% (47.5%-70.6%) |
| 0.500-0.800 | 0.680 | 4,059 | 96 | 86.1% (78.4%-92.4%) |
| 0.800-0.900 | 0.859 | 4,519 | 128 | 83.9% (76.9%-90.0%) |
| 0.900-0.950 | 0.930 | 7,188 | 132 | 90.9% (85.4%-95.2%) |
| 0.950-0.970 | 0.961 | 7,595 | 163 | 94.4% (90.5%-97.3%) |
| 0.970-0.980 | 0.976 | 7,154 | 177 | 94.1% (90.3%-97.0%) |
| 0.980-0.985 | 0.983 | 5,468 | 185 | 92.4% (88.4%-95.6%) |
| 0.985-0.990 | 0.988 | 9,803 | 199 | 94.5% (91.2%-97.1%) |
| 0.990-0.995 | 0.993 | 15,146 | 204 | 98.8% (97.0%-99.8%) |
| 0.995-0.998 | 0.997 | 16,545 | 207 | 97.1% (94.5%-98.9%) |
| 0.998-1.000 | 0.999 | 16,596 | 225 | 98.9% (97.4%-99.7%) |

### Reliability: spaCy and rVSS disagree

| Score bin | Mean score | Population | Judged | Accepted (weighted share, 95%) |
| --- | --- | --- | --- | --- |
| 0.000-0.500 | 0.127 | 10,628 | 110 | 32.1% (23.1%-42.2%) |
| 0.500-0.800 | 0.675 | 4,839 | 92 | 56.6% (45.4%-67.5%) |
| 0.800-0.900 | 0.857 | 4,160 | 103 | 68.3% (58.4%-77.7%) |
| 0.900-0.950 | 0.928 | 4,929 | 98 | 73.1% (63.3%-82.0%) |
| 0.950-0.970 | 0.961 | 4,224 | 113 | 75.2% (66.2%-83.2%) |
| 0.970-0.980 | 0.975 | 3,650 | 122 | 81.8% (74.0%-88.5%) |
| 0.980-0.985 | 0.983 | 2,555 | 115 | 89.1% (82.5%-94.3%) |
| 0.985-0.990 | 0.988 | 4,124 | 124 | 83.5% (76.0%-89.9%) |
| 0.990-0.995 | 0.993 | 6,099 | 118 | 86.8% (79.8%-92.4%) |
| 0.995-0.998 | 0.997 | 5,797 | 117 | 89.2% (83.0%-94.2%) |
| 0.998-1.000 | 0.999 | 3,117 | 97 | 93.3% (87.8%-97.3%) |

### Reliability: unlabelled messages

| Score bin | Mean score | Population | Judged | Accepted (weighted share, 95%) |
| --- | --- | --- | --- | --- |
| 0.000-0.500 | 0.136 | 13,154 | 120 | 37.6% (29.4%-46.4%) |
| 0.500-0.800 | 0.676 | 6,891 | 106 | 65.2% (56.5%-73.6%) |
| 0.800-0.900 | 0.857 | 6,063 | 122 | 69.5% (61.2%-77.2%) |
| 0.900-0.950 | 0.928 | 7,179 | 109 | 76.3% (68.1%-83.6%) |
| 0.950-0.970 | 0.961 | 6,022 | 119 | 82.7% (75.9%-88.7%) |
| 0.970-0.980 | 0.975 | 5,259 | 126 | 83.1% (76.3%-88.9%) |
| 0.980-0.985 | 0.983 | 3,602 | 122 | 85.4% (78.6%-91.0%) |
| 0.985-0.990 | 0.988 | 5,823 | 126 | 85.5% (79.1%-90.9%) |
| 0.990-0.995 | 0.993 | 8,103 | 119 | 92.7% (87.7%-96.6%) |
| 0.995-0.998 | 0.997 | 6,891 | 109 | 88.8% (82.5%-93.7%) |
| 0.998-1.000 | 0.999 | 3,504 | 87 | 92.7% (86.7%-96.9%) |

### Reliability: agreement-labelled messages

| Score bin | Mean score | Population | Judged | Accepted (weighted share, 95%) |
| --- | --- | --- | --- | --- |
| 0.000-0.500 | 0.196 | 1,782 | 67 | 57.6% (46.7%-68.1%) |
| 0.500-0.800 | 0.681 | 2,007 | 82 | 86.7% (78.9%-92.7%) |
| 0.800-0.900 | 0.860 | 2,616 | 109 | 92.6% (87.1%-96.7%) |
| 0.900-0.950 | 0.930 | 4,938 | 121 | 94.4% (90.1%-97.4%) |
| 0.950-0.970 | 0.961 | 5,797 | 157 | 92.6% (88.5%-95.8%) |
| 0.970-0.980 | 0.976 | 5,545 | 173 | 96.4% (93.4%-98.4%) |
| 0.980-0.985 | 0.983 | 4,421 | 178 | 96.2% (93.2%-98.3%) |
| 0.985-0.990 | 0.988 | 8,104 | 197 | 95.4% (92.4%-97.7%) |
| 0.990-0.995 | 0.993 | 13,142 | 203 | 97.0% (94.7%-98.6%) |
| 0.995-0.998 | 0.997 | 15,451 | 215 | 97.8% (95.4%-99.3%) |
| 0.998-1.000 | 0.999 | 16,209 | 235 | 99.1% (97.7%-99.8%) |

### Groups

| Group | Population | Judged | Accepted (weighted share, 95%) |
| --- | --- | --- | --- |
| all | 152,503 | 3002 | 85.2% (84.0%-86.3%) |
| agree | 98,381 | 1793 | 93.5% (92.5%-94.5%) |
| disagree | 54,122 | 1209 | 69.9% (67.2%-72.8%) |
| unlabelled | 72,491 | 1265 | 73.7% (71.4%-76.0%) |
| agreement-same | 42,978 | 867 | 97.1% (96.1%-98.0%) |
| agreement-other | 37,034 | 870 | 93.8% (92.3%-95.1%) |
| agree unlabelled | 34,275 | 641 | 86.6% (84.0%-89.0%) |
| agree agreement-same | 38,546 | 640 | 98.1% (97.0%-98.9%) |
| agree agreement-other | 25,560 | 512 | 96.1% (94.4%-97.5%) |
| disagree unlabelled | 38,216 | 624 | 62.1% (58.4%-66.0%) |
| disagree agreement-same | 4,432 | 227 | 89.1% (85.2%-92.5%) |
| disagree agreement-other | 11,474 | 358 | 88.5% (85.3%-91.3%) |

### Monotone calibration of the score

Isotonic regression (weighted pool-adjacent-violators):

| Score | all | agree | disagree |
| --- | --- | --- | --- |
| 0.3 | 52.8% | 80.1% | 45.0% |
| 0.5 | 71.4% | 86.7% | 56.1% |
| 0.8 | 71.4% | 86.7% | 62.1% |
| 0.9 | 83.0% | 87.8% | 74.1% |
| 0.95 | 86.4% | 93.2% | 76.8% |
| 0.97 | 90.2% | 94.3% | 78.5% |
| 0.98 | 91.9% | 94.3% | 86.3% |
| 0.985 | 91.9% | 94.3% | 86.3% |
| 0.99 | 93.6% | 98.5% | 86.3% |
| 0.993 | 95.9% | 98.5% | 86.3% |
| 0.995 | 96.0% | 98.5% | 90.5% |
| 0.997 | 96.6% | 98.5% | 92.9% |
| 0.998 | 98.1% | 99.3% | 92.9% |
| 0.999 | 98.2% | 99.3% | 95.6% |

(The fitted curve is a step function; a value is the step that holds at that score.)

Platt (weighted logistic on logit(score), agree and state):

P(accepted) = sigmoid(0.055 + 0.318 logit(score) + 1.119 agree + 1.620 agreement-same + 0.966 agreement-other)

| Score | disagree, unlabelled | agree, unlabelled | agree, agreement-same | agree, agreement-other |
| --- | --- | --- | --- | --- |
| 0.5 | 51.4% | 76.4% | 94.2% | 89.5% |
| 0.8 | 62.1% | 83.4% | 96.2% | 93.0% |
| 0.9 | 68.0% | 86.7% | 97.0% | 94.5% |
| 0.95 | 72.9% | 89.2% | 97.7% | 95.6% |
| 0.97 | 76.1% | 90.7% | 98.0% | 96.2% |
| 0.98 | 78.4% | 91.8% | 98.3% | 96.7% |
| 0.99 | 82.0% | 93.3% | 98.6% | 97.3% |
| 0.995 | 85.0% | 94.6% | 98.9% | 97.9% |
| 0.999 | 90.4% | 96.7% | 99.3% | 98.7% |

The score helps, but most of the information is in agreement and in the state of the label: at the same score a
circuit both writers agree on and that an earlier agreement already chose is right far more often than an unlabelled
one where spaCy and rVSS disagree.

## Rules

| Rule | Labels without a judge (95%) | Judged | Estimated right (95%) | One-sided 95% lower bound |
| --- | --- | --- | --- | --- |
| A: agree, label = spaCy, score >= 0.9 | 35,947 (35,947-35,947) | 556 | 99.0% (97.9%-99.6%) | 98.1% |
| B: A, or agree, other label, score >= 0.99 | 51,231 (51,231-51,231) | 763 | 98.9% (98.0%-99.5%) | 98.2% |
| C: B, or disagree, any agreement label, score >= 0.995 | 56,096 (56,096-56,096) | 892 | 98.7% (97.9%-99.3%) | 98.0% |
| D: agree, label = spaCy, score >= 0.97 | 30,795 (30,795-30,795) | 455 | 99.1% (98.0%-99.8%) | 98.2% |
| E: agree, label = spaCy (any score) | 38,546 (38,546-38,546) | 640 | 98.1% (97.0%-98.9%) | 97.2% |
| F: agree, unlabelled, score >= 0.99 | 11,001 (11,001-11,001) | 178 | 95.9% (92.5%-98.3%) | 93.2% |
| G: agree, score >= 0.99 (any state) | 48,287 (48,287-48,287) | 636 | 98.2% (97.1%-99.1%) | 97.4% |

Best rules found by search: one threshold inside one of the groups of the full rule table below, or a separate threshold
(or none) for each of the six agree x state groups, all 12^6 combinations. Criterion `share`: the estimate reaches the
target; `lower5`: the one-sided 95% lower bound does. "agreement-same" = the agreement label is spaCy's circuit,
"agreement-other" = it is another circuit.

| Target | Criterion | Rule | Labels without a judge | Estimated right (95%) | Lower bound |
| --- | --- | --- | --- | --- | --- |
| 0.98 | share | agree or agreement-same, score >= 0.99 | 50,079 | 98.1% (97.0%-98.9%) | 97.2% |
| 0.98 | lower5 | agree, agreement-same, score >= 0.9 | 35,947 | 99.0% (97.9%-99.6%) | 98.1% |
| 0.99 | share | agree, agreement-same, score >= 0.97 | 30,795 | 99.1% (98.0%-99.8%) | 98.2% |
| 0.99 | lower5 | none | 0 | - | - |
| 0.98 | share per-group | agree unlabelled >= 0.99; agree agreement-same >= 0.8; agree agreement-other >= 0.99; disagree agreement-same >= 0.97; disagree agreement-other >= 0.995 | 70,128 | 98.0% (97.2%-98.7%) | 97.3% |
| 0.98 | lower5 per-group | agree agreement-same >= 0.9; agree agreement-other >= 0.99; disagree agreement-same >= 0.995; disagree agreement-other >= 0.995 | 56,096 | 98.7% (97.9%-99.3%) | 98.0% |
| 0.99 | share per-group | agree agreement-same >= 0.95; agree agreement-other >= 0.998 | 37,495 | 99.0% (98.0%-99.6%) | 98.2% |
| 0.99 | lower5 per-group | none | 0 | - | - |

**Recommended: rule B.** Label with spaCy's circuit, without a judge, the messages where spaCy and rVSS write the same
core and either the agreement label already is spaCy's circuit and the verifier scores it >= 0.9, or the agreement
label is another circuit and the score is >= 0.99. Estimated right 98.9% (98.0%-99.5%), lower bound 98.2%, on
51,231 messages; everything else (101,272) goes to Codex. For the second part the label changes
from the other strategies' circuit to spaCy's (which rVSS also wrote). Rule C adds the disagreeing messages with
an agreement label and a score >= 0.995 (4,865 more, 98.7% (97.9%-99.3%) overall); it rests on two small cells
chosen for their high estimates, so B is the safer choice. Before writing labels, a fresh check of about 300 random
messages from the rule's set would guard against the optimism of choosing among many rules on the same sample.

Full rule table (one threshold for a group):

| Rule | Labels without a judge | Share of population | Judged | Estimated right (95%) | One-sided 95% lower bound |
| --- | --- | --- | --- | --- | --- |
| any, score >= 0 | 152,503 | 100.0% | 3002 | 85.2% (84.0%-86.3%) | 84.2% |
| any, score >= 0.5 | 137,567 | 90.2% | 2815 | 90.1% (89.0%-91.1%) | 89.2% |
| any, score >= 0.8 | 128,669 | 84.4% | 2627 | 91.5% (90.4%-92.4%) | 90.6% |
| any, score >= 0.9 | 119,990 | 78.7% | 2396 | 92.5% (91.5%-93.5%) | 91.7% |
| any, score >= 0.95 | 107,873 | 70.7% | 2166 | 93.5% (92.6%-94.5%) | 92.7% |
| any, score >= 0.97 | 96,054 | 63.0% | 1890 | 94.3% (93.3%-95.2%) | 93.5% |
| any, score >= 0.98 | 85,250 | 55.9% | 1591 | 94.8% (93.8%-95.8%) | 94.0% |
| any, score >= 0.985 | 77,227 | 50.6% | 1291 | 95.2% (94.1%-96.2%) | 94.3% |
| any, score >= 0.99 | 63,300 | 41.5% | 968 | 96.1% (94.9%-97.1%) | 95.1% |
| any, score >= 0.995 | 42,055 | 27.6% | 646 | 96.4% (95.0%-97.6%) | 95.3% |
| any, score >= 0.998 | 19,713 | 12.9% | 322 | 98.0% (96.5%-99.0%) | 96.8% |
| agree, score >= 0 | 98,381 | 64.5% | 1793 | 93.5% (92.5%-94.5%) | 92.7% |
| agree, score >= 0.5 | 94,073 | 61.7% | 1716 | 95.1% (94.2%-96.0%) | 94.3% |
| agree, score >= 0.8 | 90,014 | 59.0% | 1620 | 95.5% (94.6%-96.4%) | 94.7% |
| agree, score >= 0.9 | 85,495 | 56.1% | 1492 | 96.1% (95.2%-97.0%) | 95.3% |
| agree, score >= 0.95 | 78,307 | 51.3% | 1360 | 96.6% (95.7%-97.4%) | 95.8% |
| agree, score >= 0.97 | 70,712 | 46.4% | 1197 | 96.9% (95.9%-97.7%) | 96.1% |
| agree, score >= 0.98 | 63,558 | 41.7% | 1020 | 97.2% (96.2%-98.0%) | 96.4% |
| agree, score >= 0.985 | 58,090 | 38.1% | 835 | 97.6% (96.6%-98.5%) | 96.8% |
| agree, score >= 0.99 | 48,287 | 31.7% | 636 | 98.2% (97.1%-99.1%) | 97.4% |
| agree, score >= 0.995 | 33,141 | 21.7% | 432 | 98.0% (96.5%-99.0%) | 96.8% |
| agree, score >= 0.998 | 16,596 | 10.9% | 225 | 98.9% (97.4%-99.7%) | 97.7% |
| agree, unlabelled, score >= 0 | 34,275 | 22.5% | 641 | 86.6% (84.0%-89.0%) | 84.4% |
| agree, unlabelled, score >= 0.5 | 30,963 | 20.3% | 598 | 89.9% (87.4%-92.1%) | 87.8% |
| agree, unlabelled, score >= 0.8 | 28,278 | 18.5% | 549 | 90.3% (87.8%-92.5%) | 88.2% |
| agree, unlabelled, score >= 0.9 | 25,653 | 16.8% | 490 | 91.6% (89.1%-93.9%) | 89.5% |
| agree, unlabelled, score >= 0.95 | 22,180 | 14.5% | 435 | 92.7% (90.2%-94.8%) | 90.6% |
| agree, unlabelled, score >= 0.97 | 19,015 | 12.5% | 373 | 92.7% (90.0%-94.9%) | 90.5% |
| agree, unlabelled, score >= 0.98 | 16,215 | 10.6% | 309 | 93.4% (90.5%-95.7%) | 91.0% |
| agree, unlabelled, score >= 0.985 | 14,257 | 9.3% | 245 | 94.7% (91.6%-97.1%) | 92.2% |
| agree, unlabelled, score >= 0.99 | 11,001 | 7.2% | 178 | 95.9% (92.5%-98.3%) | 93.2% |
| agree, unlabelled, score >= 0.995 | 6,346 | 4.2% | 111 | 94.6% (89.4%-98.0%) | 90.5% |
| agree, unlabelled, score >= 0.998 | 2,328 | 1.5% | 52 | 95.3% (88.3%-99.2%) | 89.8% |
| agree, agreement-same, score >= 0 | 38,546 | 25.3% | 640 | 98.1% (97.0%-98.9%) | 97.2% |
| agree, agreement-same, score >= 0.5 | 37,934 | 24.9% | 621 | 98.6% (97.5%-99.3%) | 97.7% |
| agree, agreement-same, score >= 0.8 | 37,073 | 24.3% | 594 | 98.7% (97.7%-99.4%) | 97.9% |
| agree, agreement-same, score >= 0.9 | 35,947 | 23.6% | 556 | 99.0% (97.9%-99.6%) | 98.1% |
| agree, agreement-same, score >= 0.95 | 33,663 | 22.1% | 513 | 99.0% (97.9%-99.7%) | 98.1% |
| agree, agreement-same, score >= 0.97 | 30,795 | 20.2% | 455 | 99.1% (98.0%-99.8%) | 98.2% |
| agree, agreement-same, score >= 0.98 | 28,068 | 18.4% | 391 | 99.1% (97.9%-99.8%) | 98.2% |
| agree, agreement-same, score >= 0.985 | 25,874 | 17.0% | 323 | 99.1% (97.8%-99.8%) | 98.1% |
| agree, agreement-same, score >= 0.99 | 22,002 | 14.4% | 251 | 99.1% (97.6%-99.8%) | 97.9% |
| agree, agreement-same, score >= 0.995 | 16,501 | 10.8% | 181 | 99.0% (97.2%-99.9%) | 97.6% |
| agree, agreement-same, score >= 0.998 | 10,436 | 6.8% | 108 | 99.5% (97.7%-100.0%) | 98.3% |
| agree, agreement-other, score >= 0 | 25,560 | 16.8% | 512 | 96.1% (94.4%-97.5%) | 94.8% |
| agree, agreement-other, score >= 0.5 | 25,176 | 16.5% | 497 | 96.4% (94.7%-97.7%) | 95.0% |
| agree, agreement-other, score >= 0.8 | 24,663 | 16.2% | 477 | 96.7% (95.0%-98.0%) | 95.3% |
| agree, agreement-other, score >= 0.9 | 23,895 | 15.7% | 446 | 96.7% (95.0%-98.0%) | 95.3% |
| agree, agreement-other, score >= 0.95 | 22,464 | 14.7% | 412 | 97.0% (95.2%-98.3%) | 95.6% |
| agree, agreement-other, score >= 0.97 | 20,902 | 13.7% | 369 | 97.3% (95.5%-98.6%) | 95.9% |
| agree, agreement-other, score >= 0.98 | 19,275 | 12.6% | 320 | 97.5% (95.7%-98.8%) | 96.0% |
| agree, agreement-other, score >= 0.985 | 17,959 | 11.8% | 267 | 97.8% (95.9%-99.1%) | 96.3% |
| agree, agreement-other, score >= 0.99 | 15,284 | 10.0% | 207 | 98.7% (96.8%-99.8%) | 97.2% |
| agree, agreement-other, score >= 0.995 | 10,294 | 6.8% | 140 | 98.5% (95.8%-99.8%) | 96.4% |
| agree, agreement-other, score >= 0.998 | 3,832 | 2.5% | 65 | 99.3% (96.3%-100.0%) | 97.1% |
| agree or agreement-same, score >= 0 | 102,813 | 67.4% | 2020 | 93.4% (92.3%-94.3%) | 92.5% |
| agree or agreement-same, score >= 0.5 | 98,259 | 64.4% | 1928 | 95.0% (94.0%-95.8%) | 94.2% |
| agree or agreement-same, score >= 0.8 | 94,020 | 61.7% | 1817 | 95.4% (94.4%-96.2%) | 94.6% |
| agree or agreement-same, score >= 0.9 | 89,295 | 58.6% | 1674 | 96.0% (95.0%-96.8%) | 95.2% |
| agree or agreement-same, score >= 0.95 | 81,710 | 53.6% | 1524 | 96.5% (95.6%-97.3%) | 95.7% |
| agree or agreement-same, score >= 0.97 | 73,647 | 48.3% | 1337 | 96.8% (95.8%-97.6%) | 96.0% |
| agree or agreement-same, score >= 0.98 | 66,090 | 43.3% | 1135 | 97.1% (96.1%-97.9%) | 96.3% |
| agree or agreement-same, score >= 0.985 | 60,354 | 39.6% | 928 | 97.5% (96.5%-98.3%) | 96.7% |
| agree or agreement-same, score >= 0.99 | 50,079 | 32.8% | 703 | 98.1% (97.0%-98.9%) | 97.2% |
| agree or agreement-same, score >= 0.995 | 34,171 | 22.4% | 474 | 98.0% (96.6%-99.0%) | 96.8% |
| agree or agreement-same, score >= 0.998 | 16,955 | 11.1% | 244 | 98.9% (97.4%-99.7%) | 97.7% |
| disagree, score >= 0 | 54,122 | 35.5% | 1209 | 69.9% (67.2%-72.8%) | 67.6% |
| disagree, score >= 0.5 | 43,494 | 28.5% | 1099 | 79.2% (76.6%-81.7%) | 77.0% |
| disagree, score >= 0.8 | 38,655 | 25.3% | 1007 | 82.0% (79.4%-84.4%) | 79.8% |
| disagree, score >= 0.9 | 34,495 | 22.6% | 904 | 83.7% (81.0%-86.2%) | 81.4% |
| disagree, score >= 0.95 | 29,566 | 19.4% | 806 | 85.4% (82.8%-87.9%) | 83.2% |
| disagree, score >= 0.97 | 25,342 | 16.6% | 693 | 87.1% (84.3%-89.6%) | 84.8% |
| disagree, score >= 0.98 | 21,692 | 14.2% | 571 | 88.0% (85.0%-90.7%) | 85.5% |
| disagree, score >= 0.985 | 19,137 | 12.5% | 456 | 87.9% (84.6%-90.8%) | 85.1% |
| disagree, score >= 0.99 | 15,013 | 9.8% | 332 | 89.1% (85.3%-92.3%) | 86.0% |
| disagree, score >= 0.995 | 8,914 | 5.8% | 214 | 90.7% (86.2%-94.3%) | 87.0% |
| disagree, score >= 0.998 | 3,117 | 2.0% | 97 | 93.3% (87.8%-97.3%) | 88.8% |

## rVSS circuits, for comparison

Judged: the agreeing rows (spaCy verdict) and 613 disagreeing rows (rVSS circuit judged).

| Group | Population (est.) | Judged | rVSS right (95%) | spaCy right, same rows (95%) |
| --- | --- | --- | --- | --- |
| all | 152,503 | 2406 | 87.4% (85.8%-88.9%) | 86.1% (84.7%-87.7%) |
| disagree | 54,122 | 613 | 74.9% (70.9%-79.1%) | 71.4% (67.5%-75.4%) |
| disagree, rVSS score in 0.000-0.500 | 8,797 | 74 | 41.5% (28.3%-54.6%) | 58.8% (45.4%-72.2%) |
| disagree, rVSS score in 0.500-0.800 | 5,458 | 49 | 68.7% (53.9%-82.3%) | 65.2% (48.4%-80.3%) |
| disagree, rVSS score in 0.800-0.900 | 3,070 | 37 | 77.2% (61.5%-91.6%) | 78.0% (58.6%-97.2%) |
| disagree, rVSS score in 0.900-0.950 | 4,453 | 46 | 83.2% (71.3%-94.0%) | 68.4% (51.4%-84.5%) |
| disagree, rVSS score in 0.950-0.970 | 4,477 | 53 | 84.3% (70.6%-95.7%) | 62.2% (46.1%-80.8%) |
| disagree, rVSS score in 0.970-0.980 | 4,894 | 56 | 80.4% (66.7%-92.6%) | 76.2% (61.4%-89.4%) |
| disagree, rVSS score in 0.980-0.985 | 3,228 | 40 | 82.9% (66.0%-95.4%) | 59.1% (40.3%-79.7%) |
| disagree, rVSS score in 0.985-0.990 | 5,263 | 68 | 75.7% (63.2%-87.5%) | 71.9% (58.6%-85.5%) |
| disagree, rVSS score in 0.990-0.995 | 4,279 | 58 | 86.5% (77.6%-94.2%) | 87.9% (79.4%-95.0%) |
| disagree, rVSS score in 0.995-0.998 | 7,405 | 93 | 90.0% (82.7%-96.6%) | 83.5% (74.7%-91.4%) |
| disagree, rVSS score in 0.998-1.000 | 2,798 | 39 | 82.8% (67.0%-95.6%) | 82.6% (67.6%-96.0%) |

Where they disagree, the circuit the verifier scores higher is right in 80.1% (76.0%-83.8%); at least one of the two is right in 87.3% (83.6%-90.6%).


| rVSS rule: agree, or disagree and rVSS score >= t | Population (est.) | rVSS right among the disagreeing ones (95%) |
| --- | --- | --- |
| disagree, rVSS score >= 0.9 | 36,797 | 83.6% (79.3%-87.5%) (n=453) |
| disagree, rVSS score >= 0.95 | 32,344 | 83.6% (78.9%-87.7%) (n=407) |
| disagree, rVSS score >= 0.98 | 22,973 | 84.2% (79.2%-88.8%) (n=298) |
| disagree, rVSS score >= 0.99 | 14,482 | 87.6% (82.7%-92.2%) (n=190) |
| disagree, rVSS score >= 0.995 | 10,203 | 88.0% (81.5%-93.6%) (n=132) |

Weighted AUC of the verifier score on the judged spaCy circuits: 0.825

## Cells

| Score bin | Agree | State | Population | Judged | Accepted | Share (95%) |
| --- | --- | --- | --- | --- | --- | --- |
| 0.000-0.500 | agree | unlabelled | 3,312 | 43 | 24 | 55.7% (41.1%-69.8%) |
| 0.000-0.500 | agree | agreement-same | 612 | 19 | 13 | 67.4% (45.9%-85.4%) |
| 0.000-0.500 | agree | agreement-other | 384 | 15 | 12 | 78.0% (55.3%-93.9%) |
| 0.000-0.500 | disagree | unlabelled | 9,842 | 77 | 24 | 31.5% (21.8%-42.3%) |
| 0.000-0.500 | disagree | agreement-same | 246 | 15 | 8 | 53.1% (29.3%-76.4%) |
| 0.000-0.500 | disagree | agreement-other | 540 | 18 | 6 | 34.1% (15.3%-56.2%) |
| 0.500-0.800 | agree | unlabelled | 2,685 | 49 | 42 | 85.0% (74.2%-93.4%) |
| 0.500-0.800 | agree | agreement-same | 861 | 27 | 25 | 91.0% (78.1%-98.4%) |
| 0.500-0.800 | agree | agreement-other | 513 | 20 | 17 | 83.4% (64.9%-95.6%) |
| 0.500-0.800 | disagree | unlabelled | 4,206 | 57 | 30 | 52.5% (39.8%-65.0%) |
| 0.500-0.800 | disagree | agreement-same | 180 | 15 | 11 | 71.9% (48.0%-90.2%) |
| 0.500-0.800 | disagree | agreement-other | 453 | 20 | 18 | 88.1% (71.7%-97.8%) |
| 0.800-0.900 | agree | unlabelled | 2,625 | 59 | 46 | 77.5% (66.4%-87.1%) |
| 0.800-0.900 | agree | agreement-same | 1,126 | 38 | 35 | 91.1% (80.6%-97.8%) |
| 0.800-0.900 | agree | agreement-other | 768 | 31 | 30 | 95.3% (86.1%-99.7%) |
| 0.800-0.900 | disagree | unlabelled | 3,438 | 63 | 40 | 63.3% (51.4%-74.5%) |
| 0.800-0.900 | disagree | agreement-same | 206 | 15 | 15 | 96.8% (84.4%-100.0%) |
| 0.800-0.900 | disagree | agreement-other | 516 | 25 | 23 | 90.4% (76.4%-98.3%) |
| 0.900-0.950 | agree | unlabelled | 3,473 | 55 | 47 | 84.9% (74.4%-92.9%) |
| 0.900-0.950 | agree | agreement-same | 2,284 | 43 | 43 | 98.9% (94.4%-100.0%) |
| 0.900-0.950 | agree | agreement-other | 1,431 | 34 | 32 | 92.9% (82.3%-98.7%) |
| 0.900-0.950 | disagree | unlabelled | 3,706 | 54 | 37 | 68.2% (55.7%-79.8%) |
| 0.900-0.950 | disagree | agreement-same | 397 | 18 | 15 | 81.6% (61.9%-94.9%) |
| 0.900-0.950 | disagree | agreement-other | 826 | 26 | 24 | 90.7% (77.4%-98.4%) |
| 0.950-0.970 | agree | unlabelled | 3,165 | 62 | 58 | 92.8% (85.6%-97.8%) |
| 0.950-0.970 | agree | agreement-same | 2,868 | 58 | 57 | 97.4% (92.3%-99.8%) |
| 0.950-0.970 | agree | agreement-other | 1,562 | 43 | 40 | 92.0% (82.6%-98.1%) |
| 0.950-0.970 | disagree | unlabelled | 2,857 | 57 | 41 | 71.6% (59.3%-82.3%) |
| 0.950-0.970 | disagree | agreement-same | 468 | 24 | 20 | 82.0% (65.1%-94.2%) |
| 0.950-0.970 | disagree | agreement-other | 899 | 32 | 27 | 83.4% (68.9%-93.8%) |
| 0.970-0.980 | agree | unlabelled | 2,800 | 64 | 57 | 88.5% (79.8%-95.0%) |
| 0.970-0.980 | agree | agreement-same | 2,727 | 64 | 64 | 99.2% (96.1%-100.0%) |
| 0.970-0.980 | agree | agreement-other | 1,627 | 49 | 47 | 95.0% (87.6%-99.1%) |
| 0.970-0.980 | disagree | unlabelled | 2,459 | 62 | 48 | 77.0% (66.0%-86.5%) |
| 0.970-0.980 | disagree | agreement-same | 403 | 25 | 24 | 94.2% (82.8%-99.5%) |
| 0.970-0.980 | disagree | agreement-other | 788 | 35 | 32 | 90.3% (78.8%-97.6%) |
| 0.980-0.985 | agree | unlabelled | 1,958 | 64 | 54 | 83.8% (74.0%-91.5%) |
| 0.980-0.985 | agree | agreement-same | 2,194 | 68 | 68 | 99.3% (96.4%-100.0%) |
| 0.980-0.985 | agree | agreement-other | 1,316 | 53 | 50 | 93.5% (85.7%-98.4%) |
| 0.980-0.985 | disagree | unlabelled | 1,644 | 58 | 51 | 87.3% (77.6%-94.4%) |
| 0.980-0.985 | disagree | agreement-same | 268 | 22 | 22 | 97.9% (89.6%-100.0%) |
| 0.980-0.985 | disagree | agreement-other | 643 | 35 | 32 | 90.3% (79.0%-97.5%) |
| 0.985-0.990 | agree | unlabelled | 3,256 | 67 | 61 | 90.5% (82.7%-96.2%) |
| 0.985-0.990 | agree | agreement-same | 3,872 | 72 | 72 | 99.3% (96.6%-100.0%) |
| 0.985-0.990 | agree | agreement-other | 2,675 | 60 | 56 | 92.6% (84.8%-97.7%) |
| 0.985-0.990 | disagree | unlabelled | 2,567 | 59 | 47 | 79.2% (68.2%-88.4%) |
| 0.985-0.990 | disagree | agreement-same | 472 | 26 | 25 | 94.5% (83.6%-99.6%) |
| 0.985-0.990 | disagree | agreement-other | 1,085 | 39 | 35 | 88.7% (77.3%-96.4%) |
| 0.990-0.995 | agree | unlabelled | 4,655 | 67 | 66 | 97.8% (93.2%-99.8%) |
| 0.990-0.995 | agree | agreement-same | 5,501 | 70 | 70 | 99.3% (96.5%-100.0%) |
| 0.990-0.995 | agree | agreement-other | 4,990 | 67 | 67 | 99.3% (96.3%-100.0%) |
| 0.990-0.995 | disagree | unlabelled | 3,448 | 52 | 45 | 85.9% (75.3%-93.8%) |
| 0.990-0.995 | disagree | agreement-same | 762 | 25 | 23 | 90.4% (76.8%-98.3%) |
| 0.990-0.995 | disagree | agreement-other | 1,889 | 41 | 36 | 86.9% (75.1%-95.2%) |
| 0.995-0.998 | agree | unlabelled | 4,018 | 59 | 56 | 94.2% (87.0%-98.6%) |
| 0.995-0.998 | agree | agreement-same | 6,065 | 73 | 72 | 98.0% (93.7%-99.9%) |
| 0.995-0.998 | agree | agreement-other | 6,462 | 75 | 74 | 98.0% (94.0%-99.9%) |
| 0.995-0.998 | disagree | unlabelled | 2,873 | 50 | 41 | 81.4% (69.6%-90.7%) |
| 0.995-0.998 | disagree | agreement-same | 671 | 23 | 23 | 97.9% (89.8%-100.0%) |
| 0.995-0.998 | disagree | agreement-other | 2,253 | 44 | 43 | 96.7% (89.9%-99.8%) |
| 0.998-1.000 | agree | unlabelled | 2,328 | 52 | 50 | 95.3% (88.3%-99.2%) |
| 0.998-1.000 | agree | agreement-same | 10,436 | 108 | 108 | 99.5% (97.7%-100.0%) |
| 0.998-1.000 | agree | agreement-other | 3,832 | 65 | 65 | 99.3% (96.3%-100.0%) |
| 0.998-1.000 | disagree | unlabelled | 1,176 | 35 | 31 | 87.6% (75.4%-96.0%) |
| 0.998-1.000 | disagree | agreement-same | 359 | 19 | 19 | 97.5% (87.7%-100.0%) |
| 0.998-1.000 | disagree | agreement-other | 1,582 | 43 | 42 | 96.6% (89.6%-99.8%) |

## Files

| File | What |
| --- | --- |
| `tests/benchmark/syntax/calibrate/population.mjs` | the population, spaCy's circuit, rVSS inputs |
| `order.mjs`, `decode-chunks.sh` | the random order and the chunked rVSS decode (resumable) |
| `join.mjs` | joins circuits and scores into `$SOP_NLU_LOCAL_DATA/calibrate/messages.jsonl` |
| `sample.mjs`, `sample-rvss.mjs` | the stratified sample and the rVSS comparison rows |
| `judge-all.sh` | Codex on all parts, 4 at a time |
| `calibrate.py`, `report.py` | the estimates (`calibration.md`, `calibration.json`) and this page |
| `parts/`, `parts-rvss/` | the judged parts and Codex's verdicts (not published anywhere) |

Reproduce: `node tests/benchmark/syntax/calibrate/population.mjs`; score `$SOP_NLU_LOCAL_DATA/calibrate/score-in-spacy-label.jsonl`
with the verifier; `node order.mjs`; `decode-chunks.sh 3`; `node join.mjs messages`; `node sample.mjs --parts 21`;
`judge-all.sh`; `node sample-rvss.mjs`; `judge-all.sh <parts-rvss>`; `node join.mjs rvss` and score it;
`calibrate.py`; `report.py`.
