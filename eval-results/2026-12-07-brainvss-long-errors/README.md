[Home](../../README.md) › [brainVSS](../../docs/brainvss/README.md) › [Status and open ideas](../../docs/brainvss/status-and-ideas.md) › Long-piece errors

# brainVSS failures on long real pieces, by cause (2026-12-07)

This page: every brainVSS failure on a real piece of 21 or more words in the stored readings and verdicts, grouped by
cause. Analysis only: no new judging, no LLM call, no GPU. Kind: Reference (measurement record). The summary and the
ideas it leads to: [Status and open ideas](../../docs/brainvss/status-and-ideas.md#why-brainvss-fails-on-long-pieces).

## Sources

| Set | Long pieces, failed |
| --- | --- |
| Official v4, seed 53835861, 2026-12-07 (brainVSS c24, training run 24) | 80 distinct pieces, 19 failed |
| Official v4, seed 230325456, 2026-12-06 (brainVSS c22) | 199, 65 failed |
| Frozen v3 sample, brainVSS c24 alone (`../2026-12-04-official-3/readers/brainvss-c24-cut.jsonl`) | 735, 156 failed |

A piece fails when its reading is missing or invalid, or when the verdict store (webmeet-dataset
`annotations/syntax/v1/judged/`) holds a rejecting verdict for its normal-form core; every long reading had a verdict.
Words are counted with `wordsOf`, as `score-v3.mjs` does.

## Causes

One main cause per failure, assigned by hand from the judge's note and the text (`classify.py`; same text, same
cause in every set). Columns: c24 v4 / c22 v4 / c24 v3 → 21-40 / 41+ words → all occurrences (distinct texts).

| Cause | Counts |
| --- | --- |
| Coordination scope, lists included (`COORD`) | 3 / 15 / 35 → 48 / 5 → 53 (44) |
| Subject or complement chosen wrongly (`ROLE`) | 3 / 8 / 15 → 20 / 6 → 26 (20) |
| Layout inside a sentence: labels, coordinates, headings, citations (`LAYOUT`) | 1 / 7 / 16 → 21 / 3 → 24 (22) |
| Attachment of a long modifier (`ATTACH`) | 1 / 9 / 10 → 18 / 2 → 20 (18) |
| Clause form (`FORM`) | 1 / 2 / 17 → 16 / 4 → 20 (18) |
| Quoted text, cited words, fixed phrases (`QUOTE`) | 1 / 5 / 13 → 16 / 3 → 19 (15) |
| A verb lost inside a nominal (`VERBLOST`) | 3 / 3 / 12 → 13 / 5 → 18 (15) |
| Noun phrase inside: head or span (`NOMINAL`) | 2 / 3 / 12 → 17 / 0 → 17 (14) |
| A non-verb made a verb (`NONVERB`) | 1 / 4 / 12 → 14 / 3 → 17 (14) |
| Relative and subordinate clauses (`SUBCL`) | 1 / 5 / 8 → 13 / 1 → 14 (12) |
| Abbreviations "i.e.", "eg" (`ABBREV`) | 2 / 3 / 3 → 8 / 0 → 8 (4) |
| Cut across a sentence end (`CUT`) | 0 / 0 / 2 → 2 / 0 → 2 (2) |
| No valid reading (`NOREAD`) | 0 / 1 / 1 → 0 / 2 → 2 (1) |
| All | 19 / 65 / 156 → 206 / 34 → 240 (197) |

Grades of the rejections (`tests/benchmark/syntax/rules.md`): L3 (words in the wrong wire or a wrong tie) 161, L1 (a
clause written wrongly) 49, L5 (a clause not written) 17, L2 (a content word held as discourse) 5, L6 (left untied) 5,
L4 (states what the text does not say) 1; 2 with no valid reading.

## Surface features of the failing pieces (c24, v3 long pieces)

[features.md](features.md): failure rate with and without each feature. Line breaks and several sentences do not raise
it (20% against 21%); repeated "and"/"or", three or more commas and colons do (26-27% against 19-20%).

## Files

| File | What |
| --- | --- |
| `collect.mjs` | writes `failures.jsonl` from the readers and the verdict store |
| `failures.jsonl` | 240 failures {set, bucket, words, source, prose, why, grade, note, text, sop} |
| `classify.py` | the hand-assigned causes; writes `causes.jsonl` (keyed by text) and prints the table |
| `causes.jsonl` | 197 texts and their cause |
| `features.mjs`, `features.md` | the surface-feature table |

Re-run: `node eval-results/2026-12-07-brainvss-long-errors/collect.mjs > eval-results/2026-12-07-brainvss-long-errors/failures.jsonl`,
then `python3 eval-results/2026-12-07-brainvss-long-errors/classify.py` (its cause list follows the order of
`failures.jsonl` at writing; `causes.jsonl` keeps them by text) and `node eval-results/2026-12-07-brainvss-long-errors/features.mjs`.
