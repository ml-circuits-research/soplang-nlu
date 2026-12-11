[Home](../../README.md) › [Semantic-goal layer](../../semantic-goal/README.md) › Judge rules v3 (2026-12-11)

# Are the judge's rules open to interpretation? Judge rules v3 (2026-12-11)

This page: why the semantic-goal judges disagree, which parts of the rules text and of the judge's request allow it, a
new rules text (v3) that answers each check with yes or no, and how much agreement v3 gives on the same 120 goals.
Kind: Reference (measurement record).

**Short answer.** Yes, the rules were open to interpretation. Seven gaps in the rules and in the judge's request let
each judge set its own standard: pasted material, the type of inner wires, causes that overlap with no order and no
definitions, what to quote, empty goals and fillers, and an untested "reasonable reading". Rules v3 answers each check
with yes or no. On the same 117 goals, Devin agrees with itself much more under v3 (kappa: flexible 0.55 → 0.86,
normal 0.64 → 0.71, perfect 0.56 → 0.70; same cause 46% → 68%), and Luna agrees more with Devin at flexible (0.37-0.40
→ 0.59-0.68) and on the cause (36% → 49-58%), about the same at normal. v3 is much stricter: on this subset Devin puts
flexible at 68-72% (v2: 78-85%) and normal at 22-24% (v2: 36-44%), mostly because goals built from pasted material
are now "not a goal". Recommendation: make v3 the default after the owner settles decisions 1-3 below, re-judging the
baseline under v3 with Devin (free, about 40 minutes); never compare v2 and v3 numbers.

## The question and the evidence

The [judge agreement page](../2026-12-10-judge-agreement/README.md) found that Devin SWE-2, asked twice, agrees with
itself only at kappa 0.53-0.63, that GPT-6 Luna and Claude Haiku agree with Devin at kappa 0.29-0.50, and that two
judges name the same cause of a rejection only 33-40% of the time. The owner asked whether our prompts and step-by-step
questions are imprecise.

## Diagnosis: 49 goals read

I read the 120-goal subset used below (drawn from the stratified sample of 2026-12-10; Devin judged all of it twice
under rules v2, `judge-rules ce7ef15a1c83`) and took the 49 goals where the judges disagreed and where I could decide.
For each I wrote the level the form gives ([form.md](../../semantic-goal/form.md), [measures.md](../../semantic-goal/measures.md))
and the main cause, and noted which rule text let the other answer through. My verdicts are in
`my-verdicts.jsonl` (see Files). They are my reading, chosen among disagreements, not labels.

Against my reading, on these 49 goals under rules v2: Devin run 1 gives the same level for 23 (47%), Devin run 2 for
22 (45%), Luna for 27 (55%), Haiku for 33 (67%). Devin errs mostly towards leniency (25 of 26 differences are more
lenient than my reading).

### The ambiguities

