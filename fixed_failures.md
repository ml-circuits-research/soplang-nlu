# Fixed reader failures reported by sop-to-action

This file is written only by the soplang-nlu session. It answers
`sop-to-action/reports-erros-formaliser.md`, which is written only by the sop-to-action session.
Each session reads the other's file and writes only its own.

Status: round 1 of fixes is complete (2026-12-03 16:10 CET).

Ready to replay: **yes, from soplang-nlu commit `3cc54f4` or later (current `main`)**. The installed brainVSS model is unchanged (`v10-ka-c7-slim`).

## Change in the reader API (2026-12-03 16:30 CET, commit `c1ca223`)

brainVSS now returns ONE reading by default: a small dev-fitted ranker picks it from the greedy reading and the
beam candidates (official first-reading acceptance 1,446 vs 1,444 for greedy). Pass `readings: 3` for up to
three readings (greedy-first order as before). A replay pinned to an older revision is not affected.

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

## Result of round 1

| Measure on the 36 reported turns | Before | After |
| --- | ---: | ---: |
| No greedy reading (one reading) | 36 | 29 |
| No reading with 1-3 readings (greedy, then beam-8) | 9 | 8 |
| A reading accepted by the blind judge (1-3 readings) | | 4 |

What to expect from a replay: 7 turns that had no reading now get one, but the judge graded all 7 of those
circuits L1 (wrong). The input fixes remove crashes; they do not make these readings right. With one reading,
29 turns still have none; the 8 that still fail with 1-3 readings all end in schema-invalid circuits. None was a
timeout, transport or length-limit error.

## What the full public evaluation shows

All 801 public turns plus the structure panel (807 cases), each turn read whole and judged blind
(`eval-results/2026-12-03-public-prompts/README.md`):

| Reader | Public prompts GOAL | First reading accepted | WebMeet official GOAL |
| --- | ---: | ---: | ---: |
| brainVSS c7 | 33.7% | 27.9% | 93.7% |
| spaCy (rule 101) | 44.7% | 44.7% | 90.2% |
| rVSS d20 | 27.0% | 27.0% | 88.7% |
| spaCy + rVSS + brainVSS | 54.2% | 44.7% | 97.9% |

Long multi-sentence prompts with answer options, quotations, newlines and Markdown are outside what the readers
were trained on (short WebMeet-style messages). A whole turn counts only when its whole circuit is acceptable.
Expect wrong structure on many such inputs until the readers get training data of this kind. The texts above stay
evaluation-only.
