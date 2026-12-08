[Home](../../README.md) › [Semantic-goal layer](../../semantic-goal/README.md) › SWE-2 Flash as a judge

# SWE-2 Flash (devin CLI) as a judge of semantic-goal circuits (2026-12-08)

**Question.** Can SWE-2 Flash, called through the `devin` CLI, judge semantic-goal circuits well enough to replace or
back up DeepSeek, or to give a second opinion where the local Qwen judge is too lenient? How fast and how costly is it?
Kind: Reference.

**Answer in short.**

- **It cannot replace DeepSeek as the goal judge.** On 184 audited goals Flash (medium) finds 89% of the wrong goals
  but only 72% of its rejections are confirmed (DeepSeek: 86%). Overall agreement with the audit: 78% (DeepSeek 92%).
  The audit's truth starts from DeepSeek's own verdicts, so it favours DeepSeek (below).
- **It is a useful second opinion.** Of the 80 goals DeepSeek accepted in the sample, Flash rejected 21; by my
  reading 9 of these are real errors DeepSeek missed (for example `property="c"` for "c++", "a summary for Kay's
  condition" as `beneficiary`), 7 are arguable and 5 are Flash's mistakes. On the goals the local Qwen accepted, Flash
  rejects 89% of the wrong ones; Qwen rejected none of them.
- **Its weak spots:** dropped nuances ("very", "can't", "I think") and pasted text split into the user's own
  statements. It accepts these, and these are the most common errors in the training data.
- **Reference labels: about as good as DeepSeek.** 85% agreement with the labels (DeepSeek on the same 103 entries:
  85%); the same class as DeepSeek in 95% of entries.
- **Cost and speed:** about $1.0 per 1,000 goals (DeepSeek: about $3.15), $0.30 per 1,000 reference entries
  (DeepSeek: about $0.81). It is slower than DeepSeek: about 3-4 s per goal of wall time with 4 or 8 calls at a time
  (DeepSeek about 1.3 s with 6), because some calls take minutes. There were no rate-limit errors, no failed calls and
  no tool calls.
- **Advice:** use Flash as a cheap first filter behind Qwen (reject what Flash rejects, or send it to DeepSeek), and
  as an extra check on DeepSeek acceptances when training data must be clean. Keep DeepSeek for the official
  benchmark. Flash can do the reference-label check in place of DeepSeek.

## Terms used here

| Term | Meaning |
| --- | --- |
| Flash | SWE-2 Flash medium (`swe-2-flash-medium`) through `devin -p`, Cognition's CLI agent. Prices: $0.10 per million input tokens, $0.01 cached, $0.50 output |
| Audit | [The train-data audit of the same day](../2026-12-08-train-data-audit/README.md): DeepSeek judged 623 training goals, and I (Claude) read all 375 that DeepSeek rejected |
| R / F / M / G | The audit's call on a goal DeepSeek rejected: R = the goal is wrong; F = DeepSeek was wrong, the goal is fine; M = minor or arguable; G = the unseen-reply form used for a reply the session shows (an open form question) |
| Wrong (truth) | R. **Fine (truth):** DeepSeek accepted it, or F. M and G are left out of the main table |
| Precision of "wrong" | Of the goals the judge rejected, the share that is wrong by the truth |
| Recall of "wrong" | Of the wrong goals, the share the judge rejected |

## Method

| Step | What was done |
| --- | --- |
| Prompts | New `tests/benchmark/semantic-goal/devin-judge.mjs` takes the prompt builders and answer parsers from the source of `local-wire-judge.mjs` (wire by wire, rules `judge-rules ce7ef15a1c83` with completeness) and `ds-refs-check.mjs` while running. Neither file is edited. A dry run showed that all 276 goal prompts and 138 reference prompts are byte for byte the prompts DeepSeek got. One line is added at the end: answer from the text and use no tools |
| Calls | `devin --model swe-2-flash-medium --permission-mode normal --export <f> -p --prompt-file <f>`, stdin closed, run from the workspace. Token counts come from the export (`final_metrics`). Each call's devin session is deleted afterwards. Answers are cached by the hash of the prompt |
| Sample (owner's cap) | 204 goals: whole rows drawn at random (fixed seed), stratified by route in proportion (R1 23, R2 43, R3 21, R4 19, R5 36, R6 18, R7a 23, R7b 21). 20 are M or G, so 184 are scored. 103 reference entries: whole rows, at random, stratified by route |
| Scoring | New `tests/benchmark/semantic-goal/judge-vs-audit.mjs` (`--only` for the sample, `--refs` for reference entries) |
| Qwen | The local Qwen's verdicts already in the verdict store under the same rules. No new Qwen calls |
| Not run | Flash high (owner: only if the result is borderline). Batches of several rows per goal call (owner's cap; the tool supports `--batch n`) |

**Bias of the truth.** A goal DeepSeek accepted counts as fine without being read. The audit's spot check found about
1 wrong goal in 5 among them. So DeepSeek's recall is 100% by construction, and each such goal Flash rejects counts
as a Flash error even when Flash is right. I read the 21 cases (in the next section).

## Goals: judges compared on the 184 scored goals

| Judge | Goals with a verdict | Precision of "wrong" | Recall of "wrong" | Agreement with truth | Wall time per goal | $ per 1,000 goals |
| --- | --- | --- | --- | --- | --- | --- |
| Qwen local (store) | 113 (the others have no Qwen verdict under these rules) | - (rejected none) | 0% | 50% | not measured here | 0 (local GPU) |
| DeepSeek v4.1 flash, low (audit) | 184 | 86% | 100% (by construction) | 92% | about 1.3 s (6 at a time) | about 3.15 |
| SWE-2 Flash medium | 183 (1 answer missed a wire) | 72% | 89% | 78% | about 3.3 s (4 at a time), 4.2 s (8 at a time) | about 1.0 |
| SWE-2 Flash high | not run | | | | | |

Counts: Flash TP 79, FP 30, FN 10, TN 64. DeepSeek TP 89, FP 15, FN 0, TN 80.

Other ways to treat M and G give similar results: with M and G counted as wrong, Flash scores precision 74%, recall
79%, agreement 74% (DeepSeek: 88%, 100%, 93%). Flash accepted 9 of the 10 G goals (the unseen-reply form). DeepSeek
rejected all 10.

Qwen's row only shows how lenient Qwen is. These goals are in the training data because Qwen accepted them, so Qwen
cannot score above zero recall here. The audit and the earlier 164-goal run use the same prompts: on the first 152
goals of the audit in file order (not random), Flash scored precision 70%, recall 86%, agreement 72%.

**My reading of the 30 "false" rejections.** 21 are on goals DeepSeek accepted. In 9 of them the goal really is wrong:
`concept="project" property="c"` for "c++"; "summary for Kay's condition" as `beneficiary`; "projection on the
future" as `location`; "a pet name for the Bald Eagle" as `beneficiary`; "robot sentries" as `name="sentry"`; one
backflip thing written as two wires; "monitoring or orchestration tools" with the alternatives merged as properties;
"included in the price" as `location`; "How would she look … as White Tiger" with "as White Tiger" dropped. 7 are
arguable (`time="already"`, "have you tried" without perfect aspect, …). In 5 Flash is wrong: it misreads the circuit
or calls the type rule for linked things wrong. If the 9 count as wrong, Flash's precision is about 81%, and
DeepSeek missed at least 9 of 98 wrong goals here (recall at most 91%). The other 9 are F goals. There Flash usually
gives a different reason from DeepSeek, and some of these reasons hold (for example "Do I need to be in a specific
directory" typed `desire` when it is a question).

## Five cases where Flash disagrees with the truth

| Goal (route) | Truth | Flash | Why it matters |
| --- | --- | --- | --- |
| "I don't like when trail is very muddy" → `concept="be" property="muddy"`, no `degree` (R5) | wrong: "very" dropped | accepted | Dropped nuance is the most frequent kind of error in training data; Flash lets it through |
| A pasted e-mail ("Hi Melissa, … This is Kimberly …") to fix, split into the user's own `profile`/`info` goals (R3) | wrong: should be one attachment | accepted | The pasted-text pattern of the audit; Flash misses it |
| "10 people donate 5 boxes of stuff each" → `@i3 concept="stuff" quantity=all` (R7b) | wrong: invented quantity | accepted | Invented values pass |
| "What if the swallow was carrying a coconut?" → `destination=$q2` (`concept="velocity"`) (R2) | wrong: role | accepted | Odd role choices on question goals pass |
| "A charity group decides to do a yard sale" → `agent=$i1` (`@i1 concept="group" property="charity"`) (R7b) | fine | rejected: "agent is the charity group, not ten people" | Flash misreads the circuit: the agent already is the charity group |

## Reference entries (103, the same prompts as `ds-refs-check.mjs`)

| Judge | Agrees with the label | Same class as DeepSeek | Same answer place as DeepSeek | Where DeepSeek disagreed with the label (11): judge agrees with label / with DeepSeek | $ / 1,000 entries | Wall time |
| --- | --- | --- | --- | --- | --- | --- |
| DeepSeek (audit) | 85% (88 of 103) | - | - | - | about 0.81 | - |
| Flash medium, one row a call | 85% | 95% | 92% | 2 / 8 | 0.30 | 64 s for 41 calls, 8 at a time |
| Flash medium, five rows a call | 83% | 95% | 88% | 1 / 9 | 0.11 | 47 s for 9 calls |

The audit has no reading of each reference entry, so only agreement is measured here. One Flash answer wrote its
reasoning in the answer line ("? "they" refers to Marina and her friend …"). The parser still read the class.

## Speed, parallel calls and cost

| Item | Value |
| --- | --- |
| Overhead of a call | devin adds about 12,000 tokens of its own system prompt. Almost all of it is cached ($0.01 per million), so a call costs about $0.0002 extra |
| Time per goal call (one row, 1-6 goals) | median 11 s, mean about 37 s; a long tail of 170-450 s from long reasoning (up to 19,000 output tokens) or waiting |
| 4 vs 8 calls at a time | about 9 s of wall time per call in both: 8 at a time was not faster, so the limit is probably on the service side (not measured directly). No error and no rate-limit message in 190 calls |
| Batches | References: 5 rows per call cost a third, with 2 points less agreement. Goals: not tested (owner's cap) |
| Tools | No call used a tool (checked in each export) |
| Spend | $0.38 for 190 answered calls (3.0 M input tokens, 1.7 M of them cached, 0.47 M output), plus 4 calls stopped when the owner capped the sample (not counted; under a cent going by the other calls). No usage figure is printed; it is read from the `--export` file |

## Files

| File | Contents |
| --- | --- |
| `tests/benchmark/semantic-goal/devin-judge.mjs` | The Flash wrapper (wires / refs, `--batch`, `--jobs`, `--only`, `--max-usd`, `--dry on`, `--fresh on`) |
| `tests/benchmark/semantic-goal/judge-vs-audit.mjs` | Scores judges against the audit truth |
| `$SOP_NLU_LOCAL_DATA/semantic-goal/devin-judge/` | Samples (`subset-200-keys.json`, `refs-100.jsonl`), Flash verdicts (`wires-200-medium.jsonl`, `wires-medium-b1-j4.jsonl`: 164 goals in file order, stopped early), `refs-100-medium-b1/b5.jsonl`, costs, logs, `score-200.jsonl` (truth and every verdict per goal), answer cache |
