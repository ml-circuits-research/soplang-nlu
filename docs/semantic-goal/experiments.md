[Home](../README.md) › [Semantic-goal layer](README.md) › Experiments log

# Semantic-goal experiments: what was tried, how, and what to check

This page: one entry per experiment on the semantic-goal reader — the question, how it was measured, the result, the
decision, and the weak points of the method — so that an experiment is not repeated by mistake and its method can be
reviewed. Kind: Reference. Newest first. Add an entry for every experiment, including failed ones.

## How experiments are measured (common method)

| Part | What it is |
| --- | --- |
| Switch | Each change sits behind its own switch in `strategies/goal-rules/switches.mjs` (`SOP_GOAL_<NAME>`), so both sides run the same code. |
| Fresh draws | 10% random draws (about 270-300 rows) of the held-out fresh pool (`webmeet-dataset/semantic-goal/eval/fresh`), a new seed per experiment. |
| Judging | Only the goals that differ between switch off and on are judged (about 10 goals per request) by a pworker virtual model; the rest are identical on both sides. |
| Statistic | Sign test on rows (a row is better when it has more accepted goals with the switch on). |
| Gold set | 300 fixed turns, 1,040 decided goals; `gold-metrics.mjs` compares by program, no LLM, about 40 s. Aggregate numbers only; never tuned on example by example. |
| Dev sets | dev-a (build rules) and dev-b (check only), 1,628 judged training rows split by hash (`local-data/soplang-nlu/semantic-goal/goal-seg/`). |
| Default rule | A switch goes on by default when the gold set and the judged draws agree in direction. |

**Known weak points of the common method** (check these when reviewing any entry below):

- Judging only differing goals shows the gain of a change, not the total score.
- The judge engine matters: Devin SWE-2 and agy (Gemini 4 Hydrogen) disagree a lot (agy marks "not a goal" 14% vs
  4%). Before 2026-12-09 15:00 the `judge` pool fell back to other engines when Devin was rate limited, so some A/B
  experiments mix judges (both sides equally, which adds noise but no bias). Headline numbers must use `judge-devin`.
- A judged goal is rejected for any wrong wire, and a goal whose `given` link changes is judged again, so unrelated
  wires can flip a verdict (judge variance). `judge-differing.mjs compare --links ignore` counts only goals whose own
  wires changed.
- Draws of one experiment can overlap (about 10% of rows); combined results count each row once.
- Judge rules changed versions (ce7ef15a1c83, then v2 on 2026-12-09 with four type pairs accepted both ways); verdicts
  of different versions are not mixed in one comparison.
- The gold "exact" measure is much stricter than the judge; it moves little for real gains.

## Entries

### 2026-12-11 — Heads of form and pass 1 (switches `causehave`, `semimodal`, `whatis`, `existbe`, `coordsplit`)

- **Question:** of the gold goals lost under another head word (class d, 143) or dropped by the rules (class c, 89),
  which are real form errors against form.md, and can one general rule per group fix them? Why does pass 1 fold
  clauses away?
- **How:** five switches, each measured alone and the first four together. `causehave` (case 7): the causative "have"
  of a request is a wrapper when the clause inside has its own subject. `semimodal`: "X needs to" (X not the user, not
  passive), "you are required to", "it is possible to" give the clause `modality`. `whatis` (case 1): "what is X" with
  no definite word, quantifier, superlative, describing word or relative clause is `query topic=…`. `existbe` (case 27):
  "there is/are X" is `concept="be"` with X as theme, also for one thing, not when X is asked. `coordsplit`: finite
  clauses with their own subjects joined by "and"/"but" with no linking word to the clause they hang on become clauses
  of their own. Wrapper rows in `webmeet-dataset/lexicon/en.goal/wrappers.sop`. Measures: gold-metrics, external fails,
  goal tests (new `tests/goal-heads-pass1.test.mjs`), dev-a/dev-b (changed rows read), the paired 2026-12-08 draw with
  the changed goals judged once by `openai-luna` (rules ce7ef15a1c83, own store; a development check, Luna is stricter
  than Devin).
- **Result:** gold recall 50.6 → 52.6% and precision 47.2 → 49.1% with the four on (causehave +10, whatis +5,
  semimodal +3, existbe +3 goals, each with precision up); complete turns 35.7 → 38.0%; whole message 92.8% unchanged.
  `coordsplit`: +1 goal, precision 47.0%. Controls 14 of 14 and all suite statuses unchanged; 217 goal tests pass.
  Judged changed goals (flexible, off → on): causehave 17 → 14 of 20 (one story prompt; normal 3 → 4), semimodal 7 → 7,
  whatis 2 → 2, existbe 10 → 10, coordsplit 2 → 3; no difference significant.
- **Decision:** `causehave`, `semimodal`, `whatis`, `existbe` on by default; `coordsplit` off (precision drops).
- **Review points:** causehave's gain is one prompt copied 7 times in the gold; `whatis` first lost 7 goals
  ("What are some good X?" asks for instances) and was narrowed; most of class (c) is not a pass-1 mechanism
  (syntax misreadings, prepositional verbs whose form is not settled, cutter, references). 17 lost gold goals in 11
  turns are gold-convention artifacts (case 33 "or", the wish around a request, case 7, case 27, case 2, case 1),
  listed on the results page for the gold conversion. The attachment nouns (d-attach) need references.mjs and the cutter.
- **Page:** [results](../results/2026-12-11-heads-and-pass1/README.md).

### 2026-12-11 — Where are the gold goals lost? (audit X1, X4, X6, D1)

- **Question:** after the evaluation fixes, about half the gold goals have no matched prediction (act type 48.9% of
  all gold goals, 96.8% of matched pairs). At which stage is each one lost: the cutter, the syntax, the goal rules, a
  convention difference, or the gold? Would lower-ranked syntax readings or the rules' other options give them back?
  Is the gold complete?
- **How:** `tests/benchmark/semantic-goal/goal-loss.mjs`, no LLM. The HEAD rules (017c3e1) run on the cached readings.
  - Each unmatched gold goal gets a class from a fixed order of word tests: the syntax reading, the pass-1 units, the
    goals and the written circuits.
  - The gold pieces are read again with readings=3, with an oracle and a union over readings.
  - Each `segDecide` decision is flipped alone.
  - Candidate recall at the linking-role and reference decisions.
  - A cutter counterfactual: the attachments of the affected turns read as text.
  - Samples were read against form.md, and 20 gold turns were checked for completeness.
- **Result:** 514 of 1,040 gold goals are lost.
  - By stage: cutter 218, syntax 38, rules 89, produced under another head or act family 143, gold head not in the
    input 26.
  - The cutter keeps instruction lists, system-prompt rules and the user's own statements as attachments.
    - 197 goals in 28 turns, 80 of them in 7 copies of one prompt.
    - Read as text: +110 matched goals, recall 50.6 → 61.2%. Predicted goals in those turns: 107 → 552.
  - k=3 oracle: 50.6 → 51.7% (union 51.9%); complete turns 35.7 → 36.7%. Segmentation flips: +1 goal.
  - Right option among the candidates:
    - act type: 7 of 30;
    - linking roles: 26 of 84 wrong;
    - references: 7 of 25 traced; 136 references have no filler.
  - The gold is complete in 19 of 20 sampled turns (at most 2 of 52 goals arguable).
  - About 30 lost goals are evaluation artifacts (settled case 33 "or", descriptions, inferred attachment nouns).