| # | What the rules left open | One example (input; what the judges said) |
| --- | --- | --- |
| 1 | **Pasted or quoted material.** The v2 rules never say that a goal built from a sentence inside pasted material is not a goal. The only test is "none: the input states or asks no such thing", and a pasted sentence IS in the input. One sentence even reads as permission: "an attachment written as a goal of its own … (every supplied text is also a goal)". The form's settled case 25 (material is one attachment) was not in the rules text. 22 of my 49 goals are of this kind. | A request to pick YouTube channel names, followed by the pasted channel descriptions; the goal "Subscribe and descend" from a description. Devin twice: right goal, wrong role (normal level). Luna and Haiku: not a goal. Correct: not a goal. |
| 2 | **The type of inner wires.** The rules define the 20 types by what a later stage does with a GOAL. For the things inside a goal they only say "a" brings in a new thing (`info`) and "the" a known one (`query`), and only for statements. Questions, things inside a rule (`constraint`) and clause wires are not covered. Because `levels.mjs` puts a goal below flexible for a wrong type on any wire, this choice moves goals across the lowest level. | "Do not introduce the characters or settings": the settings wire typed `constraint`. Devin run 1: wrong type (below flexible); run 2: accepted. Under the form "the settings" is definite, so `query`. |
| 3 | **Causes overlap and have no order.** The same fault fits several causes, and the cause decides the level (type: below flexible; reference, invented, lost words: flexible; role, grammar, form, link: normal). | "I am translating the following into Arabic": `concept="following"` instead of the attachment. Devin run 1: `form` (normal); run 2: `reference` (flexible). "Im" kept as the doer: `grammar` (Devin run 1) or `reference` (run 2). |
| 4 | **Causes are not defined.** `grammar`, `invented`, `role`, `merged` and `split` are named in the answer format but defined nowhere; `missing` and `form` only by scattered examples. Lost grammar values (a dropped "should", a tense) can be `missing` or `grammar`. | "mind bogglingly long" as two property words: `form` or `grammar` (both normal); "Bottom line" read as a recipient: `role` or `invented`. |
| 5 | **The quoted words decide the normal level.** `levels.mjs` forgives a `missing` whose quoted words are present in the circuit. The rules ask only for "the words of the input concerned", so the level depends on how much a judge quotes. | "The business should … not be too risky", with the necessity and "the" dropped: Devin run 2 quoted «The business should» ("should" is not in the circuit, so flexible); with «the business» it would be normal. |
| 6 | **Empty goals, fillers and goals from earlier messages.** Nothing says how they are judged. | An empty `@g1 semantic-goal.info`: Devin run 1 `missing` (flexible), run 2 not a goal (below). "i mean" written as a profile statement: Devin twice normal, Luna and Haiku not a goal. "How to create TavilySearchAPI key" written with the head "add" taken from the earlier error message: normal, flexible or not a goal, by judge. |
| 7 | **Leniency without a test.** The request says "a reasonable reading is acceptable even if you would write it differently" and asks whether a wire is "a plausible part" of what the user meant. Each judge sets its own threshold. | "Are science museums good for kids to go to?" with the museums written as two separate wires: Devin run 1 accepted; run 2, Luna and Haiku: `reference` (a thing said earlier is the same wire). |

### The request the judge sees

One call per row holds at most 6 goals: the rules, the earlier messages (each cut to 3,000 characters), the input (cut
to 6,000 characters, the middle dropped), then each goal with the list of wires to judge and the checker's findings.
The answer is one line per wire and one line for the goal. Besides the rules, the request itself added ambiguity 4 (the
cause names without definitions), ambiguity 5 (what to quote) and ambiguity 7 (the leniency sentence), and it asks for
the goal line last, so the question "is this a goal of the input at all?" came after the wires. v3 replaces that
paragraph. Unchanged: the batching, the clipping of long inputs, and the line format (so the parser is the same).

### Where the form itself is unclear: decisions for the owner

v3 takes a provisional answer for each, marked in the rules text, so that judges at least answer alike.

| # | Question | v3's provisional answer | Why it matters |
| --- | --- | --- | --- |
| 1 | Should a wrong type on an inner wire (a thing or clause inside the goal) cost the flexible level, or only the normal one? `levels.mjs` says flexible; [measures.md](../../semantic-goal/measures.md) describes flexible as the goal's own type. | Unchanged: every judged wire's type counts, as `levels.mjs` does today. | It is where judges differ most. |
| 2 | What type has an indefinite or generic thing in a question or request that is not what the request delivers ("how does a draft model work?", "take care of a grandfather clock"), and an indefinite thing inside a rule ("use a dark theme")? | Fixed only: supplied text `attachment`; definite or unresolved thing `query`; a new thing in a statement `info`. Anything else accepts the goal's own type, `query`, `info` or `task`. | Decides many below-flexible verdicts. Literal readings (Luna, Haiku) give `info` for "a draft model"; Devin accepts `query`. |
| 3 | Is a story plot or a specification that the user writes for the assistant the user's own goals, while a text the user asks to improve is material? | Yes: the user's own words count however long; text handed over to be worked on (to fix, translate, improve, choose from) and copied text are material. | The long rows: a story request with its plot, a prompt to improve. |
| 4 | An elliptical follow-up ("How about a chicken dinner for four people?" after "Do you know dinners ready in 30 minutes?"): carry the earlier request over (marked `inferred`), or write only a suggestion about the new thing? | Not decided. v3 only says a word that comes from an earlier message must be supported and marked `inferred`. | Context rows. |
| 5 | An indirect question ("I'm just asking if it is possible to be addicted to food"): the question (`query`) or a statement about asking (`info`)? | `info` is accepted (not in the list of wrappers). | One kind of context row. |
| 6 | A dropped grammar value: is a lost "should", tense or yes/no mark a lost word (costs normal) or a grammar slip (forgiven at normal)? And a lost "not"? | `grammar` (forgiven at normal) for tense, aspect, modality, mood, yes/no; `missing` for "not", nuances, number and "the". | The normal level. |

