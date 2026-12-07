[Home](../README.md) › [Validating circuits](README.md) › Calibration

# Calibration

This page: how the project estimates the share of right circuits among messages no judge has read, the
reliability table of the verifier score, rule B for the webmeet messages and its fresh check, and the per-corpus
rule for the new general corpora. Kind: Reference.

## Why calibrate

A verifier score of 0.99 is not a 99% chance of being right until it is checked against judged outcomes. A
**calibration** draws a stratified random sample, has a judge read it, and estimates the share accepted for each
cell (score bin x spaCy-rVSS agreement x state of the label), weighted back to the population. A **rule** is a
union of cells; its estimate holds for the messages it labels without a judge.

## Webmeet: 152,503 unverified messages (2026-11-28)

Full report: [eval-results/2026-11-28-calibration/README.md](../../eval-results/2026-11-28-calibration/README.md).

| Item | What |
| --- | --- |
| Population | 152,503 webmeet messages without a judged label: 72,491 unlabelled, 80,012 labelled by agreement. |
| Circuits | spaCy (writer `3f13f69`), rVSS a19b (beam 4), ModernBERT score for each. |
| Sample | 3,002 spaCy circuits in 66 cells (11 score bins x agree/disagree x 3 label states). |
| Judge | Codex Sol, full mode, 150 rows per call, 4 at a time. |
| Estimator | Jeffreys posterior per cell; intervals from 20,000 draws; lower bound = 5% quantile. |

**Reliability of spaCy's circuit by score bin** (whole population; share accepted, 95% interval):

| Score bin | Accepted |
| --- | --- |
| 0.000-0.500 | 40.0% (32.6-47.8) |
| 0.500-0.800 | 70.0% (63.1-76.8) |
| 0.800-0.900 | 76.4% (70.5-82.0) |
| 0.900-0.950 | 83.7% (78.6-88.3) |
| 0.950-0.970 | 87.6% (83.6-91.1) |
| 0.970-0.980 | 89.9% (86.4-93.0) |
| 0.980-0.985 | 91.3% (88.0-94.2) |
| 0.985-0.990 | 91.3% (88.2-94.0) |
| 0.990-0.995 | 95.4% (93.1-97.2) |
| 0.995-0.998 | 95.0% (92.7-97.0) |
| 0.998-1.000 | 98.0% (96.5-99.0) |

**By group:**

| Group | spaCy right |
| --- | --- |
| All | 85.2% (84.0-86.3) |
| spaCy = rVSS | 93.5% (92.5-94.5) |
| spaCy ≠ rVSS | 69.9% (67.2-72.8) |
| Unlabelled | 73.7% (71.4-76.0) |
| Label = spaCy | 97.1% (96.1-98.0) |
| Other label | 93.8% (92.3-95.1) |

Where they disagree, the circuit the verifier scores higher is right in 80.1%; at least one of the two is right in
87.3%. On the judged rows rVSS was right 87.4% against spaCy's 86.1%.

## Rule B and its fresh check

**Rule B:** spaCy and rVSS write the same core, and either the agreement label already is spaCy's circuit with a
score of at least 0.9, or the label is another circuit with a score of at least 0.99.

| Item | Value |
| --- | --- |
| Messages labelled | 51,231 |
| Estimated right | 98.9% (98.0-99.5) |
| Lower bound | 98.2% |
| Left for Codex | 101,272 (every unlabelled message among them) |
| For 99% | No rule reaches it with a 95% lower bound. |

Choosing the best of many rules on the same sample is optimistic, so the README asked for a fresh check before
writing labels. **Fresh check:** 300 new random messages of rule B's set, judged by Codex: **295 accepted** (98.3%).
Rule B was then applied: 51,231 agreement labels verified, 15,184 of them changed to the circuit spaCy and rVSS both
write (dataset commit `f3c300cb`). The rest was judged by Codex in full mode, lowest score first: 100,936 of
101,118 ([codex-remaining](../../eval-results/2026-11-29-codex-remaining/README.md)).

Unlabelled messages never reach 98%: even where the readers agree and the score is at least 0.99, 95.9%.

## The new general corpora (2026-11-29)

Full report: [eval-results/2026-11-29-bulk-general/README.md](../../eval-results/2026-11-29-bulk-general/README.md).
Owner's decision: keep all the imported messages, label most with the readers and a calibrated rule, Codex only
where there is doubt, noise to be cleaned in a second phase.

| Item | What |
| --- | --- |
| Population | 937,166 unlabelled messages of `syntax/train/general/`. |
| Agreement | spaCy = rVSS on 49.6% (webmeet 64.5%). |
| Sample | 1,587 spaCy circuits (corpus x agree x score), 475 rVSS circuits where they differ; Codex full mode. |
| spaCy right | All 79.2%, agree 91.6%, disagree 67.0%. |

**The estimator had to change.** Cells held 4-30 judged rows; an independent Jeffreys prior per cell pulls each
small cell toward 50%, so any union of many cells looked far worse than its rows: the first report found no rule
reaching 98% (agree and score ≥ 0.99: 95.0%). The estimator now used is **empirical Bayes**: each cell starts from
the pooled share of its agree x score bin over all corpora, with the weight of 20 judged rows (10 or 40 move results
by at most 0.2 points).

| Rule | Messages, estimate, bound |
| --- | --- |
| Agree, score ≥ 0.99 | 126,383, 97.5%, 96.5% |
| Agree, score ≥ 0.995 | 73,075, 98.8%, 98.0% |
| **Option b** (32 cells) | 148,972, 98.2%, 97.1% |

**Option b** (owner's choice): 32 agreeing cells chosen greedily, each corpus with its own score threshold
(`rule.json`). The rest goes to one Codex pass, no self-check: judge full mode where spaCy's circuit exists,
write-batch where the readers have not run yet. The first 5,763 labels by option b are in the dataset (commit
`6fd7ebdd`). A fresh check of 400 random auto-labelled messages, stratified by corpus, is part of the pipeline
(`fresh-check.mjs`). Where the readers differ, Codex accepted rVSS's circuit for 222 of 475 messages and spaCy's
for 336.

## Pitfalls

- Pick the rule on one sample, then check it on a fresh one.
- Report the lower bound beside the estimate; a rule built from small high cells is optimistic.
- More lessons of the two days: [Insights of 2026-11-28/29](../project/insights-2026-11-29.md#measuring).

---

Next: [The two-reading rule](two-readings.md) · Up: [Validating circuits](README.md)
