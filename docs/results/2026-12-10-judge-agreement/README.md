[Home](../../README.md) › [Semantic-goal layer](../../semantic-goal/README.md) › Judge agreement (2026-12-10)

# Do cheap API judges agree with Devin SWE-2 on semantic-goal verdicts? (2026-12-10)

This page: how often two paid API models agree with Devin SWE-2, the judge of our headline numbers, when they judge the
same goal circuits under the same prompt and rules. The two models are Claude Haiku 5.5 (pworker `anthropic-haiku`) and
GPT-6 Luna (`openai-luna`). The page also covers where they disagree, what they cost, and which pools they can join.
Kind: Reference (measurement record).

**Short answer.** Neither model can replace Devin for headline numbers. Both are much stricter than Devin.

- On the same goals they rate fewer goals right. Flexible: 69-73% against Devin's 87%. Normal: 34-37% against 51%.
  Perfect: 17-18% against 30%.
- Their agreement with Devin, measured by Cohen's kappa, is 0.29-0.50 depending on the level. Devin asked a second
  time agrees with itself at 0.53-0.63.
- What they accept is as trustworthy as what Devin accepts. Of the goals Haiku or Luna accept, Devin's first run also
  accepts 75%. Devin's own second run reaches the same 75%. But they accept far fewer goals: they find 37-44% of the
  goals Devin accepts, while Devin's second run finds 71%.
- In my reading of the disagreements, the API judges are often right where they are stricter. They catch pasted or
  quoted material written as a goal, and they apply the rules' wire types literally. They are also sometimes wrong in
  the lenient direction.

So: **GPT-6 Luna at effort low** can join the bulk `judge` pool as a paid member after the free engines, for the data
pipeline. There an accepted goal becomes a label and a rejected one goes to rewrite. The cost is about $0.26 per 1,000
goals. Neither model may join `judge-devin`, and neither may judge any side of a comparison that the other side does
not share. Effort medium does not help.

## Setup

| Part | What it is |
| --- | --- |
| Goals | 1,213 goal circuits in 194 rows of the 2026-12-08 fresh draw (seed 126595970). Devin SWE-2 judged all of them under judge rules `ce7ef15a1c83`. They come from the paired store `local-data/soplang-nlu-paired-2026-12-09/store-v1`, with only SWE-2 verdicts kept and no split or fallback verdicts. |
| Stratified sample | 396 of them, drawn by Devin's class of the goal: accepted, each reason below flexible, each reason below normal, and the first wrong cause of a normal goal. Each class has at least 20 goals (all of it when smaller). Kinds take turns inside a class (121 short, 174 long, 101 with context). The other goals of the same rows were judged too ("all goals of the rows" below), so that a call holds what Devin judged together. |
| Prompt and rules | Exactly the official judge path: `local-wire-judge.mjs wires --completeness on --rules judge-rules-ce7ef15a1c83.md`. One call per row with at most 6 goals: 3.9 goals per call on average. The prompts are byte-identical to Devin's: 8 calls of a check reproduced Devin's cached answers exactly. Other calls of long rows group the goals a little differently, because Devin had judged some goals of those rows in an earlier run. |
| Judges | `anthropic-haiku` (claude-haiku-5-5) and `openai-luna` (gpt-6-luna), called directly through pworker (`/u/<engine>`), effort low. Luna also ran at effort medium on a 60-row slice. Devin SWE-2 judged the same 60 rows a second time (pool `judge-devin`), to measure how well a judge agrees with itself. Temperature is dropped for both API models. |
| Stores | Each judge wrote to its own store, `local-data/soplang-nlu-judge-agreement-2026-12-10/store-<judge>`. Nothing was written to Devin's store or to the dataset's verdicts. |
| Levels | `levels.mjs`, as in [measures.md](../../semantic-goal/measures.md). Agreement at a level means both judges put the goal on the same side of that level. |
| Tool | `tests/benchmark/semantic-goal/judge-agreement.mjs` (`sample`, `compare`, `matrix`). `local-wire-judge.mjs` now takes `SOP_LLM_EFFORT` and `SOP_LLM_TOKENS_EXTRA`. |

## Agreement with Devin

Stratified sample (rejection causes over-represented on purpose). Agreement % and kappa (κ):

