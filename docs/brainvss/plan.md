[Home](../README.md) › [brainVSS](README.md) › Astra's review and the plan

# Astra's review and the plan E1-E6

This page: Codex Astra's review of the failed brainVSS experiments (what to retry, what to accept), what came of
it, the owner's decisions, and the plan of experiments E1 to E6 in order. Kind: Explanation.

## Why ask for a review

After r0, B3, B3c and B3r failed, the question was put to Codex gpt-6.2-astra
([ASTRA-REVIEW-QUESTION.md](../../strategies/brainvss/ASTRA-REVIEW-QUESTION.md)); its answer is
[ASTRA-REVIEW.md](../../strategies/brainvss/ASTRA-REVIEW.md). Owner's decision: Astra is used for hard judgments
and reviews, Codex Sol for bulk judging.

## The review in short

**Fix the evaluation first.** Use judged acceptability (GOAL) as the main outcome, with exact match and validity
beside it: the held-out rVSS goes from 67.1% exact to 86.6% accepted on webmeet. Hold texts out from every learned
reader and chooser; fresh f was fresh for brainVSS, not for rVSS. Keep webmeet and general apart, with paired
uncertainty.

**Retries, ranked by expected value:**

| Rank | Advice |
| --- | --- |
| 1. B3r | Retry the reranker with the readers' evidence on clean texts: spaCy and rVSS only, blind-judged. |
| 2. r0 | Retry with jointly legal key assignment before retraining B1. |
| 3. B3c | Diagnose the convention problem on fixed gold-against-rival pairs before another chart run. |
| 4. B3 | Accept the failed stop rule; the vote adds little once the pilot has scored the move. |
| 5. Beacon | Park it as a general confidence feature (AUC gain 0.003). |

## What came of it

| Advice | Outcome |
| --- | --- |
| Judged endpoint | The four readers of fresh f judged ([table.md](../../eval-results/2026-11-29-fresh-f-four-readers/table.md)); the two-reading rule measured by judges. |
| Held-out readers | The held-out rVSS is now the reference ([Held-out measurement](../validation/held-out.md)). |
| r0 retry | Done as r0b: valid 91% to 99.5%, GOAL +4.2, still below rVSS ([What failed](experiments-failed.md#r0b-r0-with-keys-chosen-jointly-per-wire)). |
| E1 advice | Tried as E1c: step 1 met its criterion with a small gain ([E1 and E1c](e1.md#e1c-the-advice-step-by-step)). |
| B3r, B3c retries | Not yet run; listed below as experiments to repeat. |

## Owner's decisions (2026-11-29)

- brainVSS must become a reader too; E1 is that path. Its decoder returns 1-3 circuits from its own margins.
- The beacon stays in its repaired form (`--beacon-raw`): a mechanism of the book that does not harm keys and raises
  the per-wire cosine the verifier uses.
- Every design part is kept unless the owner agrees otherwise.

## The plan, in order

From [PLAN.md](../../strategies/brainvss/PLAN.md):

| # | Experiment, who, measured against |
| --- | --- |
| E1 | The book's reader made recursive. Codex codes, the coordinator trains. Exact and GOAL against the held-out rVSS. |
| E2 | B2c, a learned cleanup of constellation stars with a contrastive margin, then B2 again. Against B2's AUC 0.778. |
| E3 | B1 and B2 retrained on the larger, more varied data. Against the same fresh-f numbers. |
| E4 | A chooser trained listwise on registry messages with several judged circuits (B3r v2). Against 84.6%. |
| E5 | A typed span critic with B1's keys (B3c v3), only if E1's grouping stays weak. Against E1. |
| E6 | B0 on real long-text circuits, when the long-texts plan has them. Against B0 on concatenations. |

**B2c** (owner's proposal): a near miss shares most bound terms with the right circuit, so their stars differ by
less than the bundling noise (B1's mean per-wire cosine to S* is only 0.24 at small scale; per-wire cosine alone
separates poorly, AUC 0.49-0.63). A learned cleanup after condensing, trained to keep near misses apart by a margin,
is meant to close this gap. The aim is the margin, not the raw similarity: a cleanup that snaps a wrong
constellation onto a right-looking prototype would hide errors.

**To repeat when better data exist:** B1, B2, B3c (after the old agreement labels are re-judged), B3r's reranker,
and the held-out rVSS.

**Not tried yet:** the book's full reader as written (E1 is the recursive version), B2c, a typed span critic.

## After E1c

E1 and E1c are built and measured; they read far worse than the held-out rVSS (best E1c 53.1% / 55.7% exact against
67.1% / 72.3%). After Astra's review of E1c
([ASTRA-REVIEW-E1C.md](../../strategies/brainvss/e1/ASTRA-REVIEW-E1C.md)), PLAN.md sets the next steps, in order:

1. Measure B2's value on the real spaCy/rVSS decision with blind judgments: spaCy mistakes rescued against acceptable
   spaCy readings displaced, when one reading is enough, unacceptable singles over all emitted singles.
2. A matched attachment test on frozen gold-prefix states: the relation under the nominal or under its holder, with
   E1c's inputs and then with rVSS's evidence added, plus an oracle replay of that choice to size the gain.
3. B1's keys on the held-out rVSS grouping against intact rVSS, and on gold grouping.
4. E1c's unique judged rescues when both spaCy and rVSS fail: does it earn a third-reading slot?

Deferred: coordination machinery, deep jumps, reopen and point. **Stopping rule:** one attachment experiment and, if
it succeeds, one decoder integration. Whether E5 (a typed span critic) is needed depends on whether E1's grouping
can be raised.

---

Next: [Datasets](../evaluation/datasets.md) · Up: [brainVSS](README.md)
