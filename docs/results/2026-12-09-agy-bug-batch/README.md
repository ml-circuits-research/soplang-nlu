[Home](../../README.md) › [Results](../README.md) › Bug batch B2-B16 of the review

# Bug batch: fourteen bugs of the semantic-goal rules, fixed and measured together (2026-12-09)

This page: the concrete bugs B2-B16 of the outside review (`semantic-goal-agy-proposal.md`, section 3; B15 speed and
B17 n-best are later work), each checked against the code, fixed in a small way behind a switch, tested as a minimal
pair, and measured as one stack (all on against all off) the way the [rules stack](../2026-12-08-rules-stack/README.md)
was measured. Kind: Reference (measurement record).

**Short answer.** All fourteen bugs were real on `65d6096`. With all fixes on, the judge accepts **49 → 61 goals** among
the goals that differ on three fresh draws (rows **17 better / 12 worse**, p 0.46), and **52 → 66** on 150 rows with a
shown assistant reply (rows **18 / 6, p 0.02**). The fresh pool has no `response:` texts, so the reply fixes (B2, B4,
B10) can only be seen on rows with context; those came from `train/synthetic-qwen`. The first B2 version made things
worse (43 → 26). It took the thing of the reply's first goal, which was often the wrong thing. The second version is
better (43 → 52, rows 13 / 4, p 0.049): it names the thing only when the reply is one goal, and otherwise uses
`concept="reply" possessor=assistant` with no inferred marks. **All fixes are now on by default except B8 (`lastline`).**
Speed: no change (about 190 ms a turn both ways).

## The bugs

"Verified" means the bug is in the code at `65d6096`. "Effect" is accepted goals with the fix off → on, among the
goals that differ, from the leave-one-out runs (the stack on, one switch off). A row is better (or worse) when it has
more (or fewer) accepted goals with the fix. "Default" is the setting after the measurement.

