# Remote engines as semantic-goal judges (2026-12-08)

Which remote engines, used through logged-in command-line clients without tools, can take the goal-judge work off the
local Qwen (so the GPU stays free for training), and how pworker runs them as lanes.

## How it was measured

- Items: the 100 goals of `calib-100-keys.json` (52 judge calls, 53 wrong / 47 fine), the first 20 of them for the first
  stage. Prompts: the same as `local-wire-judge.mjs` (imported, not copied), one call per row.
- Truth: `judge-vs-audit.mjs --dump`: a goal DeepSeek accepted counts as fine; a goal DeepSeek rejected counts as wrong
  or fine by the adjudication of the audit. So the truth leans toward DeepSeek: it cannot show an error DeepSeek missed.
- Precision and recall are for the verdict "wrong". Tool: `tests/benchmark/semantic-goal/engine-screen.mjs`; data in
  `$SOP_NLU_LOCAL_DATA/semantic-goal/engine-screen/`.

## 100 goals

| Engine | Scored | No verdict | Agreement | Precision "wrong" | Recall "wrong" | s a call | goals a minute | calls: status | dropped |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| DeepSeek v4.1 flash (audit) | 100 | 0 | 90% | 84% | 100% | - | - | - |  |
| copilot | 100 | 0 | 70% | 65% | 96% | 17.1 | 24.8 | {"200":53} |  |
| devin-swe2-flash-medium-a62c | 99 | 1 | 79% | 77% | 87% | 36.4 | 19.6 | {"200":53} |  |
| judge | 100 | 0 | 78% | 71% | 100% | 58.3 | 12.3 | {"200":53} |  |
| qwen | 99 | 1 | 60% | 78% | 34% | 17.3 | 24.7 | {"200":53} |  |


- `judge` is the pworker consensus pool: Copilot and Devin Flash judge every call at once; when they give a goal
  different verdicts, DeepSeek v4.1 Flash (through the vibe client) decides that goal only. 43 of 53 calls agreed on
  every goal; 10 went to DeepSeek (13 goals); DeepSeek sided with Devin on 10 and with Copilot on 3.
- Of the 22 goals `judge` got "wrong", 20 are goals both engines called wrong and the truth calls fine (DeepSeek
  accepted them). Read by hand, 2 of 4 sampled are clearly wrong circuits DeepSeek let through ("Will give that a try"
  read as giving; an invented antenna property), 2 are disputable. The gap to DeepSeek is partly the truth's bias.
- The coordinator's earlier offline mix of the stored Copilot and Devin answers, with DeepSeek's audit verdict on the
  splits, measured 84%: the engines are not deterministic, and this run's pair agreed more often on "wrong".
- Speed: `judge` took 489 s for the 53 calls at 8 at once (12 goals a minute); Devin Flash (about 36 s a call) is the
  slow side. Qwen numbers are from the shared live proxy while the training loops ran.

Cost of the `judge` run (from `pworker status`): Copilot 53 calls = 53 premium requests and 10.1 AI credits (about 0.19
per 18 KB prompt); Devin Flash $0.13; DeepSeek arbiter $0.05 for 10 calls. About $0.18 + 10 credits per 100 goals.

## 20 goals, every engine

