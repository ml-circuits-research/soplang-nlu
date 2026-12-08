[Home](../../README.md) › [Results](../README.md) › Rules stack: small fixes measured together

# Rules stack: small fixes to the semantic-goal rules, measured together (2026-12-08)

This page: four more small fixes to the semantic-goal rules, each behind a switch, measured as one stack (all on
against all off) on four fresh draws, with each fix also switched off alone. Kind: Reference (measurement record).

**Short answer.** The whole stack as first planned is **not** positive: the "for + thing" fix loses as much as it
wins. Without it, the stack (time class + discourse phrases + implicit head) gives **35 → 41 accepted goals** among
the goals that differ on four fresh draws (300 rows each), **rows 17 better / 8 worse, p = 0.11**. Every one of the
four draws goes the same way (4/2, 5/3, 4/1, 4/2), but the total is still not significant. The gain is mostly the
time class ("a day", "for a long time", "in 6 hours", "the other day"). The time class and the discourse phrases cost
about 6 ms a turn and are **now on by default**; the implicit head (few rows, doubles the reading time) and the "for"
fix stay **off**. Fix 5 (name or common noun) was not done.

## The fixes

| Switch (`SOP_GOAL_<NAME>=on/off`) | What it does | Where |
| --- | --- | --- |
| `TIMEKIND` | The noun kind head gets a second small output on the same pass: p(time) and p(physical) per word. A common noun or number it reads as a time (p ≥ 0.8) after a linking word counts as a time for the linking table ("for" + time: duration; "in"/"on" + time: time); a later complement read as a time is the time ("one day", "this weekend"). "on" + a physical thing (p ≥ 0.7) after a thing is a place, not the topic | `nounkind.py` (`--time`), `nounkind.mjs` (`timeAt`, `physicalAt`), `clauses.mjs`, `linking.sop` (`on.physical`) |
| `DISCOURSE` | Discourse phrases (19 rows: "in this case", "in general", "in short", "on the other hand", "by the way", "after all", …) become nothing, also when the phrase has a determiner ("in this case") | `sequences.sop` `mark=discourse`, `clauses.mjs` |
| `IMPLICIT` | The implicit-parts head fills a missing doer/object only at p ≥ 0.9 (was 0.7), and only when the noun kind fits: no thing as the doer of a verb whose doer is a person (`verbs.sop agent=person`), no time as an object. Head retrained without the 13 TreeDST carry-over labels (i2; held-out doer 91.4%, object 69.7%, same as i1) | `implicit.mjs`, `implicit-data.mjs` |
| `FORPURPOSE` | "for" + a thing is the purpose only when the thing is an action word (an -ing form of a known verb, or a bare word used mostly as a verb); else the row's first candidate (beneficiary) | `clauses.mjs` `actionWord`, `linking.sop` condition `thing_action` |
| `STACK` | turns all of them on or off; a single switch overrides it | `strategies/goal-rules/switches.mjs` |

All switches name only function words; no noun lists. "symbols on the cheek" (fix 4b) uses the new physical class.

## The time class