- **Decision:** the next fixes, in order:
  1. the cutter (user's own lists after a colon or lead read as text, pasted material kept whole);
  2. head words of form (wrappers, causative "have", "be", wishes, "what is X", attachment nouns);
  3. pass-1 clause conversion;
  4. act-type tables.

  No syntax reranker and no goal-split scorer for now (ceilings +1.2 and +0.1 points). Convert the gold to case 33.
- **Weak points:** classes from word tests, about 15 of the (d) goals paired with an unrelated prediction. The
  artifact shares come from samples I read, not from a judge. The cutter counterfactual chose its turns with the gold
  (an upper bound). k=3 at delta 1. One reader model.
- **Page:** [results](../results/2026-12-11-where-goals-are-lost/README.md).

### 2026-12-11 — Meaning conservation: are the audit's conversion defects fixed?

- **Question:** the independent audit of 2026-12-11 showed that the conversion from a correct syntax reading to goals
  loses or changes meaning (B1-B9): false cycles drop clauses, the writer merges a thing said twice into two words,
  "or" between requests reads as "and", "not" on a link and "not every" are lost or reversed, control verbs get the
  wrong doer, decimals and the perfect progressive are mangled. Dates (B12, nlu-demo) and five relgap defects were
  added. Can each be fixed with a rule, and what does that do to the measures?
- **How:** one switch per defect in the group `meaning` (all on), a permanent probe test with captured syntax and no
  LLM, verb frames as lexicon data, seven settled form cases (32-38). A factorial guard × relcoord × relgap for B6.
  Measured on the goal tests, external fails, gold, dev-a/dev-b, and the 2026-12-08 paired draw (changed goals judged,
  judge-devin, rules ce7ef15a1c83).
- **Result:**
  - Every contrast pair of the audit now differs; all goal tests pass (the failing "fill 1" was a relgap defect).
  - False cycles: dev-a 44 → 8, dev-b 77 → 9. Clause recall on things: dev-a 92.3 → 97.2, dev-b 85.3 → 94.9.
  - Gold frame F1 58.0 → 58.6, references 54.2% → 55.2%; segmentation 49.3 → 48.8 (gold labels keep "or" as two
    goals).
  - Paired draw, changed goals: flexible 217/242 → 206/237 (rows 9 / 11, p 0.82); normal 101 → 103 (19 / 21, p 0.87);
    perfect 48 → 55 (13 / 6, p 0.17). 7 of the 11 flexible losses are one row whose repeated given goal the judge
    rejected for unchanged wires.
- **Decision:** keep all fixes on and relcoord on. Convert the gold labels to the new forms (names, "or", decimals,
  dates, aspects).
- **Weak points:** one draw; before verdicts from earlier calls; the after reading includes other agents' commits (an
  `off` reading separates them: 82 of 84 changed rows are this work's).
- **Page:** [results](../results/2026-12-11-meaning-conservation/README.md).

### 2026-12-11 — Evaluation audit fixes: does the evaluator hide errors?

- **Question:** an independent audit (2026-12-11) found evaluator defects. Ordered operands were sorted in the core;
  incomplete judgments counted as normal; "not" was found inside "notice"; the judge was missing from the cache keys;
  the overlap cache ignored the prediction; matching was greedy. It also found that the levels reward leaving a goal
  out. How much do the 2026-12-11 numbers change when this is fixed?
- **How:** fixes in the evaluator (M1, M5), new measures beside the levels (whole-message recall, clause recall,
  complete turns, executable goals; gold: of all gold goals, reference identity), session diagnostics, an explicit
  context boundary (B10), and per-goal filtering with partial-label masking for the goalscore data (D1/D2). Then the
  2026-12-08 / 2026-12-11 paired draw was scored again from the stored verdicts. The gold metrics were run with the old
  and the new evaluator on the same predictions. No verdict was invalidated, so there was no new judging.
- **Result:**
  - The levels barely move: now 90.2 / 56.2 / 37.2 (old evaluator 90.3 / 56.0 / 37.2).
  - Content words held: 89.2% → 91.3% (rows 31 / 17, p 0.06).
  - Complete turns at normal: 33.7% → 34.3% (12 / 10, p 0.83). By the levels alone they would go from 36.7% to 40.3%.
  - Executable goals: 35.2% → 38.4%.
  - Gold: act type of all gold goals 48.9% (96.8% on pairs); frame F1 of all gold 29.3 (58.7 on pairs); reference
    identity 52.5% (55.2% by head).
- **Decision:** report the new measures beside the levels in every official run. Judge a change by complete turns and
  content words held as well as by the levels. The recent gains are in goals, not yet in whole turns.
- **Weak points:** one draw; content-word coverage is a base-form check; the executable measure relies on the judge's
  causes; the gold is mostly model-adjudicated.
- **Page:** [results](../results/2026-12-11-evaluation-audit-fixes/README.md).

### 2026-12-11 — Judge rules v3: are the judge's rules open to interpretation?

- **Question:** judges disagree a lot (Devin against itself kappa 0.53-0.63; same cause named 33-40% of the time). Is
  it the rules text and the judge's request?
- **How:** I read 49 goals of a 120-goal subset where the judges disagreed and wrote the verdict the form gives.
  Seven gaps came out: pasted material written as goals, the type of inner wires, causes that overlap with no order,
  causes never defined, what to quote (it decides the normal level), empty goals and fillers and goals from earlier
  messages, and an untested "reasonable reading". New rules file `judge-rules-v3.md` (`judge-rules 646bdcccadfc`):
  yes/no checks, the goal first, eight causes in a fixed order, a section on what is a goal of the input, three fixed
  cases for inner-wire types, today's form changes. `judge-rules.mjs` reads a complete rules file (with its own "how to
  answer" paragraph); v2 prompts are byte-identical (checked by replaying cached answers). Judged: Devin twice and
  Luna low once under v3, and Devin twice under v2 with the same calls as a control; each run one `pworker job run`.
- **Result:** Devin against itself, v2 → v3: kappa flexible 0.55 → 0.86, normal 0.64 → 0.71, perfect 0.56 → 0.70; same
  cause 46% → 68%. Luna against Devin: flexible 0.37-0.40 → 0.59-0.68, normal 0.51-0.52 → 0.53-0.54, same cause 36% →
  49-58%. v3 is much stricter: Devin flexible 78-85% → 68-72%, normal 36-44% → 22-24% on this subset (rich in long
  rows), mostly because goals built from pasted material become "not a goal" (5-7 → 28-29 of 119), which I checked as
  right. Against my 49 verdicts Devin moves from 45-47% to 73-78% same level. Cost: Luna $0.053; Devin free.
- **Decision (recommended, owner to confirm):** make v3 the default after the owner settles: (1) whether a wrong type
  on an inner wire costs flexible, (2) the type of indefinite or generic things in questions and rules, (3) dictated
  plots and specifications as the user's goals versus text handed over as material. Then re-judge the baseline under
  v3 with Devin. Open, not decided in v3: elliptical follow-ups, indirect questions, lost grammar values.
- **Weak points:** 117 goals, one subset of one draw; my verdicts were read among disagreements and after seeing the
  judges' answers. Residual: Devin does not always follow the order of causes on one wire; definite things in rules
  still split; Luna at effort low misses some v3 rules.
- **Page:** [results](../results/2026-12-11-judge-rules-v3/README.md).

### 2026-12-11 - Lost-words switches measured again (`relcoord`, `coordrel`, `thanksfor`)

| Item | Result |
| --- | --- |
| Idea | after the four reference fixes, the kept clauses may no longer bring wrong pronouns |
| Paired 2026-12-08 draw (judge-devin, only differing goals) | normal accepted: relcoord 17 to 11 (rows 3 / 5), coordrel 12 to 15 (4 / 1), thanksfor 2 to 0 (0 / 2) |
| Flexible | relcoord 31 to 21, coordrel 22 to 21 (net flat), thanksfor flat |
| Gold, controls | gold references up (53.3 to 54.6% all three), controls 14 / 14, external suite unchanged |
| Decision | `coordrel` on; `relcoord` and `thanksfor` off. Details: [lost words](../results/2026-12-09-lost-words/README.md) |

### 2026-12-11 — The asked noun keeps its wire (switch `askedwire`, new key `identity`)

- **Question:** "Published in what year?" gave `time=asked` and lost the word "year"; "Which city did she move to?" lost
  "city". The owner decided that the schema is extended when it cannot hold a nuance. What is the smallest form that keeps the noun?
- **How:** new key `identity=asked` (schema, `form.md` settled case 31). A noun that a question word asks about becomes a
  query wire with the noun as head, in its role: `time=$q1`, `@q1 semantic-goal.query concept="year" identity=asked`.
  A noun that only names the role ("what time", "which place") keeps the bare `asked`; "how many" stays `quantity=asked`.
  The rules (`insitu`, `askedtime`) write the wire; after a passive ("What year was X published?") the time class only
  has to be a likely reading, because it reads the fronted "year" low. Session rules treat an asked noun like an asked
  slot, so "Which day?" … "Tuesday" still gives `answer time="Tuesday"`. Measured: the suite, the goal tests, the gold
  metrics, dev-a/dev-b, the paired 2026-12-08 draw (`run-official.mjs read` only).
- **Result:** suite 170 -> 177 cases (7 new authored contrasts); reported 67 of 99 unchanged (two reported cases now
  check the new form: they pass), contrasts 66 of 71 -> 74 of 78, nothing older regressed; gold identical in every
  number; paired draw: 2 of 300 rows change (a "which universe" slot gets its noun; "in what way" keeps the noun but was
  already in the wrong role); dev-a 5 of 810 and dev-b 7 of 818 rows change. Read 10 of the changed goals: 6 are right
  in the new form ("what key", "which version of python", "which programming language", "what climate zone", "what
  categories", "what kind of strategies"); 4 were already wrong before (the asked slot came from a wrong reading: a
  statement read as a question, "what walter white is like") and are wrong in the same way. None was right before and worse now.
- **Decision:** on by default. No judged paired comparison: only 2 draw rows change, both read by hand.
- **Review points:** the judge's rules text does not yet name `identity`; adding a line changes the rules hash and drops
  all stored verdicts, so it waits for the next judged run. Role-less wh-nouns ("what way" read as time) and wrongly read
  statements are unchanged limits of other rules.


### 2026-12-11 — External failure cases, third batch (switch group `extfail3`)

- **Question:** can general rules fix the open failure classes of the external-fails suite that are not reference
  decisions: a phrasal verb that swallows a linking word of time, "so far" read as a manner, search-style fragments
  with no goal, and titles cut at "'s"?
- **How:** four switches, each measured alone and together. `phrasaltime`: a linking word of time after a phrasal
  verb's particle stays a time when it opens a clause or its only role is time. `sofar`: a new row of `sequences.sop`
  (webmeet-dataset 7a5abb4ef3): "so far" = `time=$t`, `concept="now" relation=until`, only as an adverb of a clause
  that is not "be", and not before a linking word or a particle. `fragsearch`: a narrower `segfragment` (whole-piece
  root fragment that opens its turn, no earlier goal, no discourse words, not "what if"). `titleowner`: a capitalised
  common word + "'s" + capitalised words is one name. 13 contrasts added (6 controls) and one syntax case ("Anna
  arrived after Ben left.": brainVSS misreads it; recorded, not retrained). Measures: the suite, the gold set,
  dev-a/dev-b (every changed goal read), the paired 2026-12-08 draw (`run-official.mjs read` only), a judged comparison
  of its differing goals (pworker job `extfail3-paired-judge`, judge-devin), the goal tests.
- **Result:** reported cases 56 → 63 of 99 (no goal 7 → 3), contrasts 58 → 66 of 71, all controls and older cases
  unchanged. Gold identical in every number. dev-a 3 rows, dev-b 2 rows change, all read as better (one partly: a
  stated fact restored with its doer missing). Paired draw: 1 row (`phrasaltime`), judged 3 → 4 of 5 differing goals
  accepted at the flexible level, but the goal whose own wires changed is rejected both ways (`--links ignore`): no
  real judged evidence either way. Goal tests 159/159.
- **Decision:** all four on by default.
- **Review points:** why `segfragment` was off (2026-12-09: gold −0.1, judge accepted 4 of 15 new goals, wires not
  good enough). Its narrower form was cut back four times after reading its changes: pieces with other clauses,
  "if" conditions, scene-setting fragments and conjuncts no longer give goals. `sofar`, `fragsearch` and
  `titleowner` are rare on normal text, so their evidence is the suite and the gold. nq-424, nq-936 and nq-2839 stay
  without a right goal. The Mintaka "when he …" cases are reference decisions; two other Mintaka cases and the "and"
  titles are syntax cases.
- **Page:** [results](../results/2026-12-10-external-fails/README.md#2026-12-11-third-batch-four-switches-group-extfail3).

### 2026-12-11 — External failure cases, second batch (switch group `extfail2`)

- **Question:** nlu-demo reported new failures: literal values in a role the user asks for ("Published in what
  year?"), dialogue references, order questions after a before/after statement, inherited scope, titles and a
  name numeral. Which belong to the semantic-goal rules, and can general rules fix them?
- **How:** 44 reported cases (14 of them controls that must stay right) and 17 authored contrasts added to
  `tests/benchmark/semantic-goal/external-fails/` (157 cases in all), with `sources.json` at nlu-demo fd8ec7c. Two
  switches, off by default until measured: `askedtime` (a "what"/"which" noun the time class reads as a time is
  `asked` in the time role) and `ordergiven` (a question with a word of order keeps the user's latest earlier
  statement with a before/after edge by `given`). Measures: the suite (captured and live syntax), the gold set,
  dev-a/dev-b, the paired 2026-12-08 draw (`run-official.mjs read` only), the goal tests.
- **Result:** new reported cases 17 → 21 of 44 pass, new contrasts 11 → 15 of 17; the 96 older cases and all 14
  controls unchanged. Gold identical in every number. Paired draw: 0 goals change (no judge run, nothing to judge).
  dev-a/dev-b: the first `askedtime` took "how many hours" as a time and changed 8 goals, all worse; narrowed to
  "what"/"which", 0 change. One goal test expectation changed to the form form.md gives ("Which day?" … "Tuesday":
  `answer time="Tuesday"`).
- **Decision:** both on by default (suite up, gold identical, dev sets and paired draw unchanged, tests pass).
- **Review points:** the reported literal values were already fixed by `insitu` (2026-12-10); the type of an asked
  value ("year", "country") is dropped because the schema has no place for it (owner decision needed). The fronted
  "What year was X published?" is not changed (the time head reads "year" low there). Order questions and time
  question words are rare in the fresh pool, so the evidence is the suite and the read changes, not a judged draw.
  Reference cases (16 reported, one a crash in `bindPronoun`) are left for the reference-scorer work, listed on the results page.
- **Page:** [results](../results/2026-12-10-external-fails/README.md#2026-12-11-new-nlu-demo-reports-and-two-more-switches-group-extfail2).

### 2026-12-10 — Judge agreement: Claude Haiku 5.5 and GPT-6 Luna against Devin SWE-2

- **Question:** can cheap paid API judges (pworker `anthropic-haiku`, `openai-luna`) judge semantic goals like Devin
  SWE-2, the judge of the headline numbers, and for which uses?
- **How:** 1,213 goals of 194 rows of the 2026-12-08 draw that Devin had judged (store-v1, rules ce7ef15a1c83), with a
  stratified sample of 396 by Devin's class (accepted, each cause) and kind (short, long, context). The official judge
  path with byte-identical prompts (`local-wire-judge.mjs wires --completeness on --rules …`, one call per row, at most
  6 goals, 3.9 on average). Effort low; Luna medium and Devin a second time on a 60-row slice (406 goals). Each judge
  wrote to its own store. Agreement per level (`levels.mjs`), Cohen's kappa, confusion of causes, precision and recall
  of each level against Devin; disagreements read (10 random and 6 "Devin accepted, judge below flexible" per judge).
  Tool: `judge-agreement.mjs`.
- **Result:** both are much stricter than Devin. On all goals of the rows: flexible 68.5% (Haiku) and 72.6% (Luna)
  against 86.8%; normal 34.1% and 37.4% against 50.6%; perfect 18.3% and 16.5% against 29.8%. Kappa with Devin
  0.29-0.50 by level, while Devin against itself gets 0.53-0.63 (agreement 80-88%). Their accepts are as reliable as
  Devin's: of what they accept, Devin's first run accepts 75%, the same as Devin's second run. But they find only
  37-44% of Devin's accepts, against 71% for Devin's second run. In the readings, Haiku was mostly right where it
  differed (pasted material written as a goal; inner wire types read literally from the rules); Luna was right in 2 of
  10, Devin in 6. Effort medium makes Luna stricter, not closer to Devin, at 2.6 times the cost. Cost: $1.40 in all
  (Haiku $0.82, Luna low $0.32, Luna medium $0.27). Luna low costs $0.26 per 1,000 goals and leaves 0.4% of goals
  incomplete; Haiku leaves 1.8% (it drops the GOAL line). Devin asked twice moves a fixed set of goals by 2-4 points
  per level.
- **Decision (recommended, owner to confirm):** neither joins `judge-devin`, and judges are never mixed across the
  sides of a comparison. Luna low may join `judge` as a late paid member for the bulk pipeline. Open: should a wrong
  type on an inner thing drop a goal below flexible? That is where judges differ most.
- **Weak points:** one draw (2026-12-08) and one rules version (ce7ef15a1c83); "right" in the readings is my reading
  of the rules, not a label. Long rows were batched a little differently from Devin's calls. The Devin repeat covers
  60 rows only. The two full runs were plain scripts calling the proxy, not pworker jobs.
- **Page:** [results](../results/2026-12-10-judge-agreement/README.md).

### 2026-12-10 — External failure cases (switch group `extfail`)

- **Question:** the nlu-demo session reported failures of semantic goals and syntax (`fails/`, the diagnostics
  captures, `fail-proposal/`). Can they become a regression suite checked by program, and be fixed by general rules?
- **How:** suite `tests/benchmark/semantic-goal/external-fails/`: 55 reported cases (14 open), 41 authored contrast
  cases, program checks of goals and syntax; each case gets one status (no-goal, malformed, wrong, pass); `sources.json`
  plus `check-sources.mjs`. It is evaluation data, never trained on. Eight rule switches, each with a unit test:
  `arithop`, `numargs`, `singular`, `whosubject`, `validwires`, `insitu`, `strandedend`, `blank`. The rules name
  function words and operator words only.
- **Result:** reported cases that pass 0 → 34 of 55 (36 with the other session's `strandedask` and `pronounword`);
  malformed 13 → 1; contrast cases 22 → 37 of 41. On the paired 2026-12-08 draw, 17 goals in 10 of 300 rows change;
  every change was read (7 rows are form repairs; 2 asked slots are now right; 1 operation). A first version made six
  wrong changes; narrowing the rules fixed them, so no judge run was needed. Gold: only `validwires` moves it (exact
  goals 6.7 → 6.8%, inferred precision 47.5 → 50%, linking-word roles 52.0 → 51.9%). dev-b: exact 7.1 → 7.2%, the
  rest flat.
- **Decision:** off by default until the owner decides. Open: 7 NQ fragments with no goal, references (nq-2729,
  context/scope cases), syntax name spans ("Pride and Prejudice").
- **Page:** [results](../results/2026-12-10-external-fails/README.md).

### 2026-12-10 — Reference scorer (switch `refscore`) — scorer off; four rule fixes on

- **Question:** can a learned scorer at the pronoun decision cut wrong references, the second cause below normal?
- **How:** conditional logistic regression over the resolver's own options (`refscore.mjs`; scope `level`: only the
  options at the rules' level). Trained on GUM, LitBank and GAP of `corpus-annotations/train`, plus judged
  semantic-goal train rows. Results page: [2026-12-09-reference-scorer](../results/2026-12-09-reference-scorer/README.md).
- **Result:**
  - Held-out accuracy: 54.9 → 56.9% overall; semantic-goal rows 48.6 → 53.0%.
  - Gold: references unchanged at 53.3%; frame F1 58.9 → 59.2.
  - Paired 2026-12-08 draw: normal 55.0 → 56.4%; wrong-reference goals 138 → 123; rows 14 better, 9 worse (p 0.41);
    flexible 89.9 → 89.7%.
  - External suite: loses 5 controls ("they" after "Mira and Theo …" → Theo).
- **Decision:** the scorer stays **off**: gold and judged results do not agree firmly, and it breaks controls.
  - The rule fixes `strandedask`, `pronounword`, `rootgap` and `afterstatement` go **on**. Gold is identical, the paired
    draw unchanged, the external suite 56 → 60 of 99, live reference cases 2 → 4 of 10.
  - Fresh draw read but not judged. `lost` on top not run.

### 2026-12-09 — Lost words (switch group `lost`)

- **Question:** can rules cut the largest cause below the normal level, "a word the user said with meaning is lost"
  (174 goals on the paired 2026-12-08 draw)?
- **How:** classes counted (only) on the paired run with `lost-words.mjs judged`; a program check with no LLM,
  `lost-words.mjs dev` (content words no circuit holds while the accepted goals do), on dev-a (build) and dev-b
  (check) and the gold set; the 2026-12-08 draw read with `SOP_GOAL_LOST` off and on at HEAD and judged by
  `judge-devin` under judge rules `ce7ef15a1c83` against a copy of store-v1 (99 goals judged); one fresh draw (seed
  369404992, 70 differing goals judged, rules v2); per-switch readings of both draws scored from the same verdicts.
- **Finding:** words are mostly lost with their whole clause (96 of 160) or whole thing (32), seldom one at a time (15).
- **Result:** dev-b lost content words 319 → 168 (relcoord alone 206), gold 319 → 290, gold frame F1 58.9 → 59.2,
  references 53.3 → 54.6%. Judged normal level flat: paired 54.6 → 54.6% (rows 9 / 8), fresh changed goals 20 → 16
  (rows 2 / 3); wrong references among changed goals rise (paired 142 → 147 in total, fresh 3 → 9): the kept clauses
  bring pronouns the resolver binds wrongly. By switch, rows at normal over both draws: relcoord 3 / 6, thanksfor 0 / 3,
  coordrel 4 / 2, copulamod 4 / 0. [Results](../results/2026-12-09-lost-words/README.md).
- **Decision:** copulamod on; relcoord, coordrel, thanksfor off. Retry relcoord and coordrel after references inside
  nested clauses improve.
- **Weak points:** few changed goals (67 and 35 per side), within noise; copulamod's default rests on judged rows only
  (gold and dev-b have no such sentence); the two draws use different judge rules (not mixed); labels omit small goals,
  so the program check under-counts lost words of thanks and greetings.

### 2026-12-09 — Paired total: 2026-12-08 draw read with today's rules (seed 126595970)

- **Question:** did the changes of 2026-12-09 raise the total score, measured fairly (same draw, same judge, same
  judge rules)?
- **How:** the baseline draw (seed 126595970) was read again at HEAD 3aa8889 (all defaults, `SOP_GOAL_NOUNKIND=on`).
  It was judged against a copy of the baseline store: 613 identical goals kept their verdicts, and the 404 new or
  changed goals went to `judge-devin` (225 requests, all answered by Devin SWE-2). The judge rules were
  `ce7ef15a1c83`, the baseline's version, through the new option `run-official.mjs --rules <file>` (the
  `judge-rules.md` of e27f194^). The test is a sign test on rows: the share of goals at the level, yesterday vs today.
- **Result:** flexible 86.9 → 89.3% (rows 33/12, p 0.002), normal 53.1 → 54.6% (33/23, p 0.23), perfect 33.6 →
  36.4% (37/19, p 0.02). Below flexible 134 → 109 (wrong type 90 → 72, not a goal 43 → 33). Below normal: lost words
  174 → 174, wrong references 127 → 138. References right 54.1 → 53.6%. In all, 40% of the goals changed (412 out,
  408 in). [Results](../results/2026-12-09-paired-total/README.md).
- **Decision:** the day's changes raise the total at the flexible and perfect levels; keep them. Normal is flat within
  noise. The next gains are at the normal level: lost words and references.
- **Defect found:** 4 goals in 2 rows have a cycle in their links (`@w1 theme=$g1` with `@g1 given=$w1`). `goalCore`
  overflows the stack on them, so they count as invalid circuits. To fix in the rules reader, and `goalCore` should
  reject cycles cleanly.
- **Weak points:** a changed goal is judged again, so judge variance applies to the 404 judged goals only. The baseline
  was judged through the `judge` pool (Devin SWE-2), today through `judge-devin`. This is one draw of 300 rows. Judge
  rules v2 were not measured: it would mean judging both readings in full, about 450 Devin requests.

### 2026-12-09 — Same new draw re-judged by Devin only (seed 470183925)

- **Question:** the three levels of the new draw with the same judge engine as the 2026-12-08 baseline.
- **How:** the reading of the entry below (read about 12:00, before the afternoon goal-type fixes), judged again by the
  Devin-only pool `judge-devin` (1,167 requests, 136 min, Devin SWE-2 1,140, Flash 27), own empty store; scored with
  judge rules `ce7ef15a1c83` (the version it was judged under).
- **Result:** flexible 81.4%, normal 51.0%, perfect 32.8% (short 81.8 / 50.9 / 33.1, long 78.9 / 49.7 / 31.5, context
  90.1 / 55.9 / 36.8). References right 58.8% (baseline 54.1%), pronouns 45.2% (41.4%). Below flexible: wrong type 112,
  not a goal 68.
- **Decision:** no conclusion about the total yet: a different draw moves the total by a few points, and the reading
  predates the type fixes. A paired measurement (yesterday's draw, today's rules, same judge and judge rules, only
  changed goals judged) is the right test and was started.
- **Method errors found:** (1) the judge rules were bumped to v2 during the run; the first score read the store under
  v2, matched no verdict and printed 0%. Scores must use the judge rules version the verdicts were made under. (2) The
  agy-judged run above is not comparable (judge engine).

### 2026-12-09 — Three-level official run, new draw (seed 470183925)

- **Question:** how far did the day's fixes move flexible / normal / perfect?
- **How:** `run-official.mjs` prepare/read/judge/score with today's defaults, own empty store, `--no-labels yes`,
  `--max-usd 0`. The `judge` pool answered almost all goals with agy because Devin was rate limited.
- **Result:** 69.1 / 33.5 / 20.3% — far below the 2026-12-08 baseline (86.9 / 53.1 / 33.6%, judged by Devin).
- **Decision:** not comparable; the same draw is re-judged with `judge-devin` (Devin only).
- **Method error found:** the headline run must pin the judge engine. Rule since: benchmark numbers use `judge-devin`.

### 2026-12-09 — Goal types and non-goals (switch group `types`)

- **Question:** can rules cut the goals below the flexible level (wrong type, no goal)?
- **How:** classes counted on the 2026-12-08 store (counting only); fixes built on dev-a, checked on dev-b; gold
  aggregate; 3 fresh draws (seeds 203798537, 519462477, 261236384) judged on differing goals at flexible and perfect.
- **Result:** below-flexible 81 → 25 among changed goals, rows 30/13 (p 0.014); gold goal type any family 75.5 → 79.0%.
- **Decision:** on: typeasks, typething, typewish, typeabsolute, typemarker; off: typebe, typerole, typefiller,
  typewishrule, typerulemain.
- **Review points:** typeabsolute is on although the gold did not move (only dev-b and 4/0 rows). typemarker looks
  worse when counted by accepted goals because that run's judge accepted marker lines as goals.

### 2026-12-09 — Learned goal segmentation and type (switches `goalsplit`, `goaltype`)

- **How:** logistic models at the rules' cut/join points and type choices; decision-flip labels from 8,366 judged
  train rows; dev-b, gold aggregate, 3 fresh draws (seeds 327186784, 773342610, 203906494) judged by `judge-devin`.
- **Result:** program measures up (gold seg F1 49.2 → 50.0), judged flexible 310 → 99 accepted, rows 8/93.
- **Decision:** both off. [Results](../results/2026-12-09-learned-goal-split-type/README.md)
- **Review points:** flip labels against label goal counts reward dropping reactions the labels lack.

### 2026-12-09 — Bug: cycles in goal circuits made goalCore loop

- **Found by:** the paired test of the 2026-12-08 draw (seed 126595970): 2 rows ("You are an international trade
  expert …", "I own a shop called sakiwistore …") gave 4 circuits on which `goalCore` threw "Maximum call stack size
  exceeded".
- **Cause 1 (rules, `references.mjs`):** a pronoun could be bound to a thing that holds the pronoun itself. "their" in
  "the trade laws … to sell their products" was bound to the laws, so `@q1 law … topic=$q2`, …, `@q4 product
  possessor=$q1` formed a loop.
- **Cause 2 (`lib/semantic-goal.mjs` goalCore):** a link back to a wire above is part of the form. The desire wire of a
  request said as a wish has `theme=$g1`, and the request has `given=$w1` (form.md). goalCore's cycle check lost the
  path when it sorted several values of one key (`given=$w1 given=$g2 …`), and then it looped.
- **Fix:** a reference or definite candidate that reaches the pronoun through its roles or earlier bindings is excluded,
  with the reason logged (`reaches()`, count `cycleCandidatesExcluded`). goalCore now keeps the path while it sorts, so
  any link back ends in `^`. The desire's back link stays, as form.md asks.
- **Test:** `tests/goal-cycles.test.mjs`. The 2 rows now give 27 circuits, all valid for goalCore; the second cycle (the
  wish) was always written, only goalCore failed on it. Gold seg F1 49.2 → 49.3 after the fix.

### 2026-12-09 — Head words (switch group `heads`)

- **How:** dev-a classes, gold aggregate, 3 fresh draws (seeds 618204733, 904417251, 337560918).
- **Result:** headphrasal: gold seg 47.6 → 47.8, draws 2/0 rows (not significant). headthanks neutral; headwrap 0/1.
- **Decision:** headphrasal on; headthanks on after the checker accepted derived forms ("thanks" for "thank you");
  headwrap off.
- **Review points:** headphrasal's default rests on the gold only. The two largest classes (no concept on the goal wire,
  copula) are label errors against form.md, not rule errors.

### 2026-12-09 — Goal segmentation, steps 1 and 2 (groups `goalseg`, `goalseg2`)

- **How:** dev-a/dev-b, gold aggregate, 3 + 3 fresh draws (seeds 418203957, 862019374, 150938276; 503118274,
  771920463, 290447615).
- **Result:** gold seg F1 47.4 → 47.6; draws 16 → 29 accepted, rows 8/2 (p 0.11). Step 2: only segfacts helped (4/0).
- **Decision:** on: segmaterial, segcrash, segreaction, segoptions, segfacts. Off: segfragment, segcoord, segif.
- **Review points:** the "merged" class was mostly labelling conventions, not "and"-joined requests (3 rows of 49).
  Fresh text has few such cases, so judged evidence is thin.

### 2026-12-09 — Missing linking roles added to `linking.sop` (switch `linkroles`)

- **How:** a role is added to a `may=` row when the links answers give it in ≥ 5% of that row's decisions and ≥ 25
  times; scorer retrained (`m2`); 3 new fresh draws (seeds 612094837, 185730264, 947215308), old table+scorer vs new.
- **Result:** held-out choice accuracy 56.7 → 71.8% (by text), 52.3 → 64.6% (real-text-qa); draws 60 → 79 accepted,
  rows 27/12 (p 0.024). Gold linking roles 49.7 → 51.5% (with the scorer).
- **Decision:** on.
- **Review points:** gold moved much less than the judge; the gold wants exact roles.

### 2026-12-09 — Linking-role scorer (switch `linkscore`)

- **How:** logistic regression over features of each open `linking.sop` decision; trained on 32,760 usable decisions
  from links-column answers (eval folders and near-duplicates excluded); 3 fresh draws (seeds 384920175, 731056482,
  259184637).
- **Result:** held-out accuracy 66.5 → 87.1% (by text), 65.3 → 80.9% (real-text-qa); draws 101 → 121 accepted, rows
  32/13 (p 0.007).
- **Decision:** on. Model in `local-data/soplang-nlu/goal-rules/linkscore/model.json`.
- **Finding:** in 32% of decisions the right role was not in the table (fixed by the entry above).

### 2026-12-09 — agy bug batch B2-B16 (switch `SOP_GOAL_BUGS`)

- **How:** 3 fresh draws (seeds 917263405, 528174936, 643019287) plus 150 shown-reply rows from
  `train/synthetic-qwen` (the fresh pool has no `response:` texts).
- **Result:** draws 49 → 61, rows 17/12 (p 0.46); shown-reply rows 52 → 66, rows 18/6 (p 0.02).
- **Decision:** all on except B8 (short last line: its 5 new goals were all rejected).
- **Review points:** B2 was measured against the old judge convention (judge rules lack case 30). One draw lost
  (22 → 18) with no single fix to blame: fixes interact.

### 2026-12-08 — Gold set and program metrics

- **How:** 300 fresh-pool turns never drawn before; two writers plus the rules as candidates; `judge-strong` and
  Claude by hand decided 1,040 goals; moved to `eval/gold/`.
- **Result:** baseline at 1e4cb7f: segmentation F1 47.4, act type 83.6%, frame roles 57.8, references 51.5%, exact 7.0%.
- **Review points:** 683 goals decided by Claude by hand (52 unsure), 69 by Devin Flash which was also a writer
  (weakest part); DeepSeek answers discarded. Owner review list: 57 turns.

### 2026-12-11 — Reference scorer as a tie-breaker (`refscoretie`)

| Item | Result |
| --- | --- |
| Idea | the learned scorer decides only among options the rules rate equal; rules win otherwise |
| Controls of the external suite | 14 / 14 (the full scorer: 10 / 14) |
| Gold references, ref-cases | unchanged (53.3%, 4 of 10) |
| Paired 2026-12-08 draw | 10 goals changed; judged normal 3 -> 2 of 14, rows 1 better / 2 worse |
| Decision | off: nearly no effect, no gain. Details: [reference scorer](../results/2026-12-09-reference-scorer/README.md) |

### 2026-12-08 — Earlier experiments (one line each; see their pages)

| Experiment | Result | Decision |
| --- | --- | --- |
| Segmenter hint heads h4/h5 in the rules | no gain on fresh rows (73.3% rules alone vs 72.9 / 72.1%) | off |
| Hint heads trained with human corpus labels | no variant beats h4 | nothing saved |
| Role head from corpus labels (`SOP_GOAL_ROLEHINT`) | 12 → 20 accepted, rows 11/3 (p 0.057), +0.3 points, doubles time | off |
| Implicit-parts head | fewer "missing" complaints but wrong values | off |
| Rules stack (linking-word roles, "and", grammar words) | 35 → 41, rows 17/8 (p 0.11) | on |
| Judged baseline with the cloud judge | 33.6% goals accepted (Qwen judge had said 45%) | new baseline |

Older experiments are in [improvements-ideas.md](../history/improvements-ideas.md) and the
[results index](../results/README.md).

## 2026-12-11 Role errors: hearer, timespan, fillerwords

- **Why:** the judge's most common cause of rejection on the paired 2026-12-08 draw is a wrong role (304 of 1,428 goals).
  Three general classes, each behind its own switch (group `roles`, `SOP_GOAL_ROLES`).
- **What:** `hearer`: the one person after a verb of telling, giving or showing (`verbs.sop hearer=yes`) is the
  recipient, not the theme ("tell me about X", "I can tell you that ..."). `timespan`: "over" + a time is a duration;
  "in terms of X" is a topic (read whole from `linking.sop`, also when the syntax splits it into "in", "terms", "of").
  `fillerwords`: "etc", "and so on" dropped; "truly", "indeed", "genuinely" become `emphasis=strong`.
  Dropped on purpose: nothing else. "especially" was left out (it is focus, not emphasis; the schema has no key for it).
- **How:** the external-fails suite, gold, dev-a/dev-b (changed goals read), the paired draw read only and the
  differing goals judged (pworker job `roles-errors-paired-judge`, judge-devin, rules ce7ef15a1c83). 15 authored
  contrasts added.
- **Result:** gold identical for each. Judged accepted among differing goals, flexible / normal, off to on: hearer
  28 to 29 / 12 to 13 of 31; timespan 26 to 28 / 12 to 14 of 29-30; fillerwords 46 to 43 / 22 to 21 of 51 (rows 1/2).
  dev: hearer 9 rows, all right; timespan 4 rows (3 right); fillerwords 7 rows, "etc" right, one list case still
  keeps "etc" as a property. Suite 67 of 99, controls 14 of 14.
- **Decision:** hearer and timespan on; fillerwords off. Open: "within an hour" still reads as a place in one case
  (the time class is below its threshold).

## 2026-12-11 Missing words: classes, indefhead, particular

- **Why:** "missing" is the judge's second most common cause (561 wires in 286 of 1,428 goals, paired 2026-12-08 draw).
  Each wire was put in a class from the judge's words (a small script kept outside the repo), then the draw was read
  again with the current defaults to see which goals are still the same.
- **Classes (all 561 / goal unchanged by the current defaults):** wire holds no content or head word 152 / 76; doer
  or agent left out 149 / 78; lost negation, modality, degree, quantity or focus 95 / 67; other lost phrase or clause
  79 / 40; required role (theme, object) left out 73 / 45; number or unit 10 / 5; known name kept as a plain value 3 / 3.
  The other 247 wires sit in goals the defaults changed; that does not mean they are fixed.
  About 51 of the 561 wires are only a quantity ("everything", "all", "something else"). Many "doer left out"
  wires are the gap of a relative clause ("a consultancy that has supported"): the form leaves that role out by design
  (settled case 2), so that part is a disagreement with the judge, not a bug.
- **What:** `indefhead`: "everything", "someone" give the wire the head the word says (lexicon `head=thing|person`,
  `concept="thing"`). `particular`: "especially", "particularly" are `focus=particular` (the particularizing focus
  particle, Quirk et al.; schema, form.md key table and case 21).
- **Result (judged accepted among the differing goals, flexible / normal, off to on):** indefhead 47 to 42 of 59 and
  17 to 18 (rows 1 better, 4 worse flexible); particular 11 to 17 of 18 and 2 to 6 (rows 1 / 0). Gold: particular
  identical, indefhead frame F1 short 55.3 to 55.6. Controls 14 of 14 both. dev-a/dev-b: indefhead 24 and 22 rows
  changed (readings look right), particular 1 and 4 rows (all read "especially" right).
- **Decision:** particular on; indefhead off (flexible drops). "within an hour" is not changed: a rule with no noun
  list cannot tell "an hour" from "a mile"; the time class threshold decides.

## 2026-12-11 Relative-clause gap role (switch relgap)

- **Coordinator decision (2026-12-11, later):** relgap is ON by default. The judged gain is large: normal 74 → 101 of 220
  differing goals accepted, rows 26 better / 7 worse, p 0.001. The 1-point drop in gold frame-role F1 comes from the gold
  labels, which still use the old form of case 2 (gap role left out); converting the gold labels to case 2 is a next
  step. The repair-fork test failure ("copilot" vs "devin-flash") also fails at earlier commits, so relgap did not cause it.

- **Why:** the judge rejects "doer left out" for the clause of "a consultancy that has supported X" (149 missing wires
  in the paired 2026-12-08 draw, 78 in goals the defaults left unchanged). Settled case 2 left the gap role out, which
  conflicts with the owner rule of 2026-12-07 (every wire has its verb, doer and required roles).
- **What:** the gap role points back to the thing that holds the clause: subject gap `agent` (`theme` in a passive),
  object gap `theme`, "Which books did Tolkien write?" gives `theme=$g1` in the clause. Not marked `inferred`: the
  relative word is said and stands for the thing, so the pointer is read from the text. "whose" is unchanged.
  Form.md case 2 updated. **Schema change consumers must know:** with `relgap` a wire under `property` can point back
  to the wire that holds it, so the circuit has a cycle (thing, clause, thing); the checker accepts a link back to the
  goal only from the clause under its `property`. Code that walks wires must keep a visited set.
- **Cycle safety:** goalCore, ownCore, checkForm, checkComplete, linkedGoals, reachable, the writer, the judge request
  builder and gold-metrics ran on cyclic circuits without looping; test added (tests/goal-cycles.test.mjs).
- **Result:** suite 67 of 99, controls 14 of 14, same as off. Gold (off to on): frame roles F1 59 to 58 (P 57.7 to
  55.7: the gold labels still use the old form with no gap role), references 53.7 to 54.2, inferred precision 48.7 to
  55.9; segmentation identical. Dev: 59 of 810 (dev-a) and 54 of 818 (dev-b) rows change; of 10 read, most are right
  (agent of "that wrote"), a few give the gap to a wrong wire when the syntax reads a clause wrongly. Paired draw, 91
  rows, 434 differing goals judged (job relgap-paired-judge, judge-devin, rules ce7ef15a1c83): accepted among the
  differing goals, flexible 180 to 187 of 220 (rows 14 better / 6 worse, p 0.12), normal 74 to 101 (rows 26 / 7,
  p 0.001).
- **Decision:** default stays OFF for now, because the gold frame-roles F1 drops by 1 point (an old-label effect). The
  judged levels and the controls would allow it: turn on with `STACK_DEFAULTS.relgap = true` once the gold labels
  follow case 2. Suite note: the nlu-demo proposal semantic-goal-contract-version.md (toolkit pinned to a schema
  without `identity`) is recorded as not ours (consumer adaptation).

## 2026-12-11 Why wrong references rose in the paired total (switches namevalues, pairdoers)

- **Question:** in the paired total of 2026-12-11 (docs/results/2026-12-11-paired-total) the goals rejected for a wrong
  reference rose from 127 to 149. Which switches caused it?
- **How:** the 2026-12-08 draw was read again with each switch of 2026-12-09 to 2026-12-11 turned off (26 readings). For
  each goal judged "wrong reference" on one day only (92 now, 70 before), we noted which readings drop it and compared
  the wire the judge named with the same goal read with that switch off. Data:
  `local-data/soplang-nlu-refdiff-2026-12-11` (attrib.json, relgap-diff.txt).
- **What we found:**
  - About 76 of the 92 goals keep a binding that was already there on 2026-12-08. A switch changed another wire of the
    goal, so the judge saw a new circuit and judged the same binding again. On the 2026-12-08 side, 70 goals look the
    same. Some of these bindings were accepted before and rejected now, for example "smartphone is a must when running"
    (runner = smartphone) and "Windows 98 … than Windows 95". This is judge variance, not a new error.
  - 12 goals are rejected because of the relgap back-pointer itself. In 5, the syntax hung the clause on the wrong noun
    ("an American … who has had a career": the clause hangs on "background"). 5 show defects of relgap in clauses.mjs and
    write.mjs:
    - a past participle ("a witch named Steven", "based on") gets `agent` where it should get `theme`;
    - a gerund after "of" ("the costs of bringing the action") is treated as a relative clause;
    - a clause inside a quoted relative clause gets the gap;
    - a copula noun ("is a skeleton wearing …") gets a second, duplicate wire.
    In 2, the pointer follows form.md case 2 and the judge still rejects it ("What kind of plans do young people
    make?": theme=$g1, and $g1 is "kind").
  - 1 goal comes from a rule fix that binds wrongly. With namesubset, "Windows 3.1" was bound to "Windows 95".
  - 3 goals come from pronounword exposing an old rule. "US" became a name, and "they" took the pair "US + Tesla". The
    2026-12-08 reading was also wrong there (they = features).
  - coordrel, hearer, timespan, particular, askedwire and the other switches of 2026-12-11 only changed other wires of
    goals whose binding was already wrong.
- **Fixes (references.mjs, on by default):**
  - `namevalues`: a name said with a number binds an earlier same name only when its numbers match, so "Windows 3.1" is
    not "Windows 95". Describing words do not count, so "the new Smeshariki" is still the earlier Smeshariki.
  - `pairdoers`: the "they = the two persons said last" rule takes only doers, so names said as a place, a companion or
    a marker are left out.
- **Result:** the paired draw changes in 3 rows. Judged with judge-devin, rules ce7ef15a1c83 (job
  refdiff-namevalues-pairdoers-judge): flexible stays at 12 of 12, normal goes from 4 to 7 of 12, rows 2 better and
  0 worse. The suite is unchanged (53/85 reported, 14/14 controls), and the gold metrics are identical. The goal tests
  show no new failure. "fill 1" also fails with the switches off.
- **For others:** the relgap defects listed above belong to clauses.mjs and write.mjs. The judge-rules work should
  state that a relative-clause back-pointer (case 2) is not a wrong reference.

## 2026-12-11 Own lists and rules: the cutter reads the user's own content (switch ownlists)

- **Why:** the cutter lost 218 of the 514 lost gold goals (docs/results/2026-12-11-where-goals-are-lost): instruction
  lists and system-prompt rules after a colon were cut out as attachments and never read.
- **Decision applied:** form.md settled case 39 (coordinator, from judge rules v3 owner question 3). The user's own
  content (lists, rules, a specification, a plot) gives goals, one per item. Material to be processed (improve,
  translate, summarize, answer about, choose from, quoted or pasted) stays one attachment.
- **What:** `pieces.mjs` ownContent / ownPieces.
  - Material: a verb of processing in the lead, "here is", "I got this …", "of the following" after a noun, "make
    this concise", a lead in another language, quotes, code, a script, a story in the past.
  - Own content: half the items or more are imperatives, rules to the hearer, questions or the speaker's own situation;
    statements count too after a role given to the assistant or a lead that makes something new.
  - List markers are dropped. A run of noun-phrase items stays one attachment, a theme of the request. A colon inside a
    quotation no longer cuts the sentence.
- **Result:**
  - Gold segmentation P / R / F1: 47.2 / 50.6 / 48.8 → 45.2 / 53.9 / 49.2; 35 more goals matched for 127 more predicted.
    Most of the precision fall comes from near-copies of one system prompt that the gold labels unevenly (4 vs 16 goals).
  - Suite identical: 68 of 99, controls 14 of 14. Goal tests pass.
  - dev-a / dev-b: 3 / 14 rows change; the 10 goals read are mostly right.
  - Paired 2026-12-08 draw (one job, judge-devin, rules ce7ef15a1c83), 13 rows change. Accepted among the differing
    goals: flexible 41 → 143, normal 29 → 91, perfect 18 → 62. Rows better / worse: 12 / 1, 8 / 1 and 4 / 8.
  - Content words held 92.8 → 93.3%. Complete turns at normal 33.7 → 32.7%: in long rows the newly read rules show the
    rules' wire errors; no new goal was judged "not a goal".
- **Decision:** on by default.
- **Open:** wire errors on the newly read rules (negation, "only", `constraint` typed `info`); wrapper leads ("Do the
  following") that are not headings; the gold's uneven copies.

## 2026-12-11 Gold converted to the form of 2026-12-11 (gold-convert.mjs)

- **Why:** the gold labels kept older forms of the settled cases changed on 2026-12-11 (`either`, decimals, dates,
  relative-clause gaps, one referent one wire), so the gold counted correct new output as wrong. The owner wants
  development measured on the gold and LLM judging once per release.
- **What:** `tests/benchmark/semantic-goal/gold-convert.mjs` rewrites the gold by program into
  `webmeet-dataset/semantic-goal/eval/gold/rows.form-2026-12-11.csv`, beside the old `rows.csv`, which stays. Columns
  `form_version` and `conversion` record the form and the changes. It reads only the gold circuit and the turn's text.
  - Goals changed per case: case 2: 45; case 32: 43; case 33: 5 merges; case 36: 10; case 37: 1; case 38: 2; an
    attachment noun not said: 32; cases 6 and 35: none.
  - Hand fixes: 17 goals and 1 drop, each with a one-line reason (`hand-fixes.form-2026-12-11.jsonl`). They are the
    artifacts of the where-goals-are-lost and heads-and-pass1 pages.
  - `gold-metrics.mjs` and `goal-loss.mjs` read the new gold by default; `--gold` reads another.
  - Scorer: the exact match treats query/task alike on every wire (case 18), not only on the goal wire. No effect on
    HEAD today.
- **Result:** HEAD 2028620, old → new gold.
  - Segmentation P / R / F1: 46.9 / 56.1 / 51.1 → 48.2 / 57.9 / 52.6.
  - Frame F1: 58.4 → 58.8.
  - Complete turns: 38.0 → 40.3%.
  - Lost gold goals: 457 → 436 ("or" 9 → 3, attachment noun 32 → 26, wrapper 56 → 50).
  - References: 56.8 → 54.5%, over 101 more references, mostly from the shared name wires (case 32).
- **Open:**
  - Case 12 vs case 27 on "are there";
  - an `either` alternative made of two clauses joined by "and" (gold-200, held);
  - possessive "have" in requests;
  - heads that no word of the text says;
  - about 70 relative clauses whose gap the word test cannot place.
  - [Results page](../results/2026-12-11-gold-conversion/README.md).
