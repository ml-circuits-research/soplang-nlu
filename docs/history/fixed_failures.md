[Home](../README.md) › History › Archived reader notes

# Fixed reader failures reported by sop-to-action

Historical record. See [known failures](../../known-failures.md) for current issues and regression cases.

This file is written only by the soplang-nlu session. It answers
`sop-to-action/reports-erros-formaliser.md`, which is written only by the sop-to-action session.
Each session reads the other's file and writes only its own.

Status: round 1 of fixes is complete (2026-12-03 16:10 CET). Round 2 is ready to replay (2026-12-04 12:50 CET): see "Round 2" at the end.

Ready to replay: **yes, from soplang-nlu commit `3cc54f4` or later (current `main`)**. The installed brainVSS model is unchanged (`v10-ka-c7-slim`).

## Change in the reader API (2026-12-03 16:30 CET, commit `c1ca223`)

brainVSS now returns ONE reading by default: a small dev-fitted ranker picks it from the greedy reading and the
beam candidates (official first-reading acceptance 1,446 vs 1,444 for greedy). Pass `readings: 3` for up to
three readings (greedy-first order as before). A replay pinned to an older revision is not affected.

## Cases taken from the report

| Group | Details |
| --- | --- |
| Prompts with no native reading, original 480 turns | **Cases** 22<br>**Where they go** `docs/results/2026-12-03-public-prompts/` |
| Prompts with no native reading, IFEval holdout of 321 | **Cases** 14<br>**Where they go** same |
| Wrong-structure cases (kinetic energy, three qualified objects, ARC "A student rapidly rubs...") | **Cases** 5<br>**Where they go** same, with the expected attachment as a note |
| Private case O3 | **Cases** 1<br>**Where they go** not used, it is private |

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

| Date (CET) | Details |
| --- | --- |
| 2026-12-03 15:31 | **Commit** `004b83a`<br>**Fix** Reader input keeps the boundary before each labelled list item ("A. ... B. ...")<br>**Effect** 7 of the 36 greedy misses get a reading |
| 2026-12-03 15:43 | **Commit** `3cc54f4`<br>**Fix** brainVSS retries a list with its original punctuation when the normalised list gives no candidate<br>**Effect** keeps every earlier valid greedy reading (one ARC turn had regressed); greedy misses among the 112 turns with list punctuation fall from 10 to 3 |

## Result of round 1

| Measure on the 36 reported turns | Details |
| --- | --- |
| No greedy reading (one reading) | **Before** 36<br>**After** 29 |
| No reading with 1-3 readings (greedy, then beam-8) | **Before** 9<br>**After** 8 |
| A reading accepted by the blind judge (1-3 readings) | **Before** <br>**After** 4 |

What to expect from a replay: 7 turns that had no reading now get one, but the judge graded all 7 of those
circuits L1 (wrong). The input fixes remove crashes; they do not make these readings right. With one reading,
29 turns still have none; the 8 that still fail with 1-3 readings all end in schema-invalid circuits. None was a
timeout, transport or length-limit error.

## What the full public evaluation shows

All 801 public turns plus the structure panel (807 cases), each turn read whole and judged blind
(`docs/results/2026-12-03-public-prompts/README.md`):

| Reader | Details |
| --- | --- |
| brainVSS c7 | **Public prompts GOAL** 33.7%<br>**First reading accepted** 27.9%<br>**WebMeet official GOAL** 93.7% |
| spaCy (rule 101) | **Public prompts GOAL** 44.7%<br>**First reading accepted** 44.7%<br>**WebMeet official GOAL** 90.2% |
| rVSS d20 | **Public prompts GOAL** 27.0%<br>**First reading accepted** 27.0%<br>**WebMeet official GOAL** 88.7% |
| spaCy + rVSS + brainVSS | **Public prompts GOAL** 54.2%<br>**First reading accepted** 44.7%<br>**WebMeet official GOAL** 97.9% |

Long multi-sentence prompts with answer options, quotations, newlines and Markdown are outside what the readers
were trained on (short WebMeet-style messages). A whole turn counts only when its whole circuit is acceptable.
Expect wrong structure on many such inputs until the readers get training data of this kind. The texts above stay
evaluation-only.

## Round 2 · 2026-12-04 (open)

### Change in the library: long turns are read part by part (commit `3201c62`)

Every syntax reader now cuts a turn into sentences, list items, paragraphs and quoted passages, reads each part alone
and joins the circuits in order. An item label ("A.", "1.") is its own nominal tied to its item. The API is unchanged.
The installed brainVSS model is now `v11-ka-c9-slim`.

Effect on the 807 public cases, same models, same judge and rubric
(`docs/results/2026-12-03-public-prompts/README.md`, "Replay results"):

