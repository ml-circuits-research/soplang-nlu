[Home](../../README.md) › [Semantic-goal layer](../../semantic-goal/README.md) › DeepSeek filter of the training goals

# DeepSeek filter of the semantic-goal training goals, and a calibration of the Qwen judge (2026-12-08)

**Question.** The [training data audit](../2026-12-08-train-data-audit/README.md) found that about half of the goals
the local Qwen judge accepted in `webmeet-dataset/semantic-goal/train` break [form.md](../../semantic-goal/form.md).
(A) Judge every goal of the audited routes again with DeepSeek and mark which ones training may use, without removing
anything. (B) How often does the Qwen judge catch a wrong goal, and do changes to its rules text help? Kind: Reference.

**Answer in short.**

- **4,532 of the 11,625 goals of the audited routes are kept for training (39%).** DeepSeek rejected 5,409; 1,044
  more use the unseen-reply form while the session shows the reply (settled case 30, owner 2026-12-08; marked by a
  program check); 640 are not judged yet (rows the loops added after the run started, and 19 goals DeepSeek did not
  answer in full). Nothing was removed: every verdict is in the new column `ds_verdicts` and in the store.
- **The goals of the rows made by asking (1,117) are marked `not-for-training`** without judging; their reference
  labels stay usable.
- **Training goals after the filter: 11,240** (the 4,532 kept plus 6,708 goals of routes the audit did not cover:
  written by Codex, or rules goals accepted by Codex or a DeepSeek appeal), against 19,450 before.
- **For the hint heads the filter costs much data**: the act labels fall from 48,856 words to 27,322, the rare types
  most (opinion 436 to 119, acknowledgement 127 to 24, declaration 117 to 43); reference labels fall little (11,641 to
  10,917). `hints-data.mjs` needs a small change to use the filter (below); it is not applied (another agent edits that
  file).
- **The Qwen judge catches about 3 wrong goals in 10** (recall 27-32%, precision 71-74%). The best rules text found
  raises this to about 4 in 10 with somewhat more right goals rejected; case 30 is better checked by the program.
- **Cost**: DeepSeek $31.89 (cap $35); Qwen calls local.

## Terms used here

| Term | Meaning |
| --- | --- |
| Route | Who wrote and accepted a row's goals (column `written_by`); R1-R7 as in the [audit](../2026-12-08-train-data-audit/README.md#terms-used-here); R7c = rows moved from the eval pool with origin `real-pending-eval` |
| Filter rules | `judge-rules e3270bff79af`: the official judge text (`judge-rules.md`, completeness on) plus one sentence: the left-out gap of a relative clause (settled case 2) is no error. File `tests/benchmark/semantic-goal/judge-rules-filter.md` |
| Case 30 | Owner decision 2026-12-08 (form.md, settled case 30): when the session shows the assistant's reply, a reaction points at what the reply gives; the unseen-reply form `concept="reply" possessor=assistant inferred=…` (case 24) is then wrong |
| `ds_verdicts` | New column of the training rows: per goal column, `accepted`, `rejected` (with the cause) or `not-for-training`, and the hash of the circuit judged |
| Precision, recall (on "wrong") | Of the goals the Qwen judge rejects, the share that are truly wrong; of the truly wrong goals, the share Qwen rejects |

## A. The filter

**Method.** `local-wire-judge.mjs wires --engine deepseek --completeness on --rules judge-rules-filter.md` on every
goal of routes R1-R5 and R7 (the `typed` circuit first, as the hint data reads it), in 11 chunks of about 1,000 goals,
rows that give hint labels first, 8 calls at a time, into a private store, then imported into
`webmeet-dataset/semantic-goal/verdicts/` (run `2026-12-08-train-ds-filter`, 10,925 judgments). The 566 goals the audit
had judged were judged again under the filter rules, so that all verdicts are under one rules text. Then
`tools/ds-verdicts-column.mjs` wrote the column `ds_verdicts` into 139 files of `semantic-goal/train/` (no row or
column removed; checked against the last commit).

**The relative-clause gap (settled case 2).** It was not in the judge's rules text, and DeepSeek asked for the gap in
about 10% of its rejections in the audit. It is added as a sentence of "What is NOT an error" in a separate file,
`judge-rules-filter.md`, so `judge-rules.md` and its hash `ce7ef15a1c83` (used by the loops for verdict reuse) stay
unchanged. The filter run used `judge-rules e3270bff79af`. After the run, the case 30 rule was added to the same
file: its hash is now `judge-rules 2b7306db28df` (no verdict under it yet; `ds-verdicts-column.mjs` takes both, the newer
first). The case 30 rule for the existing verdicts is applied by the program check instead.
Of the 9 goals of the audit that DeepSeek had wrongly rejected for the gap, 7 are accepted under the filter rules; the
other 2 are rejected again for another fault (the goal split). Of the 118 goals the audit rejected for a missing role,
26 are now accepted; I did not read them, so how many of these flips are the gap and how many are DeepSeek reading
the same goal differently on another call is not known.

