[Home](../../README.md) › [Semantic-goal layer](../../semantic-goal/README.md) › Copilot and devin in place of the local Qwen

# Copilot and devin in place of the local Qwen, task by task (2026-12-08)

**Question.** Which semantic-goal work can move from the local Qwen to the GitHub Copilot CLI and the devin CLI, so the
GPU stays free for training? How good is each engine on each task, how fast, and what does it cost? Kind: Reference.

**Answer in short.**

- **Only three subscription engines are open on today's accounts.** Copilot accepts only `--model auto`; both of its
  auto profiles (`balance`, `intelligence`) run `mai-code-2-flash`. Every named model answers "not available". Devin runs
  only `swe-2-flash-medium` (Flash) and `swe-1-6-slow` (SWE-1.6). Every other model answers "Upgrade to Pro", including
  the full SWE-2 (`swe-2-medium`, `-high`) and SWE-2.1. **The full SWE-2 could not be tested.** The private proxy
  already has a lane for it (`devin-swe2`), so the test is one command once the plan allows the model.
- **Devin has a daily usage quota.** After about $1.55 of devin calls from this run (plus the other agent's screen),
  every devin call answered "Your daily usage quota has been exhausted" (429). The long-turn writer test of Flash
  stopped after 4 of 20 turns. A higher devin plan, or on-demand usage, is needed before any loop moves to devin.
- **Every engine beats Qwen on every task we measured.** Flash is the best of the three on judging, references, asking
  and writing:

| Task | Qwen today | Copilot (auto) | devin Flash | devin SWE-1.6 | Reference |
| --- | --- | --- | --- | --- | --- |
| Goal judge, agreement with the audit (100 goals) | 60% | 70% | **79%** | 71% | DeepSeek 90% |
| Reference judge, matches the label (40 entries) | 68% | 78-82% | **88-90%** | 78-93% (unstable) | DeepSeek 87% of all labels |
| Ask answers, same as DeepSeek (76 questions) | 74% | 79% | **86%** | 80% | DeepSeek itself |
| Rare-type writer: DeepSeek accepts / accepted goals per turn (20 turns) | 40% / 1.35 | 79% / 3.05 | **82% / 3.60** | 50% / 1.80 | - |
| Long-turn writer: DeepSeek accepts / accepted goals per turn (20 turns) | 43% / 1.35 | **73% / 5.40** | 75% / 0.75 (4 turns: quota) | 49% / 1.65 | - |

- **Routing proposal** (details below): Flash as the first lane for judging, references, asking and writing; Copilot
  as the second lane and the agreement partner; DeepSeek stays the arbiter and the official judge; Qwen stays the
  fallback when both quotas run out. The judge chain "Copilot and Flash agree, else DeepSeek" scores 84% on the
  calibration goals and lets 1 of 53 wrong goals through (today's scheme, "Qwen accepts, else DeepSeek": 64%, 35 of 53).

## Terms used here

| Term | Meaning |
| --- | --- |
| Copilot | GitHub Copilot CLI 1.0.122, `copilot -p … --model auto --auto-tier balance`, no tools; the auto router chose `mai-code-2-flash` in every call |
| Flash | devin CLI, model `swe-2-flash-medium` ($0.10 per million input tokens, $0.01 cached, $0.50 output) |
| SWE-1.6 | devin CLI, model `swe-1-6-slow` ($0.50 / $0.20 cached / $2.50); the only other devin model open on this plan |
| DeepSeek | `deepseek-v4-1-flash-1017`, thinking low, through Vibe; the arbiter of today's judging scheme |
| Premium request | Copilot's unit of use: 1 per call, whatever the prompt size; the usage file also reports "AI credits" |
| Calibration goals | The 100 audited goals of [engine-screen.mjs](../../../tests/benchmark/semantic-goal/engine-screen.mjs): 53 wrong, 47 fine, truth from [the training-data audit](../2026-12-08-train-data-audit/README.md) |
| Agreed set | Reference entries where DeepSeek's blind answer agreed with the stored label (83 of the 100 used, 39 of the first 40) |

## Method

| Step | What was done |
| --- | --- |
| Engines | A private pworker (Ploinky-Worker, unchanged) on port 18086, home `$SOP_NLU_LOCAL_DATA/semantic-goal/engine-tasks/pworker-home`, with only command-line upstreams: copilot (no tools, `--available-tools=`, run in `.pworker-home/cli-work`) and devin (`--permission-mode normal`, run from the workspace, one lane per model). The CLIs run with stdin closed. Response cache off, so every call is timed. Qwen: the live pworker `/u/qwen`, purpose `test:engine-tasks`, priority 40 |
| Tool | New [engine-tasks.mjs](../../../tests/benchmark/semantic-goal/engine-tasks.mjs). It borrows the prompt builders of the loops at run time: `local-wire-judge.mjs` (goal judge), `flow/packs.mjs` `where` (reference judge), `write-rare.mjs` `writePrompt` (writer), and the ask prompts as pworker logged them. Nothing is written to the dataset or to the main verdict store |
| Goal judge | Only the new model (SWE-1.6) was run, on the 100 calibration goals (53 calls, 1-6 goals each, 4 at a time). Qwen, Copilot and Flash come from the earlier screen with the same prompt (`engine-screen/100/`) |
| Reference judge | The loop's blind question "what does this word refer to: same, sentence, message, outside, none", on the reference entries of the audit (`train-audit/refs-all.jsonl`), sorted by a hash. 40 entries for every engine, 100 for the CLIs at 8 and 16 calls at a time, and in batches of 10 per call (pworker's compact-lines format). Answers map to the label classes: same; sentence, message, outside → outside; none |
| Ask | 20 single prompts of the train-ask loop, taken from the live pworker's request log (76 questions; Qwen's answer is the one in the log). DeepSeek answered the same 20 prompts; agreement per question |
| Writer | `write-rare.mjs`'s writer prompt: every goal of the turn, one retry with the checker's findings, `normalise`, then the schema, form and completeness checks (`allFindings`). Rare set: the first 20 precheck-yes turns of rare-loop batches b0070 and b0069; Qwen's circuits are the loop's own. Long set: 20 turns of 120-250 words from the train-by-judging pool, sorted by a hash; the type hint is left out; Qwen was asked here. The passing goals were judged wire by wire by DeepSeek (`local-wire-judge.mjs --engine deepseek --completeness on`, separate store `engine-tasks/verdicts`) |
| Copilot answer format | The CLI prints its answer wrapped at about 100 columns and drops the backslash of `\"`, so the writer's JSON lines do not parse. The tool reads the circuits between `{"goal": n, "circuit": "` and `"}`, a wrap as a space and a literal `\n` as a line break (the first Copilot rare run, read strictly, gave 0 goals; it was run again). Short one-line answers (judge, references, ask) are not affected |
| Spend | DeepSeek $1.24 of the $3 cap, devin about $1.55, Copilot 320 premium requests (29 AI credits) |

