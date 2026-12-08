[Home](../../README.md) › [Semantic-goal layer](../../semantic-goal/README.md) › Segmenter hints h5

# Segmenter hints h5: rules and labels fixed after the h4 diagnosis, measured on the fresh pool (2026-12-08)

**Question.** The [h4 diagnosis](../2026-12-08-segmenter-hints-h4/README.md#wrong-hints-or-correct-hints-used-badly-goal-by-goal-diagnosis)
found hints that were wrong (rare act types, wrong "outside" reference labels) and right hints that the rules used
badly. With the rules and the labels fixed, and the hint heads retrained as h5, do the hints now help the rules on
texts no model has seen? Kind: Reference.

**Answer in short.**

- **No. On the fresh pool the rules alone are still best.** On the same 300 fresh rows (seed 560944488), with every
  variant judged the same way by the local Qwen judge: wires plausible 73.3% rules alone, 72.9% with h4, 72.1% with h5;
  goals accepted 45.4%, 44.7%, 44.4%; pronouns right (Qwen's check of each pronoun) 35.8%, 32.5%, 33.5%.
- **The paired count points the same way.** Of the goals whose circuit differs from the rules alone, Qwen accepted
  only the rules-alone circuit 12 times and only the h5 circuit 4 times (sign test p = 0.08). With h4 the count is 14
  against 7 (p = 0.19). For pronouns that differ: 7 against 2 for h5, 8 against 1 for h4 (p = 0.04).
- **On the old seeds h5 looks better, but that measure is not clean.** More than half of the old seeds' pieces (256 of
  460 and 263 of 478) are in h5's training data. They came in with the texts released for training this morning
  (`releasedTexts`). h4's data held none of them. Old-seed numbers below are for continuity only.
- **h5 is a slightly better model than h4 on held-out pieces** (rarer act types 53.9% against 45.9% on the same 1,498
  pieces), but reference is not better (70.2% against 70.8%).
- **Proposal: keep hints off.** Rules plus h5 does not beat the rules alone on the fresh pool; it is below them, close
  to the noise.
- **Caveat about the judge.** The Qwen judge is lenient. The [train data audit](../2026-12-08-train-data-audit/README.md)
  found about half of its accepted goals wrong. A DeepSeek judging of all three variants was asked for, but this run was
  allowed no DeepSeek spending (`--max-usd 0`). The input for it is ready (see "How to repeat"). Its result could
  change the size of the gaps; nothing measured here suggests it would reverse them.

## Terms used here

| Term | Meaning |
| --- | --- |
| off, h4, h5 | Rules alone; rules with the h4 hint heads; rules with the h5 hint heads. h4 and h5 runs use the new rules (below). |
| Fresh pool | `webmeet-dataset/semantic-goal/eval/fresh/`: 3,000 real user turns that never reached our data. One draw of 10% (300 rows, 855 distinct goals). |
| Old seeds | The draws 899961526 and 263853893 of the pool before 2026-12-08 (the h4 page's rows). |
| Paired count | Only the goals whose circuit differs between two runs can change the score: an identical circuit gets one verdict from the store. "only A" = accepted for A and rejected for B. |
| Pronouns right | The reference check of the local judge (`local-wire-judge.mjs refs`) on each third-person pronoun decision, not goal verdicts. |

## Changes

| Part | Change | Why (h4 diagnosis) |
| --- | --- | --- |
| Act hint (`strategies/goal-rules/hints.mjs`) | Retypes a goal only to a type listed in the table `en.goal.hint` of `lexicon/en.goal/decisions.sop`: `constraint` (from info, query, task) and `commitment` (from info). No code names the types. | Right for constraint in 27 of 33; right for the rarer types in only 3 of 15. |
| Act hint (`links.mjs`) | Never retypes the only request of a text (another request means an earlier goal typed query or task, or a later clause said as a request or a question). | form.md: a constraint said as a command needs another request in the text. Note: the "essay … Be general" case of the diagnosis has another request ("Write"), so this rule does not change it. There the h4 circuit is right by form.md and the judge's "goal split" is a judge disagreement. |
| Reference hint "outside" | No longer weighs down (×0.1) a candidate of the pronoun's own sentence that agrees with it (same number; a person for he/she, no person for it). | "Pam rode the roller coaster … Fred rode it": the coaster lost. |
| Person hint "group" | The +15 weight for plural candidates is removed (the +15 for "third" stays). | "They are visiting Canberra": the +15 picked "source+guide+website+site". No data argued for keeping it. |
| Labels (`strategies/syntactic-segmenter/hints-data.mjs`) | An "outside" label is changed to the word of its antecedent when that antecedent is in the same piece (see below). | 7 of 7 wrong "outside" hints had their antecedent in the same piece. |
| Measurement (`run-official.mjs --no-labels yes`) | Judge and score without the label route, so no variant passes by label match while another is judged. New `compare-variants.mjs`: the paired count and sign test. | 18 of 42 verdict flips in the h4 runs were judge noise; off circuits often passed by label. |

Test: `tests/goal-hints.test.mjs`.

### Relabelling the "outside" labels

The "outside" labels come from three sources. Each was handled by what the source says:

| Source of the "outside" label | Labels | Changed | Rule |
| --- | --- | --- | --- |
| Counted: the circuit refers to a thing whose word is not in the piece | 519 | 0 | The circuit itself names the antecedent, and it is outside the piece: kept. |
| The circuit leaves the pronoun unresolved (criteria wire) | 814 | 26 | Changed when exactly one thing of the piece's circuit is said before the pronoun and agrees with it. |
| A judged "outside" decision of the rules (`refs` column) | 839 | 7 | Same rule. |
| **All** | **2,172** | **33** | |

Agreement: "his"/"her"/"he"/"she" take one name; "its" one thing that is no name; "their" one plural thing; "they"/"them"
only two names joined by "and". Not changed: pointing words ("this", "these": they often mean a clause), reflexives,
a thing of the pronoun's own clause (binding principle B, as the rules), a doer for "it", and a pronoun that follows an
earlier pronoun of the same kind in the piece.

The rule was narrowed in three rounds by checking the changed labels by hand:

| Round | Changed | Right by hand |
| --- | --- | --- |
| 1: every agreeing thing, all sources | 117 | about half ("How many doughnuts will each of them receive": wrong) |
| 2: counted labels kept, actions and times left out | 76 | about 60% |
| 3 (kept): "it" said alone and plural "they"/"them" left out | 33 | 23 (70%): "Agnes Prins … her", "General Motors … their", "Spider Man films … their"; wrong: "the history of its development", "books by their parents" |

In round 2, "it" said alone was right in 8 of 20 and plural "they"/"them" in 0 of 6. Neither was better than the
"outside" label it would replace. 33 changed labels out of about 3,550 reference labels is a small change. The h5 data
also grew with the new training rows (13,146 training pieces against 11,758 for h4), so the h4 → h5 difference is
not the relabelling alone.

## h5 heads (same recipe as h4: pworker job `segmenter-hints-train`, CPU, 1 own layer, 40 epochs)

358 s on the CPU. Parity: 300 of 300 held-out channels identical with the heads on.

| Held out: h5's 1,498 pieces, same for both | h4 | h5 |
| --- | --- | --- |
| act, all labelled words (4,537) | 74.5% | **75.3%** |
| act, info/query/task | **78.3%** | 78.2% |
| act, the 17 rarer types | 45.9% | **53.9%** |
| constraint (233 words) | | 124 right (h4 data: 61 of 156) |
| ref, all (346) | **70.8%** | 70.2% |
| ref: antecedent in piece / no referent / outside (right of 112 / 21 / 213) | 53 / 4 / 188 | 54 / 5 / 184 |
| person | 95.4% | **95.6%** |

The held-out pieces are split by source id, so h4 never trained on them either.

## Comparison (local Qwen judge for every variant, no label route, no DeepSeek)

Fresh pool, seed 560944488, 300 rows (165 short, 57 long, 78 with context), 855 distinct goals, 212 judged pronouns:

| Variant | Wires plausible | Goals accepted | Goals accepted, rows with a pronoun | Pronouns right |
| --- | --- | --- | --- | --- |
| off (rules alone) | **73.3%** (2,269 / 3,095) | **45.4%** (388 / 855) | **44.7%** | **35.8%** (76 / 212) |
| h4 + new rules | 72.9% | 44.7% (382) | 43.4% | 32.5% (69) |
| h5 + new rules | 72.1% | 44.4% (380) | 43.3% | 33.5% (71) |

Paired counts against the rules alone (goals and pronoun decisions that differ):

| Draw | Variant | Goals differing | only off accepted | only hints accepted | p | Pronouns differing | only off right | only hints right | p |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| fresh | h4 | 87 | 14 | 7 | 0.19 | 41 | 8 | 1 | 0.04 |
| fresh | h5 | 74 | 12 | 4 | 0.08 | 41 | 7 | 2 | 0.18 |
| old 899961526 * | h5 | 51 | 3 | 13 | 0.02 | 20 | 5 | 5 | 1 |
| old 263853893 * | h5 | 87 | 8 | 18 | 0.08 | 27 | 10 | 2 | 0.04 |

Old seeds (continuity; * h5 trained on more than half of their pieces, see above), same judging:

| Draw | Variant | Wires plausible | Goals accepted | Pronouns right |
| --- | --- | --- | --- | --- |
| 899961526 | off | 75.6% | 40.4% (223 / 552) | 56.3% (63 / 112) |
| 899961526 | h4 | 76.1% | 41.1% | 57.1% |
| 899961526 | h5 * | 76.9% | 42.2% | 56.3% |
| 263853893 | off | 78.2% | 48.7% (285 / 585) | 54.1% (79 / 146) |
| 263853893 | h4 | 79.1% | 50.4% | 52.7% |
| 263853893 | h5 * | 78.0% | 50.6% | 48.6% |

These old-seed numbers are lower than on the h4 page (e.g. off goals 40.4% here against 57.3% there for both seeds)
because no circuit passes by label now: every one is read by the judge.

On the old seeds h4 (not trained on them) is a little above the rules alone (goals +0.7 and +1.7 points). On the fresh
pool h4 is a little below (−0.7). The new rules may help a little on the old pool's kind of text, but not on fresh text.

### Noise

Identical circuits share one verdict, so only the differing goals (74-87 on the fresh draw) carry the comparison.
Between the two clean draws the gaps change sign (h4: +0.7/+1.7 on the old seeds, −0.7 on fresh), so one draw of
300 rows cannot resolve gaps under about 1.5 points of goals. The fresh-pool gaps for h5 (−0.9 goals, −2.3 pronouns)
are at that level. The paired counts lean towards the rules alone (12 against 4, p = 0.08). No measure has the hints
above the rules alone on fresh text.

### What the h5 losses on the fresh pool look like (examples, not counted)

- A quoted assistant reply "I can help you with …" pasted in by the user, retyped `commitment`. The commitment row of
  the table allows retyping from info, and the statement is not the user's.
- "ask" in a story request retyped `constraint`.
- Most other flips keep the goal's head wire and change a `given` link or a pronoun's antecedent.


## DeepSeek judging of the differing goals (fresh pool, added 2026-12-08)

DeepSeek (`deepseek-v4-1-flash` via vibe) judged the 995 distinct goals of the three variants in a separate store
(`$SOP_NLU_LOCAL_DATA/semantic-goal/official/hints5-deepseek/store`), cost $2.98. Paired count with
`SEMANTIC_GOAL_JUDGED=<that store> compare-variants.mjs <off dir> <hints dir>`; only goals whose circuit differs count.

| Pair | Goals differing | Only off accepted | Only hints accepted | Both | Neither | Open | Sign test p |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| off vs h4 | 87 | 8 | 12 | 8 | 54 | 5 | 0.50 |
| off vs h5 | 74 | 6 | 4 | 10 | 49 | 5 | 0.75 |

Reading: with the stricter judge the hints neither help nor hurt; the Qwen-judged loss for h5 (12 against 4) shrinks
to 6 against 4, inside chance. Most differing goals are wrong in both variants (54 and 49 "neither"): where the hints
change a circuit, the rules get that goal wrong anyway. Pronouns were not re-judged here (the DeepSeek pass judged goal
wires only; the 41 differing pronoun decisions stay open). Decision unchanged: hints off.

## Decision proposal

Keep hints off (`SOP_GOAL_HINTS` unset; no default hints model). h5 is kept as the newest heads; h3 and h4 are kept for
comparison. If hints are tried again:

1. Judge the comparison with DeepSeek (or adjudicated) on the fresh pool, given the leniency of the Qwen judge.
2. Leave the released old-pool texts out of any measure of a model trained after 2026-12-08.
3. Consider dropping `commitment` from the table.

## How to repeat

| Step | Command |
| --- | --- |
| Data | `node strategies/syntactic-segmenter/hints-data.mjs $SOP_NLU_LOCAL_DATA/syntactic-segmenter/hints/data.jsonl` (h4's data kept in `hints/h4-data/`, h3's in `hints/h3-data/`; the relabelled examples are in `data.stats.json`, `outsideRelabelled`) |
| Train | `pworker gpu-job submit --kind segmenter-hints-train --kinds workflows/jobs --priority 60 --name segmenter-hints-h5 --param out=$SOP_NLU_LOCAL_DATA/syntactic-segmenter/hints/h5 --param layers=1 --param epochs=40` |
| h4 on h5's held-out | `hints.py measure ... --hints .../h4/hints.pt --data .../hints/data.jsonl --out .../h5/measure-h4-on-h5-data.json` |
| Fresh draw | `run-official.mjs prepare --pool fresh --run $SOP_NLU_RUNS/2026-12-08-hints5-off-semantic-goal-official-fresh-s560944488`, then copy `draw.jsonl` and `build.json` to the h4 and h5 folders |
| Read | `run-official.mjs read --run <dir> [--hints .../h4/hints.pt or .../h5/hints.pt]` |
| Judge and score | `SOP_LLM_URL=http://127.0.0.1:18080/u/qwen SOP_LLM_PURPOSE=sop:hints-h5 SOP_LLM_PRIORITY=60 run-official.mjs judge --run <dir> --max-usd 0 --no-labels yes`, then `score --run <dir> --no-labels yes` |
| Paired count | `node tests/benchmark/semantic-goal/compare-variants.mjs <off dir> <hints dir>` |
| DeepSeek pass (run 2026-12-08, $2.98, 995 goals) | input ready: `$SOP_NLU_LOCAL_DATA/semantic-goal/official/hints5-deepseek/todo.jsonl` (300 rows, 1,001 distinct goals of the three variants); `SEMANTIC_GOAL_JUDGED=<separate store> local-wire-judge.mjs wires <todo> <run> --engine deepseek --max-usd 5 --cost <f> --completeness on < /dev/null`, then `compare-variants.mjs` with the same `SEMANTIC_GOAL_JUDGED` |

Run folders: `$SOP_NLU_RUNS/2026-12-08-hints5-{off,h4,h5}-semantic-goal-official-fresh-s560944488` and
`…-hints5-{off,h4,h5}-semantic-goal-official-s{899961526,263853893}` (results.json each; no README, no publish).
Verdicts in `webmeet-dataset/semantic-goal/verdicts/`.

---

Up: [Semantic-goal layer](../../semantic-goal/README.md) · Previous: [Segmenter hints h4](../2026-12-08-segmenter-hints-h4/README.md)
