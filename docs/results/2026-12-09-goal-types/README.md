[Home](../../README.md) › [Results](../README.md) › Goal types

# Goals below the flexible level: wrong type and pieces that are no goal (2026-12-09)

This page explains which goals of the semantic-goal rules reader (`strategies/goal-rules/`) are wrong at the deepest
level. That level is the "flexible" level of [How goals are counted](../../semantic-goal/measures.md): the goal has the
wrong type, or it is a piece that asks or states nothing. The page lists the general fixes, each behind its own switch,
and what they changed on training data, on the gold set and on three judged fresh draws. Kind: Reference (measurement
record).

**Short answer.** The judged baseline of 2026-12-08 has 133 such goals in 1,024 (13%). Most of the 90 wrong-type goals
come from five things:

- a thing wire typed wrongly inside the goal (known vs new);
- statements inside a request read as requests;
- questions without a question mark read as statements;
- requests typed as constraints, and the reverse;
- profile or opinion used for a plain fact.

The 43 no-goal pieces are mostly marker lines ("—BEGIN RESPONSE—"), labels ("Hypothetical :"), hesitation sounds and
sentences of pasted text.

Ten switches were written. Five of them are **on by default**: `typeasks`, `typething`, `typewish`, `typeabsolute` and
`typemarker`.

- **Training check half (dev-b).** The goal type agrees with the accepted goal more often: 89.6% → 91.0%. Segmentation
  F1 goes from 62.7 to 64.0.
- **Gold (aggregate only).** Segmentation F1 goes from 47.9 to 49.2. Goal type agreement goes from 75.5% to 79.0%.
- **Three judged fresh draws (740 rows).** The differing goals that reach the flexible level go from 52 to 68. The
  differing goals below flexible go from 81 to 25. Rows better / worse: 30 / 13 (p 0.014). Counted as accepted minus
  rejected: 41 / 10 (p 0.00001).

## The classes in the judged baseline (counted only)

The verdict store of 2026-12-08 (`local-data/soplang-nlu-judge-baseline-2026-12-08/verdicts-store`) was used only to
count. No rule was built from its rows. A goal is below flexible when the judge's goal verdict is "none" (no goal of the
text) or when any of its wires has `cause=type`.

### Wrong type: 90 goals

| Class | Goals | Example (rules → judge) |
| --- | ---: | --- |
| Only an inner thing wire has the wrong type: known vs new (`info` ↔ `query`), an action typed as a thing | 29 | "I own a shop called sakiwistore …": a pronoun's thing typed `info`, should be `query` with criteria |
| A statement inside a request text read as a request (`task`/`query` → `info`/`attachment`) | 14 | "I run a online store called Sakiwistore. It is a marketplace that allows sellers …": `task`, a description |
| A question or request read as a statement (`info` → `query`/`task`) | 13 | "How to create TavilySearchAPI key": `info`, a how-question |
| A request typed `constraint` (`constraint` → `task`) | 8 | "in a sequence of 9 moves, add 3 continuously … then reverse": `constraint` |
| A statement typed `constraint`, or a rule typed `task`/`opinion` | 7 | "Write an extremely long revenge story … Hes tired of …": the fact about Steven typed `constraint` |
| `profile`/`opinion` where the judge wants `info`, `query` or `intention` | 9 | "I'm about to paste the content of a document": `profile`, a stated plan |
| Suggestion confusions | 3 | "What about for Singapore?": `suggestion`, the judge says `query` |
| Other wrong heads ("go" read from an encouragement, a describing word as a task) | 7 | — |

### No goal: 43 pieces

| Kind | Goals | Example |
| --- | ---: | --- |
| Marker lines of a transcript or prompt ("—BEGIN RESPONSE—", "END RESPONSE", "BEGIN QUESTION") | 13 | `@g1 semantic-goal.info name="BEGIN" name="QUESTION"` |
| Sentences of a pasted text read as the user's goals (an essay, channel descriptions) | 11 | "The main movement in the attack on Greek ontology …": several `info` goals |
| A request misread as something else (wrong head, a fragment) | 8 | "Are you going to house ترجم لي": a question, the request is "translate" |
| Labels before a colon ("Hypothetical :") read as a command | 3 | `@g1 semantic-goal.task concept="hypothetical"` |
| Hesitation sounds and single letters ("ahh", "k") | 3 | `@g1 semantic-goal.expressive concept="ahh"` |
| Fragments with no content word | 5 | "All though it's the Inter wasn't": `info quantity=all` |