**Results per route** (rows with a judged goal; goals as the rows hold them now):

| Route | Goals | DeepSeek accepted | DeepSeek rejected | Case 30 rejected | Not judged | Kept |
| --- | --- | --- | --- | --- | --- | --- |
| R1 rules, Qwen-accepted | 3,300 | 1,358 | 1,732 | 94 | 116 | 41% |
| R2 rules + qwen-fix | 2,264 | 873 | 1,161 | 102 | 128 | 39% |
| R3 rules + qwen-ref-fix | 575 | 195 | 316 | 27 | 37 | 34% |
| R4 qwen-write (mined) | 880 | 245 | 321 | 287 | 27 | 28% |
| R5 qwen-gen (synthetic) | 2,605 | 819 | 926 | 534 | 326 | 31% |
| R7a benchmark-1 | 479 | 336 | 141 | 0 | 2 | 70% |
| R7b official-eval | 1,344 | 615 | 725 | 0 | 4 | 46% |
| R7c real-pending-eval | 178 | 91 | 87 | 0 | 0 | 51% |
| R6 rows by asking | 1,117 | - | - | - | - | 0% (not-for-training) |
| Other routes (not filtered) | 6,708 | - | - | - | - | 100% |

"Not judged" in R5 (326) and R1/R2 are mostly rows the loops added after the goals were chosen (R5 had 793 judged
rows at the start and 928 at the end); running the filter again judges only them.

DeepSeek's causes (first wrong wire): missing 1,569, role 1,387, reference 625, type 550, goal split or merged 523,
form 314, link 199, invented 150, grammar 91.

Examples:

| Input | Goal | Verdict |
| --- | --- | --- |
| "Alfama. One thing — loud bars, no thanks. I need quiet nights." | `@g3 desire concept="need" agent=user theme=$t1`, `@t1 … concept="night" property="quiet" quantity=several` | accepted |
| "There is a mistake in the last sentence, it's television, not `televition` !" | `@g1 info concept="mistake" location=$q1`, `@q1 query concept="sentence" property="last"` | accepted |
| "Hmm interesting. Which movies did John Wick take part in as well?" | `@g1 query concept="movie" property=$q1 quantity=several …` | rejected: missing «as well», focus=addition dropped |
| "She died on Friday the 5th. On Monday the 1st, she went to work at the office. …" | `@g1 info concept="go" tense=past agent=$q1 theme=$i1 location=$q2` | rejected: role «On Tuesday the 2nd», a time, not a location |
| "Thank you for the suggestions. However, …" | `@q1 query concept="suggestion" … inferred=concept inferred=possessor` | rejected: form, said words marked inferred |
| "That doesn't sound like Luke Skywalker." (the reply is shown) | `@g1 disagreement topic=$q1`, `@q1 query concept="reply" possessor=assistant inferred=concept inferred=possessor` | rejected: case 30 (DeepSeek had accepted it) |

**Using the filter** (`lib/train-filter.mjs`): `usableGoals(row)` / `usableGoalsOf(header, cells)` give the goal
columns training may use: DeepSeek-accepted goals whose circuit hash matches the row; none for rows made by asking;
every goal for rows of routes outside the filter. The change for `strategies/syntactic-segmenter/hints-data.mjs` is in
`$SOP_NLU_LOCAL_DATA/semantic-goal/train-filter/hints-data.diff` (not applied): only usable goals give act and person
labels; in a row where some goals were left out, references are labelled only from the judged `refs` column, not by
counting (counting the remaining goals could give a wrong "no referent" or a wrong antecedent);
`HINTS_TRAIN_FILTER=off` turns it off. Tried on a copy: rows with every goal usable 5,361, some 1,668, none 6,447 (most
of these are rows made by asking, which keep their `refs` labels).

## B. Calibration of the Qwen judge

