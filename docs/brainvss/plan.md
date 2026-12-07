[Home](../README.md) › [brainVSS](README.md) › The plan

# The plan: toward 95% on normal text

This page: the open plan for brainVSS as of 2026-12-05 (the goal, where the model stands, the next steps in order
with the reason for each), then, for the record, the earlier plan of 2026-11-29 (Codex Astra's review and
experiments E1 to E6). Kind: Explanation.

## The goal

Owner's decisions of 2026-12-05: one brainVSS reader above 95%, toward 99%, on **normal text**, ideally under about
50 MB. Normal text means prose; code, formulas, tables, markup, logs and other scripts are out of scope, and a filter
that looks only at shape (`tests/benchmark/syntax/official/prose-filter.mjs`) removes them from the measure. Light
markup, broken grammar and typos stay in.

## Where it stands (official benchmark v3)

| Reader | NLU / real pieces / normal text |
| --- | --- |
| brainVSS c19 (model 19, with the word-role channel), installed | 91.6% / 73.1% / 74.7% |
| brainVSS c17ns (model 17, pieces cut with no style token) | 91.0% / 70.6% / 71.2% |
| brainVSS c18 (model 18, pieces cut from gold circuits) | 90.6% / 70.3% / 71.4% |
| spaCy | 89.1% / 82.3% / 83.6% |

To reach 95% on the 4,991 normal-text pieces, c19 must fix about 1,015 of its 1,265 rejected occurrences (80%).
Model details: [The models](models.md).

## What the failures are

Two hand-read samples of c17ns, before c19: 150 rejected real pieces and all 144 rejected NLU messages
([diagnosis](../../eval-results/2026-12-05-c17ns-diagnosis/README.md),
[ceiling](../../eval-results/2026-12-05-ceiling/README.md)).

| Cause (share of rejected normal text) | What it looks like |
| --- | --- |
| Clause boundary or clause form (19%) | "the startup invested" written nonfinite; copula left as auxiliary |
| Word category in this place (18%) | "Susan orders 3 magazines" with "orders" a noun; "seminal works" with "works" a verb |
| Odd text left after the filter (13%) | headings, item labels inside a sentence, broken text |
| Attachment (12%) | a phrase tied to the wrong word |
| Fixed phrases and linking words (10%) | "of course", "what if", "i.e." split |
| Coordination (8%) | a list item left out, wrong partners; mostly 21+ words |
| Rare words (7%), quotations (7%) | a rare word made a verb; a quoted sentence held as one nominal |
| Judge error and convention (4%) | real but small |

83% of these errors can be decided from the 3 words around them. spaCy, which decides word categories in context,
is accepted on about 72% of them. On NLU the same picture: word category and clause form are 41 of 144 failures;
15 more are a stranded preposition ("Where do you get your rates from?") that the training labels write right 2,999
times against 119.

## Next steps, in order

| # | Step, and why |
| --- | --- |
| 1 | **Fix the measurement.** One judge for every verdict (NLU today mixes older Codex verdicts with DeepSeek ones), the open conventions written into the rules (time expressions, "and" inside a nominal, embedded questions, a leading name as address), borderline verdicts judged three times. Without this, gains under about 2 points are noise. |
| 2 | **Word role in context: done (c19).** The contextual word-role channel gained +3.5 points of normal text (estimate +5 to +6) and cut wrong-clause rejections 467 → 326; installed 2026-12-05 23:58. Still to do: diagnose the new "left untied" rejections (L6 18 → 45) and the non-prose loss (58.3% → 43.6%); the owner's decision on the tagger. |
| 3 | **A better first-reading choice.** The best candidate in the beam is right far more often than greedy (c9 dev 83.0% against 67.8%). A ranker trained on judged outcomes, and 2-3 readings where the beam is unsure (owner rule: success if one is right). Estimated +3. |
| 4 | **More real-text labels.** v20: real segments and pieces labelled by the qa-formaliser with one engine (scripts ready). Then headings, titles, item labels and narrative prose with the layout conventions of the rules. Estimated +2 to +4. |
| 5 | **Learn what the data already says.** Stranded prepositions and um/uh are right in thousands of training rows and still read wrong: find why (row weight, move order) and add a focus set. Then data for self-corrections, fixed function-word phrases, abbreviations, quoted titles. |
| 6 | **Long pieces by cut-then-read.** The tiny cutter with merge to 20 words and the installed model; join fixes for a jointless noun phrase and for lists across pieces ([Long texts](long-texts.md)). |
| 7 | **Piece data.** A union of the cutter's pieces and the circuit-cut pieces, or a second epoch of c17ns. |
| 8 | **Smaller items.** Quotations read as passages; no `head` across a sentence end; rare-word shape features (the c19 tagger already sees letter groups and case). |
| 9 | **Pretraining the syntacticSegmenter without labels (owner, 2026-12-06).** Its shared encoder first learns to guess a hidden word from its context on 10-20 million sentences of plain prose from permissive sources (no labels), then trains on the same circuit labels as now; one difference. Measured on held-out real text: word roles (95.5% now), noun-phrase spans (91-92%), cuts. Kept if it gains at least 1 point on real text. Why it may help: our labels are mostly short commands while we are judged on real prose, and the diagnosis's largest causes are part of speech and rare words; plain prose teaches how words are used without labels. Not certain: with 1.1M labels already, the gain may be small. Adding letter or word-piece features covers words never seen. Prepared as run p0 (8.7 M units, 187 M words from WildChat-1M, oasst2 and GSM8K, evaluation ids and texts excluded; f0's vocabulary kept), waiting for a GPU pause: [2026-12-06-segmenter-pretrain](../../eval-results/2026-12-06-segmenter-pretrain/README.md). |
| 10 | **Hints for semantic-goal in the same model (owner, 2026-12-06).** Columns `links` (the semantic role of each linking word, from the role list of semantic-goal case 23) and `refs` (what each pronoun refers to: a wire of the same text, none, generic, speaker, listener, or "outside the text" — never guessed; cases 10, 14, 17 confirmed) added to the syntactic CSVs by the local Qwen (DeepSeek as extra generator); then extra heads of the syntacticSegmenter, kept only if the syntax heads do not lose. |
| 11 | **Speed: a reply in tens to a few hundred milliseconds with both VSS readers (owner, 2026-12-06). First pass done 2026-12-07, output identical, about 1.2x; the 4x target is still open** ([2026-12-06-speed](../../eval-results/2026-12-06-speed/README.md)). The profile: 95% of the time is the decode and 99% of the decode is the beam (the search keeping 8 candidate readings). That is about 80 model calls per text at a fixed 7-13 ms each, about 300 small tensor operations per call; the selector's extras take under 5%. Done (default, the same circuits on 1,120 of 1,120 texts for both readers, worker answers equal bit for bit): greedy reads from the beam's cache (993 → 137 ms per text), the segmenter is the reader's own copy, models load at start (first text 896 → 462 ms). Tried and dropped: prefetching queued hypotheses (no gain). The opt-in lazyBeam (`SOP_NLU_BRAINVSS_LAZY_BEAM=1`: the beam only when greedy and rVSS disagree, item a) halves the median but changes 19 of 1,120 readings and loses 2 accepted ones, so it stays off. Next exact step: rewrite `E1.core` for reading as a few large real-valued products (expected 3-5x on the per-call cost), checked with the same parity set; then GPU reading (item e). |

