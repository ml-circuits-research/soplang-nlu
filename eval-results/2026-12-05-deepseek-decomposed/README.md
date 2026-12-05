# Decomposed judges for flash models (2026-12-05)

**Question.** Can a cheap "flash" model judge as well as Codex when the verdict is split into many narrow questions, each asked in batch, instead of one overall verdict? Tested on DeepSeek Flash (`vibe:deepseek-v4-1-flash-1017`), Gemini 4 Hydrogen at low effort (`agy:gemini-4-hydrogen-low`, the fast and cheap Gemini tier) and Qwen3 Coder Next (`kiro:qwen3-coder-next`). No Codex call was made; Codex's earlier verdicts are the reference.

**Answer in short.**

- **Syntax, long circuits that Codex wrote:** the narrow questions find many more of the circuits Codex rejected than the overall verdict does. DeepSeek catches 6 of 50 that way; the narrow questions catch 20 to 40 of 50. The price is wrong rejections: 3 to 22 of the 50 circuits Codex accepted. None of them can replace the Codex judge. Used as a pre-filter, they would roughly halve the share of bad rows that DeepSeek lets through.
- **Semantic goals:** three narrow questions (bare plurals, known things, lost words) agree with Codex on 48 of 60 rows with 2 wrong rejections. The seven-check list agreed on 47 with 7 wrong rejections. Together with the seven-check list, 14 of the 16 rows called complete are complete for Codex (88%), against 31% in route 2. This works as a pre-filter.
- **Engines:** Gemini Hydrogen is as good as DeepSeek on the narrow questions, and a little better on syntax (fewer wrong rejections). It is also faster: 10 to 30 s a call against 30 to 120 s. Qwen3 Coder Next answers almost at random on syntax and is weaker on goals.

## Calibration data

| Set | What it is |
| --- | --- |
| `calib-written.jsonl` | 100 long circuits (21+ words) that Codex wrote in the v14 run. The Codex judge accepted 50 and rejected 50. These are the rows of the long-label calibration (`../2026-12-05-long-labels/`), with the Codex notes added (`scripts/collect-codex-notes.py`). |
| `calib-spacy.jsonl` | 100 long spaCy circuits from the same calibration (50 accepted, 50 rejected). Used as the second, held-out check of methods chosen on the written set. |
| Semantic goals | The 60 rows and 320 goals of `../2026-12-04-semantic-goal-rules-and-deepseek/judges-60/`. The reference is Codex under the rules of commit 0e8c08d (`p60-codex-new.jsonl`): 22 rows complete, 143 goals rejected (103 of them for missing content). |

The worked examples in the prompts are invented sentences, or judged training labels for the writer test. None is a calibration text.

## Methods

| Method | How it asks |
| --- | --- |
| Holistic (reference) | The verdict prompt of `judge-batch.mjs`, with the full rules, 25 rows a call (`scripts/holistic.mjs`). |
| Item checks (`scripts/item-checks.mjs`) | The circuit is rewritten as numbered items in plain words: each clause, noun phrase, tie, and each modifier or discourse word. Each call asks one check type (clauses, nouns, ties, words) over 25 circuits, with the full rules. The answer is OK or WRONG for each item. |
| Differences (`scripts/diff-points.mjs`) | The circuit is compared word by word with another reader's circuit for the same text (spaCy for the written set, rVSS for the spaCy set). Only the points where they differ are asked, as a closed choice: A, B, both pass, or neither. A and B are swapped by a seeded hash. The circuit is rejected when the other reading or neither is chosen at any point. |
| Hand-held (`scripts/handheld.mjs`) | Built to the owner's guidance for flash models. One narrow question per call, a short command, few rules and 6 to 8 worked examples with the expected answer line. The answer is a letter or a word. The script compares it with the circuit; the model does not decide alone. There are 7 questions: what a modifier or discourse word really does (modwords); whether a noun phrase is one phrase with the right head (heads); which clause forms grammar allows (forms); the main word of the subject (subjects); whether a tie's start and end are right (ties); whether a coordination's parts are right (coords); verbs that have no clause (verbs). |
| Goal questions (`scripts/goal-handheld.mjs`) | The same style for semantic goals, with 3 questions. Is the thing a bare plural (then it needs `quantity`)? Is it a known thing, said with "the", "my" or "this" (then it needs a query wire, not a plain word or an info wire)? Is the meaning of an input word that appears in no goal lost (the candidate words are found by the script)? |

## Results: syntax, the 100 circuits Codex wrote

"Catches" counts the circuits Codex rejected that the method also rejects (of 50). "False" counts the circuits Codex accepted that the method rejects (of 50).

