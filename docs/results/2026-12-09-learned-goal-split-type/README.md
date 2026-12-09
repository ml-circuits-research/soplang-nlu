[Home](../../README.md) › [Results](../README.md) › Learned goal segmentation and type

# Learned choices for goal segmentation and goal type (2026-12-09)

This page records an experiment on the semantic-goal rules reader (`strategies/goal-rules/`). Small learned models
were placed at the rules' own decision points for goal segmentation and goal type, in the way the linking-role scorer
([linking-role scorer](../2026-12-09-linking-role-scorer/README.md)) works for linking roles. The page also records a
convention change made before the experiment (step 0). Kind: Reference (measurement record).

**Short answer.** The judged fresh draws reject both models, so **both switches stay off**.

- **Segmentation model (`goalsplit`).** It looks good on the program measures. Held-out decisions: 46% → 72% right.
  dev-b segmentation F1: 64.0 → 64.4. Gold segmentation F1: 49.2 → 50.0.
- **What the judge found.** The model mostly removes pieces that the judge accepts as goals: thanks, apologies,
  agreements, short things said alone. Flexible level: 244 → 33 goals accepted among the differing goals, rows better /
  worse 0 / 84.
- **Type model (`goaltype`).** It moves almost nothing. dev-b goal type 94.6 → 94.7%. Gold inner-wire type 75.1 →
  74.6%. Judged at the flexible level: rows 12 / 20 (p 0.22).
- **The lesson.** Labels taken from how goals line up with training goals reward dropping any goal the training row
  happens not to have. A segmentation model needs labels from judged goals, or a cost for goals it drops.

## Step 0: type conventions where both readings are correct (owner, 2026-12-09)

Four type pairs now count as the same type wherever we score. They are listed in [form.md](../../semantic-goal/form.md),
"Conventions where both readings are correct", and in [measures.md](../../semantic-goal/measures.md).

| Pair | Case |
| --- | --- |
| `suggestion` / `query` | "What about X?" |
| `constraint` / `task` | a request with a verb of rules next to another request |
| `desire` / `info` | "I would like to …" |
| `profile` / `info` | a present statement about the user |

| Where | Change |
| --- | --- |
| Judge rules (`tests/benchmark/semantic-goal/judge-rules.md`, v2) | The judge accepts either type of each pair. New rules name: `judge-rules a759f96b313b` (with complete wires). Verdicts judged under the old rules are not reused. |
| `gold-metrics.mjs` act type, `goal-seg-dev.mjs types` | The pairs count as agreeing. The output says how many goals agree only through a pair. |
| dev-b goal type | 91.0% → 94.6% (40 goals agree through a pair) |
| gold act type | 97.0% (69 of 528 through a pair) |

## The decision points

The scorers sit in `strategies/goal-rules/goalscore.mjs` and are called from `clauses.mjs` and `links.mjs`. They choose
only between options the rules already have. With the switches off, the output is the same as before (checked on 200
dev-a rows: 0 differ).

| Point | Rules' choice | Options |
| --- | --- | --- |
| `coord-asked`: asked clauses under one verb | segcoord (off: join) | cut / join |
| `fact-while`, `fact-if`: a fact joined by "while"/"whereas", or "if" + a fact before "how many" | segfacts on, segif off | cut / join |
| `comma-relative`: ", which …" | segfacts (cut) | cut / join |
| `coord-things`, `coord-copula`: things joined by "and" | one goal each | cut / first only |
| `discourse`: discourse words as an expressive goal | cut | cut / no goal |
| `piece-goal`: a piece read as a thing, fragment or expressive | a goal unless it is a heading | goal / no goal |
| `reaction-attach`: "Ok," before a request | a wire of the request | wire / own goal |
| Goal type | kind table and cue rules | request: task, query, constraint. Question: query, task. Statement: info, profile, opinion, intention, constraint. Thing alone: query, info. Suggestion: suggestion, query, task. Goals rebuilt by the cue rules (wish, reported speech, topic, reaction, backward types) are not touched. |
| Inner wire type | thing table, statedInside | a thing: query / info (+ task when the table says task). An action in a request: task / info / query. |