| Item | Value |
| --- | --- |
| Labels | corpus-annotations **train/** only: the `roles` spans of 13 dialogue and NLU corpora (time, duration, frequency → time; location, source, destination → physical; other roles → other), and GUM/LitBank entity types (time → time; place, object, substance, plant, FAC, LOC, GPE, VEH → physical; the rest → other). The corpora mix time and duration ("snooze for 10 minutes" is labelled time), so they are one class; the linking word decides duration |
| Check of the spans | the word before a time span: "for" 12.9%, "at" 12.3%, "on" 11.7%, "the" 9.2%, sentence start 6.9%, "this" 5.9%, "next" 4.0%, "in" 1.9%, "by" 1.9%: mostly function words, as expected |
| Data | 42,316 training pieces (20,000 with time spans, 12,000 with other spans, 10,316 noun kind pieces) |
| Model | one transformer layer + linear output on the frozen trunk (`combvss-current`), 0.70 MB, 12 epochs on the CPU (3 min); `local-data/soplang-nlu/syntactic-segmenter/timekind/t1/timekind.pt`. The noun kind head n1 is not changed |
| Held-out (train data held out by source id, LitBank documents held out; 3,956 pieces, 9,190 words) | all 92.7%; time 97.6% (said time at p ≥ 0.8: 97.9% right, finds 96.6% of time words); physical 86.2% (at p ≥ 0.8: 90.7% right); other 90.9%. Literary text is the weakest (LitBank 79%) |

## How it was measured

| Item | Value |
| --- | --- |
| Draws | four fresh 10% draws of the fresh pool, new seeds: 731204519, 482913067, 306775841, 159482633 (300 rows each) |
| Syntax | brainVSS `v24-ka-c24-slim`, shared cache; the same readings on both sides |
| Rules | the same code on both sides (commit ab9d22c), switches only: `SOP_GOAL_STACK=off` against `=on` and `=on` with one switch off |
| Judge | only the goals that differ, pworker virtual model `judge` (`judge-differing.mjs`, about 10 goals a request, rules `judge-rules ce7ef15a1c83`, complete wires); 127 + 11 jobs' requests, all answered (devin-swe2, one devin-flash); a goal judged once is reused; verdicts in a store of their own |
| Numbers | goals accepted only on one side among the differing goals; rows better / worse; two-sided sign test on rows |

A first reading (before ab9d22c) let a question word or a person take the time or physical class ("what is this video
about": time; "focus on you": place). Fixed; the "on" side was read again and the new goals judged.

## Results

### The stack, against all off

| Draw | Stack | Rows differ | Accepted off → on | Rows better / worse | p |
| --- | --- | ---: | --- | --- | ---: |
| 731204519 | all four | 63 | 30 → 37 | 10 / 4 | 0.18 |
| 482913067 | all four | 56 | 34 → 32 | 7 / 6 | 1 |
| 306775841 | all four | 56 | 26 → 25 | 5 / 6 | 1 |
| 159482633 | all four | 63 | 36 → 37 | 6 / 5 | 1 |
| **4 draws** | **all four** | 238 | **126 → 131** | **28 / 21** | **0.39** |
| 731204519 | without `forpurpose` | 18 | 3 → 5 | 4 / 2 | 0.69 |
| 482913067 | without `forpurpose` | 19 | 19 → 18 | 5 / 3 | 0.73 |
| 306775841 | without `forpurpose` | 18 | 7 → 10 | 4 / 1 | 0.38 |
| 159482633 | without `forpurpose` | 23 | 6 → 8 | 4 / 2 | 0.69 |
| **4 draws** | **without `forpurpose`** | 78 | **35 → 41** | **17 / 8** | **0.11** |

About 1,050 goals a draw, so +6 goals over four draws is about +0.15 points of all goals.

### One fix at a time (switched off from the stack)

| Fix | Where | Rows it changes | Accepted without → with | Rows better / worse |
| --- | --- | ---: | --- | --- |
| `forpurpose` | 4 draws | 188 | 95 → 94 | 13 / 15 (p 0.85) |
| `timekind` | draw 731204519 | 13 | 2 → 3 | 2 / 1 |
| `implicit` | draw 731204519 | 4 | 2 → 3 | 1 / 1 |
| `discourse` | draw 731204519 | 1 | 0 → 0 | 0 / 0 |

"for" + a thing is very common (it changes about 47 rows a draw); with the fix most become `beneficiary`: "looking for
a way", "ask for the number", "a tune for the Lotus Evija". The judge rejects those as often as the old `purpose`. The
syntax-only test (an action word after "for") is too weak; "for" + a thing stays as before.

The implicit head changes very few rows at p ≥ 0.9 (4 of 300), so it adds little at a high cost in time.

### Reading time (rules only, syntax from the files, one draw, quiet machine)

| Variant | ms a turn |
| --- | ---: |
| all off | 77 |
| time class + discourse (the new default) | 83 |
| + implicit head | 160 |

## Five differing goals read by hand

| Text | Off | On | Judge |
| --- | --- | --- | --- |
| "How many calories should an adult eat a day?" | `theme="day"`, calories as recipient | `theme=` calories, `time="day"` | rejected → accepted |
| "My daughter has been asking for fish as pets for a long time." | `purpose=` time | `duration=` time | rejected → accepted |
| "i am tired of seeing the ads on the videos i watch" (implicit) | `see` with no doer | `see agent=user inferred=agent` | rejected → accepted |
| "the humor is different, and would play into UK sitcom tropes" (implicit) | `play` with no doer | `play agent=` humor | accepted → rejected: a doer filled where the judge wanted none |
| "…formulate a masterclass … in a …" (long prompt) | `location=` | `time=` | rejected both ways; one other goal of the row flipped from accepted to rejected with no change in its own wires (the judge read changed linked goals) |

## What is left

| Item | Note |
| --- | --- |
| Fix 5: name or common noun | not done: the rules already read a capitalised word inside a sentence as a name, and title-case texts were fixed in group 3; a cheap sign needs a case the judge rejects often enough to measure |
| "for" + a thing | purpose or beneficiary: neither syntax nor the noun kind settles it; the judge itself is not consistent here |
| Significance | four draws are still not enough for p < 0.05 at this size of effect; the direction held in all four draws |

## Files

| File | Content |
| --- | --- |
| `strategies/goal-rules/switches.mjs` | the switches and their defaults |
| `strategies/syntactic-segmenter/nounkind.py` | `build-time`, `train --field time`, `measure-time`, `serve --time` |
| `strategies/syntactic-segmenter/hints-data-corpus.mjs` | `nounkind` mode writes the `time` field (entity classes) |
| `tests/benchmark/semantic-goal/probe-rules.mjs` | read texts live and print the goals (quick checks) |
| `webmeet-dataset/lexicon/en.goal/{sequences,linking}.sop` | discourse rows, `on.physical`, `thing_action` |
| `local-data/soplang-nlu/syntactic-segmenter/timekind/` | data, model t1, `t1/measure.json` |
| `local-data/soplang-nlu/syntactic-segmenter/implicit/i2/` | the implicit head without carry-over labels |
| `local-data/soplang-nlu/semantic-goal/rules-stack/` | `run-draw.sh`, judge requests and answers, `verdicts-store/` |
| `$SOP_NLU_RUNS/2026-12-08-stack-semantic-goal-official-fresh-s<seed>/stack/` | readings: `baseline.{off,on,on-no-*}.jsonl` (`v1/`: the "on" readings before ab9d22c) |

---

Up: [Results](../README.md)
