[Home](../../README.md) › [Results](../README.md) › Linking-roles table

# Linking-roles table: the roles the linking-word table was missing (2026-12-09)

This page: the second step after the [linking-role scorer](../2026-12-09-linking-role-scorer/README.md). The scorer can
only choose among the roles a `linking.sop` row allows (`may=`). In 32% of the labelled decisions the right role was
not in the row at all ("work **on** this" is theme, but "on" allowed only location, time and topic). This step adds
those roles to the rows, retrains the scorer and measures the new table against the old one, each with its own
scorer. Kind: Reference (measurement record).

**Short answer.** 35 roles were added to 17 rows. Each added role is one the links answers give often (at least 5% of
the row's decisions and at least 25 times). Counted over every labelled linking decision, the reader now picks the
labelled role **71.8%** of the time (was 56.7%) on held-out texts, and **64.6%** (was 52.3%) with real-text-qa held
out. On three new fresh draws (733 distinct rows) the judge accepts **60 → 79** of the goals that differ.
**27 rows get better and 12 get worse (p 0.024).** Speed does not change. **The new table is on by default.**

## The roles added

A role is added when the links answers give it in at least 5% of the row's logged decisions and at least 25 times.
The `unclear` answers are never added. "Share" is the role's share of the row's decisions in the training data.

| Row (linking word) | Roles added (share) |
| --- | --- |
| of | unit (45%), property (5.3%) |
| by | agent (39%) |
| over | duration (35%), theme (14%), standard (13%) |
| upon | theme (33%) |
| as | standard (30%), cause (5.6%), time (5.6%) |
| on | theme (24%) |
| for | theme (21%), rate (8.2%), topic (7.0%) |
| up | theme (20%) |
| with | theme (19%), property (8.3%) |
| like | standard (16%) |
| among | recipient (14%) |
| at | manner (10%), theme (9.2%), rate (7.2%) |
| to + a name | theme (8.3%), standard (7.1%) |
| through | theme (6.6%), time (5.2%) |
| in | theme (5.7%) |
| vs, versus | standard (88%, 93%) |

How it is written: each row gets a copy `<id>.v2` that has the extra roles appended and `switch=linkroles`. The copy
sits right before the old row (`webmeet-dataset/lexicon/en.goal/linking.sop`). With the switch off, the copy is
skipped and the old row counts, so both tables stay comparable. The new roles come after the old ones, so the order of
the old candidates does not change. The rules still name only linking words.

Two rules go with the new roles (switch `linkroles` in `strategies/goal-rules/clauses.mjs`):

| Rule | What |
| --- | --- |
| "of" + unit | form.md writes "8 ounces of milk" as `concept="milk" quantity=8 unit="ounce"`. The measured thing takes the host's place, and the host's word becomes the unit: "two slices of cake" becomes `concept="cake" quantity=2 unit="slice"`. `unit` is a candidate only between two things, never on an action. |
| "through" + instrument | The relation word is kept: "look through the logs" becomes `instrument=$q1`, `@q1 … concept="log" relation=through`. Before, a relation was written only for time, location and destination. This was the dropped relation the first page reported. |

A third fix was found by the unit tests after the measurement: "How much will Geoff spend on sneakers?". "on" + theme
gave "spend" a theme, so the amount that "how much" asks was no longer written. Now a theme that comes from a linking
word does not block the amount. No row of the three draws changes with this fix (checked by reading them again).

## Training and held-out accuracy

The data are the same 54,852 labelled decisions as in the first step. Each decision's candidate list is replaced by the
list of the new row. The features do not change, because the rules log the same decision with the same features
whatever the list holds. Usable rows (2 or more candidates, and the label among them): 32,760 → 48,588. Model `m2`:
58,389 features, 7.2 MB.

Accuracy over every held-out labelled decision. A label outside the row's roles counts as wrong, and so does an
`unclear` label, so no table can reach 100%. A decision with only one candidate counts as that candidate.

| Held-out set (decisions) | First role, old table | Old table + scorer | New table + scorer |
| --- | ---: | ---: | ---: |
| By text: the last tenth of the texts by hash (5,237) | 44.6% | 56.7% | **71.8%** |
| By source: real-text-qa held out (18,688) | 43.3% | 52.3% | **64.6%** |

The same counted only over the decisions whose label is among the candidates (not comparable across tables, because
the new table has more candidates per decision):

| Held-out set | First role | Scorer |
| --- | ---: | ---: |
| Old table, by text / by source | 69.5% / 68.3% | 88.3% / 82.5% |
| New table, by text / by source | 50.5% / 49.4% | 81.2% / 73.8% |

## Judged effect on three new fresh draws

There were three new fresh 10% draws (seeds 612094837, 185730264, 947215308; 270 rows each, none of the seeds used
before). brainVSS `v24-ka-c24-slim` read each draw once. A is the old table with its scorer (`linkroles` off, model
`m1`). B is the new table with its scorer (`linkroles` on, model `m2`). All other switches were at their defaults. Only
the goals that differ were judged: pworker virtual model `judge`, 76 requests (devin-swe2, one through devin-flash),
rules `ce7ef15a1c83`. p is the two-sided exact sign test over the rows that changed.

| Set | Rows that differ | Accepted old → new | Rows better / worse | p |
| --- | ---: | --- | --- | ---: |
| Draw s612094837 | 61 | 21 → 32 | 14 / 4 | 0.03 |
| Draw s185730264 | 47 | 22 → 26 | 7 / 4 | 0.55 |
| Draw s947215308 | 58 | 21 → 24 | 7 / 6 | 1.0 |
| **Three draws, distinct rows only (733 rows)** | 153 | **60 → 79** | **27 / 12** | **0.024** |

8 goals got no verdict (the judge's answer was missing or could not be read). They count as not accepted on either
side. Speed (rules only): 94 / 98 / 95 ms a turn with the old table, and 96 / 90 / 95 ms with the new one. Over the
733 rows, `unit=` appears 3 times (0 before) and `standard=` 78 times (21 before).

## Differing goals read by hand

| Text | Old table | New table | Judge |
| --- | --- | --- | --- |
| "Please write a short educational story about glycolysis …" (a step catalyzed by hexokinase) | `instrument="hexokinase"` | `agent="hexokinase"` | inside a constraint; the row was not judged on it alone |
| "Why do people shrink as they get older?" | `manner=` (as …) | `time=` | rejected → accepted |
| "important unsolved problems: such as protein to small molecule …" | `manner=` | `standard=` | rejected → accepted |
| "What exactly does 'slightly positive curvature of the universe' mean & …" (can it be tested for …) | `beneficiary=` | `theme=` | rejected → accepted |
| "add o in hochot" | `location="hochot"` | `manner="hochot"` | accepted → rejected |
| "should at minimum be able to bond …" | `location="minimum"` | `theme="minimum"` | (both wrong: "at minimum" is a fixed phrase) |

## Tests

| Test | Change |
| --- | --- |
| `tests/goal-linkscore.test.mjs` | new pair: "two slices of cake through the logs", with `linkroles` off and on |
| `tests/goal-unresolved.test.mjs` | passes again thanks to the "how much" fix |
| `tests/semantic-goal.test.mjs` | "8 GB of memory": the logged choice may be possessor or unit |
| `tests/goal-rule-fixes-r3.test.mjs` | "reached for it": the role of "for" is the scorer's; the test checks the binding |
| `tests/goal-bug-batch.test.mjs` B3 | runs with the scorer off. It checks the time value, and in the tests the noun kind head is off, so "3 people" lacks the "living" fact that sends it to beneficiary in normal use |

## What is left

| Item | Note |
| --- | --- |
| `sure=` rows | Only `may=` rows were extended. Rows with a fixed role ("about" topic, "to" destination, "from" source) log no decision, so the data cannot show what they miss. Logging them is the next measure. |
| Fixed phrases | "at minimum", "at least", "in fact": phrases of `sequences.sop`, not roles. |
| Scorer on tests | Unit tests that run with the noun kind head off now see learned choices without the noun facts. Pin the switches where the role is not what is tested. |

## Files

| File | Content |
| --- | --- |
| `webmeet-dataset/lexicon/en.goal/linking.sop` | the `.v2` rows (`switch=linkroles`) |
| `strategies/goal-rules/clauses.mjs` | unit turn, relation for instrument, unit only between things, "how much" fix |
| `strategies/goal-rules/switches.mjs` | `linkroles` (default on) |
| `strategies/goal-rules/linkscore-train.mjs` | measures over every labelled decision (`firstAll`, `scorerAll`) |
| `local-data/soplang-nlu/goal-rules/linkscore/` | `data-v2.jsonl` (candidate lists of the new table), `m2/` (model, `train-report.json`); `model.json` = `m2` |
| `local-data/soplang-nlu/semantic-goal/link-scorer/` | `run-draw-v2.sh`, `judge-v2-s<seed>/`, `union-v2.{old,new}.jsonl`, `verdicts-store/` |
| `$SOP_NLU_RUNS/2026-12-09-linkroles-semantic-goal-official-fresh-s<seed>/linkroles/` | readings `baseline.{old,new,new2}.jsonl` |

---

Up: [Results](../README.md)