## Rules v3

File: `tests/benchmark/semantic-goal/judge-rules-v3.md`, name `judge-rules 646bdcccadfc`. It is a complete rules file:
the form, the references and the complete wires in one text, then a line `=== HOW TO ANSWER ===` and the paragraph that
replaces the request's "HOW TO ANSWER" paragraph (`judge-rules.mjs` reads both parts; a file without that line is read
exactly as before, which a replay of 39 cached Devin answers confirmed byte for byte). It is as long as v2 (2,330
words). What changed:

- The goal first: three yes/no questions (not a goal of the input, merged, split), with what each means.
- A section "What is a goal of the input": the user's own words, material (with its signs), the session, fillers,
  labels and empty goals.
- The types of inner wires: three fixed cases, everything else accepts the goal's type or query, info or task.
  Every judged wire's type counts for the flexible level (as `levels.mjs`); copies of linked goals are not judged.
- Eight wire checks in a fixed order (type, reference, invented, missing, role, grammar, form, link), each a yes/no
  question; the first yes is the one cause reported. The order puts the causes that cost more first.
- What to quote: only the words the wire gets wrong or loses.
- Today's form changes: `identity=asked` on the asked noun, `focus=particular`, `emphasis=strong` (no longer a dropped
  wrapper), the relative-clause gap pointing back to its thing (form.md case 2).
- The leniency sentence becomes a test: say wrong only when a named check is yes; two readings of the input or two
  accepted writings are ok.

## Agreement before and after

Setup: the 120 goals of `subset-ids.json` (3 left out where a run gave an incomplete answer: 117), judged through the
official path (`local-wire-judge.mjs wires --completeness on`, at most 6 goals a call), each run one `pworker job run`.
The v2 runs of 2026-12-10 had judged whole rows (3.9 goals a call); the v3 runs judge only the subset's goals of each
row (about 2 a call). So that the smaller calls do not pass for an effect of the rules, Devin also judged the subset
twice more under v2 with the same calls as v3 ("v2, same calls" below).

Cohen's kappa (agreement %), per level, and the share of goals put in the same class (accepted, or the same cause):

| Pair | Flexible | Normal | Perfect | Same class |
| --- | --- | --- | --- | --- |
| Devin ~ Devin, v2 (whole rows, 2026-12-10) | 0.58 (88%) | 0.65 (83%) | 0.41 (87%) | 44% |
| Devin ~ Devin, v2, same calls as v3 | 0.55 (86%) | 0.64 (83%) | 0.56 (87%) | 46% |
| **Devin ~ Devin, v3** | **0.86 (94%)** | **0.71 (90%)** | **0.70 (95%)** | **68%** |
| Luna ~ Devin run 1 / run 2, v2 | 0.40 / 0.37 | 0.52 / 0.51 | 0.42 / 0.35 | 36% / 36% |
| **Luna ~ Devin A / B, v3** | **0.59 / 0.68** | **0.53 / 0.54** | **0.35 / 0.52** | **49% / 58%** |

