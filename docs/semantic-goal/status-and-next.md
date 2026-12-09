[Home](../README.md) › [Semantic-goal layer](README.md) › Status and next steps

# Semantic-goal: where we are and what comes next (resume here)

This page: the current state of the semantic-goal reader, what is running, the decisions in force and the ordered list
of next steps, so that work can resume after a restart. Kind: Reference. Updated 2026-12-09 15:30 (Europe/Rome);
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
| Gold set (300 fixed turns, program metrics, no LLM) at 5e6c8e7 | segmentation F1 49.2 (morning 47.4), act type 83.9%, frame roles F1 58.9, linking roles 52%, references 52.8%, exact goals 6.7% | [gold set](../results/2026-12-08-gold-set/README.md); `node tests/benchmark/semantic-goal/gold-metrics.mjs` |

## Done on 2026-12-09 (all pushed)

| Work | Effect | Page |
| --- | --- | --- |
| agy bug batch B2-B16 | on, except B8 | [results](../results/2026-12-09-agy-bug-batch/README.md) |
| Linking-role scorer (learned, CPU) | +20 accepted on 3 draws, p 0.007 — biggest gain | [results](../results/2026-12-09-linking-role-scorer/README.md) |
| Missing linking roles in `linking.sop` | +19, p 0.02 | [results](../results/2026-12-09-linking-roles-table/README.md) |
| Goal segmentation (material, options, reactions, facts) | small, gold 47.4 → 47.6 | [results](../results/2026-12-09-goal-segmentation/README.md) |
| Head words (phrasal verbs, "thanks") | small | [results](../results/2026-12-09-head-words/README.md) |
| Goal types and non-goals | below-flexible 81 → 25 among changed goals, rows 30/13, p 0.014 | [results](../results/2026-12-09-goal-types/README.md) |
| Three-level score in run-official | `results.json` → `levels` | [measures.md](measures.md) |
| Flexible type conventions (4 pairs accepted both ways) | judge rules v2 | [form.md](form.md) |
| Training data: semantic-goal pipeline | ~1,500 new judged train rows (runs 2026-12-08/09) | `webmeet-dataset/semantic-goal/train` |
| pworker: batch answers readable (r1..rn ids, tolerant parser), stuck queues move to free engines | items per request 3.5 → ~10 | Ploinky-Worker f86ad83, 6c83cc7 |

Lesson: hand-written rule fixes now gain 1-2 points each; learned scorers at the rules' decision points gain more.

## Running now

| Work | Where |
| --- | --- |
| Learned model for goal splitting and goal type (like the linking scorer) | agent; page `docs/results/2026-12-09-learned-goal-split-type/` |
| pworker hot config reload (`pworker reload`, `stop --drain`) | agent in `external/Ploinky-Worker` |

## Next steps, in order

1. Done: the paired total on the 2026-12-08 draw (flexible +2.4, perfect +2.8, normal +1.5, not significant). Fix the
   link cycles it found (4 goals: `@w1 theme=$g1` with `@g1 given=$w1`; `goalCore` overflows the stack).
2. Finish the learned split/type model; keep it if gold and judged draws agree.
3. Drive below-flexible errors toward 0% (owner priority): what remains of wrong types and non-goals.
4. Normal level: lost words (largest), then references — train a pronoun/reference scorer on the coreference corpora in
   `webmeet-dataset/corpus-annotations/train` (GUM, LitBank, GAP, WinoGrande) plus judged train rows.
5. Retrain the segmenter act head for rare types with the new judged rows (its learning curve was still rising).
6. Goal recall (goals the reader never wrote): measured on the gold set only; plan a dedicated step.
7. 2026-12-10: Codex resets — use GPT-6 Luna as a second judge on a sample to measure judge agreement (not bulk).
8. Owner review list: `webmeet-dataset/semantic-goal/eval/gold/owner-review.md` (57 turns) and open conventions
   ("Be X and Y" one goal or one per word; "if" condition in word problems).

## Decisions in force (owner)

- Report three levels; flexible for chat, normal for agents, perfect for legal documents.
- Conventions flexible when both readings are correct.
- Engines: Devin first, agy (Gemini 4 Hydrogen) in parallel, Copilot (credits near the monthly end), DeepSeek flash only
  as last fallback; headline numbers judged by Devin only (`judge-devin`).
- Don't waste free quotas: no restarts mid-work, reuse verdicts, gold metrics first, judge to confirm.
- Never train on eval/, eval/fresh, eval/gold, corpus-annotations/eval, legacy/. Rules name function words only.
