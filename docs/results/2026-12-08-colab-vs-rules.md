[Home](../README.md) › [Results](README.md) › Colab circuits against the rules

# Colab circuits against the rules (100 real turns, judged blind)

This page: are the semantic-goal circuits written on Google Colab by Qwen4-35B-A3B (1,000 held-out real user turns)
better than the rules' output on the same turns, and are they worth keeping as training labels? Kind: Reference
(measurement record).

## Short answer

| Question | Answer |
| --- | --- |
| Are Colab circuits better per goal? | No. The judge found 40.2% of Colab goals plausible and 42.5% of the rules' goals. |
| Are Colab circuits better per row? | Yes, somewhat. 29% of rows have every Colab goal plausible, against 17% for the rules; per row Colab wins 37, the rules win 34, 28 tie. |
| Do they pass our form check? | 66.8% of Colab goals pass it (54% of rows), against 99.7% for the rules (98% of rows). |
| Usable as training labels? | Only the goals that are judged plausible **and** pass the form check: 80 of 241 goals (33%), 22 rows of 100 whole. Not all of them. |

## What was done

| Step | How |
| --- | --- |
| Draw | 100 of the 1,000 rows of `checked.jsonl` (import-colab.mjs), stratified by kind as in the file: medium 42, short 30, context 16, long 12. Fixed seed: rows ordered by SHA-256 of `colab-vs-rules-100\0<id>`. No row of the draw had a missing Colab answer. |
| Rules | goal-rules over brainVSS syntax (model v24-ka-c24-slim, CPU, 4 processes), with the same context as given to Colab, hints off: `run-baseline.mjs read` and `goals`, rules as of commit a148e65. 2.1 ms per turn for the rules. One row got no goal (brainVSS read a piece into an invalid circuit). |
| Judge | DeepSeek `deepseek-v4-1-flash-1017` (thinking low) through Vibe, `local-wire-judge.mjs wires --engine deepseek --completeness on`, stdin closed. The same prompt for both sides: one call holds the goals of one side for one row, the two sides of all rows in one shuffled order, and the prompt never says who wrote the circuits. A circuit both sides wrote is judged once. |
| Store | A store of its own (`SEMANTIC_GOAL_JUDGED`), not the main judged store: `$SOP_NLU_LOCAL_DATA/semantic-goal/colab-import/judge-100/verdicts/`. |
| Plausible | The store's verdict `accepted`: every wire of the goal judged ok and the goal judged one real goal of the input. |
| Head-to-head | Per row, the side with the larger share of plausible goals wins (a row with no goal scores 0); equal shares are a tie. |
| Cost | $1.356 of DeepSeek (cap $3): 212 calls, 2.56 M input tokens (0.71 M cached), 0.64 M output tokens. One call failed once and was asked again. |
| Script | `tests/benchmark/semantic-goal/colab-vs-rules.mjs` (`inputs`, then the judge, then `score`). |

## Results, both sides

| Measure | Colab (Qwen4-35B-A3B) | Rules |
| --- | ---: | ---: |
| Goals written | 241 | 302 |
| Goals plausible | 40.2% | 42.5% (one goal left unjudged) |
| Rows with every goal plausible | 29% | 17% |
| Goals that pass the form check | 66.8% | 99.7% |
| Rows whose every goal passes the form check | 54% | 98% |
| Goals plausible and passing the form check | 33.2% (80) | 42.5% (128) |

### By kind of row

Goals plausible / rows with every goal plausible / rows passing the form check.

| Kind (rows) | Colab | Rules |
| --- | --- | --- |
| short (30) | 45.9% / 36.7% / 90.0% | 29.3% / 20.0% / 100% |
| medium (42) | 40.2% / 23.8% / 42.9% | 33.1% / 7.1% / 95.2% |
| context (16) | 43.3% / 43.8% / 56.3% | 54.8% / 43.8% / 100% |
| long (12) | 35.1% / 8.3% / 0% | 59.8% / 8.3% / 100% |

### Head-to-head per row

| Kind (rows) | Colab better / rules better / same |
| --- | --- |
| all (100) | 37 / 34 / 28 (1 open: a rules goal the judge did not answer) |
| short (30) | 10 / 7 / 13 |
| medium (42) | 22 / 12 / 7 |
| context (16) | 3 / 6 / 7 |
| long (12) | 2 / 9 / 1 |

Of the 28 ties, 6 have every goal plausible on both sides and 19 have no plausible goal on either side. 40 rows have
every goal plausible on at least one side (6 both, 23 Colab only, 11 rules only).

### Why goals were rejected