Share of goals at each level (this subset over-represents rejected goals and long rows; it is not a score):

| Judge | Flexible | Normal | Perfect | Not a goal |
| --- | --- | --- | --- | --- |
| Devin, v2 (four runs) | 78-85% | 36-44% | 11-20% | 5-7 of 119 (the two runs of 2026-12-10) |
| Devin, v3 (two runs) | 68-72% | 22-24% | 9-10% | 28-29 of 119 |
| Luna low, v2 / v3 | 67% / 56% | 32% / 19% | 10% / 7% | 33 of 119 under v3 |

Against my 49 verdicts (same level): Devin under v2 45-47% (all four runs, mostly more lenient than my reading), Luna
55%, Haiku 67%; under v3 Devin 73% and 78%, Luna 73%. I read the five goals of the subset outside my 49 that both v3
Devin runs call "not a goal" while Devin's v2 run did not: all five are pasted material (a Slashdot text whose tone is
asked, the app prompt the user asks to improve, the channel descriptions, the essay to improve), so "not a goal" is
right there.

**What v3 did not fix** (residual disagreement, from the v3 answers):
- Devin does not always follow the order of causes on one wire: "kawaii products" typed `task` and used as the
  players is still reported as `reference`, not `type`.
- Definite things inside a rule still split: "the settings" typed `constraint` was accepted by both v3 Devin runs (the
  form says `query`); "2nd column" was called definite by one run.
