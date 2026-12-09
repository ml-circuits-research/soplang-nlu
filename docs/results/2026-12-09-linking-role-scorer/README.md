[Home](../../README.md) › [Results](../README.md) › Linking-role scorer

# Linking-role scorer: a small learned choice at the rules' open linking words (2026-12-09)

This page: step E2 of the outside review (`semantic-goal-agy-proposal.md`, sections 6.1-6.2). It adds a small learned
scorer at one decision point of the semantic-goal rules reader (`strategies/goal-rules/`), measures it on held-out
training data and on three fresh draws, and turns it on by default. Kind: Reference (measurement record).

**Short answer.** Where the linking-word table (`linking.sop`) leaves several roles open (`may=`: "in" may be location,
time, manner, destination or duration), the rules took the first one. The scorer picks among the same roles instead.
On held-out training data it picks the labelled role **87.1%** of the time; taking the first role gets **66.5%**.
On three fresh draws (734 distinct rows) the judge accepts **101 → 121** of the goals that differ between the two
versions. **32 rows get better and 13 get worse (p 0.007).** Speed does not change. **The scorer is now on by default.**

## What the scorer does

| Item | Description |
| --- | --- |
| Where | `linkRole()` in `strategies/goal-rules/clauses.mjs`, only where a `linking.sop` row has `may=` (open roles). Rows with `sure=`, and `when=` rows with a single `role=`, are not touched. |
| What it may choose | Only the roles that the row lists. It never adds a role. When it is unsure, it still picks the role with the highest score. A threshold (`SOP_GOAL_LINKSCORE_MIN`) exists but is 0. |
| Model | Conditional logistic regression. Each candidate role gets a score: the sum of the weights of the decision's features. A softmax is taken over the candidates only. |
| Features | The linking word. The word before it and the word after it. The head word of the phrase it opens, plus the last 3 letters of that word, its shape (number, capital, word) and its first word. Whether the phrase is a noun phrase or a clause. The action or thing the phrase hangs on. The facts the rules already computed (person, living, time point, quantity, ...). Each feature is used alone and also paired with the linking word. |
| Rules vs data | The rules still name only function words. Words of the text, such as nouns, appear only as feature values of the learned weights. |
| Size and speed | 40,425 features, 4.0 MB of JSON in `local-data/soplang-nlu/goal-rules/linkscore/model.json`. Loading takes 43 ms once; each decision takes about 9 µs on the CPU. |
| Switch | `linkscore` in `strategies/goal-rules/switches.mjs` (`SOP_GOAL_LINKSCORE=on/off`). Default **on**. Without the model file, the reader prints a warning and takes the first role, as before. |
| Log | The decision log has `rule: 'linkscore'` and the score of every candidate (`scores`). |

## Training data

The labels are the `links` answers (`local-data/soplang-nlu/links-column/answers.jsonl`; written by DeepSeek and
Qwen on 2026-12-06, never judged). A label belongs to one relation wire of a training row's syntax circuit.
`strategies/goal-rules/linkscore-data.mjs` reads each such row with the rules themselves, using the row's own syntax
circuit as one piece. It keeps every open linking-role decision the rules log, with its features. So training sees
exactly the features the reader computes, and training and reading cannot drift apart. The excluded rows are the same
as for the segmenter's links head (`links-data.mjs`): every `eval/` folder, the official benchmarks, the public
prompts, near duplicates of evaluation texts, and the real-segment development set.

| Count | Value |
| --- | --- |
| Training rows with a links answer, read by the rules | 82,304 (2,034 left out as evaluation texts) |
| Open linking-role decisions logged with a label | 54,852 |
| Decisions with 2 or more candidate roles | 48,050 |
| Of those, the label is not among the row's roles | 15,290 (32%): no choice among the candidates can be right |
| Usable rows: 2 or more candidates, and the label among them | 32,760 |

The labels that fall outside the row's roles show where the table itself is missing roles. The most frequent cases
are "on" + theme ("work on this"), "of" + unit ("two slices of cake"), "with" + theme or property, "in" + whole or
unit, and "as" + standard. The scorer cannot fix these. They belong to the table (see "What is left").

## Accuracy on held-out data

"First" is the old rule. "Majority" is the most frequent label for the same linking word and the same candidate list
in the training part. "Scorer" is the new model. Only usable rows are counted.

| Held-out set | First | Majority | Scorer |
| --- | ---: | ---: | ---: |
| By text: the last tenth of the texts by hash, 3,058 decisions | 66.5% | 69.1% | **87.1%** |
| By source: all of real-text-qa held out, trained on the other sources, 10,802 decisions | 65.3% | 65.9% | **80.9%** |

The split by source is the stricter test. Pieces of real segments can share words with the segments they come from,
so the split by text may be a little optimistic.

Per word, held out by source (the words with the most decisions):