| Reader | Details |
| --- | --- |
| brainVSS | **GOAL, turn read whole** 33.7%<br>**GOAL, read part by part** 39.3%<br>**No reading, before and after** 8, then 0 |
| spaCy | **GOAL, turn read whole** 44.7%<br>**GOAL, read part by part** 51.8%<br>**No reading, before and after** 0, then 0 |
| rVSS | **GOAL, turn read whole** 27.0%<br>**GOAL, read part by part** 33.3%<br>**No reading, before and after** 17, then 4 |

ARC-Challenge gains most (brainVSS 4.0% to 23.0%, spaCy 19.0% to 59.0%), because answer options are now separate
parts. Most turns still fail on ordinary grammar inside one sentence. That needs training on real text, which is in
preparation; no date yet.

### New case: "Write a summary on Wikipedia article about Alliaria petiolata"

Reproduced at `79198da` with the installed brainVSS model.

| Reader | Reading of "Alliaria petiolata" |
| --- | --- |
| brainVSS, default single reading | Wrong: nominal "Alliaria" plus a nonfinite clause with the verb "petiolata" |
| brainVSS, readings 2 and 3 (`readings: 3`) | Right: one nominal, `dependent="Alliaria" head="petiolata"` |
| spaCy | Right: one nominal |
| rVSS | Right: one nominal |

Cause: the installed model `v11-ka-c9-slim` had no fitted first-reading ranker, so the default reading was the
greedy one.

**Fixed 2026-12-04 12:50 CET** (commit `4b5e719`). The ranker is now fitted for c9 and installed as
`first-reading.json` beside the local checkpoint `$SOP_NLU_LOCAL_DATA/brainvss/model/v11-ka-c9-slim`. The default single
reading of this sentence is now the one-nominal reading (`dependent="Alliaria" head="petiolata"`). On the held-out
half of the development messages the ranker raises exact first readings from 828 to 844 of 1,222
(`docs/results/2026-12-04-first-reading-c9/README.md`). The fix is in the model folder, not in the code: a replay
must use the installed model folder as it is now.

### Official benchmark v2 (real text included)

`docs/results/2026-12-04-official-2/README.md`: 1,600 fresh NLU messages plus 1,600 real whole turns, one reading
per reader, turns read whole with the library of `c1ca223`: brainVSS 89.4% on NLU and 30.0% on real turns; spaCy
89.3% and 49.3%; rVSS 86.5% and 29.8%. The next benchmark judges the real turns part by part.

### Cutting a turn into parts: fewer wrong cuts (2026-12-04 14:21 CET, commit `0d0f3df`)

The cutter no longer cuts after a short capitalised form inside a sentence before a lower-case word ("King Jr. gave",
"Acme Inc. in Boston"), after the initials of a name ("J. K. Rowling"), after a lower-case letter before a number
("p. 12"), inside round brackets within a sentence ("(coffee, tea, etc.) and…"), or after an ellipsis before a
lower-case word on the same line. On 1,600 held-out real turns 50 turns change, all by joining two parts.
Unit tests: `tests/sentence-cut.test.mjs`. Still cut wrongly: a short form of several letters before a number ("fig. 3").

The whole-turn re-reading of benchmark v2 was stopped: the syntax benchmark is now judged part by part (owner,
2026-12-04), and whole-turn rates are derived from the verdicts of the parts.

Ready to replay round 2: **yes, from `4b5e719` with the installed model folder** (part-by-part reading and the
botanical title case). Reading quality on long real turns is still low; training on real text is in preparation.

### List labels and a new brainVSS model (2026-12-04 18:30 CET, commits `845700d`, `868b504`)

- A list label that the cutter leaves as a part of its own ("A.", "1.", "b)") is now tied to its item by every reader.
  Before, it stayed a separate fragment tied to nothing; the judge rejected about 430 such pieces.
- The installed brainVSS model is now `v12-ka-c11-slim` (c9 plus training on real-segment labels).

Official benchmark v3 (`docs/results/2026-12-04-official-3/README.md`), real turns judged piece by piece: brainVSS 65.9%
of pieces (c9: 59.9%), spaCy 82.3%, rVSS 60.1%; NLU messages unchanged (brainVSS 90.2%).

Ready to replay: **yes, from `868b504` with the installed model folder**.

### New brainVSS model c13 (2026-12-04 21:30 CET)

The installed brainVSS model is now `v14-ka-c13-slim`. On official benchmark v3: NLU 90.8%, real pieces 67.1% (c11 65.9%),
real pieces of 21-40 words 35.5%. Ready to replay: **yes, from the current `main` with the installed model folder**.

### New brainVSS model c14 (2026-12-05 00:30 CET)

The installed brainVSS model is now `v14-ka-c14-slim`. On official benchmark v3: NLU 90.5% (c13 90.8%), real pieces 69.0%
(c13 67.1%), real pieces of 21-40 words 38.7%. Ready to replay: **yes, from the current `main` with the installed model folder**.

