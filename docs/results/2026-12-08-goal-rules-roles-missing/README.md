[Home](../../README.md) › [Results](../README.md) › Goal rules: roles of linking words, things joined by "and", grammar words

# Goal rules: roles of linking words, things joined by "and", grammar words (2026-12-08)

This page: three groups of fixes to the semantic-goal rules (`strategies/goal-rules/` and the `en.goal` lexicon), aimed
at the two biggest causes of rejection in the [judged baseline](../2026-12-08-semantic-goal-baseline-judge/README.md)
(33.6% of goals accepted): a wrong role after a linking word ("role", 201 goals) and things left out ("missing", 200
goals). Kind: Reference (measurement record).

**Short answer.** Group 2 (things joined by "and" kept whole) and group 3 (grammar words and capitals) help; each
gains a few goals on a fresh draw, with no row made clearly worse. Group 1 (the role of a linking word): see its
section. None of the gains is significant alone: few rows change, so the sign test cannot reach p < 0.05.

## How it was measured

| Item | Value |
| --- | --- |
| Work data | train rows only (`semantic-goal/train`, 700 rows with labels): `tests/benchmark/semantic-goal/mine-linking.mjs` counts, per linking word, the role in the labels against the role the rules give; the rejection patterns of the baseline page |
| Each group | a **fresh 10% draw** of the fresh pool (300 rows), a new seed per group; the same syntax readings (brainVSS `v24-ka-c24-slim`, shared cache) read twice by the rules, with the group off (base) and on |
| Switches | `SOP_GOAL_COORDINATION=off` (group 2), `SOP_GOAL_GRAMMAR=off` (group 3); group 1 base read with the code and lexicon of the commit before it |
| Judge | only the goals that differ between the two readings, through pworker's virtual model `judge`, as a `job batch` of about 10 goals per request (`tests/benchmark/semantic-goal/judge-differing.mjs`: same rules and answer form as `local-wire-judge.mjs`, rules `judge-rules ce7ef15a1c83`, complete wires required); verdicts in a store of its own |
| Numbers | goals accepted only in the base reading, only in the fixed reading; rows better or worse; two-sided sign test on rows |

The base of each later group already has the earlier groups on (the fixes stack).

## Group 1: the role of a linking word from what it hangs on and what follows

What changed (lexicon `en.goal/linking.sop` and `verbs.sop`, generic code in `clauses.mjs`):

| Fix | Example |
| --- | --- |
| "in" after a verb of saying or writing (verbs.sop `express=yes`) is the manner | "Explain it in simple terms": manner, not location |
| "on" after a thing, or after a verb of saying, is the topic | "an essay on climate change": topic |
| "for" + a living being (noun kind head) is the beneficiary, + a thing the purpose | "for my mother" / "for the trip" |
| "with" + a living being is the accompanier | "with her sister" |
| "between" after a thing: the things are its theme | "the difference between tea and coffee" |
| "by" + a name or a living being after a thing is the agent | "a novel by Tolstoy" |
| a marker of several words is read whole | "based on" source, "in order to" purpose, "because of" cause, "compared to" standard |