## How the fixes were developed and measured

| Step | What |
| --- | --- |
| Development data | The training rows of the goal-segmentation work ([goal segmentation](../2026-12-09-goal-segmentation/README.md)): judged goals written by Codex or the local Qwen, split into dev-a (810 rows, rules built on it) and dev-b (818 rows, check only). |
| Type confusion (new) | `goal-seg-dev.mjs types <dev.csv> <baseline.jsonl>`. Each accepted goal is paired with the rules' goal that holds the same content words on its goal wire (concept and names). Then it counts the confusion of goal-wire types (`query` and `task` count as one, settled case 18) and the inner wires with the same concept. It also counts the rules' goals with no counterpart. This pairing does not need the same act family, so it sees `info` vs `query`. The gold metrics' "act type" cannot see that: they match only goals of the same family. |
| Probe texts | Made-up texts (no data row) for each class. Their brainVSS readings are the unit-test fixture `tests/fixtures/goal-types-syntax.json`. |
| Gold | `gold-metrics.mjs` and `goal-seg-dev.mjs types` on the 300 gold turns. Only the aggregate is used; no gold row was read. |
| Judged draws | Three new fresh 10% draws (seeds 203798537, 519462477, 261236384; 740 distinct rows), read once by brainVSS `v24-ka-c24-slim`. Then the rules ran with the group off, all on, and each switch alone. Only the goals that differ between off and all-on were judged: 430 goals in 50 requests to the pworker virtual model `judge` (devin-flash 27, devin-swe2 23; rules `ce7ef15a1c83`). New option `judge-differing.mjs compare --level flexible`: a goal counts as accepted when the per-wire verdicts put it at that level (`levels.mjs`). The comparison ignores given/depends links (`--links ignore`). |

## The fixes

All of them are in `strategies/goal-rules/`, under the group switch `types` (`SOP_GOAL_TYPES=on/off`), one switch each
(`switches.mjs`). They name only function words (question words, "be", "like", "would"), layout (marker lines, colons)
and hesitation sounds.

| Switch | Class | What it does | Default |
| --- | --- | --- | --- |
| `typeasks` (`clauses.mjs`) | question read as a statement | A piece that opens with a question word asks, even with no question mark ("how to bake bread at home"). Joining words before it are skipped. "what a …" and a piece ending with "!" do not count. A declarative clause that opens such a piece and ends with "?" is a question. | on |
| `typething` (`links.mjs`) | request read as a statement | A thing that is the whole request text ("Python code for a rotating square", "best hiking trails near Denver") asks for it: `query`. Before, it was `info` unless it was known. | on |
| `typewish` (`acts.mjs`) | request/statement confusion | "would like" (wish=conditional in verbs.sop) is a wish like "want" (form.md: `desire`; a request said as a wish). "I would like to learn French" is a `desire`. "I'd like you to summarize it" is the `task`, with its desire wire. Before, both were a `task` with concept="like". | on |
| `typeabsolute` (`clauses.mjs`) | statement read as a request | A nonfinite clause with a subject of its own ("1 being the worst and 5 being the best") is a statement. Before, it was a request. | on |
| `typemarker` (`pieces.mjs`, `links.mjs`) | no goal | A marker in capitals between separator marks ("—BEGIN RESPONSE—", "=== END ===", also with text after it on its line) is a piece of its own and no goal (settled case 25: headings and labels are no goals). A one-word heading that is no verb by its usage ("Hypothetical :") is no goal even when the syntax reads it as a command. | on |
| `typebe` (`links.mjs`) | rule typed as a task | "Be concise and friendly" beside another request is a `constraint` (form.md: a request that says how to do it). | off |
| `typerole` (`links.mjs`) | rule typed as a task | "Imagine you are a pirate captain" beside another request is a `constraint` (a role given to the addressee). | off |
| `typewishrule` (`acts.mjs`) | rule typed as a task | A wish whose wanted clause has a thing as its doer ("I want it to have a sad tone") is a `constraint`. | off |
| `typerulemain` (`links.mjs`) | request typed as a constraint | A request with a verb of rules is a constraint only when another request of the text is no rule. | off |
| `typefiller` (`links.mjs`) | no goal | A hesitation sound or a single letter said alone ("ahh", "mhmh", "k") is no goal. | off |

Unit tests are in `tests/goal-types.test.mjs`, with each switch off and on.

## Results

### Training data: goal-type agreement and segmentation

"Goal type right" is the share of the paired goals whose goal-wire type agrees with the accepted label (`query` = `task`).