| Level | Haiku low | Luna low |
| --- | --- | --- |
| Flexible | 76.7%, κ 0.36 | 75.8%, κ 0.33 |
| Normal | 69.1%, κ 0.38 | 70.5%, κ 0.41 |
| Perfect | 86.2%, κ 0.49 | 86.0%, κ 0.47 |
| Same level of four | 52.2%, κ 0.35 | 50.9%, κ 0.34 |
| Same class (cause) | 39.9%, κ 0.34 | 32.8%, κ 0.26 |

All goals of the sampled rows (1,186 judged by all three; closer to the natural mix):

| Level | Share at or above the level |
| --- | --- |
| Devin SWE-2 | flexible 86.8%, normal 50.6%, perfect 29.8% |
| Haiku low | flexible 68.5%, normal 34.1%, perfect 18.3% |
| Luna low | flexible 72.6%, normal 37.4%, perfect 16.5% |
| Devin ~ Haiku | flexible 74.1% κ 0.29, normal 69.2% κ 0.39, perfect 81.5% κ 0.50 |
| Devin ~ Luna | flexible 77.7% κ 0.33, normal 70.0% κ 0.40, perfect 80.4% κ 0.46 |
| Haiku ~ Luna | flexible 73.6% κ 0.37, normal 71.8% κ 0.39, perfect 87.8% κ 0.58 |

By kind (stratified sample, Haiku / Luna agreement at normal): short 69% / 70%, long 69% / 68%, context 68% / 75%. Long
texts agree worst at flexible (Haiku 69%, κ 0.20; Luna 71%, κ 0.22). There the API judges mark many more pieces of
long pasted texts as "not a goal".

### The ceiling: Devin against itself, and effort medium (60-row slice, 406 goals)

| Pair | Flexible / normal / perfect agreement (κ) |
| --- | --- |
| Devin ~ Devin again | 88.2% (0.53) / 80.5% (0.61) / 85.7% (0.63) |
| Devin ~ Haiku low | 69.7% (0.22) / 63.5% (0.28) / 79.8% (0.39) |
| Devin ~ Luna low | 75.4% (0.31) / 71.2% (0.43) / 80.8% (0.44) |
| Devin ~ Luna medium | 70.7% (0.31) / 68.5% (0.37) / 81.5% (0.43) |
| Luna low ~ Luna medium | 74.6% (0.45) / 77.6% (0.50) / 90.9% (0.61) |

Devin asked twice puts the same goals at flexible 86.2 → 84.2%, normal 50.7 → 46.6%, perfect 27.1 → 25.6%.
So one judging run moves even a fixed set of goals by 2-4 points. Effort medium makes Luna stricter still (flexible
60.8%), no closer to Devin, at 2.6 times the cost.

### What an accepted goal is worth (60-row slice)

Of the goals a judge puts at a level, the share Devin's first run also puts there (precision), and the share of Devin's
it finds (recall):

| Judge | Perfect: precision / recall | Normal: precision / recall |
| --- | --- | --- |
| Devin again | 75.0% / 70.9% | 83.6% / 76.7% |
| Haiku low | 75.9% / 37.3% | 75.0% / 42.2% |
| Luna low | 75.0% / 43.6% | 79.1% / 58.7% |
| Luna medium | 88.9% / 36.4% | 84.2% / 46.6% |

An accept from Haiku or Luna is as reliable as one from Devin's second run. They accept about half as many goals.

## Confusion of levels (stratified sample; rows Devin, columns the API judge)

| Devin → | Haiku: below / flexible / normal / perfect | Luna: below / flexible / normal / perfect |
| --- | --- | --- |
| below | 43 / 9 / 3 / 1 | 41 / 10 / 4 / 1 |
| flexible | 35 / 88 / 16 / 5 | 42 / 76 / 24 / 2 |
| normal | 29 / 41 / 37 / 14 | 28 / 30 / 50 / 13 |
| perfect | 14 / 12 / 8 / 36 | 10 / 17 / 12 / 33 |

By Devin's cause (stratified sample; how many the API judge puts at the same cause, Haiku / Luna):