### New brainVSS model c17ns (2026-12-05 17:36 CET)

The installed brainVSS model is now `v16ns-ka-c17ns-slim` (c14 plus training on clause pieces of real text). On official benchmark v3: NLU 91.0%
(c14 90.5%), real pieces 70.6% (c14 69.0%), real pieces of 21-40 words 42.0%. Ready to replay: **yes, from the current `main` with the installed model folder**.

### New brainVSS model c19 (2026-12-05 23:58 CET)

The installed brainVSS model is now `v16ns-ka-c19-slim` (c17ns plus a small contextual word-role tagger as an extra input). On official benchmark v3: NLU 91.6%
(c17ns 91.0%), real pieces 73.1% (c17ns 70.6%), normal-text pieces 74.7% (c17ns 71.2%). Code, formulas and other non-prose pieces get worse (43.6% against 58.3%). Ready to replay: **yes, from the current `main` with the installed model folder**.

### First-reading selector for c19 (2026-12-06)

The installed brainVSS model `v16ns-ka-c19-slim` now chooses its single reading among the greedy circuit and the beam
circuits with a small fitted selector (it uses the syntacticSegmenter's per-word scores as a second opinion). On official
benchmark v3 under one judge: NLU 95.1% -> 96.2%, real pieces 76.9% -> 80.3%, normal-text pieces 78.6% -> 82.0%; about 2%
of the pieces c19 read acceptably are now rejected, three times as many are fixed. Reading is slower (about 3 s instead
of 0.7 s per piece on a loaded machine); `SOP_NLU_BRAINVSS_BEAM=1` gives the old fast greedy reading.
Details: `docs/results/2026-12-06-reranker/README.md`. Ready to replay: **yes, from the current `main` with the installed
model folder**.

### New brainVSS model c21 (2026-12-06 09:00 CET)

The installed brainVSS model is now `v20-ka-c21-slim`: c19's recipe plus the hard real-text rows, with the syntacticSegmenter
as its word-role input, and its own first-reading selector. On official benchmark v3 under one judge: NLU 96.1% (c19 + selector
96.4%), real pieces 82.1% (80.1%), normal-text pieces 82.9% (81.8%), whole real turns with every piece accepted 65.4% (62.6%).
The folder is 46 MB (was 64.8 MB). Details: `docs/results/2026-12-06-c20-c21/README.md`. Ready to replay: **yes, from the
current `main` with the installed model folder**.

### brainVSS cuts long pieces further (2026-12-06 10:00 CET, commits `1ae59b91`, `fa6f7b8c`)

A piece of more than 20 words is now cut further before brainVSS reads it: quoted and bracketed passages of 3+ words are
read alone and tied back to their host, and the host is cut after a colon and at line breaks. If any part fails, the piece
is read whole as before. `SOP_NLU_LONG_CUTS=0` turns it off. Other readers are unchanged. On official v3 under one judge:
pieces of 21-40 words 60.4% -> 66.0%, 41+ words 18.3% -> 26.9%, normal text 82.9% -> 83.4%, NLU unchanged (96.1%).
Details: `docs/results/2026-12-06-long-piece-cuts/README.md`. Ready to replay: **yes, from the current `main`**.

### New rVSS model d21seg (2026-12-06 10:35 CET)

The installed rVSS model is now `vsa2k2hmm-d21seg-e1`: it reads with the syntacticSegmenter's per-word hints (the same small model
brainVSS uses) and was trained one more epoch on real-text rows. On official benchmark v3 under one judge: NLU 94.7% (was 90.3%),
real pieces 80.2% (68.5%), normal-text pieces 81.5% (69.8%). Details: `docs/results/2026-12-06-rvss-segmenter/README.md`.
Ready to replay: **yes, from the current `main` with the installed model folder**.

### brainVSS chooses between its own readings and rVSS's (2026-12-06 12:30 CET, commit `f3193b56`)

The installed brainVSS reader now also runs rVSS and picks its single reading among brainVSS's candidates and rVSS's beam
with a small fitted chooser (fitted on non-evaluation dev texts only). Official v3 under one judge: NLU 96.1% -> 96.6%,
normal-text pieces 83.4% -> 84.6%, whole real turns 66.7% -> 68.6%; code and tables get worse (75.3% -> 68.0%). Reading is
slower (median 0.75 s -> 0.96 s per text). `SOP_NLU_BRAINVSS_ENSEMBLE=0` gives the previous reader; `SOP_NLU_BRAINVSS_BEAM=1`
the fast greedy one. Details: `docs/results/2026-12-06-ensemble-chooser/README.md`. Ready to replay: **yes, from the current
`main` with the installed model folder**.

### New brainVSS model c22 and rVSS model d22seg, chooser refitted (2026-12-06 17:10 CET)