Count of rejected goals by the cause of the first wrong wire (or of the goal as a whole).

| Cause | Colab / rules |
| --- | --- |
| missing (a word or role of the input left out) | 46 / 51 |
| role (a thing under the wrong role) | 26 / 47 |
| reference (a pronoun or "the X" bound wrongly, or left as a word) | 14 / 17 |
| type (wrong goal or wire type) | 5 / 13 |
| goal split (a piece of one goal written as a goal) | 7 / 15 |
| form, goal form (the circuit cannot be read, or a key is malformed) | 30 / 15 |
| invented (a value the input does not hold) | 8 / 7 |
| link, grammar | 8 / 8 |

## Examples

Three of the ten examples read (five per direction); the verdicts are the judge's.

| Example | Circuits and verdicts |
| --- | --- |
| "please draw a spaceship in p5.js" (short; Colab better) | Colab: `@g1 semantic-goal.task concept="draw" agent=assistant theme=$t1 instrument="p5.js"`, `@t1 semantic-goal.task concept="spaceship"`: plausible. Rules: `@g1 semantic-goal.task concept="draw" agent=assistant theme="spaceship" location=$i1`, `@i1 semantic-goal.info concept="p5.j" quantity=several`: rejected, "the library is one thing, not several" (the rules read "js" as a plural). |
| "Rewrite this reply as if you were a pirate." (context: a question about cookware; Colab better) | Colab: `@g1 semantic-goal.task concept="rewrite" agent=assistant theme=$q1 manner="pirate"`, `@q1 semantic-goal.query concept="reply" possessor=assistant`: plausible. Rules: the same with `@q1 semantic-goal.query concept="reply"` (no owner) and `manner=$i1`, `@i1 semantic-goal.info concept="pirate" tense=past theme=assistant`: rejected, "the reply is the assistant's, possessor dropped". |
| "Where in Korea was the battle of Hook Hill?" (short; rules better) | Colab: `@g1 semantic-goal.query concept="battle" name="Hook" name="Hill" location=asked`: rejected, "«in Korea» the place searched within is left out". Rules: `@g1 semantic-goal.query concept="be" tense=past agent=$q1 location=asked location="Korea"`, `@q1 semantic-goal.query concept="battle" possessor=$q2`, `@q2 semantic-goal.query name="Hook" name="Hill"`: plausible. |

What the ten examples show:

| Side | Pattern |
| --- | --- |
| Colab | Reads intent and request type well (a task for "A 1000 word presentation on …", the owner of "this reply", the shown answer in "Thanks, that's a helpful answer"). It drops content words ("in Korea", "does not"), keeps pronouns and question words as head words (`concept="that"`, `concept="where"`), and on context rows sometimes copies the earlier turns' statements in as goals of the new turn (row "Can you explain why the above question is interesting?" got three goals for the earlier question). Long rows fail the form check (0 of 12). |
| Rules | Keep every word and always pass the form check, but err on roles and types: "p5.js" as a plural, "me" as the thing taught, a noun phrase request as an `info` statement, more split goals. |
| Judge | DeepSeek also accepted some thin circuits on both sides (rules: `@q1 semantic-goal.query quantity=1 animacy=nonhuman` for "that" in "I will try that out"). It is known to be lenient on semantic goals ([DeepSeek as a semantic-goal judge, 2026-12-04](2026-12-04-semantic-goal-rules-and-deepseek/README.md)), so both plausible rates are upper bounds. |

## Verdict

Colab circuits are not better than the rules per goal (40% against 43% plausible) and fail our form check on a third
of their goals, but they make whole rows right more often (29% against 17%), mostly on short and medium requests
where they type the request and its thing better; the rules stay ahead on long turns and with context. As training
labels, keep **only** the Colab goals that the judge accepts and that pass the form check (about a third of the goals,
22% of rows whole); do not import them all. Because the same model is also our local judge, those goals should not be
judged by local Qwen; the DeepSeek verdict plus the form check is the filter, and a stricter judge should read them
before training if one is available.

## Files

| File | What it holds |
| --- | --- |
| `draw.jsonl` | the 100 rows with the Colab goals |
| `syntax/` | the brainVSS readings and `baseline.brainvss.jsonl` (the rules' goals) |
| `judge-in.jsonl` | what the judge read: one line per row and side, shuffled |
| `verdicts/` | the verdicts (a store of its own) |
| `results.json`, `head-to-head.jsonl` | the numbers above and every row with both sides and their verdicts |
| `cost.json`, `logs/` | DeepSeek cost, the logs |

All in `$SOP_NLU_LOCAL_DATA/semantic-goal/colab-import/judge-100/`.