| Devin's class | Goals; same cause (Haiku / Luna) |
| --- | --- |
| accepted | 70-72; 36 / 33 |
| below: not a goal of the text | 23; 18 / 13 |
| below: wire type | 32; 17 / 18 |
| flexible: lost words | 46; 23 / 17 |
| flexible: reference | 40-41; 18 / 21 |
| flexible: invented | 18-19; 6 / 1 |
| flexible: merged / split | 19 / 20; 5, 9 / 2, 1 |
| normal: role | 38-39; 11 / 12 |
| normal: missing (words in the circuit) | 21; 1 / 5 |
| normal: grammar / form / link | 20-21 each; 4, 2, 6 / 0, 2, 4 |

The two clear causes agree best: "not a goal" and wrong wire type. The fine causes (grammar, form, merged, split,
invented) almost never get the same name from both judges, even when both reject.

## Where they disagree (read)

I read 10 random disagreements per judge, plus 6 per judge of the most costly kind: Devin accepted, the API judge put
the goal below flexible. "Right" is my reading against the judge rules text; no new labels were made.

**Haiku vs Devin, 10 random.** Haiku seems right in 5 and Devin in 1; 1 is minor; neither judge is right in 3.

- Haiku right: an IELTS "refine my response" request whose circuit made goals of the quoted question and the section
  line (Haiku: not a goal; Devin: wrong references).
- Haiku right: an empty `@g1 semantic-goal.info` (Haiku: not a goal; Devin: missing words).
- Haiku right: "word for - a time for action with no mercy?", whose goal "familiar with gen z slang" came from the
  earlier message (Haiku: invented, merged; Devin: grammar only).
- Haiku right: an Urdu request to pick channel names, whose goal came from the pasted channel description (Devin
  accepted).