| Word (decisions) | First → scorer |
| --- | --- |
| in (4,604) | 76.5% → 86.7% |
| on (1,221) | 58.1% → 90.3% |
| with (1,143) | 46.9% → 63.3% |
| of (759) | 27.3% → 49.9% |
| at (649) | 83.8% → 94.3% |
| for (613) | 56.1% → 68.8% |
| by (427) | 66.0% → 84.5% |
| to + a name (286) | 65.0% → 77.6% |
| through (199) | 55.3% → 83.4% |
| while (195) | 69.2% → 90.8% |
| so (193) | 29.0% → 72.0% |
| without (165) | 99.4% → 99.4% |
| since + a clause (81) | 91.4% → 88.9% |

## Judged effect on fresh draws

The method is the same as the [bug batch](../2026-12-09-agy-bug-batch/README.md). There were three new fresh 10% draws
(270 rows each). brainVSS `v24-ka-c24-slim` read each draw once, and the rules then ran with the scorer off and on. All
other switches were at their defaults. Only the goals that differ between the two versions were judged: pworker
virtual model `judge` (`judge-differing.mjs`, about 10 goals a request, rules `ce7ef15a1c83`), 107 requests, all
answered by devin-swe2. A row is better (or worse) when more (or fewer) of its goals are accepted with the scorer on.
p is the two-sided exact sign test over the rows that changed.

| Set | Rows that differ | Accepted off → on | Rows better / worse | p |
| --- | ---: | --- | --- | ---: |
| Draw s384920175 | 48 | 49 → 50 | 10 / 7 | 0.63 |
| Draw s731056482 | 67 | 47 → 57 | 15 / 6 | 0.08 |
| Draw s259184637 | 54 | 23 → 36 | 14 / 2 | 0.004 |
| **Three draws, distinct rows only (734 rows)** | 151 | **101 → 121** | **32 / 13** | **0.007** |

The draws overlap: 76 of their 810 rows appear in more than one draw. The last line counts each row once. Adding up
the three draws instead would give 119 → 143 and 39 / 15, which counts the repeated rows twice.

Speed (rules only, syntax read from files): 100 / 107 / 98 ms a turn with the scorer off, and 96 / 115 / 97 ms with it
on. That is within run-to-run noise.

## Differing goals read by hand

| Text | Off (first role) | On (scorer) | Judge |
| --- | --- | --- | --- |
| "Give me your best ideas for MUD … in the modern age" | `location=` age | `time=` age | rejected → accepted |
| "can you make your reply more concise, in two sentences?" | `location=` two sentences | `manner=` two sentences | rejected → accepted |
| "Topless awkwafina laughing with John Cena" | `instrument=` John Cena | `accompanier=` John Cena | rejected → accepted |
| "compare the main futures of mail in gmx with gmail" | `location="gmx"` | `manner="gmx"` | accepted → rejected (a wrong choice) |
| "earn $15,000 … each time my balance increases by $100,000" | `instrument=100000` | `manner=100000` | both rejected (the goal has other errors) |

Unit tests: `tests/goal-linkscore.test.mjs` (with the switch on, only the row's roles are chosen; with it off, the first
role). Two older tests now expect the scorer's choice: "on Monday" is `time` (before: `location`), and "in p5.js" is
location or manner.

## What is left

| Item | Note |
| --- | --- |
| Roles missing from the table | 32% of the labelled decisions have a label that is not among the row's roles: "on" theme, "of" unit, "with" theme/property, "in" whole/unit, "as" standard. Add these to `linking.sop` as `may=` rows; the scorer then learns them. |
| Relation lost | When the role changes from location to instrument ("through sequences"), the relation word (`relation=through`) is dropped, because a relation is only written for time, location and destination (`relationOf`). |
| Unjudged labels | The training labels were never judged. A clean dev set (Flash + DeepSeek agreement, per the proposal) would show how much of the 13-20 point gain is real. |
| More data | The corpus-annotations role spans and the segmenter's `lk` head (68% unrestricted) were not used. Either could become a feature or more labels. |
| Same method elsewhere | The complement-role decision (E4) has the same shape. |

## Files

| File | Content |
| --- | --- |
| `strategies/goal-rules/linkscore.mjs` | features, scoring, choice |
| `strategies/goal-rules/linkscore-data.mjs` | training rows: the rules read training rows and log their decisions |
| `strategies/goal-rules/linkscore-train.mjs` | training, held-out measures, model export |
| `strategies/goal-rules/clauses.mjs` | `scoredDecision()` in `linkRole()`; the relation wire passed as `ctx.site` |
| `local-data/soplang-nlu/goal-rules/linkscore/` | `data.jsonl`, `collect.sh`, `m1/train-report.json`, `model.json` (installed copy of `m1`) |
| `local-data/soplang-nlu/semantic-goal/link-scorer/` | `run-draw.sh`, judge requests and answers per draw, `verdicts-store/`, `union.{off,on}.jsonl` |
| `$SOP_NLU_RUNS/2026-12-09-linkscore-semantic-goal-official-fresh-s<seed>/linkscore/` | readings `baseline.{off,on}.jsonl` |

---

Up: [Results](../README.md)