| Engine | Scored | No verdict | Agreement | Precision "wrong" | Recall "wrong" | s a call | goals a minute | calls: status | dropped |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| DeepSeek v4.1 flash (audit) | 20 | 0 | 85% | 75% | 100% | - | - | - |  |
| copilot-intelligence | 20 | 0 | 75% | 64% | 100% | 16.4 | 12.7 | {"200":11} |  |
| copilot | 20 | 0 | 65% | 56% | 100% | 17.2 | 12.3 | {"200":11} |  |
| devin | 20 | 0 | 65% | 56% | 100% | 32.3 | 6.0 | {"200":11} |  |
| opencode-deepseek-v4.1-flash | 2 | 11 | 100% | - | - | 268.6 | 1.1 | {"200":1,"504":4} | 3 timeouts in a row |
| opencode-flint-40b | 0 | 10 | - | - | - | 300.2 | 1.0 | {"504":4} | 3 timeouts in a row |
| opencode-hy4-flash | 14 | 5 | 64% | 58% | 100% | 157.8 | 1.4 | {"200":6,"504":4} | 3 timeouts in a row |
| opencode-iceman | 9 | 5 | 78% | 80% | 80% | 163.8 | 1.3 | {"200":3,"504":3} | 3 timeouts in a row |
| opencode-mimo-v2.6-flash | 2 | 11 | 100% | - | - | 246.1 | 1.2 | {"200":1,"504":4} | 3 timeouts in a row |
| opencode-nemotron-3.5-lightning | 7 | 6 | 29% | 0% | 0% | 290.9 | 0.9 | {"200":2,"504":3} | 3 timeouts in a row |
| opencode-nemotron-3.5-super-vl | 0 | 10 | - | - | - | 300.2 | 1.0 | {"504":4} | 3 timeouts in a row |
| opencode-seaglass-alpha | 0 | 10 | - | - | - | 300.2 | 1.0 | {"504":4} | 3 timeouts in a row |
| opencode-subq-savant-1.4 | 0 | 10 | - | - | - | 300.2 | 1.0 | {"504":4} | 3 timeouts in a row |
| opencode-tidepool-alpha | 0 | 13 | - | - | - | 32.9 | 8.3 | {"502":5} | answer format: 10 of 10 goals without a verdict |
| opencode-tinsel-alpha | 0 | 10 | - | - | - | 300.1 | 1.0 | {"504":4} | 3 timeouts in a row |
| openrouter-free-auto | 14 | 6 | 64% | 56% | 83% | 172.1 | 1.2 | {"200":7,"504":4} |  |
| openrouter-free-flint-v1.1 | 0 | 10 | - | - | - | 300.2 | 1.0 | {"504":4} | 3 timeouts in a row |
| openrouter-free-gemma-4-26b-a4b-it | 0 | 13 | - | - | - | 33.0 | 8.0 | {"502":5} | answer format: 10 of 10 goals without a verdict |
| openrouter-free-gemma-4-31b-it | 2 | 11 | 100% | 100% | 100% | 36.7 | 7.2 | {"200":1,"502":4} | answer format: 8 of 10 goals without a verdict |
| openrouter-free-lfm-3-1.7b | 0 | 13 | - | - | - | 55.4 | 4.8 | {"502":5} | answer format: 10 of 10 goals without a verdict |
| openrouter-free-nemotron-3-nano-omni-30b-a3b-reasoning | 20 | 0 | 65% | 58% | 78% | 44.0 | 4.6 | {"200":11} |  |
| openrouter-free-nemotron-3-ultra-550b-a55b | 20 | 0 | 55% | 50% | 56% | 55.6 | 3.7 | {"200":11} |  |
| openrouter-free-nemotron-3.5-lightning | 8 | 5 | 75% | 100% | 50% | 196.2 | 1.5 | {"200":4,"504":1} | answer format: 5 of 10 goals without a verdict |
| openrouter-free-nemotron-3.5-super-vl | 19 | 1 | 63% | 54% | 88% | 149.0 | 1.3 | {"200":10,"504":1} |  |
| openrouter-free-particle-1 | 1 | 12 | 0% | 0% | - | 65.4 | 4.3 | {"200":1,"502":4} | answer format: 9 of 10 goals without a verdict |
| openrouter-free-toolcall | 0 | 10 | - | - | - | 300.2 | 1.0 | {"504":4} | 3 timeouts in a row |


- Free models (OpenCode's free tier, OpenRouter `:free`) mostly time out (300 s) on these 18 KB prompts or answer
  out of form; none is near DeepSeek. The same prompt with no permission settings also got no answer in 300 s, so the
  timeouts are the providers', not the adapter's. No rate-limit answer was seen. They are kept only as an optional lane
  that is off by default.
- Copilot: this account may name only `--model auto`; `--auto-tier balance` and `intelligence` both ran
  `mai-code-2-flash`. "copilot per model" is therefore one row (two tiers).

## What the accounts allow

- Devin: only `swe-2-flash-medium` (and `swe-1-6-slow`) run on this account. The full SWE-2 (`swe-2-medium`, `-high`),
  SWE-2.1, SWE-1.7, Devin's DeepSeek, Claude Haiku, GLM, GPT-6 Luna and Nemotron answer "Upgrade to Pro to access this
  model". The `devin-swe2` lane exists and switches itself off on that answer.
- Devin's daily usage quota ran out during this run (after about 50 calls today on top of the other agents' Devin runs):
  "Your daily usage quota has been exhausted". The pool moved those calls to the other engines; the lane stays off for an
  hour and is tested again. Devin cannot carry a large share of the judging on this plan.
- Copilot: one premium request per call, whatever the prompt size; no rate limit seen at 8 at once.

## Recommendation