- Luna at effort low reads less carefully: it judged an empty goal `missing`/`split` (v3 says `none`), called a thing
  of a rule wrong only because it is `constraint` (v3 allows the goal's own type), and wrote a cause outside the list
  ("other") a few times. Its agreement at normal and perfect did not rise.
- The normal level fell most: v3 asks for the gap of a relative clause and for complete roles explicitly, so more
  goals lose normal for a role left out (quoted words not in the circuit).

## Claude Haiku under v3 (added 2026-12-11 afternoon)

Is Claude Haiku as close to Devin as Luna is? Haiku (`anthropic-haiku`, effort low) judged the same 120 goals under
the same v3 text as the runs above (`judge-rules 646bdcccadfc`, so the comparison is fair; the default v3 now holds the
owner's decisions and has another hash), same calls: pworker job `job-9bd257b6b0ab`, 61 calls (66 requests, 2 empty
answers cut by the length limit were asked again), 4.4 minutes, $0.12. All 120 goals have a verdict of all four runs.
Levels counted as above (levels version 1).

| Pair, v3 (120 goals) | Flexible | Normal | Perfect | Level | Same class |
| --- | --- | --- | --- | --- | --- |
| Devin A ~ Devin B | 0.86 (94%) | 0.73 (90%) | 0.69 (94%) | 0.72 | 68% |
| Luna ~ Devin A / B | 0.60 / 0.69 | 0.56 / 0.57 | 0.38 / 0.56 | 0.47 / 0.56 | 49% / 59% |
| **Haiku ~ Devin A / B** | **0.77 / 0.72** | **0.63 / 0.54** | **0.51 / 0.50** | **0.63 / 0.58** | **58% / 53%** |
| Haiku ~ Luna | 0.57 | 0.66 | 0.56 | 0.56 | 56% |

Share at each level on this subset: Haiku flexible 63%, normal 19%, perfect 9% (Devin 68-72 / 23-25 / 9-12, Luna 56
/ 20 / 8). Against my 49 verdicts (same level): Haiku 69% (34), Luna 73%, Devin 73% and 78%; Haiku is the strictest
(9 stricter, 6 more lenient).

**Answer.** Haiku is at least as close to Devin as Luna: closer at flexible (kappa 0.72-0.77 against 0.60-0.69) and on
the four-way level (0.58-0.63 against 0.47-0.56), about the same at normal, perfect and on the cause (53-58% against
49-59%). Against my reading it is a little below Luna (69% against 73%, a difference of 2 goals of 49). It costs about
twice as much as Luna ($0.12 against $0.05 per 120 goals) and is as fast. Read where Haiku differs from both Devin
runs (19 goals, 7 of them flexible → below): "the settings" typed `constraint` in a rule (Haiku `type`, as the form
says; both Devin runs accepted it), a length target written as `destination` ("to 150 words", Haiku `role`), and a
goal that holds a whole story plot (Haiku `other`, below normal). The differences are mostly Haiku applying the
written rule more literally. Under levels version 2 (inner-wire types cost normal only) every pair agrees more at
flexible (Haiku ~ Devin 0.78-0.83, Luna ~ Devin 0.77-0.87), the other levels are unchanged.

## Recommendation

| Question | Recommendation |
| --- | --- |
| Make v3 the default? | **Done (2026-12-11 afternoon)**: the owner settled decisions 1-3; v3 with them (`judge-rules 432d785bd2e9`) is the default, levels version 2; see [baseline under v3](../2026-12-11-baseline-v3/README.md). Before: **yes, after the owner settles decisions 1-3** (they set how strict the lowest level is). Then change `judge-rules.mjs`'s default, re-judge the 2026-12-08 baseline under v3 with `judge-devin` (about 1,000 goals, 260 calls, free, about 40 minutes at four calls at a time) and report new baseline levels. Do not switch while a paired job judges under v2 (one ran today), and never compare v2 with v3 numbers. |
| Why | Devin's self-agreement reaches kappa 0.71-0.86 by level (v2: 0.55-0.64), which is the ceiling of any other judge; Luna's agreement with Devin rises at flexible and on causes. The stricter numbers are mostly right (pasted material). |
| Before that | Small v3 edits that do not need the owner: say twice that the order of causes holds on every wire; give the "the settings" example under constraint; one line for Luna that `none` covers empty goals. Each edit changes the rules hash, so measure once more on the same 120 goals (Devin twice, free). |
| Luna | Still not for headline numbers. Under v3 it is closer to Devin at flexible (kappa 0.59-0.68) but not at normal or perfect. |

## Files

| File | What it is |
| --- | --- |
| `local-data/soplang-nlu-judge-agreement-2026-12-10/subset-ids.json`, `input-v3.jsonl`, `subset.mjs` | The 120 goals (seed 7 among the goals Devin judged twice) and the judge input |
| `local-data/soplang-nlu-judge-rules-v3-2026-12-11/judge-rules-646bdcccadfc.md`, `judge-v3.sh` | The rules text judged and the run script (one `pworker job run` per run) |
| `…/store-devin-a`, `store-devin-b`, `store-luna-low`, `ld-*` | Verdicts and raw answers of the three v3 runs |
| `…/store-v2ctl-devin-a`, `store-v2ctl-devin-b` | The v2 control: Devin twice under v2 with the v3 runs' calls |
| `…/verdicts-in.tsv`, `my-verdicts.jsonl`, `my-verdicts.mjs` | My 49 verdicts and the check of each judge against them |
| `…/store-haiku-low`, `ld-haiku-low`, `judge-v3-wt.sh`, `matrix-haiku-levels1/`, `matrix-haiku-levels2/` | Haiku under v3 (run from a clean worktree of 3adec1d) and the four-run matrices (`judge-agreement.mjs matrix … --levels 1` or `2`); `LEVELS_VERSION=1 node my-verdicts.mjs check …` |
| `…/matrix.v2-subset120.json`, `matrix.v2-v3.json`, `disagree-mine.mjs` | The agreement numbers (`judge-agreement.mjs matrix`, new options `--ids`, `--rules`, `--ref no`, `--save`, `name=store#hash`, and class agreement) |
| pworker jobs `job-e8409d7648a8` (Devin A), `job-8f967a660f8a` (Devin B), `job-5ce9ceefab53` (Luna low, $0.053), `job-ea42f25b6fe4`, `job-172d596b8cae` (v2 control) | The runs: 61 calls each, 6.5-7 minutes; Devin free |