**Bias of the goal truth.** As in [the Flash judge test](../2026-12-08-swe2-flash-judge/README.md): a goal DeepSeek
accepted counts as fine without being read, so DeepSeek's recall is 100% by construction and chains that end in
DeepSeek look better than they are. The other engines are compared with each other on equal terms.

## Models offered

| CLI | Listed | Open on this account |
| --- | --- | --- |
| Copilot (`copilot help config`, `model`) | about 35: claude-haiku-5.5, claude-sonnet-5.5, gpt-6-luna, gpt-5.6-luna, mai-code-2-flash, gemini-3.8-flash, grok-4.7, kimi-k3, … | `auto` only; `--auto-tier balance` or `intelligence` (both chose `mai-code-2-flash`); named models: "not available"; other tiers: "unavailable for this account" |
| devin (`devin models`) | 58 families; cheap ones: swe-2-flash ($0.10/$0.50), gpt-6-luna, claude-haiku-5.5 (both $0.10/$0.50), nemotron-3.5-lightning ($0.05/$0.20), glm-5.3-flash, deepseek-v4.1-flash ($0.30/$1.20); the full SWE-2 at $0.50/$2.50 | `swe-2-flash-medium`, `swe-1-6-slow`; all others (swe-2-medium/high, swe-2.1, swe-2-flash-high, gpt-6-luna, claude-haiku-5.5, deepseek-v4.1-flash, nemotron, glm, adaptive, swe-1.7): "Upgrade to Pro" |

