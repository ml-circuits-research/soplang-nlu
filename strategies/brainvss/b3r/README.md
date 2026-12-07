# brainVSS B3r: few candidates, chosen by verification

This page covers milestone B3r of brainVSS ([DESIGN.md](../DESIGN.md), section 6). The reader proposes at most about
ten circuits per message, and the verifiers choose one (parse reranking, as in Collins and Koo 2005, and Charniak and
Johnson 2005). It records what was built, the commands, the results on fresh sample f, and every simplification.
Kind: Reference. rVSS (`../../rvss/`) is not changed: its decoder is imported (`nbest.py` subclasses its `Pilot`).

## Summary

| Question | Answer |
| --- | --- |
| Is the right circuit among the candidates? | Among the first 2 for 96.7% of fresh-f messages, the first 3 for 97.1%, all 10 for 97.5% (spaCy alone 80.7%). |
| Do one-edit variants raise that ceiling? | Hardly: every variant together adds 0.2 points (97.7%). |
| Can the verifiers choose among about 10 candidates? | No. ModernBERT picks the label in 29.5% of messages, B2 in 14.7%, their mean in 31.3%. The near misses deep in the n-best score at least as high as the label. |
| Between spaCy's and a19b's circuit only? | Yes: the mean of ModernBERT and B2 picks the label in 84.6% (spaCy 80.7%, a19b 81.3%). It was not the choice the dev split (fresh e) favoured. |
| Best chooser by the dev split | The reranker with the reader's evidence: 82.9% on fresh f (webmeet 81.3%, general 87.1%). It is +2.2 points over spaCy and +1.6 over a19b overall, but below the better of the two in each area. |
| Selective rule (1 reading, 2-3 readings, or ask) | Coverage 98.0%, label among the readings for 95.2% of answered messages, 1.30 readings per answer. Single readings are wrong 4.4% of the time on fresh f against 1.5% on the dev split. |
| Still waiting for the GPU | ModernBERT trained without set A (mb-noA), the reranker trained on the registry, and the choice over the full pool. |

## Files

| File | What |
| --- | --- |
| `nbest.py` | rVSS a19b's n-best: decode.py's beam search, returning every finished hypothesis of the final beam with its summed log-probability |
| `variants.mjs` | every valid one-edit variant of a circuit: boundary move, merge, split, attachment change |
| `inputs.mjs` | the pilot's input lines (words, gaps) for a sample without an inputs file (fresh e) |
| `candidates.mjs` | the candidate pool of a sample: spaCy, a19b at beam 4, the n-best at beam 10, the variants; deduplicated by core |
| `regpool.mjs` | the reranker's registry groups: accepted circuits, rejected circuits, near-miss variants (sets A and A-dev) |
| `mb-data.mjs` | the training data of ModernBERT without set A (mb-noA) and its eval files |
| `choose.py` | oracle@k, the choosers, the rerankers, the spaCy back-off and the selective rule |
| `run-cpu.sh`, `run-gpu.sh`, `run-gpu2.sh` | every step: CPU, then the GPU jobs one at a time through `tools/gpu-run.sh` |
| `results/b3r.json` | every measure below |

Large files are in `$SOP_NLU_LOCAL_DATA/brainvss/b3r/` (git-ignored).

## How it was made

**Candidates** (`candidates.mjs`). For every message of a sample:

- spaCy's circuit (`spacy.jsonl` of the run).
- rVSS a19b at its own reading, beam 4. On fresh f this is `rvss.jsonl`. On fresh e it is the best of `nbest.py --beam 4`, which reproduces a19b's published fresh-f circuit for 2,580 of 2,592 messages.
- a19b's n-best from a beam widened to 10. The final beam keeps up to 10 finished hypotheses, written with oracle2's replay; 9.99 per message, 139 ms per message on one CPU process.
- Every one-edit variant of spaCy's and of a19b's circuit (`variants.mjs`), kept only when it passes `validateSyntax`.