- Haiku right: a pasted tensor error, with its numbers written as `property` values of a query (Devin accepted;
  Haiku's "split" is doubtful).
- Minor, Haiku right on the wire: "below RM250" as `location` (Devin accepted; both put it at normal or above).
- Devin closer: an IELTS answer's content written as the user's info. Haiku accepted it; Devin rejected it for a lost
  "at first". Neither judge said that it is quoted material.
- Neither right (3): a song lyric written as the user's statement; a goal cut from the inside of a pasted text; an
  extra `given` link.

**Luna vs Devin, 10 random.** Devin seems right in 6, Luna in 2; 2 are unclear.

- Devin right: a news-article request where an ad was typed `task`; Luna did not see the type error.
- Devin right: "How many r … And provide the updated word", which Luna called merged although it is one request.
- Devin right: a yes/no question with no `polarity=asked`; Luna missed it.
- Devin right: the section marker "END RESPONSE" written as a query; Luna called it lost words, not "not a goal".
- Devin right: a bare "Hypothetical" task; Luna called it lost words, not "not a goal".
- Devin right: an IELTS answer's custom ("parents should give red envelopes") typed `constraint`; Luna only saw a
  missing agent.
- Luna right: "whats easier to understand …", whose circuit is a statement from inside the quoted text (Devin: a role
  only).
- Luna right: the same "familiar with gen z slang" case as above (Luna: not a goal; Devin: invented, also rejected).

**Devin accepted, API judge below flexible (6 each).**

- Most of these are wire-type verdicts on inner things where the API judges follow the rules text literally:
  - "a bullet point list with facts about black labs": the facts are `info`, but the rules say a thing a request
    must make is `task`.
  - "a draft model" in a question is a `query`, but the rules say "a" brings in a new thing, which is `info`.
  - "I just want to be popular" is a `task`, but no request is made, so it is a `desire`.
  - Tensor sizes stated in an error message are a `query`, but they are stated data.
- The rest are pasted material written as a goal: an emoji heading "📖" as `expressive`, and a channel description.
- I find the API judges right in most of these. Devin is lenient on inner wire types and on pasted material.

**What this says about the measure.** `levels.mjs` puts a goal below flexible for a wrong type on any wire, inner
things included. The type of inner things is where judges differ most. Before any judge other than Devin is used for
levels, the owner may want to decide whether a wrong inner-thing type should cost the flexible level, or only the
normal one.

## Cost, tokens, time, parse failures

All calls went through pworker (purpose `sop:judge-agreement`). Cost comes from pworker's request log, with every call
counted, the failed ones too.

| Run | Calls; goals per call; tokens in / out; cost |
| --- | --- |
| Haiku low, 1,213 goals | 323 calls (15 were pilot calls cut at max_tokens); 3.9; 2.44 M / 1.15 M; **$0.82** |
| Luna low, 1,213 goals | 308; 3.9; 1.63 M / 0.31 M (0.23 M reasoning); **$0.32** |
| Luna medium, 420 goals | 104; 4.0; 0.56 M / 0.42 M (0.39 M reasoning); **$0.27** |
| Devin SWE-2 again, 420 goals | 104; 4.0; 1.33 M (1.13 M cached) / 0.14 M; free (plan quota) |
| **Total** | **$1.40** (cap $5) |

| Judge | Time and failures |
| --- | --- |
| Haiku low | 41.7 s per call (max 129 s); 49 min for 291 calls at 4 in parallel. Its thinking counts against max_tokens: at the official budget (400 + 60 per wire) 6 of 17 pilot calls were cut, so the runs add 16,000 tokens. It sometimes leaves out the per-goal GOAL line: 22 goals (1.8%) incomplete. |
| Luna low | 29.4 s per call (max 50 s); 35 min for 288 calls at 4 in parallel. 5 goals (0.4%) incomplete; 41 wires (3%) name a cause outside the list ("other"). |
| Luna medium | 36.8 s per call; no incomplete goals. |
| Devin SWE-2 | 24.1 s per call; 10.8 min for 104 calls; no incomplete goals. |

**Luna's real token use** (for its price): at effort low, 5,307 input tokens and 996 output tokens per call, of which
736 are reasoning. At medium, 5,376 in and 4,027 out (3,737 reasoning). Neither provider reported cache reads, although
the first 3,500 tokens of every call (the rules) are the same: 0 cached tokens. Haiku's calls go through the
OpenAI-to-Messages translation with no `cache_control`. Luna's answers report `cache_write_tokens` but no reads.
Prompt caching would cut about 60% of the input cost.

At effort low and the measured rates, judging costs about $0.26 per 1,000 goals with Luna and about $0.65 with Haiku.

## Recommendation

| Use | Recommendation |
| --- | --- |
| Headline numbers (`judge-devin`) | **Neither.** Both put every level 11-18 points lower than Devin on the same goals, so numbers would not be comparable with the baseline. Their agreement with Devin (κ 0.3-0.5) is well below Devin's with itself (κ 0.5-0.6). |
| Paired A/B experiments | Never mix judges across the two sides. A whole experiment may use Luna alone if both sides are judged by it; its accepts are as reliable as Devin's, its rejections stricter. |
| Bulk data pipeline (`judge`: accepted goal → label, rejected → rewrite) | **Luna low** as a paid member after Devin and agy (with `spillMembers`, a late member; daily caps as configured). Its accepts are as reliable as Devin's, so labels do not get worse; more goals go to the rewrite queue. It costs $0.26 per 1,000 goals and has few parse failures. |
| Haiku | Not needed now: no better than Luna in agreement, 2.6 times the cost, slower, and 1.8% incomplete answers. If used, set the provider's `effort` to `low` and give it room for thinking. |
| Effort | Low. Medium costs 2.6 times as much and only makes Luna stricter, not closer to Devin. |
| Before more use | Decide whether a wrong type on an inner thing should drop a goal below flexible (see above); add `cache_control` for Anthropic calls. |

## Files

| File | What it is |
| --- | --- |
| `local-data/soplang-nlu-judge-agreement-2026-12-10/sample.jsonl`, `all.jsonl`, `input.jsonl` | The stratified sample, all goals of its rows, and the judge input |
| `…/store-haiku-low`, `store-luna-low`, `store-luna-medium`, `store-devin-rerun` | Each judge's verdicts (store format of `judged-store.mjs`) |
| `…/ld-<judge>/semantic-goal/local-judge/` | Raw answers with usage and seconds |
| `…/compare.<judge>[.all].json`, `disagree.<judge>[.all].jsonl`, `matrix.slice60.json`, `matrix.all.json` | Numbers of this page and the disagreements |
| `…/judge.sh`, `accept.mjs`, `logs/` | Run script, the precision/recall check, logs |
| pworker jobs `job-5acb68cd995f` (Devin again), `job-0972912eaf50` (Luna medium) | The slice runs |

The two full runs (Haiku, Luna low) were started as plain scripts calling the proxy, not as pworker jobs. Later runs
use `pworker job run`.
