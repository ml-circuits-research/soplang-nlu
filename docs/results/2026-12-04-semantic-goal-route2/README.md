# Semantic-goal route 2: rules write, DeepSeek filters, Codex judges (2026-12-04 evening)

A cheaper way to make training rows for the semantic-goal layer: the rules baseline (`strategies/goal-rules`, commit
d4cecdd) writes the goals, DeepSeek Flash (`vibe:deepseek-v4-1-flash-1017`, high effort) checks them with the
seven-check list (`tests/benchmark/semantic-goal/judge-checklist.mjs`), and only rows DeepSeek calls complete go to
the Codex judge (`judge.mjs`, gpt-6.2-sol, medium, 30 rows per call). Rows Codex judges complete are the training rows:
`complete-rows.jsonl` (317 rows; fields key, source, context, input, syntax, goals, judged_by, rules_commit).

Stored: all 317 rows were appended to `webmeet-dataset/semantic-goal/train/sentences/<source>/` by
`tests/benchmark/semantic-goal/append-train.mjs` (written_by `goal-rules-d4cecdd`, accepted_by `codex-gpt-6.2-sol`,
rules `5224847` or `2813998`; all pass the form check, none already stored or held out).

## Result

| Stage | Rows |
| --- | ---: |
| Drawn (new sentences, accepted syntax circuit) | 2,968 |
| Converted by the rules (goals, no error) | 2,944 |
| Judged by DeepSeek | 2,934 |
| DeepSeek: complete | 1,034 |
| Codex: complete (training rows) | 317 |

| Rule output | Drawn | DeepSeek complete | Codex complete |
| --- | ---: | ---: | ---: |
| No open decision, no undecided linking key | 1,432 | 528 | 313 (59% of DeepSeek's) |
| Open decisions, no undecided linking key | 134 | 15 | 4 |
| No open decision, undecided linking key left | 68 | 20 | 0 |
| Open decisions and undecided linking key | 1,334 | 471 | 0 |

An open decision is a rule decision with more than one candidate; an undecided linking key is a linking word kept as
its own key (`for=`, `in=`, `with=`...). Codex rejected every row with an undecided linking key (cause `form`: "use a
standard role"). The checklist allows such keys, so DeepSeek passed 491 of these rows that Codex then had to reject.
Commit 2813998 (21:42, after this draw) removed linking-word keys from the rules; a new draw converted with it
avoids that loss.

Codex agreement with DeepSeek's "complete": 317 of 1,034 (31%); 313 of 528 (59%) on rows with no open decision and
no undecided linking key. Codex causes of rejected goals: form 513, missing 101, role 60, type 27, reference 16,
link 13, split 8, invented 5, merged 5, grammar 4.

By source (drawn / DeepSeek complete / Codex complete) and the full tables: `report.md` (written by `report.mjs`).

## Cost

| Item | Amount |
| --- | --- |
| DeepSeek calls | 314 (10 rows each), 1 failed |
| DeepSeek tokens | input 2,875,457 (1,038,976 of them cached), output 3,220,661 |
| DeepSeek at $0.30 / $1.20 per million | $4.73 (Vibe charged 0) |
| DeepSeek at $0.15 / $0.60 per million | $2.36 |
| Codex calls | 51 (about 14 of them judged rows a second time, see below) |
| Time | about 2 h 10 min with 3 DeepSeek jobs and 2 Codex jobs |

## Why DeepSeek rejected goals (material for the next rule fixes)

DeepSeek rejected 2,102 of 3,587 goals. Failing checks: roles 917, completeness 605, type 601, references 598,
grammar kept 598, nothing invented 357, number 201. The reasons, grouped by theme (`report.md` has an example each):

| Theme | Reasons |
| --- | ---: |
| pronoun or "the X" left unresolved ("they" as `concept="they"`) | 864 |
| agent and theme confused (subject of a state as agent) | 487 |
| other | 379 |
| statement or request typed wrongly (known "the results" as info) | 373 |
| content word missing (predicate "out" lost) | 336 |
| modality, certainty, emphasis or attitude lost | 254 |
| time, place or other role key wrong | 246 |
| tense or aspect missing ("will be") | 198 |
| possessor or "of" relation wrong ("3/5 of the people") | 147 |
| number, quantity or unit wrong ("19 of the tomatoes") | 137 |

## How it was run

| File | What it is |
| --- | --- |
| `select-and-convert.mjs` | draw (salt `semantic-goal-route2-v1`, at most 15% per source, real-segments about half: 1,350 of 2,968) and conversion; keeps `open` and `linking` per row |
| `drawn.jsonl` | the 2,968 rows with their goals |
| `run.sh`, `run2.sh`, `run3.sh` | the three passes (`run2.sh`: the rows of the DeepSeek job that stopped; `run3.sh`: retries) |
| `ds-verdicts-*.jsonl` (+ `.log` with tokens) | DeepSeek checklist verdicts |
| `codex-verdicts-*.jsonl` (+ `.log`) | Codex verdicts |
| `report.mjs`, `report.md` | counts, cost and grouped causes; writes `complete-rows.jsonl` |

Left out of the draw: texts of `../2026-12-04-semantic-goal-train/` and `../2026-12-04-semantic-goal-rules-and-deepseek/`,
and evaluation texts found by the held-out test copied from `tests/benchmark/semantic-goal/select-sentences.mjs`
(970 texts).

Faults met on the way:

- `judge-checklist.mjs` stopped when DeepSeek numbered a row's goals wrongly; it now skips such a row (it is asked
  again on the next run).
- `judge.mjs --part i/n` reads only its own verdict file. Run a second time on a longer row list, the two parts
  re-judged about 400 rows the other part had judged and skipped 85; `run3.sh` judged those in one job. Run a
  second pass with one verdict file, or keep the row list fixed.