| Method (DeepSeek unless stated) | Catches / false |
| --- | --- |
| Holistic, low (earlier run) | 6 / 0 |
| Holistic, high (earlier run) | 2 / 1 |
| Holistic, Gemini Hydrogen | 3 / 0 |
| Item checks: clauses / nouns / ties / words | 4/0, 2/1, 7/1, 11/1 |
| Item checks, all four | 19 / 3 |
| Differences against spaCy, low | 22 / 6 |
| Differences, high | 23 / 8 |
| Differences, Gemini Hydrogen | 13 / 9 |
| Item checks plus differences | 30 / 8 |
| Hand-held, 7 questions | 40 / 22 |
| Hand-held, Gemini Hydrogen | 39 / 15 |
| Hand-held, Qwen3 Coder Next | 49 / 48 (near chance) |
| Hand-held, only rows both DeepSeek and Gemini flag | 30 / 13 |

Hand-held, by question (DeepSeek | Gemini | Qwen):

| Question | Catches / false |
| --- | --- |
| modwords | 19/6 \| 21/4 \| 23/9 |
| heads | 14/8 \| 10/6 \| 48/31 |
| forms | 8/0 \| 5/0 \| 18/15 |
| subjects | 9/2 \| 5/2 \| 27/23 |
| ties | 4/6 \| 4/2 \| 20/15 |
| coords | 13/3 \| 8/2 \| 15/18 |
| verbs | 2/4 \| 2/2 \| 0/1 |

The best unions found on this set (`scripts/combos.mjs`) reach 40 catches with 11 false rejections (forms, subjects and coords, plus differences, plus the item check on words). This choice was made on the same 100 rows, so it overfits. On the spaCy set, the same choice gives 44 / 17.

## Results: syntax, the 100 spaCy circuits (held-out check)

| Method | Catches / false |
| --- | --- |
| Holistic DeepSeek, low (earlier run) | 36 / 1 |
| Holistic Gemini Hydrogen | 21 / 0 |
| Item checks, all four (DeepSeek) | 38 / 5 |
| Differences against rVSS (DeepSeek) | 38 / 8 |
| Hand-held, 7 questions (DeepSeek) | 44 / 18 |
| Hand-held, 7 questions (Gemini) | 39 / 11 |
| Holistic plus item checks (DeepSeek) | 39 / 5 |
| Holistic plus item checks plus differences | 43 / 11 |

The wrong spaCy circuits have coarse errors, which the holistic verdict already finds. Codex-written circuits have subtle ones: a possessive held as a dependent, an adverb on the wrong word, a coordination with the wrong scope. Those are where the narrow questions help.

## Results: semantic goals, 60 rows

"Called complete" counts the rows the judge finds complete, with how many of them Codex finds complete in brackets.

| Judge | Rows agreeing with Codex (of 60), catches of the 38 incomplete rows / false of the 22 complete, called complete |
| --- | --- |
| Seven-check list, DeepSeek high (2026-12-04) | 47; 32 / 7; 21 (15) |
| Holistic, full rules, DeepSeek high (2026-12-04) | 25; called complete 57 (22) |
| Holistic, Gemini Hydrogen | 38; 16 / 0; 44 (22) |
| Plural question, DeepSeek | 43; 23 / 2; 35 (20) |
| Known-thing question, DeepSeek | 36; 14 / 0; 46 (22) |
| Lost-word question, DeepSeek | 32; 11 / 1; 48 (21) |
| **Three goal questions, DeepSeek** | **48; 28 / 2; 30 (20)** |
| **Three goal questions plus seven-check list** | **50; 36 / 8; 16 (14)** |
| Three goal questions, Gemini Hydrogen | 48; 28 / 2; 30 (20) |
| Three goal questions plus seven-check list, Gemini | 49; 35 / 8; 17 (14) |
| Three goal questions, Qwen3 Coder Next | 44; 35 / 13; 12 (9) |

At goal level, the plural question alone agrees on 224 of 320 goals: it catches 69 of 143 rejections, with 22 false. The seven-check list agrees on 216 goals (65 caught, 26 false).

## Generation test: flash models writing long circuits

`scripts/write-test.mjs` takes 30 texts of the written set: 15 whose Codex circuit was accepted and 15 rejected. A flash model writes their circuits with a hand-holding prompt: a short schema, 8 commands and 10 worked examples, which are judged long training labels. Invalid circuits get one retry. Core F1 compares a circuit with Codex's accepted circuit for the same text (`coreOf` of `lib/syntax.mjs`).

