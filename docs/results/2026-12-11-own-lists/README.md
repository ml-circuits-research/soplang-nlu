[Home](../../README.md) › [Semantic-goal layer](../../semantic-goal/README.md) › Own lists, 2026-12-11

# The user's own lists and rules are read, material stays whole (switch ownlists)

This page: how the cutter (`strategies/goal-rules/pieces.mjs`) now tells the user's own content from material handed
over, and what that changes on the gold set, the external-fails suite, the development rows and the paired 2026-12-08
draw. Kind: Reference (measurement record).

**Short answer.**

- The finding ([where goals are lost](../2026-12-11-where-goals-are-lost/README.md)): the cutter lost 218 of the 514
  lost gold goals, mostly instruction lists and system-prompt rules cut out after a colon as attachments that are never
  read.
- The decision (coordinator, from owner question 3 of [judge rules v3](../2026-12-11-judge-rules-v3/README.md)), now
  [form.md settled case 39](../../semantic-goal/form.md#settled-cases): text the user writes to say what they want is
  the user's own content, and each of its requests, rules and constraints is a goal. Text given to be processed
  (improve, translate, summarize, answer about, choose from, quoted or pasted) is material: one attachment, and its
  sentences are not goals.
- With the switch `ownlists`, the cutter reads the user's own lists and rules item by item, with list markers dropped.
  Material and lists of noun phrases stay one attachment.
- Gold (300 turns, 1,040 goals): segmentation recall 50.6% → 53.9%, precision 47.2% → 45.2%, F1 48.8 → 49.2. That is
  35 more goals matched for 127 more predicted goals.
- Paired draw (300 rows, 13 change): accepted goals among the goals that differ rise at every level. Flexible 41 → 143,
  normal 29 → 91, perfect 18 → 62. Rows better / worse, by accepted minus rejected: flexible 12 / 1, normal 8 / 1,
  perfect 4 / 8.
- Content words held rise from 92.8% to 93.3%. Complete turns fall by 2 to 3 turns of 300 (normal 33.7% → 32.7%). In
  those turns, the newly read rules show the rules' wire errors; no new goal was judged "not a goal".
- External-fails suite: identical (68 of 99 reported, controls 14 of 14, contrasts 26 of 26).
- **Decision: on by default.**

## The cues

Only layout, function words, common verbs and the lexicon's word classes (WordNet use counts) are named; no noun. The
cues come from form.md and general English, not from gold or evaluation texts. They were tuned by reading the changed
pieces of training-side turns (wildchat, oasst2, ifeval, mtbench: 5,864 inputs, 98 change) and the dev-a/dev-b rows.

| Cue | Effect |
| --- | --- |
| A verb of processing in the lead (the words before the colon, or the line that points forward): improve, rewrite, translate, summarize, check, correct, explain, clean, choose, review, "what does … mean" | material |
| "make" or "keep" + "this"/"it" + a describing word ("make this concise", "keep it casual"); "make" with "more"/"less"/"better" | material, and the rest of the message belongs to it |
| A text presented: "here is", "below is", "I got / received / found this …", "I will give / send you …" | material |
| "of" + a pointing word after a noun ("a summary of the following"), not after a quantifier ("all of the following") | material |
| A pointing word as the object of a verb that writes out ("write in code the following article"); "based on this" | material |
| A lead in another language ("oversett til norsk:"); a lead that ends with "of", "like" or "as" | material |
| Quote marks around the block, a quotation opened in the lead, code or code fences, a script (a speaker's label that comes back), a story told in the past | material |
| Half the items or more speak to the assistant: an imperative (the first word a verb used mostly as a verb, or a verb before a determiner or particle), a rule ("Always", "Never", "Only", "Don't", "No …", "You are/will …", "must", "should"), a question, or the speaker's own situation ("I have …", "my …") | own content |
| After a role given to the assistant ("You are a …", "Act as …", "I want you to act as …") or a lead that makes something new ("write a story with the following plot:"), statements count too | own content |
| One sentence only after the lead; a title in capitals ("Print and Print Preview") | not own (as before) |
| A run of items that are only noun phrases ("1. Apples 2. Pears", "carrots, onions, red lentils.") | one attachment (cue `list`), the theme of the request |

Two smaller changes under the same switch:

- A colon inside a quotation ("a guide on “Day 5: Enjoy …”") no longer cuts the sentence.
- Inline numbered items ("1. Be polite 2. Don't use emojis …") are cut apart. When a bracket opened before the list
  closes inside it ("… ] Hello"), the words after the bracket are read as the message, not as a heading.

`SOP_GOAL_OWNLISTS_TRACE=1` prints each decision and its reason.

## Gold set

`node tests/benchmark/semantic-goal/gold-metrics.mjs`: HEAD rules on the cached brainVSS v24-ka-c24-slim readings. The
new pieces (about 75) were read once into the cache with `run-baseline.mjs read`.

| Measure | Off | On |
| --- | --- | --- |
| Predicted goals / matched | 1,115 / 526 | 1,242 / 561 |
| Segmentation P / R / F1 | 47.2 / 50.6 / 48.8 | 45.2 / 53.9 / 49.2 |
| Act type, of all gold goals | 48.9% | 52.3% |
| Frame roles of all gold goals P / R / F1 | 26.6 / 32.7 / 29.3 | 25.1 / 34.5 / 29.1 |
| References, of all gold references | 30.5% | 32.2% |
| Content words held (whole message) | 92.8% of 5,649 | 93.0% of 6,328 |
| Complete turns (all gold goals matched) | 35.7% | 35.7% |

14 turns change. Gains: gold-002 (an instruction list, 1 → 8 of 8 matched), gold-128 (inline rules in brackets, 0 → 3
of 10), gold-172 (the user's numbered situation, 1 → 7 of 10), gold-198 (requirements, 3 → 12 of 13), gold-211 (a
system prompt of rules, 4 → 10 of 17).

Precision falls mostly in near-copies of the same system prompt, which the gold labels unevenly:

- gold-160, gold-171, gold-191, gold-199 and gold-211 hold the same rules.
- The gold lists 15-17 goals for three of them, but only 4 for gold-171 and gold-199.
- So the same reading scores 10 of 16 matched in one copy and 3 of 16 in another.

Other spurious goals come from long texts whose kind the form cannot settle: a video outline (gold-213, one match lost),
the user's own opinions (gold-207), a draft law (gold-040). The 7 copies weigh heavily in a 300-turn set.

Still lost: quoted game texts (gold-158, kept as material because they are quoted), noun lists of services (gold-161),
and turns that the lead rules mark as material (gold-045, gold-153).

## External-fails suite and tests

| Check | Off | On |
| --- | --- | --- |
| external-fails, reported (nlu-demo) | 68 of 99 | 68 of 99 (identical case by case) |
| controls | 14 of 14 | 14 of 14 |
| contrasts | 26 of 26 | 26 of 26 |
| goal tests (`tests/goal-*.test.mjs`) | all pass | all pass, with the new `tests/goal-own-lists.test.mjs` (7 cases written for the test) |

## Development rows (dev-a, dev-b)

dev-a: 3 rows change; dev-b: 14. Some rows change only because a context message is cut differently, which changes the
`given` links. I read these changed goals:

- "please, do the following: 1. What kind of model … 2. don't repeat my conditions … Describe how to find … Provide a
  few …": a query and three tasks, as the user asked. Right.
- "The following rules will apply to you: 1. I will provide you with bullet points … 4. Acknowledge this rules …": an
  intention, a task "incorporate", and a task "acknowledge". Right.
- "make a dnd one shot with the following features: - made for two players - horror themed - the players are part of
  a … agency - … one must be a boss battle": the two noun-phrase items stay one attachment; the clause items give an info
  goal and a constraint. Right.
- "… “Day 5: Enjoy …” with humanlike style … Please prevent writing listing … Please mention some places …": the colon
  inside the quotation no longer cuts it, and the two requests are read. Right.
- "design … course on "The Science of Achieving Goals: A …". Divide this course into …": "divide" and "make a list"
  are read. Right.
- "Write an email to Oscar. incorporate the following bullet points: - ask him how his holidays have been …": the email's
  points become tasks and a query. This is plausible under the decision, since they are the content asked for.
- "write the required java code to perform the following tasks: The algorithm … is based on …" (dev-a): the
  specification's sentences become info goals ("place", "align", "attempt"). This follows the decision (a
  specification), but the goals are many.
- "… four pages in total: 1. page would be the home page …": the specification items give info goals with
  `modality=possibility`. Their form is rough.
- "summarize … the article "…": … by MAAN, Tony": the author's name is now read as a piece of its own, a small noise.

## Paired 2026-12-08 draw (judge)

The same draw as the [paired total](../2026-12-11-paired-total/README.md) (seed 126595970, 300 rows), read with
ownlists off and on. Only the goals that differ were judged, with `judge-differing.mjs` and judge rules
`ce7ef15a1c83`. This was one pworker job, `ownlists-paired-judge-2026-12-11` (`job-0aa5c6179cc1`, judge-devin,
Devin SWE-2): 20 calls, 197 goals, 4.9 min, $0. It ran before the coordinator's later messages, which moved
development checks to Luna and then stopped judging per change. No other job was started.

Two cues were added after the job: "clean" as a verb of processing, and "based on this". They turned two judged rows
back into material, so their goals are the off goals again and already have verdicts. The final reading needed no new
verdicts.

| Level | Accepted among the differing goals, off → on (43 → 155 goals) | Rows better / worse (accepted minus rejected) |
| --- | --- | --- |
| Flexible | 41 → 143 | 12 / 1 (p 0.003) |
| Normal | 29 → 91 | 8 / 1 (p 0.04) |
| Perfect | 18 → 62 | 4 / 8 (p 0.39) |

| Whole draw (`run-official.mjs score`) | Off | On |
| --- | --- | --- |
| Judged goals; perfect / normal / flexible | 844; 41.9 / 60.5 / 93.5% | 956; 41.6 / 59.9 / 93.2% |
| Content words held (whole message) | 92.8% (4,903 / 5,283) | 93.3% (5,496 / 5,889) |
| Clauses held | 94.4% | 94.8% |
| Complete turns perfect / normal / flexible / executable | 20.3 / 33.7 / 52.7 / 22.0% | 19.7 / 32.7 / 52.0 / 21.3% |

I read the changed rows and the rejections of the new goals:

- **No new goal was judged "not a goal".** The rejections of the 197 judged goals are wire errors of the rules on the
  newly read sentences:
  - missing 47, for example "only" dropped, or a named person kept as a plain value;
  - role 30;
  - reference 20;
  - type 15, for example a rule typed `info` instead of `constraint`;
  - link, grammar and form 4 each.
- **Complete turns fall in the long rows.** Before, these rows held one attachment goal, accepted, plus the request.
  Now they hold the rules, and one rejected wire makes the turn incomplete. Under judge rules v3 that attachment would
  itself be wrong: a system prompt of rules is its constraints (case 8). Judge rules v1, used here for the paired
  comparison, do not say so. The fall measures wire errors that were hidden before, not a wrong cut.
- **The judge rules favour reading.** Judge rules v1 do not say that sentences inside material are no goals. This
  biases the judged gain in favour of reading more. The two rows where that happened ("clean this paragraph up",
  "based on these prayer") were fixed in the cutter, and their goals reverted.

## Decision

On by default (`STACK_DEFAULTS.ownlists = true`):

- Gold recall rises by 3.3 points, and precision falls by 2.0. Most of that fall comes from the unevenly labelled copies.
- The judged levels rise in accepted goals, and no new goal is "not a goal".
- The fall in complete turns is explained by wire errors that are now visible.
- The controls pass.

Open:

- The rules' wire errors on the newly read rules: negation and "only" on rules, and rules typed `info` instead of
  `constraint`.
- Wrapper leads ("Please develop as follows", "Do the following") still give a goal when they are not headings.
- Specifications said in statements give many info goals.
- The gold should label the 7 copies of the system prompt alike.

## Weak points

- One draw of 300 rows, of which 13 change.
- Judge rules v1 (`ce7ef15a1c83`) do not state the material rule.
- The cues are a judgement of form. A user's own text that looks like pasted text, or the reverse, will sometimes be
  cut wrong: for example a pasted assistant answer of numbered steps, or a story outline.

## Data and reproduce

| Data | Where |
| --- | --- |
| Gold metrics off / on (text, JSON, per turn) | `local-data/soplang-nlu/semantic-goal/ownlists/gold-{off,on4}.{txt,json,rows.jsonl}` |
| Paired readings | `$SOP_NLU_RUNS/2026-12-11-ownlists-{off,on}-semantic-goal-official-fresh-s126595970` |
| Judge requests, answers, verdict store (copy of the paired-total store + this job) | `local-data/soplang-nlu/semantic-goal/ownlists/{paired,store}` |
| dev readings | `local-data/soplang-nlu/semantic-goal/goal-seg/lw-{a,b}/baseline.ol-{off,on}.jsonl` |

```sh
cd soplang-nlu; O=../local-data/soplang-nlu/semantic-goal/ownlists; R=../local-data/soplang-nlu-paired-2026-12-11/judge-rules-ce7ef15a1c83.md
SOP_GOAL_OWNLISTS=off node tests/benchmark/semantic-goal/gold-metrics.mjs; node tests/benchmark/semantic-goal/gold-metrics.mjs
SOP_GOAL_OWNLISTS=off node tests/benchmark/semantic-goal/external-fails/run.mjs; node tests/benchmark/semantic-goal/external-fails/run.mjs
node --test tests/goal-own-lists.test.mjs
A=$SOP_NLU_RUNS/2026-12-11-ownlists-off-semantic-goal-official-fresh-s126595970; B=${A/-off-/-on-}
SOP_GOAL_OWNLISTS=off node tests/benchmark/semantic-goal/run-official.mjs read --run $A; node tests/benchmark/semantic-goal/run-official.mjs read --run $B
SEMANTIC_GOAL_JUDGED=$O/store node tests/benchmark/semantic-goal/judge-differing.mjs prepare $A/baseline.jsonl $B/baseline.jsonl $O/paired --rules $R
pworker job batch --model judge-devin --kind goal-judge --in $O/paired/requests.jsonl --out $O/paired/answers.jsonl --purpose semantic-goal-judge --name ownlists-paired-judge-2026-12-11
SEMANTIC_GOAL_JUDGED=$O/store node tests/benchmark/semantic-goal/judge-differing.mjs store $O/paired 2026-12-11-ownlists-paired --rules $R
SEMANTIC_GOAL_JUDGED=$O/store node tests/benchmark/semantic-goal/judge-differing.mjs compare $A/baseline.jsonl $B/baseline.jsonl --level normal --rules $R
SEMANTIC_GOAL_JUDGED=$O/store node tests/benchmark/semantic-goal/run-official.mjs score --run $B --no-labels yes --rules $R
```

Up: [Results](../README.md).
