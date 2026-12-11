[Home](../README.md) › [Semantic-goal layer](README.md) › Status and next steps

# Semantic-goal: where we are and what comes next (resume here)

This page: the current state of the semantic-goal reader, what is running, the decisions in force and the ordered list
of next steps, so that work can resume after a restart. Kind: Reference. Updated 2026-12-09 17:00 (Europe/Rome), before a one-day pause of the Claude subscription;
update it at every milestone. Every experiment, with its method, is in the [experiments log](experiments.md).

## Numbers

Three levels ([measures.md](measures.md)): flexible (right type, a real goal), normal (+ no lost word, right
references, nothing invented, not merged or split), perfect (every wire exact).

| Measure | Value | Source |
| --- | --- | --- |
| Official run 2026-12-08, judged by Devin SWE-2 | flexible 86.9%, normal 53.1%, perfect 33.6% | [baseline](../results/2026-12-08-semantic-goal-baseline-judge/README.md) |
| Official run 2026-12-09 (seed 470183925), judged by agy | flexible 69.1%, normal 33.5%, perfect 20.3% — **not comparable**: agy is much stricter ("not a goal" 14% vs 4%) | run folder `runs/soplang-nlu/eval-results/2026-12-09-threelevels-…-s470183925` |
| Same draw re-judged by Devin only (pool `judge-devin`), read before the type fixes | flexible 81.4%, normal 51.0%, perfect 32.8%; references 58.8% (54.1%), pronouns 45.2% (41.4%); different draw, so the paired test on the 2026-12-08 draw is the row above | `runs/…/2026-12-09-threelevels-devin-…-s470183925` |
| **Paired total, 2026-12-08 draw read with today's rules** (same judge Devin SWE-2, same judge rules ce7ef15a1c83, only changed goals judged) | flexible 86.9 → **89.3%** (rows 33/12, p 0.002), normal 53.1 → **54.6%** (33/23, p 0.23), perfect 33.6 → **36.4%** (37/19, p 0.02); below flexible 134 → 109; references 54.1 → 53.6% | [paired total](../results/2026-12-09-paired-total/README.md) |
| **Paired total, 2026-12-08 draw read with the defaults of 2026-12-11** (same judge and rules; 220 goals judged new, rest reused) | flexible 87.0 → **90.3%** (rows 33/15, p 0.013), normal 53.1 → **56.0%** (48/31, p 0.07), perfect 33.6 → **37.2%** (43/22, p 0.013); below flexible 133 → 99; references 54.1 → 53.8% | [paired total](../results/2026-12-11-paired-total/README.md) |
| Gold set (300 fixed turns, program metrics, no LLM) at 5e6c8e7 | segmentation F1 49.2 (morning 47.4), act type 83.9%, frame roles F1 58.9, linking roles 52%, references 52.8%, exact goals 6.7% | [gold set](../results/2026-12-08-gold-set/README.md); `node tests/benchmark/semantic-goal/gold-metrics.mjs` |

## Done on 2026-12-10

| Work | Effect | Page |
| --- | --- | --- |
| External failure cases (nlu-demo reports): regression suite of 96 cases (55 reported, 14 of them open; 41 contrast), checked by program, plus manifest `sources.json` / `check-sources.mjs` | switch group `extfail` (8 rules), **off** until decided: reported cases 0 → 34 of 55, malformed 13 → 1; 17 goals in 10 rows change on the paired draw, all read; gold flat (validwires mixed) | [results](../results/2026-12-10-external-fails/README.md) |
| Judge agreement: Claude Haiku 5.5 and GPT-6 Luna (pworker API) against Devin SWE-2 on 1,213 Devin-judged goals (stratified 396), same prompt and rules | both much stricter (flexible 69-73% vs 87%), kappa with Devin 0.29-0.50 vs Devin with itself 0.53-0.63; their accepts as reliable as Devin's (precision 75%). Not for headline numbers; Luna low ($0.26 per 1,000 goals) fits the bulk `judge` pool as a late member. Spent $1.40 | [results](../results/2026-12-10-judge-agreement/README.md) |

When nlu-demo adds reports: `SOP_NLU_DEMO=<checkout> node tests/benchmark/semantic-goal/external-fails/check-sources.mjs`
lists new or changed files; add their cases with `build-cases.mjs`.

## Done on 2026-12-09 (all pushed)