| Writer | Valid circuits (first pass, after one retry) / core F1 with Codex's accepted circuits / rows flagged by the hand-held judges (DeepSeek, Gemini) |
| --- | --- |
| Codex (the v14 circuits, for reference) | 30 / - / DeepSeek 17 of 30, Gemini 17 of 30 |
| Gemini Hydrogen low | 18, 22 of 30 / 0.865 over 15, 5 identical / DeepSeek 14 of 22, Gemini 8 of 22 |
| DeepSeek Flash low | 14, 17 of 30 / 0.823 over 13, 1 identical / DeepSeek 12 of 17, Gemini 13 of 17 |

Gemini writes valid circuits for 73% of these long texts, and they come close to Codex's. The judges flag them about as often as Codex's own circuits when DeepSeek judges (64% against 57%). When Gemini judges them, the rate is lower (36%), but that is Gemini judging its own writing. DeepSeek writes fewer valid circuits, and more of them are flagged. The hand-held judges flag 6 of the 15 Codex circuits that Codex accepted, so these rates compare writers; they are not acceptance rates. Writing 40-50-word circuits with a flash model looks possible with Gemini Hydrogen, with a judge or a Codex check after it. A larger test with a stronger prompt (more worked examples) would be the next step.

## Cost and time

| Item | Amount |
| --- | --- |
| DeepSeek, all runs (`scripts/costs.mjs`) | 141 calls, 2.93 M tokens in and 2.68 M out: $4.09 at $0.30 / $1.20 per M (5 calls failed and were retried) |
| One full hand-held pass (7 questions, 100 circuits) | DeepSeek: 27 calls, about $0.43, 1,100 s of calls (4 at a time, about 5 min). Gemini: 27 calls, 5.7 min, about 1% of the weekly Gemini quota. Qwen: 26 calls, 0.56 credits, 4 min. |
| One item-check pass (4 types, 100 circuits) | DeepSeek: 19 calls, about $0.70 |
| One differences pass (100 circuits) | DeepSeek: 5 calls, about $0.20 |
| Three goal questions, 60 rows | DeepSeek: 9 calls, about $0.25. Gemini: 330 s |
| Gemini quota used in this run | 108 calls, 1.76 M tokens in (with the agent prompt) and 0.44 M out, 1,879 s of calls: the weekly Gemini quota went from 56% to 51% remaining, and the 5-hour window from 100% to 79% |
| kiro credits | 35 calls, 0.90 credits, 393 s of calls |

Gemini's token counts include about 10,000 tokens of agent system prompt per call (agy is an agent CLI).

## Recommendation

- **Syntax, long Codex-written circuits.** No flash judge replaces the Codex judge. Codex's rejections here are subtle, and the agreement ceiling found is about 75 to 79 of 100. As a pre-filter on the Codex-written route, item checks plus differences (DeepSeek, about $0.90 per 100 circuits) catch 60% of what Codex rejects and wrongly drop 16% of good rows. At the v14 rejection rate of 8.2%, the share of bad rows among those kept would fall from about 7% (holistic DeepSeek) to about 4%. The hand-held union with Gemini Hydrogen (39 / 15) is the stronger and faster alternative where quota allows.
- **Syntax, spaCy circuits.** The holistic DeepSeek verdict is already close to Codex here (36 / 1). Adding the item checks gives 39 / 5. The cheap route stays rejected for other reasons (see `../2026-12-05-long-labels/`).
- **Semantic goals.** Use the three goal questions together with the seven-check list as a pre-filter with DeepSeek or Gemini: 88% of the rows it calls complete are complete for Codex. Send only those rows to Codex, or take them with that known error rate.
- **Qwen3 Coder Next:** not usable as a judge with these prompts.

## Notes

- Codex itself is inconsistent on one point. It accepted 9 circuits with a relative word ("who", "which", "that") held as a marker and rejected 4. The dataset has both forms, so the prompts accept both. The first clause-check run, `items-written-clauses`, asked for the subject reading and is kept only for the record.
- The scripts read the answers cached in `raw/<method>/`. A change of prompt needs a new tag, or the old answers are reused.
- `tests/benchmark/llm-call.mjs` gained `agy:<model>` and `kiro:<model>` routes. agy runs with `--sandbox --mode plan` and kiro with no trusted tools, both in an empty folder. Prompts go as one argument, at most 120 KB.

## Files

| Path | Content |
| --- | --- |
| `scripts/` | All scripts. `lib.mjs` holds the shared code: circuit items, batched calls, the ledger. |
| `results/<method>.json` | Per row: the flagged items with the model's answer |
| `raw/<method>/batch-k.{prompt,answer}.txt` | Every prompt and answer |
| `raw/ledger.jsonl`, `raw/ledger-other.jsonl` | Every call, with tokens (or credits) and seconds |
| `calib-gen-*.jsonl` | The circuits of the generation test |
