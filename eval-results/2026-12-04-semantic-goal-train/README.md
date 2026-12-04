# Semantic-goal training rows, run 1 (2026-12-04)

Training rows for the semantic-goal layer, written by Codex (`gpt-6.2-sol`, medium effort) with
`tests/benchmark/semantic-goal/write-goals.mjs` and judged by a separate Codex call with `judge.mjs` (it does not see
the writer's reasoning), plus the form checker of `lib/semantic-goal.mjs`. The accepted rows are in
`webmeet-dataset/semantic-goal/train/` (written by `store-train.mjs`; rows left out, with the reason, in
`train/left-out.jsonl`). The whole route after the pilot is `tests/benchmark/semantic-goal/run-train.sh`.

## Rows

| Stream | Where the rows come from |
| --- | --- |
| Real sessions | `webmeet-dataset/semantic-goal/real-pending/` (oasst2, WildChat, GSM8K), ordered by `select-pending.mjs`: `pilot-pending.jsonl` (100), `pending-rest.jsonl` (2,594: every other row; 11 left out for credentials or contact details or a held-out input). |
| Sentences | `select-sentences.mjs`: sentences of `webmeet-dataset/syntactic/general/` with an accepted syntax circuit (agreement, judge, written), 5 to 25 words, holding a linking word whose role the rules cannot decide, the linking words taking turns, real-segments first. `sentences-1.jsonl` (3,000; 53 left out because their text occurs in held-out files); the accepted syntax circuit is shown to the writer. |

## Results

| Measure | Value |
| --- | --- |
| Pilot, 100 real rows | 529 goals, 443 accepted (83.7%); 61 rows with every goal accepted. |
| Pilot, 50 sentences | 66 goals, 51 accepted (77.3%); 38 rows. |
| Pilot together | 595 goals, 494 accepted (83.0%); 99 of 150 rows (66%). |
| Own check of 40 pilot rows (Claude, blind) | Agrees with the Codex judge on 58 of 79 goals (73%) and 30 of 40 rows. Most differences: the judge rejected plurals written as a bare word (the specification is on its side) and an attachment also written as its own goal (the seed does this; judge rules corrected after the pilot). Verdicts: `own-verdicts-40.jsonl`. |
| Sentence stream, 2,950 more | 3,773 goals, 3,378 accepted (89.5%); 2,599 rows (88.1%). |
| Real sessions, 2,594 more | 6,769 goals, 4,676 accepted (69.1%); 1,465 rows (56.5%). Written under the rules of `2bd2b84`, judged under `0e8c08d` (after the owner's settled cases 18 to 21), so "missing" (1,205 goals) includes nuances the writer was not yet asked for. |
| Training rows stored | 4,142 rows, 6,300 goals: 2,638 sentence rows, 1,505 real rows (oasst2 868, WildChat 404, GSM8K 233). 1,523 rows left out (1,516 rejected by the judge, 7 failing the form check). |

What the writer did with each undecided linking word in the sentence stream (an automatic alignment, approximate):
`linking-roles.md`. Of 4,987 linking words: kept as their own key 2,533; a role decided 1,159 (theme 388, property
351, location 213, purpose 162, agent 160, time 114, instrument 98, possessor 96, …); not found 1,295 (mostly "to"
before a verb, "so", "when", "whether", which are not prepositions there).

## Files

| File | Contents |
| --- | --- |
| `*-written-*.jsonl`, `pilot-*written.jsonl` | Written circuits per row, with form findings and the other checker findings. |
| `*-verdicts-*.jsonl` | The judge's verdicts per goal and per row; newer ones carry `rules`, the commit of the judge's rules. |
| `*.log` | One line per Codex call: prompt and answer sizes, seconds. |