**Features.** The model sees these features:

- the function words of the piece (the words of the lexicon tables; any other word is only its part of speech);
- punctuation and layout (end mark, colon, line break, quote, list mark, capitals, length);
- the syntax facts the rules computed (mood, form, tense, modality, polarity, the atoms user and assistant in roles, the
  table attributes of a common verb);
- the position in the turn, the type of the goal before, and whether another request is present;
- the session (the turn before, an unseen reply);
- the rules' own choice.

No noun is named.

**Models.**

- Segmentation: logistic regression.
- Type: a softmax over the allowed types.
- Training: AdaGrad with L2.
- One JSON file, 1.3 MB, in `local-data/soplang-nlu/goal-rules/goalscore/model.json`.
- Margins: the scorer leaves the rules' choice only when the other choice has p ≥ 0.6 (segmentation), or leads the
  rules' type by 0.2 (goal type) or 0.4 (inner wire type).
- Speed: 234.5 → 235.9 ms per turn on a fresh draw. Most of that time is the noun-kind head; the scorers themselves
  take microseconds.

## Training data

Only judged TRAIN rows are used: `webmeet-dataset/semantic-goal/train`, every accepted row with goals, including the
pipeline rows of 2026-12-08/09 (`goalscore-rows.mjs`).

- Left out: `texts/` (long dialogue sessions), the gold turns, dev-b, every piece of a dev-b turn, and every evaluation
  text (`cutter/eval-texts.mjs`).
- Never read: eval/ (fresh, gold), corpus-annotations, legacy/.
- Size: 8,366 rows and 16,579 goals. 30,325 pieces were read once by brainVSS `v24-ka-c24-slim` on the CPU (8
  processes, about 90 minutes).

**Segmentation labels, by decision flips** (`goalscore-data.mjs`).

1. The rules read each row with the scorers off.
2. For each segmentation decision of the input, the row is read again with only that decision flipped.
3. Each reading gets a score: 2 × goals matched to the accepted goals (same head word and act family, as gold-metrics)
   − predicted goals − accepted goals.
4. The label is the choice with the higher score.

**Type labels.** The type of the accepted goal, or inner wire, with the same head word. When the rules' type is right
or flexibly equal (query = task, and the four pairs above), the label is the rules' own type.