Candidates are deduplicated by core (normalForm), and each keeps every source that wrote it. Fresh f averages 47.6
candidates per message.

**Lists.** Order is the reader's order; ties in a choice go to the earlier candidate.

| List | What |
| --- | --- |
| S2 | spaCy's and a19b's circuits only (one when they agree) |
| S | spaCy, a19b, then the n-best in rank order, at most 10 (9.43 on average) |
| SV | the first 8 of S, then the 2 variants B2 scores highest (9.85 on average) |
| pool | every candidate (needs ModernBERT on all of them: GPU, waiting) |

**Verifiers.**

- ModernBERT holdout-e5 (`$SOP_NLU_LOCAL_DATA/verifier/models/holdout-e5`). It scored the S and SV candidates of fresh f and fresh e on the CPU: 58,296 circuits in 3 processes. Its training data holds older judgements of 60 fresh-f texts.
- brainVSS B2: the twelve guided-score features of the rb-noA route book (`b2/features.py`) on every candidate, with B2's calibration refitted exactly as `b2/calibrate.py` fits it (set A).
- Their mean.

**Rerankers** (listwise logistic: softmax over a message's candidates).

- *Registry reranker.* Features: the logits of mb-noA and B2, and optionally B2's raw features. It trains on registry set A groups: 11,680 groups after leaving out fresh-e texts, with accepted circuits against rejected ones and up to 8 near-miss variants per accepted circuit. Choices are made on A-dev. ModernBERT holdout-e5 has seen set A in training, so this reranker needs mb-noA (trained on set B only, GPU). **Not run yet.**
- *Reranker with the reader's evidence.* Features: the logits of holdout-e5 and B2, plus flags for spaCy's circuit, a19b's circuit and n-best rank (1, 2, 3-4, 5+), the number of sources, the beam log-probability relative to the best, and whether the candidate is a variant. It trains on the S lists of half of fresh e (1,186 lists whose label is in the list; fresh-e messages are registry messages judged in their run, the label is the current label), with l2 and features chosen on the other half (1,262 lists). Chosen: scores plus sources, l2 = 0.001 (dev top-1 90.5%). Weights, standardised: ModernBERT 0.69, B2 0.35, spaCy 1.32, a19b 0.27.

**Dev split for operating points.** The dev half of fresh e (1,279 messages, split by sha1 of the text) gives the
spaCy back-off margins and the selective rule's thresholds. Nothing is chosen on fresh f.

```sh
strategies/brainvss/b3r/run-cpu.sh       # n-best, pools, registry groups, B2 features (CPU, at most 3 processes)
strategies/brainvss/b3r/run-gpu.sh       # mb-noA training + holdout-e5 on both pools (tools/gpu-run.sh, one job at a time)
strategies/brainvss/b3r/run-gpu2.sh      # holdout-e5 and mb-noA on the fresh-e pool
# while the GPU jobs wait: holdout-e5 on the S and SV candidates on the CPU (cpu-e5-part*.jsonl -> cpu-e5-out*.jsonl)
CUDA_VISIBLE_DEVICES="" /home/salboaie/nlp-venv/bin/python strategies/brainvss/b3r/choose.py    # results/b3r.json
```

## Results on fresh f

Fresh f has 2,592 texts; 2,591 have a label (the circuits the judges accepted), 1,891 webmeet and 700 general.
**rVSS a19b saw every one of these texts in training**, so a19b's circuit and its n-best are read on seen texts, which
favours a19b and its candidates. B2's route book (rb-noA) never saw them.

### Oracle@k: the label among the first k candidates (list S, reader's order)

| k | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| all | 80.66 | 96.68 | 97.11 | 97.22 | 97.45 | 97.45 | 97.49 | 97.49 | 97.49 | 97.53 |
| webmeet | 78.11 | 96.62 | 97.04 | 97.20 | 97.46 | 97.46 | 97.46 | 97.46 | 97.46 | 97.51 |
| general | 87.57 | 96.86 | 97.29 | 97.29 | 97.43 | 97.43 | 97.57 | 97.57 | 97.57 | 97.57 |

| Source | Label present (all / webmeet / general) |
| --- | --- |
| spaCy | 80.66 / 78.11 / 87.57% |
| a19b, beam 4 | 81.01 / 81.44 / 79.86% |
| a19b's n-best, beam 10, any rank | 91.55 / 91.75 / 91.00% |
| spaCy + a19b + n-best (S, up to 10) | 97.53 / 97.51 / 97.57% |
| variants of spaCy's circuit / of a19b's | 3.74 / 4.01% (all) |
| the whole pool (S + every variant) | 97.72 / 97.78 / 97.57% |

SV gives the same as S up to k = 9 and 97.49% at k = 10. On the dev split (fresh e, 2,473 labelled) oracle@1/2/3/10
is 86.86 / 97.86 / 98.75 / 98.99%.

### Choice: exact (chosen core = label), top-2 and top-3 (label among the chooser's first 2 or 3)

List S. "Accepted" counts the wrong choices that the registry holds as an accepted circuit of the message.

| Chooser | all: exact / top-2 / top-3 | webmeet: exact / top-2 / top-3 | general: exact / top-2 / top-3 | Accepted |
| --- | --- | --- | --- | ---: |
| spaCy alone | 80.66 / 96.68 / 97.11 | 78.11 / 96.62 / 97.04 | 87.57 / 96.86 / 97.29 | 321 |
| a19b alone | 81.32 / 96.68 / 97.11 | 81.76 / 96.62 / 97.04 | 80.14 / 96.86 / 97.29 | 273 |
| ModernBERT holdout-e5 | 29.53 / 50.41 / 65.73 | 30.78 / 50.98 / 65.47 | 26.14 / 48.86 / 66.43 | 224 |
| brainVSS B2 | 14.74 / 34.47 / 51.52 | 14.01 / 32.52 / 49.34 | 16.71 / 39.71 / 57.43 | 174 |
| mean of ModernBERT and B2 | 31.26 / 55.27 / 69.01 | 31.89 / 55.68 / 68.59 | 29.57 / 54.14 / 70.14 | 224 |
| spaCy back-off, ModernBERT (margin 0.9) | 80.20 / 95.52 / 97.03 | 77.79 / 95.08 / 96.93 | 86.71 / 96.71 / 97.29 | 317 |
| spaCy back-off, mean (margin 0.9) | 80.66 / 96.68 / 97.11 | 78.11 / 96.62 / 97.04 | 87.57 / 96.86 / 97.29 | 321 |
| **reranker with the reader's evidence** | **82.90** / 96.60 / 96.99 | 81.33 / 96.46 / 96.93 | 87.14 / 97.00 / 97.14 | 310 |

For the two back-off rows, top-2 and top-3 are the back-off choice followed by the reader's order. The margins are the
top of the grid searched (0 to 0.9): on the dev split spaCy was almost never worth leaving.

With SV (8 of S plus 2 variants), the verifiers do worse: ModernBERT 26.44%, B2 5.67%, mean 26.01%, reranker 82.90%.

List S2 (spaCy's and a19b's circuits only; exact %):

| Chooser | all | webmeet | general | dev split (fresh e), all |
| --- | ---: | ---: | ---: | ---: |
| spaCy alone | 80.66 | 78.11 | 87.57 | 87.26 |
| a19b alone | 81.32 | 81.76 | 80.14 | 78.26 |
| ModernBERT holdout-e5 | 84.25 | 83.55 | 86.14 | 84.91 |
| brainVSS B2 | 82.55 | 81.70 | 84.86 | 83.74 |
| **mean of ModernBERT and B2** | **84.60** | 83.71 | 87.00 | 84.99 |
| reranker with the reader's evidence | 82.90 | 81.33 | 87.14 | 89.29 |

Where spaCy and a19b disagree (855 messages), ModernBERT picks the label in 56.3% and spaCy is right in 45.4%.

### Selective rule (owner's decision, 2026-11-29)

The rule, applied to the S list:

- **Ask** when the best candidate's mean-verifier confidence, (ModernBERT + B2) / 2, is below t0.
- **One reading** when the chooser's softmax over the list gives the top candidate at least t1.
- **2-3 readings** otherwise: the smallest set of the chooser's first 2-3 whose softmax reaches t2.
- **Ask** if even 3 do not reach t2.

The thresholds come from the dev half of fresh e: single readings wrong ≤ 2% and 2-3 readings missing the label ≤ 5%,
then the most coverage and the fewest readings.

Reranker with the reader's evidence; thresholds t0 = 0, t1 = 0.8, t2 = 0.9:

| Set | Coverage | Ask | Label among the readings (answered) | Read, of all messages | Mean readings | Single readings (wrong) | 2-3 readings (missing the label) |
| --- | ---: | ---: | ---: | ---: | ---: | --- | --- |
| dev half of fresh e | 98.98% | 1.02% | 97.63% | 96.64% | 1.293 | 935 (1.50%) | 331 (4.83%) |
| fresh f, all | 98.03% | 1.97% | 95.24% | 93.36% | 1.298 | 1,858 (**4.41%**) | 682 (5.72%) |
| fresh f, webmeet | 97.51% | 2.49% | 94.90% | 92.54% | 1.320 | 1,318 (**4.63%**) | 526 (6.27%) |
| fresh f, general | 99.43% | 0.57% | 96.12% | 95.57% | 1.239 | 540 (**3.89%**) | 156 (3.85%) |

With the mean of ModernBERT and B2 as chooser (t0 = t1 = t2 = 0.7), the rule meets the constraints on the dev split
only by asking about 83% of messages. On fresh f it covers 17.3%, at 91.3% accuracy with 2.8 readings per answer.

### What it says, honestly

- **The reader's candidates contain the right circuit almost always**: 96.7% within two, 97.5% within ten. The
  one-edit variants add 0.2 points: the right circuit is usually another reading of the reader, not a small edit of its
  best one. a19b saw these texts, which inflates its n-best.
- **The verifiers cannot choose among ten close candidates.** As the design expected (B3c: 76% of failures are
  groupings the critic scores at least as high as the truth), the deeper n-best hypotheses and the variants are near
  misses that both verifiers score as high as the label or higher. The label's mean ModernBERT score is 0.86; the best
  other candidate's is 0.93. ModernBERT's wrong picks are mostly n-best hypotheses of rank 4 or lower (1,161 of 1,826).
- **B2 fails worse than ModernBERT.** On the registry's A-dev groups it ranks an accepted circuit above a near miss in
  75% of pairs, but puts it first in only 16% of groups. As a chooser it prefers hypotheses whose keys its route book
  would read itself. B2's calibration flags suspect circuits (AUC 0.78, see B2); it does not separate close candidates.
  This is the gap B2c (learned cleanup with a contrastive margin) is meant to close.
- **Between two candidates the verifiers do help.** Choosing between spaCy's and a19b's circuit by the mean of the two
  verifiers gives 84.6%, +3.3 points over a19b and +3.9 over spaCy. On the dev split it gave 85.0% against spaCy's
  87.3%, so the dev split would not have chosen it.
- **The dev split and fresh f differ.** On fresh e spaCy is right in 87.3% (general 98.9%); on fresh f in 80.7% (general
  87.6%). The reranker with the reader's evidence learns a strong spaCy prior on fresh e (weight 1.32). On fresh f it
  is the best chooser of the list S (82.9%), but it is below a19b on webmeet (81.3 against 81.8) and below spaCy on
  general (87.1 against 87.6). Taking spaCy for general and a19b for webmeet would give 83.3%. The selective rule's
  error rates also roughly triple from dev to test (single readings wrong 1.5% to 4.4%). Thresholds chosen on fresh e
  do not transfer to fresh f.
- **Wrong choices are often acceptable circuits.** 310 of the reranker's 443 wrong choices are circuits the registry
  holds as accepted for the message (often an `attachment=ambiguous` difference or another acceptable convention). Exact
  match against one label understates acceptability.

## Step 4: how it would run as a strategy (not registered)

The reranker beats spaCy and a19b alone on fresh f overall (82.9% against 80.7% and 81.3%), but not in each area, and
the simple mean between the two writers does better still. A strategy is not proposed yet. If it is built, it would
be:

1. Input: the message. spaCy writes its circuit (`strategies/spacy`); rVSS a19b decodes with a beam of 10 on the CPU
   (`nbest.py`, about 140 ms per message) and keeps its hypotheses as circuits (oracle2 replay).
2. Candidates: spaCy plus a19b's beam-4 best and its n-best, deduplicated by core, at most 10. No variants: they add
   0.2 points of ceiling and cost choice accuracy.
3. Scores: B2's guided score (17 ms per circuit on the CPU) and ModernBERT (about 170 ms per circuit on the CPU, 540 per
   second on the GPU) on each candidate. On a CPU, 10 candidates cost about 2 s per message, so a strategy would score
   only the S2 pair (spaCy, a19b) or run ModernBERT on the GPU.