| Set | Version | Goal type right (wrong) | Inner wires right | Segmentation F1 |
| --- | --- | --- | --- | --- |
| dev-a (rules built on it) | off | 92.8% (81) | 80.2% | 68.4 |
| dev-a | default | 93.9% (69) | 80.4% | 69.3 |
| dev-b (check) | off | 89.6% (116) | 77.6% | 62.7 |
| dev-b | **default** | **91.0% (101)** | 77.7% | **64.0** |

Each switch alone on dev-b:

| Switch | Goal type wrong | Seg F1 |
| --- | --- | --- |
| `typeasks` | 111 | 63.0 |
| `typething` | 101 | 63.6 |
| `typewish` | 117 | 63.1 |
| `typeabsolute` | 115 | 62.8 |
| the six others | 116 (no change) | 62.7 |

`typewish` alone moves `task` to `desire` for "I would like to learn …". The training labels write these as `info`, so
the strict count calls them wrong. The judge accepts `desire`. The other off switches touch no dev-b row.

### Gold (300 turns, 1,040 goals; aggregate only)

| Version | Predicted goals | Segmentation P / R / F1 | Act type (same family) | Goal type right, any family (wrong) |
| --- | --- | --- | --- | --- |
| off | 1,130 | 46.0 / 50.0 / 47.9 | 83.7% of 520 | 75.5% (135) |
| all ten on | 1,108 | 47.7 / 50.8 / 49.2 | 83.3% of 528 | 78.6% (115) |
| **default (five)** | 1,108 | 47.7 / 50.8 / **49.2** | 83.9% of 528 | **79.0% (113)** |
| typeasks alone | — | 48.1 | 83.7% | 75.9% (133) |
| typething alone | — | 48.3 | 83.8% | 76.2% (131) |
| typewish alone | — | 48.2 | 83.7% | 76.0% (132) |
| typemarker alone | — | 48.5 (22 fewer extra goals) | 83.7% | 77.5% (121) |
| typeabsolute, typebe, typefiller, typewishrule, typerole | — | 47.9 | 83.5–83.7% | 75.5% |
| typerulemain alone | — | 47.9 | 83.3% | 75.1% (137) |

### Judged fresh draws (740 distinct rows)

Each row counts its differing goals (links ignored). "Flexible" counts a goal as right when it is a real goal and every
wire's type is right (the owner's first level). "Perfect" counts a goal as right when the judge accepts it whole. A row
is better when more of its differing goals are right with the switch on. p is the two-sided exact sign test.

| Version | Rows changed | Flexible: right off → on | Rows better / worse (p) | Right minus wrong: better / worse (p) | Perfect: accepted off → on | Perfect, right minus wrong (p) |
| --- | ---: | --- | --- | --- | --- | --- |
| all ten | 68 | 58 → 72 (below flexible 81 → 27) | 30 / 15 (0.036) | 41 / 12 (0.00008) | 10 → 14 | 24 / 6 (0.001) |
| **default (five)** | 63 | **52 → 68 (below flexible 81 → 25)** | **30 / 13 (0.014)** | **41 / 10 (0.00001)** | 10 → 11 | 22 / 6 (0.004) |
| typeasks | 18 | 4 → 18 | 14 / 0 (0.0001) | 14 / 1 | 0 → 2 | 2 / 3 |
| typething | 27 | 6 → 19 | 16 / 3 (0.004) | 17 / 3 | 2 → 3 | 3 / 1 |
| typewish | 8 | 3 → 8 | 6 / 1 | 7 / 1 | 0 → 0 | 2 / 0 |
| typeabsolute | 6 | 3 → 7 | 4 / 0 | 4 / 0 | 0 → 1 | 1 / 0 |
| typemarker | 18 | 37 → 25 (wrong 45 → 14) | 1 / 9 | 11 / 5 (0.21) | 8 → 6 | 16 / 2 (0.001) |
| typebe | 1 | 2 → 2 | 0 / 0 | 0 / 0 | 0 → 1 | 1 / 0 |
| typerole | 1 | 2 → 2 | 0 / 0 | 0 / 0 | 0 → 2 | 1 / 0 |
| typewishrule | 2 | 2 → 0 | 0 / 2 | 0 / 2 | 0 → 0 | 0 / 0 |
| typerulemain, typefiller | 0 | — | — | — | — | — |