The noun kind head's "living" reading is not trusted when the person head's "alone" check failed ("people with
allergies", "children with autism": the head reads the condition as a person).

Draw: seed 375360837 (300 rows, 1,083 goals). 69 rows differ, 181 goals each side.

| Measure | Value |
| --- | --- |
| Goals accepted only in the base | GROUP1_ONLYA |
| Goals accepted only with the fix | GROUP1_ONLYB |
| Rows better / worse | GROUP1_ROWS |
| p (sign test on rows) | GROUP1_P |

## Group 2: things joined by "and" kept whole

| Fix | Example |
| --- | --- |
| a question about several things joined by "and" asks each | "What is the tone and intent?": two goals |
| a fragment of several things ("Also nouns and verbs") gives one goal each, with the nuance said once for all | focus=addition on each |
| a later thing with no word of its own takes the possessor and the known sign of the first | "my articles and tenses" |
| a linking word hanging on the joined things applies to each | "pros and cons of a mail": both have the possessor |

Draw: seed 198357979 (300 rows; 1,089 goals in the base, 1,105 with the fix). 18 rows differ: 25 goals in the base, 41
with the fix.

| Measure | Value |
| --- | --- |
| Goals accepted in the differing rows | base 3, with the fix **12** |
| Rows better / worse | 6 / 1 |
| p (sign test on rows) | 0.125 |
| Accepted share of the draw (if the rest is as in the baseline, 33.6%) | 366 of 1,089 → 375 of 1,105: **33.6% → 33.9%** |

Read by hand: "what are con and pro of a mail in gmx.com?" gives two goals, each with `possessor` the mail (both
accepted; the base had one goal, "con" alone, rejected). In "I need to you create ... Instagram Bio", two of the new
goals are thin (`concept="thing" quantity=all`, `concept="marketing"`); the judge accepted them, but they say little.
The one worse row (a long spoken text, "So, so today I'd like to talk about argument that two of my best friends
had ..."): the goal "refine ... elegantly" went from accepted to rejected although its own wires are the same; only the
goals it is given as context changed (the new goals of the joined things). So that loss is the judge reading a
different context, not a wrong wire.

## Group 3: grammar words and capitals

| Fix | Example |
| --- | --- |
| "a little", "a bit", "a little bit" (sequences.sop `degree=low`) are a degree, not a manner "a" | "feeling a little tired": manner tired, degree=low |
| an article read as a modifier is no description | "was a little above": not concept="a" |
| a verb and its particle as a noun are one word | "a follow up": "follow-up" |
| a text in title case: a known noun after an article or possessive, or plural, is a common noun | "My Kids Knew": kid, not name "Kids" |
| a text all in capitals is read in small letters ("I" kept) | "CREATE A GRAPHICAL REPRESENTATION OF THE METHODOLOGY" |

Draw: seed 604118273 (300 rows, 1,013 goals). Only 3 rows differ (4 goals each side).

| Measure | Value |
| --- | --- |
| Goals accepted in the differing rows | base 0, with the fix **2** |
| Rows better / worse | 2 / 0 |
| p (sign test on rows) | 0.5 |
| Accepted share of the draw | about +0.2 points |

Read by hand: the capitals text now gives `concept="representation" property="graphical" possessor=$q1` (accepted; the
base had six names "A", "GRAPHICAL" … "METHODOLOGY"). "a pant that was a little above the ankles" gives `concept="be"
degree=low location=…` (accepted; the base had `concept="a" manner="little"`).

## What is left

| Cause | Examples |
| --- | --- |
| time words that are nouns | weekdays and months, "at night", "at the end", "in 30 minutes" |
| "you" in a general question read as the assistant | "how do you cook rice" |
| examples after "like", "such as" | not linked as examples |
| a linking word that belongs to the verb before | "share feedback on" |
| the doer of nested and relative clauses | a large part of the "missing" cause |
| a stated "only" lost | focus=only |
| "for $7 each" read as a duration | an older defect |
| "for" + a thing: purpose or beneficiary | train labels often say beneficiary, the judge's examples purpose; the rules follow the judge |

## Files

| File | Content |
| --- | --- |
| `strategies/goal-rules/clauses.mjs`, `references.mjs`, `links.mjs`, `index.mjs`, `nounkind.mjs` | the fixes |
| `webmeet-dataset/lexicon/en.goal/{linking,verbs,sequences}.sop` | the lexicon rows |
| `tests/goal-rule-fixes-r4.test.mjs`, `tests/goal-rule-fixes-r5.test.mjs` | unit tests per fix |
| `tests/benchmark/semantic-goal/judge-differing.mjs` | judge only the goals that differ, compare, sign test |
| `tests/benchmark/semantic-goal/mine-linking.mjs` | label role against rule role per linking word (train rows) |
| `$SOP_NLU_RUNS/2026-12-08-gr-*-s{375360837,198357979,604118273}` | the readings of each draw |
| `local-data/soplang-nlu/semantic-goal/goal-rules-roles/judge-g*/` | the judge requests, answers and verdicts |