4. Choice: the reranker's softmax gives one circuit, 2-3 readings, or "ask" (selective rule), with thresholds set on a
   dev split drawn like the test.
5. Contract: `index.mjs` returns `{sop}` for one reading. 2-3 readings need an extension of the strategy contract
   (a list of circuits), which the benchmark does not yet support.

Before registering, the design would need a verifier trained to choose (B2c, or ModernBERT trained listwise on n-best
lists), mb-noA and the registry reranker measured, and a dev split whose labels follow the same conventions as the
test.

## Simplifications and what is missing

| Design part | State |
| --- | --- |
| Candidates: spaCy, rVSS beam widened to 10, one-edit variants | built. Variants are made only from spaCy's and a19b's best circuits (not from n-best rank 2+); edits are boundary moves, merges of side-by-side nominals, splits, relation attachment and the `attachment=ambiguous` mark. Coordination edits, key changes and clause-form changes are not made |
| At most about 10 candidates | S: up to 10 reader candidates; SV: 8 plus the 2 variants B2 scores highest (B2 as the cheap first filter). The full pool (47.6 per message) is measured for oracle only until ModernBERT scores it on the GPU |
| ModernBERT holdout-e5 as chooser | built; scored on the CPU for the S and SV lists only (the GPU job waits for the lock) |
| brainVSS B2 as chooser | built (rb-noA, B2's calibration); 8% of candidates are not derivable by oracle2 and get B2's all-zero features |
| Reranker trained on registry groups (judged circuits and near misses), fresh-f texts excluded, choices on a dev split | built (`regpool.mjs`, `choose.py`), **not run**: it needs mb-noA's scores (`run-gpu.sh`, queued for the GPU). holdout-e5 has seen set A, so its scores cannot train this reranker |
| Reranker with the reader's evidence | added: trained on half of fresh e's lists (registry messages), with the other half as dev. a19b saw the fresh-e texts as well; rb-noA saw the half of them in set B |
| Dev split for operating points | the dev half of fresh e (fresh e's ModernBERT model never saw it). Its labels follow spaCy more than fresh f's do (spaCy 87.3% against 80.7%), which the results show |
| Selective rule | built: one confidence threshold (mean verifier), one softmax threshold for one reading, one for the 2-3 set, a fixed grid. No per-area thresholds |
| Exact match against one label | the measure asked for; the registry's other accepted circuits are counted beside it |
| Three seeds | not run: the reranker is a logistic regression with a deterministic fit; the candidates come from one rVSS model |