| Count | Value |
| --- | ---: |
| Segmentation decisions | 5,429 |
| … whose flip changes the score (labelled) | 5,225 (flip better: 2,995) |
| Type decisions (goal and inner wires) | 70,042 |
| … paired with an accepted wire, label among the options | 37,631 (label ≠ the rules' type: 2,874) |

## Held-out decisions (rows whose id hash ends in the last tenth)

| Decisions | Rules | Model |
| --- | ---: | ---: |
| Segmentation (511) | 46.0% | 72.0% (changes 329) |
| … piece-goal (304) | 44.7% | 74.0% |
| … discourse (174) | 46.6% | 64.4% |
| Goal type (959) | 97.6% | 98.0% |
| Inner wire type (2,598) | 90.2% | 89.5% (margin 0); 90.4% (margin 0.4) |

## dev-b (held out) and gold (aggregate only)

| Version | dev-b seg F1 | dev-b goal type | dev-b inner type | gold seg F1 | gold goal type (any family) | gold inner type |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| scorers off | 64.0 | 94.6% | 79.6% | 49.2 | 92.6% | 75.1% |
| goalsplit | 64.4 | 94.9% | 79.7% | 50.0 | 92.8% | 75.1% |
| goaltype | 64.0 | 94.7% | 80.3% | 49.1 | 92.4% | 74.6% |
| both | 64.5 | 95.2% | 80.4% | 50.0 | 92.8% | 74.6% |

With goalsplit, the gold has 79 fewer predicted goals (1,108 → 1,029).

## Three judged fresh draws

**Setup.**

- Three new fresh 10% draws: seeds 327186784, 773342610 and 203906494; 810 rows.
- Each draw was read once by brainVSS. The rules then ran with the scorers off, with each scorer alone, and with both.
- Judged: only the goals that differ between off and both, with links ignored. That is 551 goals in 57 requests of
  about 10 goals each, sent to the pworker virtual model `judge-devin` (all answered by devin-swe2, 14.4 min, rules
  `a759f96b313b`).
- Counting: `judge-differing.mjs compare --level <level> --links ignore`. A row is better or worse by its accepted
  goals. "Net" counts accepted minus rejected goals.

| Comparison (A → B) | Level | Accepted A → B | Rows better / worse (p) | Net better / worse (p) |
| --- | --- | ---: | ---: | ---: |
| off → both | flexible | 310 → 99 | 8 / 93 (1.7e-19) | 39 / 84 (6e-5) |
| off → both | normal | 141 → 39 | 7 / 56 | 76 / 41 (0.002) |
| off → both | perfect | 87 → 20 | 4 / 40 | 90 / 22 (6e-11) |
| off → goalsplit | flexible | 244 → 33 | 0 / 84 | 31 / 74 |
| off → goalsplit | perfect | 76 → 4 | 0 / 39 | 84 / 22 |
| off → goaltype | flexible | 73 → 63 | 12 / 20 (0.22) | 15 / 20 (0.50) |
| off → goaltype | perfect | 13 → 15 | 6 / 4 (0.75) | 16 / 4 (0.012) |

The goaltype comparison has 12 goals left unjudged ("open"): they are goals that only goaltype alone writes.

**Reading.**

- At the flexible level, goalsplit loses most of the goals it removes. Examples: "Good morning", "Thanks a lot!",
  "Sorry", "Yes", short things said alone.
- At the strict levels, the net count rises only because the dropped goals often had some wrong wire. A missing goal is
  not counted against B there. So the net gain at normal and perfect is not a real gain.
- goaltype changes about 1% of goal types and 1.3% of inner types. The judge does not prefer it at the flexible level.

**Why the segmentation model went wrong.**

- Many accepted training rows (written by older rules, Codex or Qwen) leave out reactions and short pieces. form.md
  counts those as goals, and the judge accepts them.
- The flip score rewards removing any goal that the row lacks. So the model learned "drop the piece". That is a
  convention of the labels, not of the form.

## Decision

`goalsplit` and `goaltype` stay **off** (`switches.mjs`). The gold and the draws disagree for goalsplit. For goaltype
there is no evidence of a gain. The code, the data tools and the model stay, so the scorers can be retrained.

## What is left

| Item | Note |
| --- | --- |
| Segmentation labels from judgments | Use the judge's goal verdict (none / merged / split) of stored verdicts on training rows, or flip labels counted only for goals the judge rejects. Do not use the label goal count. |
| A cost for dropped goals | Score a flip by accepted goals lost, not only by matches to the label. |
| Training rows without reactions | Rows that lack an expressive the text has should be completed before any data-driven segmentation. |
| Inner-wire type (known vs new) | The labels disagree among themselves. A convention decision comes before more learning. |

## Files

| File | Content |
| --- | --- |
| `strategies/goal-rules/goalscore.mjs` | features, the decisions, the scorers |
| `strategies/goal-rules/goalscore-rows.mjs` | training rows (exclusions) |
| `strategies/goal-rules/goalscore-data.mjs` | decision-flip and type labels |
| `strategies/goal-rules/goalscore-train.mjs` | training and held-out report |
| `tests/goal-goalscore.test.mjs` | unit tests |
| `local-data/soplang-nlu/goal-rules/goalscore/` | `train.csv`, `syn/` (syntax), `data.jsonl`, `m1/` (`model.json`, `train-report.json`), `model.json` (installed, switches off) |
| `local-data/soplang-nlu/semantic-goal/goal-score/` | `run-draw.sh`, `gold.sh`, `summary.1.txt`, gold and dev-b outputs, `judged/` (requests, answers, `verdicts-store/`, `union.*.jsonl`) |
| `runs/soplang-nlu/eval-results/2026-12-09-goalscore-semantic-goal-official-fresh-s<seed>/` | the draws and baselines |