- Goal judging off the GPU: the `judge` pool (Copilot + Devin Flash, DeepSeek on the goals they split), with Qwen as
  its fallback. On this truth it is below DeepSeek alone (78% against 90%) but well above Qwen (60%), and it lets
  through no wrong goal (recall 100%); its errors are strictness, partly real errors the truth misses.
- Where Devin's quota or Copilot's premium requests run short, DeepSeek alone through vibe (about $0.4 per 100 goals) is
  the better single engine.
- Before routing the training loops' judging to the pool, their stores should record which engine judged (they record
  Qwen today).

## Parallel calls per engine

The level-by-level test did not run (Devin's daily quota ran out at 12:29 UTC). What was measured instead is in the
Devin Pro section below: SWE-2 at 16 at once on a trial proxy, while the live proxy ran its own 8 lanes.

Through the lanes proxy (port 18087), the 20-goal items (11 calls), response cache off, stop at the first rate limit.

| Engine, calls at once | Goals a minute | Seconds a call | Errors / rate limits | Agreement with truth | Copilot credits (11 calls) |
| --- | --- | --- | --- | --- | --- |
| Copilot, 1 | 6.1 | 17.9 | 0 / 0 | 55% | 4.0 |
| Copilot, 2 | 12.1 | 17.7 | 0 / 0 | 60% | 7.3 |
| Copilot, 3 | 15.8 | 19.5 | 0 / 0 | 60% | 6.0 |
| Devin Flash | not measured: daily quota used up since 11:43 UTC | | | | |

- Copilot runs several CLI processes at once without conflicts: 1-3 here, and 4 and 8 at once in the earlier runs
  (53 calls each, no error). The time per call does not grow with load, so throughput grows almost linearly.
  Agreement on 20 goals moves by one goal between levels (noise), not with load.
- Devin also ran 8 processes at once earlier today without conflicts (a62c run and the pool run: 36 s a call). Its daily
  quota answered "exhausted" from 11:43 UTC; a watcher tries one tiny call every 20 minutes and writes the first time it
  answers again to `$SOP_NLU_LOCAL_DATA/semantic-goal/engine-screen/devin-quota-reset.txt`.
- Credits per Copilot call varied from 0.19 (the 100-goal pool run) to 0.66; the usage file still says one premium request
  per call.

Projection for the `judge` pool (estimates; 1.9 goals per call, DeepSeek on about one call in five):

| Threads per engine | Goals an hour | Limited by |
| --- | --- | --- |
| 2 | about 380 | Devin Flash (36 s a call) |
| 3 | about 560 | Devin Flash |
| 8 (measured, 100 goals) | about 740 | Devin Flash, and its daily quota |

Cost per 10,000 goals (about 5,300 calls; estimates from today's usage and the public prices of 2026-12-08):

| Part | Estimate |
| --- | --- |
| Copilot | 1,000-3,500 AI credits; GitHub's plans page: a credit is $0.01, so $10-35. Pro $10/month includes $15 of usage, Pro+ $39 includes $70 |
| Devin Flash | about $13 at its listed token prices; Devin's pricing page gives no quota numbers: Free "light quota", Pro $20/month with daily and weekly quotas, extra usage at API prices |
| DeepSeek arbiter | about $5 |
| The pool | about $30-55 per 10,000 goals |
| DeepSeek alone (for comparison) | about $37 per 10,000 goals, 48 goals a minute at 6 at once, 90% on this (DeepSeek-leaning) truth |

Recommendation: Copilot Pro+ is worth paying for: cheap per goal, fast, scales with parallel calls, never let a wrong goal
pass here. Devin Pro is not clearly worth it: its quota is not published, its calls are twice as slow, and the pool with
it costs about what DeepSeek alone costs while scoring lower on this truth. The cheapest good setup is DeepSeek
alone, or Copilot with DeepSeek as the second opinion on what Copilot rejects (Copilot's errors are false "wrong").

## Devin Pro (2026-12-08 afternoon)

After the owner moved Devin to Pro (`devin auth status` refreshed the plan), SWE-2, SWE-2 Flash and SWE-2.1 answer and are
listed as free on Pro. Same 100 goals, same prompt and rules, response cache off.

| Engine or scheme | Goals scored | Agreement | Wrong goals accepted | Good goals rejected | Seconds a call | Failed calls |
| --- | --- | --- | --- | --- | --- | --- |
| SWE-2 (`swe-2-medium`) alone | 100 | 81% | 10 | 9 | 21 | 0 of 53 |
| SWE-2 judges, Flash confirms its acceptances (`judge` pool) | 100 | 82% | 1 | 17 | about 21 + 36 | 0 |
| SWE-2 high alone | 92 | 82% | 5 | 12 | 134 | 2 of 53 |
| SWE-2.1 (`swe-2-1-medium`) alone | 73 | 75% | 0 | 18 | 207 | 8 of 53 (7 timeouts at 420 s, 1 error) |
| Gemini 4 Hydrogen (agy), for the record only | 97 | 76% | 0 | 23 | - | 0 |

- SWE-2.1 is stricter and much slower: it let no wrong goal through, but rejected 18 goals the truth calls fine, and one
  call in seven ran past the 7-minute limit. Read by hand, its rejections point at real wire details (e.g. "butter is the
  comparison standard, not the destination"), but they are stricter than the labelling convention. It does not beat
  SWE-2, so SWE-2 stays the first judge; the SWE-2.1 lane stays off.
- The `judge` pool (SWE-2 judges, Flash confirms) accepts one wrong goal in 100 against SWE-2's 10, at the cost of 8 more
  good goals rejected. Those go to the rewrite queue, not lost.
- Gemini 4 Hydrogen ran before the owner said not to calibrate it; it is the last engine of `judge` and answers only when
  every other engine fails.
- Quota: SWE-2 Flash answered "Your daily usage quota has been exhausted" again from 12:29 UTC on the trial proxy, on Pro;
  the live proxy's Flash answered again from about 12:40 UTC. The parallel-levels test (1, 2, 3, 4, 8 at once) for Devin
  did not run because of it. Lanes are set to 4 per engine.

## Warm sessions, load and Copilot models (2026-12-08, 13:00-14:00 UTC)

### Per-call start against warm sessions (Agent Client Protocol)

`devin -p` starts the agent for every call. pworker's `acp` adapter keeps 4-5 Devin processes per model running and opens
a new session for each request. Same 100 goals (53 calls), SWE-2, 5 at once, run one after the other:

| Way of calling | Agreement | Wrong goals accepted | Good goals rejected | Seconds a call | Wall time | Calls an hour |
| --- | --- | --- | --- | --- | --- | --- |
| `devin -p` per call | 79% | 11 of 53 | 10 of 47 | 12.1 | 131 s | about 1,460 |
| warm processes (ACP) | 82% | 5 of 53 | 13 of 47 | 11.1 | 122 s | about 1,560 |

- The start of a call costs about 1-2 s (a trivial call: about 2 s with `devin -p`, 1.4-2 s with a warm process); the
  model's own time (about 11 s for an 18 KB prompt) dominates. Warm processes save about 8%, not the 15 s once assumed.
- Agreement moves within the run-to-run spread of SWE-2 (79-84% across four runs today); warm sessions do not change it.
- Each warm Devin process takes about 130 MB of memory.

### Load and rate limits

- SWE-2 at 16 at once on a trial proxy, with the live proxy's own load: 53 calls in 81 s, 13.6 s a call, 84% agreement,
  no refusal (about 2,300 calls an hour).
- The first refusals came at 13:45 UTC on the live proxy (about 25 SWE-2 calls a minute there, plus the trial runs):
  "Reached request rate limit ... Your limit will reset in 1-8 seconds". Three for SWE-2 and three for Flash in one
  minute, none in the 15 minutes after. So the limit is a short window per minute, not a daily one; pworker now waits the
  named reset time instead of 30 s, and drops one lane per refusal.
- Sustainable: 8 lanes per Devin engine on the live proxy, with short refusals at peaks. 16 lanes were not refused in a
  short test but were not tried for long; the lanes climb back by themselves after refusals.

### Copilot models (warm ACP sessions, no tools)

The first 20 of the 100 goals (9 wrong, 11 fine by the truth); the reference rows are the same 20 goals cut from the
100-goal runs.

| Model | Agreement | Wrong goals accepted | Good goals rejected | Seconds a call | Premium requests a call |
| --- | --- | --- | --- | --- | --- |
| Copilot `gpt-6-luna` | 70% | 0 of 9 | 6 of 11 | 13.8 | 1 (measured) |
| Copilot `gpt-5.6-luna` | 65% | 1 of 9 | 6 of 11 | 15.5 | 1 (measured) |
| Copilot `mai-code-2` | 65% | 0 of 9 | 7 of 11 | 26.7 | 1 (Copilot's model list: 1x) |
| Copilot `gemini-4-hydrogen` | 60% | 0 of 9 | 8 of 11 | 18.1 | 1 (model list: 1x) |
| Copilot `mai-code-2-flash` | 50% | 3 of 9 | 7 of 11 | 27.3 | 1 (model list: 1x) |
| Devin SWE-2 (reference) | 70-75% | 1-3 of 9 | 3-4 of 11 | 11-14 | none (Devin Pro plan) |
| Devin SWE-2 Flash (reference) | 60% | 1 of 9 | 7 of 11 | 15-36 | none (Devin Pro plan) |
| Gemini 4 Hydrogen through agy (reference) | 76% on 100 | 0 of 53 | 23 of 47 | - | none (Google account) |
| DeepSeek v4.1 Flash, the audit (reference) | 85% | 0 of 9 | 3 of 11 | - | about $0.4 per 100 goals |

- Every Copilot model counts one premium request per call (the Luna models measured through the CLI's usage file;
  Copilot lists all five as 1x; only `claude-haiku-4.5` is cheaper, 0.33x). That is not negligible at thousands of calls
  a day, so each model stopped at the small set and the 20-item writer check was not run.
- None reaches SWE-2's level at no cost: the gate (about 80%, few wrong goals accepted, negligible cost) fails for all
  five. No Copilot model joins the judge's or the writer's first tier; the judge keeps one verdict from SWE-2, with Flash
  and the others only as fallbacks.
- A possible change, not made: `gpt-6-luna` in place of Copilot's `auto` (which runs `mai-code-2-flash`) as the capped
  Copilot fallback, since it accepted no wrong goal here at the same price.

## Strong models for `judge-strong` (2026-12-08, 14:20-15:30 UTC)

Goal: a second judge for hard cases (goals still rejected after the repair rounds, disputed items, spot-checks of the
regular judge), from the strong models of the subscriptions, so that hard judgments stop costing Opus agent tokens.
Same prompt and rules (`judge-rules ce7ef15a1c83`), no tools, every permission refused. Copilot through `copilot -p`
(its usage file gives the AI credits of each call); Devin through warm ACP sessions (cost from tokens at the list price
`devin models` shows).

First 20 goals (9 wrong, 11 fine by the truth; the hardest part of the set, where SWE-2 scored 70-75%):

| Model | Scored | Agreement | Wrong goals accepted | Good goals rejected | Seconds a call | Cost a call |
| --- | --- | --- | --- | --- | --- | --- |
| Copilot Kimi K3 (`kimi-k3`) | 20 | 75% | 0 of 9 | 5 of 11 | 27.5 | 4.3 AI credits |
| Devin Gemini 4 Neon (medium) | 16 | 69% | 0 | 5 | 197 | about $0.05 (list price) |
| Copilot GPT-6.1 Terra | 20 | 65% | 0 | 7 | 20.7 | 1.1 AI credits |
| Devin GPT-6 Sol (medium) | 20 | 65% | 0 | 7 | 6.8 | about $0.026 |
| Copilot GPT-5.3-Codex | 20 | 60% | 1 | 7 | 29.2 | 3.1 AI credits |
| Devin Claude Opus 5.5 (medium) | 20 | 55% | 0 | 9 | 11.9 | about $0.09 |
| Copilot Claude Sonnet 5.5 | 20 | 50% | 0 | 10 | 4.1 | 2.2 AI credits |
| Copilot Grok 4.7 | 20 | 50% | 0 | 10 | 138 | 9.6 AI credits |
| Devin GPT-6.2 Astra (medium) | 20 | 50% | 0 | 10 | 8.5 | about $0.09 |
| Devin Claude Sonnet 5.5 (medium) | 18 | 44% | 0 | 10 | 21.2 | about $0.03 |
| Devin Claude Fable 5.2 (medium) | 18 | 44% | 0 | 10 | 5.8 | about $0.13 |
| Devin Gemini 4 Argon (medium) | 4 | - | - | - | 25 | stopped by rate limits |

Full 100 goals (53 wrong, 47 fine) for the two Copilot models that looked best and affordable:

| Model | Agreement | Wrong goals accepted | Good goals rejected | Seconds a call | Cost a call |
| --- | --- | --- | --- | --- | --- |
| Copilot Kimi K3 | **85%** | **3 of 53** | 12 of 47 | 33.0 | 4.5 AI credits |
| Copilot GPT-6.1 Terra | 68% | 0 of 53 | 32 of 47 | 21.5 | 1.2 AI credits |
| Devin SWE-2 (regular judge, for reference) | 79-84% | 5-11 of 53 | 9-13 of 47 | 11-14 | none (Pro plan) |

- Kimi K3 passes the gate (85%, few wrong goals accepted; SWE-2 79-84% with 5-11). It is the only one.
- The largest models (Opus 5.5, Fable 5.2, Astra, Sonnet 5.5) reject almost every goal of the 20. Read by hand (4 cases),
  part of their rejections are real errors the truth lets through ("butter" as a destination, "I just made" read as
  present perfect, a missing theme of "add"), part are stricter than the labelling convention ("some" against
  quantity=several). The truth leans toward DeepSeek's acceptances, so it cannot reward a stricter judge; the agreement
  of these models understates them, and their rejections are not usable against the current convention.
- Kimi's 3 wrong acceptances (read by hand): a recipient that should be the theme, "martha" as a head word, a quoted
  statement read as an opinion. Real but subtle.
- Copilot: `gemini-4-neon` and a GPT "Sol" model are not offered on this account ("Model is not available"). Each call
  costs AI credits by tokens (the account is on AI-credit billing); the CLI does not show the end of the paid period, so
  the end of month (2026-12-31) is assumed.
- Devin Pro: the paid models answer, but the daily paid usage ran out after about 60 paid calls ("Your daily usage quota
  has been exhausted", 14:35 UTC); short rate limits ("reset in 12-20 seconds") came at 4 at once. The free SWE-2 and
  Flash were not affected. So Devin's paid models can only be a capped fallback, and none of them could be run on 100
  today.

`judge-strong` (live config, active at the next restart of the proxy):

| Order | Engine | Caps |
| --- | --- | --- |
| tier 1 (spread) | Copilot Kimi K3 (`copilot-strong-kimi`) | 2 lanes, 60 calls and 300 AI credits a day, ends 2026-12-31 |
| then | Devin GPT-6 Sol (`devin-strong-sol`) | 2 lanes, 40 calls and $1.5 a day |
| then | Devin SWE-2, Devin Flash (the regular engines) | as in `judge` |

A check through a test proxy with this configuration: 20 goals, 80% agreement, 11 calls on Kimi, 40.7 AI credits counted.

## Per-call CLI, fresh ACP session, reused ACP session (2026-12-08, 15:42-15:51 UTC)

Same 100 goals, lists of about 10 goals per request (11 requests), SWE-2, 4 at once, same rules; the rules part sent as
a system message (`engine-screen.mjs --list 10 --system-split 1`). Data:
`$SOP_NLU_LOCAL_DATA/semantic-goal/engine-screen/100/*@list{A,B,C}.*`.

| Way | Agreement | Wrong accepted | Good rejected | Input tokens a request (cached) | Input tokens a goal | Seconds a request | Wall | Requests a goal | Peak memory of the agents |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| A: `devin -p` per request | 80% (82 scored) | 9 of 41 | 7 of 41 | 18,600 (70% cached) | about 2,000 | 60.0 | 207 s | 0.11 | 716 MB |
| B: ACP, a fresh session per request | 79% | 12 of 53 | 9 of 47 | 13,400 (61% cached) | about 1,470 | 38.8 | 138 s | 0.11 | 614 MB |
| C: ACP, one session reused per lane | 79% | 8 of 53 | 13 of 47 | 21,900 (83% cached) | about 2,400 | 59.5 | 190 s | 0.11 | about 440 MB for its 4 processes |

- **B wins**: 35% less time a request than A and 28% fewer input tokens, at the same agreement. `devin -p` reports more
  input per request than an ACP session with the same prompt (its own start-up context), and starts the agent each time.
- **C loses**: a reused session resends its whole history with every list, so its input grows (21,900 a request against
  13,400); the provider caches most of it (83%), but it is still slower than a fresh session. The owner's suspicion was
  right. Session reuse stays available (`sessions.reuse`) but off.
- A lost 2 of 11 requests to Devin's longer free-model limit ("Reached free model rate limit ... reset in 10 minutes",
  from 15:29 UTC, about 225 requests in 10 minutes on the account); its 18 goals without a verdict are those requests.
- Lists of 10 cut requests a goal from 0.53 (one input per request) to 0.11. Agreement in lists was 79-80% here; one
  input per request gave 79-86% over five runs today, so lists may cost a few points; to be checked on more runs before
  the judge's clients send lists.
- Default for the Devin engines (judge and writer): B, a fresh ACP session per request (the live configuration since the
  ACP change). A stays as the late fallback engine `devin-cli-*`; C is a configuration option.