Estimated gains overlap and do not add up; together they reach about spaCy's level (83-86%). Above that, most of the
category and clause-form errors and more than half of the structural ones must be fixed.

## Size

| Part | Size |
| --- | --- |
| c19 slim model, with its tagger | 45.5 MB (tagger 17.7 MB) |
| Station model | 3.3 MB |

c19 stays under the 50 MB wish, with little room left.

## What was ruled out since 2026-12-01

| Tried | Why it is not the path |
| --- | --- |
| Larger vectors (D = 2048) | No saturation at D = 1024 ([capacity](../../eval-results/2026-12-04-brainvss-capacity/README.md)). |
| More epochs on the same labels | c8 and c10 fell on dev; c16 (a second epoch of the long labels) gave no net gain. |
| Two passes of message attention | Worse than c6 at five and six epochs. |
| spaCy's circuit when DeepSeek accepts it, as labels | DeepSeek too lenient (accepted 14 of 50 circuits Codex rejected). |

More in [What failed as tried](experiments-failed.md#since-2026-12-01).

## Earlier: Astra's review and the plan E1-E6 (2026-11-29)

Kept for the record. E1 became the library reader; E2 to E6 were not run as planned.

### Why ask for a review

After r0, B3, B3c and B3r failed, the question was put to Codex gpt-6.2-astra
([ASTRA-REVIEW-QUESTION.md](../../strategies/brainvss/ASTRA-REVIEW-QUESTION.md)); its answer is
[ASTRA-REVIEW.md](../../strategies/brainvss/ASTRA-REVIEW.md). Owner's decision: Astra is used for hard judgments
and reviews, Codex Sol for bulk judging.

### The review in short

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

### What came of it

| Advice | Outcome |
| --- | --- |
| Judged endpoint | The four readers of fresh f judged ([table.md](../../eval-results/2026-11-29-fresh-f-four-readers/table.md)); the two-reading rule measured by judges. |
| Held-out readers | The held-out rVSS is now the reference ([Held-out measurement](../validation/held-out.md)). |
| r0 retry | Done as r0b: valid 91% to 99.5%, GOAL +4.2, still below rVSS ([What failed](experiments-failed.md#r0b-r0-with-keys-chosen-jointly-per-wire)). |
| E1 advice | Tried as E1c: step 1 met its criterion with a small gain ([E1 and E1c](e1.md#e1c-the-advice-step-by-step)). |
| B3r, B3c retries | Not yet run; listed below as experiments to repeat. |

### Owner's decisions (2026-11-29)

- brainVSS must become a reader too; E1 is that path. Its decoder returns 1-3 circuits from its own margins.
- The beacon stays in its repaired form (`--beacon-raw`): a mechanism of the book that does not harm keys and raises
  the per-wire cosine the verifier uses.
- Every design part is kept unless the owner agrees otherwise.

### The plan, in order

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

### After E1c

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

Next: [Changes against the book](book-changes.md) · Up: [brainVSS](README.md)
