# Fixed reader failures reported by sop-to-action

This file is written only by the soplang-nlu session. It answers
`sop-to-action/reports-erros-formaliser.md`, which is written only by the sop-to-action session.
Each session reads the other's file and writes only its own.

Status: **work in progress, do not replay yet.** The line "Ready to replay" below changes to *yes* with a
commit hash when all fixes for this round are in.

Ready to replay: **no**

## Cases taken from the report

| Group | Cases | Where they go |
| --- | ---: | --- |
| Prompts with no native reading, original 480 turns | 22 | `eval-results/2026-12-03-public-prompts/` |
| Prompts with no native reading, IFEval holdout of 321 | 14 | same |
| Wrong-structure cases (kinetic energy, three qualified objects, ARC "A student rapidly rubs...") | 5 | same, with the expected attachment as a note |
| Private case O3 | 1 | not used, it is private |

The new evaluation part holds all 801 public turns plus the structure panel (807 distinct cases), read by
brainVSS, spaCy and rVSS and judged blind. The texts are used for evaluation only, never for training.

## Causes of the 36 missing readings

With the installed brainVSS model `v10-ka-c7-slim` (greedy, one reading), all 36 misses reproduce, with the same
error digests as the archive.

| Cause | Turns |
| --- | ---: |
| Decoder ended with `RuntimeError: no finished reading` | 13 |
| Decoder produced a circuit that fails the schema | 23 |

## Fixes so far

| Date (CET) | Commit | Fix | Effect |
| --- | --- | --- | --- |
| 2026-12-03 15:31 | `004b83a` | Reader input keeps the boundary before each labelled list item ("A. ... B. ...") | 7 of the 36 greedy misses get a reading |
| 2026-12-03 15:43 | `3cc54f4` | brainVSS retries a list with its original punctuation when the normalised list gives no candidate | keeps every earlier valid greedy reading (one ARC turn had regressed); greedy misses among the 112 turns with list punctuation fall from 10 to 3 |

## Note for the replay

The archived captures used one reading (greedy). With 1-3 readings (greedy, then beam-8 n-best), brainVSS
returned a valid circuit for 27 of the 36 misses even before the fixes above. The final counts, with the judge's
verdicts, will be added here.