## Goal judge (100 calibration goals)

| Judge | Agreement | Precision of "wrong" | Recall of "wrong" | Wrong goals accepted | s a call (1-6 goals) | Goals a minute | Cost per 1,000 goals |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Qwen (screen) | 60% | 78% | 34% | 35 of 53 | 17.3 (4 at a time) | 25 | GPU |
| Copilot (screen) | 70% | 65% | 96% | 2 | 17.1 (4) | 25 | about 530 premium requests |
| Flash (screen) | 79% | 77% | 87% | 7 | 36.4 (8) | 20 | about $0.7-1.0 |
| SWE-1.6 (new) | 71% | 68% | 87% | 7 | 6.6 (4) | 66 | about $3.1 |
| DeepSeek (audit) | 90% | 84% | 100% | 0 | about 1.3 s a goal (6) | - | about $3.15 |

Chains, on the same 100 goals (the arbiter's verdict counts where the chain sends a goal to it):

| Chain | Agreement | Wrong goals accepted | Fine goals rejected | Goals sent to DeepSeek |
| --- | --- | --- | --- | --- |
| Today: Qwen accepts, else DeepSeek | 64% | 35 | 1 | 24 |
| Flash accepts, else DeepSeek | 87% | 7 | 6 | 61 |
| Copilot accepts, else DeepSeek | 91% | 2 | 7 | 79 |
| Copilot and Flash agree, else DeepSeek | 84% | 1 | 15 | 22 |
| Flash and SWE-1.6 agree, else DeepSeek | 82% | 4 | 14 | 22 |
| Copilot, Flash and SWE-1.6 all agree, else DeepSeek | 85% | 1 | 14 | 34 |

SWE-1.6 is fast but no better than Flash. On 20 goals it scored 65% (Flash and Copilot also 65% there), on 100 goals
71%. Its wrong rejections include real errors the truth counts as fine (`concept="robot" name="sentry"`, which the Flash
report already found to be wrong), and also misreadings: "the question lacks its agent (assistant)" for each question
of a list.

## Reference judge

| Engine, calls at a time | Entries | Unparsed | Matches label | Matches label, agreed set | s a call | Entries a minute | Errors | Cost |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Qwen, 4 (loops idle) | 40 | 0 | 68% | 69% | 2.9 | 80 | - | GPU |
| Qwen, 4 (loops busy at priority 50) | 40 | 12 | 50% (71% of answered) | 51% | 115 | 2 | 12 cut by the client's 300 s limit while queued | GPU |
| Copilot, 4 | 40 | 1 | 78% | 79% | 7.0 | 32 | - | 1 premium request an entry |
| Copilot, 8 | 100 | 1 | 78% (82% on the first 40) | 87% | 8.4 | 55 | - | same |
| Copilot, 16 | 100 | 11 | 74% | 81% | 9.2 | 90 | 9 × 502 "Auto couldn't pick a model: the routing service is busy" | same |
| Copilot, batches of 10, 4 | 100 | 0 | 73% | 78% | 15.2 a batch | 118 | - | 0.1 premium request an entry |
| Flash, 4 | 40 | 0 | 90% | 92% | 5.2 | 34 | - | $0.55 per 1,000 |
| Flash, 8 | 100 | 1 | 83% (88% on the first 40) | 89% | 11.6 | 18 | 1 transport error, long tail | $0.34 per 1,000 |
| Flash, 16 | 100 | 0 | 85% (90%) | 92% | 9.7 | 30 | - | $0.36 per 1,000 |
| Flash, batches of 10, 4 | 100 | 10 | 69% | 72% | 14.6 a batch | 107 | - | $0.13 per 1,000 |
| SWE-1.6, 4 | 40 | 0 | 93% | 92% | 3.7 | 63 | - | $3.8 per 1,000 |
| SWE-1.6, 8 | 100 | 0 | 72% (78% on the same first 40) | 78% | 4.1 | 113 | - | $3.7 per 1,000 |

The CLIs take no temperature, so a run is not repeatable: SWE-1.6 scored 93% and 78% on the same 40 entries. Its
typical error is "same" for an antecedent in another sentence ("their" → "Eucalyptus trees", named in sentence 1).
Batches of 10 cost Copilot a tenth of the premium requests but lose 5-9 points; Flash loses about 15 points and
leaves 10% unparsed.

## Ask answers (20 train-ask prompts, 76 questions; reference: DeepSeek)

| Engine | Questions same as DeepSeek | Prompts with every answer the same | s a call (4 at a time) | Cost of 20 prompts |
| --- | --- | --- | --- | --- |
| Qwen (the loop's answers) | 74% | 40% | - | GPU |
| Copilot | 79% | 45% | 9.6 | 20 premium requests (0.85 AI credits) |
| Flash | 86% | 60% | 10.8 | $0.013 |
| SWE-1.6 | 80% | 55% | 6.6 | $0.093 |
| DeepSeek (reference) | - | - | 8.7 (3) | $0.045 |

Read: in a 6-sentence picture description, Qwen answered thing 36 to all five questions (DeepSeek, Flash and Copilot:
1, 36, 25/30, 22, 3); in "I would like to book a train … that will leave tomorrow", Qwen said 0 for who leaves,
the others the train (2). The loop asks each question twice (two orders) and keeps agreed answers, so these per-call
numbers are before that filter.

## Writer

Rare-type turns (the rare loop's input; Qwen's circuits are the loop's own, after its retry):

| Writer | Goals written | Pass the checks | Turns with a passing goal | DeepSeek accepts (of passing) | Turns all accepted | Accepted goals per turn | s a call | Cost of 20 turns |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Qwen (loop) | 98 | 67 (68%) | 20 | 27 (40%) | 3 | 1.35 | - | GPU |
| Copilot | 80 | 77 (96%) | 16 (4 lost to 502 "routing service busy") | 61 (79%) | 5 | 3.05 | 35.6 | 23 premium requests (7.7 AI credits) |
| Flash | 98 | 88 (90%) | 20 | 72 (82%) | 7 | 3.60 | 84 (long reasoning, up to 27,000 output tokens) | $0.12 |
| SWE-1.6 | 96 | 72 (75%) | 20 | 36 (50%) | 2 | 1.80 | 19.6 | $0.16 |

Long turns (120-250 words, no type hint; Flash stopped by the devin quota after 4 turns):

| Writer | Goals written | Pass the checks | Turns with a passing goal | DeepSeek accepts (of passing) | Turns all accepted | Accepted goals per turn | s a call | Cost of 20 turns |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Qwen (asked here, priority 40) | 150 | 66 (44%) | 16 | 27 of 63 judged (43%; 1 DeepSeek call failed) | 5 | 1.35 | 65.2 (2 answers cut at the token limit) | GPU |
| Copilot | 184 | 148 (80%) | 16 | 108 (73%) | 3 | 5.40 | 35.1 | 36 premium requests (13.7 AI credits) |
| Flash (4 turns answered) | 29 | 20 (69%) | 4 | 15 (75%) | 3 | 0.75 (3.75 per answered turn) | 66 | $0.03 |
| SWE-1.6 | 120 | 68 (57%) | 12 | 33 (49%) | 4 | 1.65 | 26.8 | $0.20 |

Read (rare set): "Mia switched sports this season" — Flash kept `@i1 concept="season"` without a query wire for
"this" (DeepSeek: a thing with "this" needs a query); Copilot wrote "Dan isn't the soccer coach" as an `info` without
the negation (DeepSeek rejected it); Qwen typed "the cabinet latch" as `info` instead of a query and dropped the plural
of "shoes". Engines and Qwen make the same kinds of mistakes; Qwen makes more of them and writes fewer goals that pass
the checks.

## Throughput and limits

| Engine | Best measured rate | Limit seen |
| --- | --- | --- |
| Copilot | 8 calls at a time: about 55 short calls a minute; batches of 10 about 118 entries a minute | 16 at a time: 9% of calls fail at once with "routing service busy" (502); no 429 in 320 calls. Each call is one premium request |
| Flash | 4-16 at a time: 18-34 short calls a minute; writer and judge calls have a long tail (1-5 minutes) | Daily usage quota (429, "daily usage quota has been exhausted") after about $1.55 of this run's calls plus the other screen's; until the next day every devin model refuses |
| SWE-1.6 | 8 at a time: about 113 short calls a minute | The same daily quota |
| Qwen | idle: about 80 short calls a minute at 4 | At priority 40 behind the loops (priority 50) it got no slot; Node's fetch cuts a queued request at 300 s |

## Routing proposal

| Purpose | Engine chain | Expected quality vs Qwen | Throughput and cost |
| --- | --- | --- | --- |
| `sop:semantic-train-judge` (goals of the rules) | Flash and Copilot judge every row; a goal both accept is accepted, both reject is rejected, a disagreement goes to DeepSeek. When a quota is out: the other engine's acceptance, else DeepSeek; Qwen only when both are out | 84% vs 64% agreement; wrong goals accepted 1 of 53 vs 35 of 53; about 15 of 47 fine goals lost (rejected by both) | 22% of goals to DeepSeek (about $0.7 per 1,000 goals) + Flash about $1 per 1,000 goals + Copilot about 530 premium requests per 1,000 goals; about 20-25 goals a minute per lane at 4-8 calls |
| `sop:semantic-train-rare` (writer) | Flash writes (Copilot when the devin quota is out), the same checks and one retry; the judge chain above | 82% of passing goals accepted by DeepSeek vs 40%; 3.6 accepted goals per turn vs 1.35 | Flash about $0.006 a turn, 1-5 minutes a call (run 8-16 at a time); Copilot 1-2 premium requests a turn, needs the lenient reader of `engine-tasks.mjs` and a retry on 502 |
| `sop:semantic-train-ask` | Flash, single prompts (no batches); Copilot as overflow. With a better answerer the second asking (two orders) can be tested as optional | 86% same as DeepSeek vs 74% | Today's volume is about 9,600 Qwen calls a day: about $6 a day on Flash (above today's devin quota) or 9,600 premium requests on Copilot. Needs the raised plans |
| Reference judging (`sop:semantic-train-ref`, ref checks) | Flash single prompts, 8-16 at a time; Copilot at 8 as overflow; DeepSeek where they disagree if the labels are for training | 85-90% vs 68% on the label | Flash about $0.35 per 1,000 entries; Copilot 1 premium request an entry |
| Official benchmark judging | Keep DeepSeek as the arbiter. Replace the first judge Qwen with "Flash accepts, else DeepSeek" | 87% vs 64%; 7 vs 35 wrong goals accepted | 61% of goals go to DeepSeek (about $1.9 + $1 per 1,000 goals) |
| Arbiter lane | DeepSeek stays. The full SWE-2 could not be tested (Pro plan needed); SWE-1.6, the only other open devin model, is no better than Flash (71% vs 79%) | - | - |

Not recommended: SWE-1.6 as a lane (its writer and judge scores are below Flash and it costs 3-4 times more),
batches of 10 for Flash (quality drops by about 15 points), and more than 8 Copilot calls at a time.

## Files

| File | Contents |
| --- | --- |
| [tests/benchmark/semantic-goal/engine-tasks.mjs](../../../tests/benchmark/semantic-goal/engine-tasks.mjs) | The tool: `goal`, `refs`, `ask`, `write`, `write-judge`, `score` |
| `$SOP_NLU_LOCAL_DATA/semantic-goal/engine-tasks/` | Per task and engine: every answer (`<task>/<engine>-j<jobs>.jsonl`), summaries, parsed answers, written circuits (`write/*.written.jsonl`), DeepSeek verdicts (`verdicts/`), DeepSeek spend (`deepseek-spent.json`), logs, the private pworker home and its config |
