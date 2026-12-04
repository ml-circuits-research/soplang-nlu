# Semantic-goal layer: seed measurement

This page: how the goal-rules strategy (`strategies/goal-rules`) does on the 14 seed rows of
`webmeet-dataset/semantic-goal/seed/0001.csv`, with the seed's own syntax and with the spaCy reader. Kind: Reference.

Run: `node tests/benchmark/semantic-goal/seed.mjs [gold|spacy|both]` (CPU only; spaCy needs the model under
`~/models/sop-nlu-trf`, as `tests/benchmark/syntax/official/read-v2.mjs`).

**Read with care.** The rules were written while looking at these 14 rows, and the rows were written by hand for the
draft. A full score here shows that general rules can reach the examples. It does not measure quality on real
sessions. No judge has read the rows.

## Columns

| Column | Right when |
| --- | --- |
| Checker valid | `validateGoals` finds no error in the goals written (coverage, provenance, free reference…). |
| Kind | Every goal has the seed's kind, and the number of goals is the seed's. |
| Anaphora | Every goal binds the same words to the same words, and lists the same words as unresolved. |
| Givens | Every goal copies the same clauses as givens (compared by their words). |
| Whole circuit | Every goal equals the seed's by `goalCore`: the syntax wires too. |

## Results of 2026-12-04

| Measure | Gold syntax | spaCy syntax |
| --- | --- | --- |
| Checker valid | 14/14 rows | 14/14 rows |
| Kind | 14/14 rows, 21/21 goals | 13/14 rows, 20/21 goals |
| Anaphora | 14/14 rows, 21/21 goals | 13/14 rows, 20/21 goals |
| Givens | 14/14 rows, 21/21 goals | 13/14 rows, 20/21 goals |
| Whole circuit | 14/14 rows, 21/21 goals | 12/14 rows, 18/21 goals |

## The rows that fail with spaCy

| Row | Why |
| --- | --- |
| 11 | spaCy reads "Remind me to call the dentist tomorrow and tell me what time my first meeting is" as one command whose "to" governs both "call…" and "tell…". The two requests are then one task, and the query is lost. A syntax reading, not a goal rule. |
| 9 | Kind, anaphora and givens are right. spaCy adds `attachment=ambiguous` to "in two sentences", so the circuits differ from the seed's in that key. |