Both readers now use the pretrained syntacticSegmenter as their per-word role input: brainVSS `v20-ka-c22-slim`, rVSS
`vsa2k2hmm-d22seg-e1`. brainVSS's chooser between its own readings and rVSS's was refitted for the pair (dev texts only).
Official v3 under one judge, brainVSS (installed reader): NLU 96.6% -> 97.0%, normal-text pieces 84.6% -> 87.2%, real
pieces 83.8% -> 86.4%, whole real turns 68.6% -> 72.5%; code and tables 68.0% -> 71.0%. rVSS alone: NLU 94.7% -> 94.9%,
normal text 81.5% -> 82.4%. Speed (about 1 s median per text) and API unchanged (`SOP_NLU_BRAINVSS_ENSEMBLE=0` still gives the reader without the
chooser). Details: `docs/results/2026-12-06-ensemble-c22/README.md`. Ready to replay: **yes, from the current `main` with
the installed model folders**.

### brainVSS cuts short pieces at brackets and bracketed lines (2026-12-06 17:50 CET)

A piece of 20 words or fewer is now also read in parts at a bracketed passage of 3+ words ("Write a SQL insert statement
(ignore 'AuthorID' field) ...") and before a line wholly in square brackets (`Timeline` / `[put details here]`: the heading
is no longer the complement of "put"). Official v3 under one judge, installed brainVSS: normal-text pieces 87.2% -> 87.4%
(12 fixed / 2 broken), NLU unchanged (97.0%), whole real turns 72.5% -> 72.9%. The colon cut and the "i.e." reader unit
were measured too and stay off. `SOP_NLU_SHORT_CUTS=0` gives the previous reader. Details:
`docs/results/2026-12-06-small-fixes-stack/README.md`. Ready to replay: **yes, from the current `main`**.

### API change: brainVSS no longer includes the combination; use combvss for best accuracy (2026-12-06 evening)

Owner decision: four supported strategies, each measured on its own. `strategies/brainvss` is now **brainVSS alone**
(selector, long and short piece cuts kept; the chooser with rVSS is off by default). The combination brainVSS + rVSS with
the ensemble chooser, which `brainvss` gave by default from 12:30 to now, is the new strategy **`combvss`**:

```js
import {combvss} from 'soplang-nlu/strategies/combvss'
const reader = await createReader({strategy: combvss})   // same API as brainvss
```

| If you want | Use |
| --- | --- |
| the best accuracy (what `brainvss` gave until now) | `combvss` (same installed model folders; official v3 one judge NLU 97.0%, normal text 87.4%) |
| an explainable single reader | `brainvss` (NLU 96.1%, normal text 84.8%) |
| the fastest | `rvss` (NLU 94.9%, normal text 82.4%) |
| a reference | `spacy` (NLU 92.1%, normal text 86.9%) |

`SOP_NLU_BRAINVSS_ENSEMBLE=1` still turns the chooser on inside `brainvss`. Fresh-draw numbers (official v4, 4,800 NLU
messages and 1,509 normal-text pieces, all four on the same draw): NLU combvss 96.7%, brainvss 95.9%, rvss 95.4%, spacy
92.3%; normal text combvss 88.4%, spacy 87.7%, brainvss 85.2%, rvss 82.9%
(`docs/results/2026-12-06-official-4-s230325456/README.md`). Ready to replay: **yes, from the current `main`; switch
`brainvss` to `combvss` to keep the previous behaviour**.

### brainvss is the default, recommended strategy again (2026-12-07)

Owner decision 2026-12-07, after official v4 seed 53835861 (`docs/results/2026-12-07-official-4-s53835861/README.md`,
1,600 NLU messages and 488 normal-text pieces, all four on the same draw): **`brainvss` is the default, recommended
syntax strategy**; `combvss` stays supported and measured. The API is unchanged.

| Strategy | Details |
| --- | --- |
| `brainvss` (model c24, `v24-ka-c24-slim`) | **NLU / normal text / 41+ word pieces** 97.4% / 87.9% / 63.6%<br>**Median ms per text** 654 |
| `combvss` (brainVSS c23 + rVSS d22seg) | **NLU / normal text / 41+ word pieces** 97.9% / 87.1% / 36.4%<br>**Median ms per text** 614 |
| `rvss` | **NLU / normal text / 41+ word pieces** 96.9% / 80.3% / 27.3%<br>**Median ms per text** 107 |
| `spacy` | **NLU / normal text / 41+ word pieces** 90.9% / 85.9% / 54.5%<br>**Median ms per text** 147 |

A replay pinned to an older model (for example `v10-ka-c7-slim`) is not affected. Syntax work is parked for now (focus on
semantic-goal); status and open ideas: `docs/brainvss/status-and-ideas.md`.

Up: [Documentation](../README.md) · Next: [Known failures](../../known-failures.md)