The marker rows need care. `typemarker` removes about 40 marker goals ("—BEGIN RESPONSE—", "END QUESTION").
Settled case 25 says they are no goals, and the judge of the 2026-12-08 baseline also called them "none". The judge of
this run accepted some of them, for example `info name="BEGIN" name="QUESTION"`, and also accepted "Hypothetical" as a
`task`. So counted by accepted goals alone, these rows look worse. Counted as right minus wrong, they are better. Read
by hand, the rows that got "worse" only lost marker goals.

Differing goals read by hand (fresh rows):

| Text | Off | Default | Flexible verdict |
| --- | --- | --- | --- |
| "how to …" with no question mark (typeasks) | `info` | `query` | wrong type → right |
| A request made only of a noun phrase (typething) | `info` | `query` | wrong type → right |
| "—BEGIN RESPONSE— … —END RESPONSE— —BEGIN QUESTION— …" (typemarker) | 3–4 marker goals per row | none | no goal / inconsistently accepted → gone |
| "I would like to …" (typewish) | `task` concept="like" | `desire`, or the request with its desire wire | wrong type → right |

## Default decision

Gold and the judged draws point the same way for `typeasks`, `typething`, `typewish` and `typemarker`, so these are
**on by default**. For `typeabsolute` the gold does not move, but dev-b (+1) and the draws (4 rows / 0) agree, so it is
also on.

The other five stay **off**:

- `typebe`, `typerole` and `typefiller` follow form.md, but they changed at most one fresh row and no gold or dev-b
  goal. There is no evidence for them either way.
- `typewishrule` lost its 2 fresh rows at the flexible level.
- `typerulemain` lowered the gold type agreement by 2 goals.

## Judged conventions that contradict form.md (reported, behaviour unchanged)

| Case | form.md | Judge / labels |
| --- | --- | --- |
| "What about for Singapore?" | `suggestion`: a request or question that opens with "what about" | the judge says `query` (a question, not a suggestion) |
| "I don't get it", "I don't know what it is", "I have heard …" | `profile`: a present statement whose subject is the user | the training labels say `info` (17 on the gold, 6–7 on each dev half); the judge rules accept either |
| "I would like to learn …" (the user's own action) | `desire` | the training labels say `info` |
| "You will create image prompts …" in a system prompt | a request (mood.5d of decisions.sop) | the training labels say `constraint` (5 dev-a goals) |
| Requests with a verb of rules ("add 3 …, then reverse"), "Reply to this message and be funny" | `constraint` when another request is in the text | the judge says `task` (8 baseline goals); the training labels mostly say `task` too |

The last one is the largest open class that has no switch on. It needs a decision on the convention first: is a
rule-verb request a constraint only after the main request, or in any position?

## What is left

| Item | Note |
| --- | --- |
| Inner thing wires (known vs new) | The largest wrong-type class (29 of 90 baseline goals). The dev labels disagree among themselves in both directions (`info` → `query` 166 vs `query` → `info` 136 on dev-b), so this is a convention question before a rule. |
| Statements inside a request read as requests | Word problems whose facts the syntax reads as commands ("so decides to spend …", "his parents give him $5"), descriptions in long prompts. These need the subject of a coordinated verb to be kept. |
| Pasted text read as goals | 11 of the 43 no-goal pieces: an essay or a list of descriptions with no lead line. This belongs to material detection (segmaterial). |
| Requests typed `constraint` | See the conventions table. |

## Files

| File | Content |
| --- | --- |
| `strategies/goal-rules/{clauses,links,acts,pieces,switches}.mjs` | the switches |
| `tests/goal-types.test.mjs`, `tests/fixtures/goal-types-syntax.json` | unit tests and the probe readings |
| `tests/benchmark/semantic-goal/goal-seg-dev.mjs types` | type confusion against accepted goals |
| `tests/benchmark/semantic-goal/judge-differing.mjs compare --level flexible` | the judged comparison at a chosen level |
| `local-data/soplang-nlu/semantic-goal/goal-types/` | `dev-switches.sh`, `run-draw.sh`, `gold.sh`, dev and gold outputs (`dev-2.txt`, `gold*.txt`, `types-*.json`), `judged/` (requests, answers, `verdicts-store/`, `union.*.jsonl`) |
| `local-data/soplang-nlu/semantic-goal/gold/metrics/types-*.json` | gold metrics |
| `$SOP_NLU_RUNS/2026-12-09-types-semantic-goal-official-fresh-s<seed>/types/` | readings `baseline.{off,on,default,<switch>}.jsonl` |

---

Up: [Results](../README.md)