| Bug | Verified? | Fix (switch `SOP_GOAL_<NAME>`) | Effect | Default |
| --- | --- | --- | --- | --- |
| B2 shown reply (settled case 30) | yes: `links.mjs` topicOf and `acts.mjs` finish wrote the unseen-reply form after a `response:` | `SHOWNREPLY`: the reply's thing (theme, else topic) when the reply is one goal; else `concept="reply" possessor=assistant`, no `inferred` | context rows: 43 → 52, rows 13 / 4 (first version 43 → 26) | on |
| B3 counted thing as time | yes: `time_value` was true for any noun with a number (`clauses.mjs`, both copies) | `TIMEVALUE`: when the time class has read the head word, only a time point is a time value ("for 3 people": beneficiary; "for 2 hours": duration) | 3 draws: 1 → 1 (5 rows on draw 1, none on the others) | on (clear bug, neutral) |
| B4 assistant rules in force | yes: `memory.standing` took constraints from response texts ("Don't hesitate to ask") | `STANDING`: only the user's and the system's | context rows: 1 → 0 (7 rows, 1 worse) | on (clear bug; the one row lost a goal that kept the assistant's rule in `given`) |
| B5 "be" loses things | yes: only `comps[0]` and the first conjunct were kept | `COPULAALL`: several things: `concept="be"`, each as `theme`, subject as `agent` (settled case 27); "there are X and Y" too | draw 1: 1 → 2; context rows 0 → 1 | on |
| B6 verb slot of several words | yes: words after the first were dropped (`verbWordsDropped`) | `VERBWORDS`: auxiliaries before the verb go to the auxiliaries, words after it to the modifiers (a particle makes a phrasal verb) | draw 1: 1 → 2 (1 row; rare) | on |
| B7 unknown linking word drops the phrase | yes: `linkRole` returned null (about 25 drops a draw: "given", "once", "whenever", "unlike", "vs", "cause", "where", and misread markers "that", "s") | `KEEPLINKING`: unknown marker → `theme` (on a thing: `topic`), logged; 9 rows in `linking.sop` with `switch=keeplinking` | 3 draws: 26 → 29, rows 8 / 7 | on |
| B8 short last line dropped as a heading | yes (`pieces.mjs` markHeadings) | `LASTLINE`: a heading needs content after it | draw 1: 0 → 0 (4 rows; the lines kept were answer options, "yes or no", a word of another language) | **off** |
| B9 "like"/"such as" makes the next piece an example | yes (`pieces.mjs` examples) | `EXAMPLELAYOUT`: after "like"/"such as", only when the piece is quoted, a list item or on a new line ("e.g.", "i.e." unchanged) | no row changed on draw 1 | on (neutral) |
| B10 multi-paragraph response | yes in the code (`messagesOf` splits on every blank line); **not in the data**: no context of the fresh pool or of synthetic-qwen has a response of several paragraphs | `CONTEXTMERGE`, reader only (`readerMessagesOf`): a paragraph after a response or system message that is a list item, or that follows a line ending with a colon, belongs to that message. A user turn after a response stays a request | no row changed | on (neutral) |
| B11 decay across turns | yes: decay per sentence across the session (`references.mjs`) | `TURNDECAY`: earlier turn: sentences of the pronoun's turn + 1 per turn back + 1/4 per later sentence in the candidate's turn | context rows: 3 → 7, rows 4 / 0 | on |
| B12 "my sister" twice | yes: `bindDefinite` skipped things with a possessor | `POSSESSORDEF`: binds to an earlier thing with the same concept, possessor and number | 3 draws: 6 → 7, rows 3 / 3 | on (clear bug, neutral) |
| B13 "Anna" and "Anna Smith" | yes: `bindName` needed the same full name and no slots | `NAMESUBSET`: a name whose words are all in one earlier name binds to it (only when one fits); slots allowed | 3 draws: 10 → 23, rows 6 / 1; context rows 0 → 2 | on |
| B14 program checks pooled | yes: grammar outcomes pooled over the turn; `reference` counted whenever there was context | `validateGoals`: a grammar word is also checked against the goal holding the content word next to it (`grammar-word-unaccounted-in-goal`); `reference` only when a goal has a value said in the context; case 30 as `shown-reply-stand-in` (the check moved from `train-filter.mjs`) | program check, not a reading | always |
| B16 dotted words | yes: "p5.js" → `concept="p5.j" quantity=several`; "i.e." → `property="e"` | `DOTTED`: a head word with an inner dot is one word as written, never plural; the words of "i.e."/"e.g." become nothing | draw 1: 0 → 1 | on |

`SOP_GOAL_BUGS=on/off` turns all of them on or off; a single switch overrides it (`strategies/goal-rules/switches.mjs`).
Unit tests: `tests/goal-bug-batch.test.mjs`, one minimal pair per bug.

## How it was measured

| Item | Value |
| --- | --- |
| Draws | three fresh 10% draws, new seeds 917263405, 528174936, 643019287 (270 rows each); and 150 rows with a shown reply from `webmeet-dataset/semantic-goal/train/synthetic-qwen/0008-0010.csv` (training rows used only to compare two rule versions, for B2, B4, B10, B11) |
| Syntax | brainVSS `v24-ka-c24-slim`; the same readings on both sides |
| Rules | the same code on both sides (`3a5873e`; B2 second version in the commit of this page), switches only |
| Judge | only the goals that differ, pworker virtual model `judge` (`judge-differing.mjs`, about 10 goals a request, rules `ce7ef15a1c83`); 172 requests, all answered (devin-swe2 until its free limit, then copilot and agy); verdicts in `local-data/soplang-nlu/semantic-goal/bug-batch/verdicts-store/` |
| Leave-one-out | draw 917263405: every switch; draws 528174936 and 643019287: `keeplinking`, `namesubset`, `possessordef`, `timevalue`; context rows: `shownreply`, `standing`, `turndecay`, `namesubset`, `copulaall`, `possessordef` |
| Gold program metrics | not run: `tests/benchmark/semantic-goal/gold-metrics.mjs` is not committed yet |

Judge note: rules `ce7ef15a1c83` do not contain case 30. The judge accepts the unseen-reply form after a shown reply
(43 accepted with the fix off), so B2 is measured against the old convention. The program check now rejects that form.

## Results

| Set | Accepted off → on | Rows better / worse | p |
| --- | --- | --- | ---: |
| fresh 917263405 (35 rows differ) | 22 → 18 | 2 / 6 | 0.29 |
| fresh 528174936 (27) | 12 → 21 | 8 / 2 | 0.11 |
| fresh 643019287 (40) | 15 → 22 | 7 / 4 | 0.55 |
| **3 fresh draws** | **49 → 61** | **17 / 12** | 0.46 |
| context rows, B2 first version (88) | 52 → 40 | 10 / 17 | 0.25 |
| **context rows, B2 second version (88)** | **52 → 66** | **18 / 6** | **0.02** |

On draw 917263405 the stack loses (22 → 18), but no single fix loses when it is switched off alone. The judge reads whole
rows with their linked goals, so fixes interact.

## Five differing goals read by hand

| Text | Off | On | Judge |
| --- | --- | --- | --- |
| "Oh, okay, Sandra — right. …" after a reply that offered two times | `acknowledgement topic=` reply with `inferred=concept inferred=possessor` | `concept="reply" possessor=assistant`, no marks | rejected → accepted |
| "yes plz. also can u teach me …" after a reply about zonal marking that ends with a question (B2 first version) | the reply to be found | `topic=` "zonal marking" (the thing of the reply's first goal) | accepted → rejected; the reason for the second version |
| "Oh yes, the private room sounds perfect …" (B2 first version) | the reply to be found | `topic=` "table beneficiary=9" | accepted → rejected |
| "I made a sketch in p5.js yesterday." (unit pair) | `concept="p5.j" quantity=several` | `location="p5.js"` | — |
| "Given a question and four options, please select …" (B7) | the "given" phrase dropped | `condition="question" condition=$i1` | accepted → rejected: "given X" opening a prompt is closer to the input than to a condition; the row stays open |

## What is left

| Item | Note |
| --- | --- |
| B10 in the data | the dataset format cannot mark a response of several paragraphs; an explicit separator or a role prefix per message would settle it. No row needs it today |
| B2 main thing | the rules name the thing only for a reply of one goal; picking the main thing of a longer reply needs a better signal than "the first goal's theme" |
| B8 | the short last lines that were dropped are mostly not instructions here; keep off until a rule tells options and labels from instructions |
| "given" + thing | `linking.sop` row `sure=condition` is wrong in prompts ("Given a question …"); maybe `may=theme` |
| Significance | three draws are still not enough on fresh rows; the context rows are significant |

## Files

| File | Content |
| --- | --- |
| `strategies/goal-rules/switches.mjs` | the switches and their defaults |
| `strategies/goal-rules/{links,acts,clauses,pieces,references}.mjs`, `lib/goal-session.mjs` | the fixes |
| `lib/semantic-goal.mjs` | B14 program checks; `shownReplyStandIns` (re-exported by `lib/train-filter.mjs`) |
| `webmeet-dataset/lexicon/en.goal/linking.sop` | the B7 rows (`switch=keeplinking`) |
| `tests/goal-bug-batch.test.mjs` | the minimal pairs |
| `local-data/soplang-nlu/semantic-goal/bug-batch/` | `run-draw.sh`, judge requests and answers, `verdicts-store/` |
| `$SOP_NLU_RUNS/2026-12-09-bugs-semantic-goal-official-fresh-s<seed>/bugs/`, `…-context-rows/bugs/` | readings `baseline.{off,on,on2,on-no-*}.jsonl` |

---

Up: [Results](../README.md)