**Set.** The 623 goals of the audit, with my (Claude's) reading as the truth: wrong = DeepSeek rejected and I confirmed
it, or the goal uses the unseen-reply form while the reply is shown (case 30, also when DeepSeek accepted it); right =
DeepSeek accepted (and not case 30), or DeepSeek rejected and I found DeepSeek wrong. Arguable cases are left out
(30). Split in two halves by row: changes were tried on "dev" (280 goals) and checked on "test" (313 goals). The "right"
side holds some wrong goals (the audit found about 1 in 5 of the DeepSeek-accepted goals wrong), so the false-reject
rates below are too high and the precision too low by an unknown amount.

**Variants** (each is `judge-rules.md` with text added at the end; Qwen `qwen4-35b-a3b`, thinking off, temperature 0,
completeness on, through pworker, purpose `sop:judge-calibration`):

| Variant | Added text |
| --- | --- |
| base | nothing (the loops' judge today, `judge-rules ce7ef15a1c83`) |
| v2 | FREQUENT ERRORS (7 checks: role by meaning, dropped nuance, pasted material, non-word values, `inferred` on said values, profile for third persons, who does each action) + STRICTNESS |
| v3 | v2 + EXAMPLES OF WRONG WIRES (7 invented examples with the expected answer line) |
| base30 | the case 30 rule only |
| v4 | v3 + the case 30 rule at the end ([qwen-rules-addition.txt](qwen-rules-addition.txt)) |
| v5 | the case 30 rule, then v2 |

| Variant | dev (280) | test (313) | all, without shown-reply goals (546) |
| --- | --- | --- | --- |
| base | P 74%, R 29%, FR 11% | P 71%, R 27%, FR 15% | P 72%, R 32%, FR 13% |
| v2 | P 79%, R 36%, FR 11% | P 69%, R 32%, FR 21% | P 73%, R 38%, FR 16% |
| v3 | P 76%, R 36%, FR 13% | P 68%, R 38%, FR 25% | P 71%, R 43%, FR 19% |
| base30 | P 83%, R 42%, FR 10% | P 70%, R 46%, FR 27% | P 68%, R 37%, FR 19% |
| v4 | P 82%, R 42%, FR 11% | P 71%, R 40%, FR 23% | P 72%, R 40%, FR 17% |
| v5 | P 75%, R 42%, FR 16% | P 73%, R 41%, FR 21% | P 67%, R 35%, FR 19% |

P = precision on "wrong", R = recall on "wrong", FR = share of right goals rejected.

What this shows:

- **Today's Qwen judge catches about 3 wrong goals in 10** (recall 27-32%), and about 7 of 10 goals it rejects are
  truly wrong.
- **The case 30 rule is caught well by Qwen when it stands alone** (base30: 41 of 47 shown-reply goals rejected), but
  much less when it comes after the long checklist (v4: 20 of 47). It is also a rule a program can check exactly
  (`tools/ds-verdicts-column.mjs` does), so the loops need not rely on Qwen for it.
- **For the other errors, the checklist helps a little**: recall on the goals without shown-reply rises from 32% (base)
  to 38% (v2), 43% (v3), 40% (v4), with the false-reject rate rising from 13% to 16-19%. Between dev and test the
  numbers move by up to 10 points (base30: false-reject 10% on dev, 27% on test), so differences of a few points are
  noise.
- **Thinking on** (`reasoning_effort: low`, a copy of the judge) was too slow to measure under the loops' load: 9-12
  minutes a call (2,800-3,800 output tokens); stopped after 6 goals.
- What v4 still lets through on test: wrong role 30 of 41, dropped nuance 15 of 29, wrong type 13 of 18, wrong
  reference 16 of 21.

**Best text.** v4's addition ([qwen-rules-addition.txt](qwen-rules-addition.txt)) for the other errors, together with
the program check of case 30. Expect about 4 wrong goals in 10 caught instead of 3, and somewhat more right goals
rejected. The Qwen judge stays far from a filter for training data: DeepSeek is needed for that (part A).

## Cost and time

| Item | Value |
| --- | --- |
| DeepSeek (deepseek-v4-1-flash-1017, thinking low, through Vibe) | 4,634 calls, $31.89: 11 chunks $30.31, then the failed calls (22) and the 566 audit goals again $1.58; about $0.0029 a goal |
| Time | 11:00-13:20, about 15 minutes a chunk of 1,000 goals |
| Qwen (local, through pworker, priority 55) | about 1,700 calls for the calibration (6 variants on 2 halves, plus a stopped thinking run); 15-20 minutes a half under the loops' load |

## Files

| File | Contents |
| --- | --- |
| `lib/train-filter.mjs` | Routes, the `ds_verdicts` column, the goal columns training may use (`usableGoals`, `usableGoalsOf`) |
| `tools/ds-verdicts-column.mjs` | Fills `ds_verdicts` from the store of judged circuits (and the case 30 check); run again after more judging |
| `tests/benchmark/semantic-goal/judge-rules-filter.md` | The filter rules text (judge-rules.md + the relative-clause gap) |
| [qwen-rules-addition.txt](qwen-rules-addition.txt), [case-30-rule.txt](case-30-rule.txt) | The measured text added to the Qwen judge's rules |
| `$SOP_NLU_LOCAL_DATA/semantic-goal/train-filter/` | Chunks, logs, costs, the private verdict store of the run before import, the scripts (`select.mjs`, `drive.sh`), `hints-data.diff` |
| `$SOP_NLU_LOCAL_DATA/semantic-goal/judge-calibration/` | The calibration set (`truth.jsonl`), the rules variants, Qwen verdict stores per variant, `score.mjs`, `table.mjs` |