| Work | Effect | Page |
| --- | --- | --- |
| agy bug batch B2-B16 | on, except B8 | [results](../results/2026-12-09-agy-bug-batch/README.md) |
| Linking-role scorer (learned, CPU) | +20 accepted on 3 draws, p 0.007 — biggest gain | [results](../results/2026-12-09-linking-role-scorer/README.md) |
| Missing linking roles in `linking.sop` | +19, p 0.02 | [results](../results/2026-12-09-linking-roles-table/README.md) |
| Goal segmentation (material, options, reactions, facts) | small, gold 47.4 → 47.6 | [results](../results/2026-12-09-goal-segmentation/README.md) |
| Head words (phrasal verbs, "thanks") | small | [results](../results/2026-12-09-head-words/README.md) |
| Goal types and non-goals | below-flexible 81 → 25 among changed goals, rows 30/13, p 0.014 | [results](../results/2026-12-09-goal-types/README.md) |
| Lost words (switch group `lost`) | copulamod on (judged rows 4 / 0); relcoord/coordrel/thanksfor off: dev-b lost words 319 → 168 but judged normal flat, wrong references rise | [results](../results/2026-12-09-lost-words/README.md) |
| Three-level score in run-official | `results.json` → `levels` | [measures.md](measures.md) |
| Flexible type conventions (4 pairs accepted both ways) | judge rules v2 | [form.md](form.md) |
| Training data: semantic-goal pipeline | ~1,500 new judged train rows (runs 2026-12-08/09) | `webmeet-dataset/semantic-goal/train` |
| pworker: batch answers readable (r1..rn ids, tolerant parser), stuck queues move to free engines, hot `reload`, `stop --drain` | items per request 3.5 → ~10 | Ploinky-Worker 6c83cc7, f86ad83, ec1bf77 |
| Paired total on the 2026-12-08 draw | see Numbers | [results](../results/2026-12-09-paired-total/README.md) |
| Learned split/type model | measured, off (judge rejected) | [results](../results/2026-12-09-learned-goal-split-type/README.md) |

Lesson: hand-written rule fixes now gain 1-2 points each; learned scorers at the rules' decision points gain more.

## Running now

| Work | Where |
| --- | --- |
| Pipeline batch, 1,000 train rows (pworker job `job-c82cd07b78d5`, started 16:48) | runs on its own in pworker; output `local-data/soplang-nlu/semantic-goal/pipeline/20261209-154812-train-1000/`; it commits rows to webmeet-dataset — **push webmeet-dataset when resuming** |

## Next steps, in order

1. Done: paired total (flexible +2.4, perfect +2.8, normal +1.5 not significant); link cycles fixed (29322ce);
   learned split/type model measured and OFF (the judge rejected it: training labels omit small goals like thanks and
   greetings, so it learned to drop them; next time take cut labels from judge verdicts). pworker `reload` and
   `stop --drain` are live (use `pworker reload` after config edits, no restarts).
2. Resume: check pworker (`pworker status`), the 1,000-row batch summary, push webmeet-dataset. Lost words done
   (copulamod on, the rest off; [results](../results/2026-12-09-lost-words/README.md)).
3. Drive below-flexible errors toward 0% (owner priority): what remains of wrong types and non-goals.
4. Normal level: references next — keeping lost clauses (relcoord, coordrel; dev-b lost words 319 → 168) waits on
   them, since the kept clauses bring pronouns bound wrongly. Then retry relcoord/coordrel. Train a pronoun/reference scorer on the coreference corpora in
   `webmeet-dataset/corpus-annotations/train` (GUM, LitBank, GAP, WinoGrande) plus judged train rows.
5. Retrain the segmenter act head for rare types with the new judged rows (its learning curve was still rising).
6. Goal recall (goals the reader never wrote): measured on the gold set only; plan a dedicated step.
7. Done 2026-12-10: judge agreement ([results](../results/2026-12-10-judge-agreement/README.md)). Owner to decide:
   Luna low as a late member of `judge`; whether a wrong inner-thing type should cost the flexible level.
8. Owner review list: `webmeet-dataset/semantic-goal/eval/gold/owner-review.md` (57 turns) and open conventions
   ("Be X and Y" one goal or one per word; "if" condition in word problems).

## Decisions in force (owner)

- Report three levels; flexible for chat, normal for agents, perfect for legal documents.
- Conventions flexible when both readings are correct.
- Engines: Devin first, agy (Gemini 4 Hydrogen) in parallel, Copilot (credits near the monthly end), DeepSeek flash only
  as last fallback; headline numbers judged by Devin only (`judge-devin`).
- Don't waste free quotas: no restarts mid-work, reuse verdicts, gold metrics first, judge to confirm.
- Never train on eval/, eval/fresh, eval/gold, corpus-annotations/eval, legacy/. Rules name function words only.

## How to resume after a pause

1. `export PWORKER_HOME=/home/salboaie/work/sopworlds/.pworker-home; node external/Ploinky-Worker/bin/pworker.mjs status`
   (from `/home/salboaie/work/sopworlds`): which jobs finished or failed; engines and limits.
2. Push all three repos after a secrets check (soplang-nlu, webmeet-dataset, external/Ploinky-Worker).
3. Read this page, then the newest entries of [experiments.md](experiments.md) ("in progress" entries first).
4. Gold metrics at HEAD (40 s, no LLM): `node tests/benchmark/semantic-goal/gold-metrics.mjs`.
5. Continue with "Next steps"; record every experiment in experiments.md and update this page at each milestone.
