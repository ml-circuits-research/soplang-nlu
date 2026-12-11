[Home](../../README.md) › [Semantic-goal layer](../../semantic-goal/README.md) › External failure cases (2026-12-10)

# External failure cases: a regression suite and eight rule fixes (2026-12-10)

This page: the failures that the nlu-demo session reported about semantic goals and syntax, turned into a regression
suite checked by program; the general rule fixes made for them, each behind its own switch; and how the fixes were
measured. Kind: Reference (measurement record).

**Short answer.** The suite holds 96 cases. 55 of them come from nlu-demo reports; 14 of those are open (a stated
limit with no proposed goal). The other 41 are authored contrast cases. With the new switch group `extfail` on,
reported cases that pass go from 0 to 34 of 55 (36 with the other session's `strandedask` and `pronounword`).
Contrast cases go from 22 to 37 of 41. Malformed circuits fall from 13 to 1. On the normal text of the paired
2026-12-08 draw, the group changes 17 goals in 10 of 300 rows; I read every change (listed below).
The gold set is almost flat: one switch (`validwires`) moves it, with exact goals 6.7 → 6.8% and inferred precision
47.5 → 50%, but linking-word roles 52.0 → 51.9%. on dev-b, segmentation F1 (64.0), act type (99%) and frame F1 (58) do not move, and exact goals go 7.1 → 7.2%. The switches stay **off** until the owner decides
(see "Decision").

**2026-12-11.** Six new nlu-demo files added 44 reported cases (14 controls) and 17 contrasts (157 cases in all). Two
new switches, `askedtime` and `ordergiven`, fix the order questions after a before/after statement and the time
question words without a linking word; they are on by default. The reported literal values ("Published in what
year?") were already fixed by `insitu`. 16 reported cases are reference decisions, left for the reference-scorer work.
See [the 2026-12-11 section](#2026-12-11-new-nlu-demo-reports-and-two-more-switches-group-extfail2).

**2026-12-11, third batch.** Four more switches (group `extfail3`, on by default) fix open failure classes that are not
reference decisions: a phrasal verb no longer swallows a linking word of time ("went out after the music stopped"),
"so far" is the time up to now (a new lexicon row), search-style fragments with no goal get one, and a title owned by a
capitalised common word stays one name ("People's Choice Awards"). Reported cases that pass: 56 → 63 of 99 (no goal
7 → 3); contrasts 58 → 66 of 71 (13 new). Gold identical; dev-a/dev-b 5 rows change, all read as better. See
[the third batch](#2026-12-11-third-batch-four-switches-group-extfail3).

## The suite

`tests/benchmark/semantic-goal/external-fails/` holds the suite. All of it is evaluation data: never train on it.

| File | What it is |
| --- | --- |
| `build-cases.mjs` | Reads the nlu-demo reports (read only) and writes `cases.jsonl` and `sources.json`. Takes `--demo <dir>` or `SOP_NLU_DEMO`. |
| `cases.jsonl` | One case per observation. Each case keeps the input, the context, the syntax, the observed goal, the proposed goals, the finding or limit, the source file, the row or index, and the nlu-demo revision. Text with no stored syntax (context turns, contrast inputs) was read once with brainVSS and stored with `syntaxSource`. |
| `checks.mjs` | The program checks for each case. Kinds: valid (the circuit checker), goal count, type, word present or absent, operation, link present or absent, key present, asked, root. A proposed goal counts as a reviewed meaning, so another encoding that holds the same links also passes. |
| `syntax-checks.mjs` | Syntax checks: an operator word as a relation or as a nominal head, name spans, coordination, WH scope, attachment, quantification. |
| `contrasts.mjs` | 41 authored cases. They cover operator words, including literal uses ("three times a week", "a plus side"); title boundaries; relative-clause bindings; scope corrections; questions with and without a question mark; singular nouns; aggregates; and syntax. |
| `run.mjs` | `[--live] [--verbose] [--json out] [--only id]`. Gives each case one status: no-goal, malformed, wrong or pass. Prints counts per group and per class, plus the syntax checks. `--live` reads the text with brainVSS on CPU instead of the stored syntax. |
| `sources.json`, `check-sources.mjs` | The manifest: each source file with its sha256, the nlu-demo commit (96c0123), and the case ids it gave, or "not ours". `check-sources.mjs` prints files that are new, changed or not processed (exit 1 if any). |

| Source (nlu-demo, read only) | Cases |
| --- | --- |
| `fails/` fixtures (operator words, arithmetic in a conversation, atlas, Zen school) | 15 (brainVSS and rVSS readings) |
| `benchmarks/diagnostics` captures (dialogue, acceptance, confirmed source, encyclopedia, passage) | 17 |
| `fail-proposal/semantic-goal.md` (NQ: 13 malformed, 7 with no goal, 3 routing contrasts) | 23 |
| `fail-proposal/syntax.md` | syntax checks on these cases and on contrast cases (27 checks) |
| `fail-proposal/downstream.md`, `missing-data.md` | not ours; see "Goals cited by downstream.md" below |

## How the reported cases failed before (all switches off)

| Status | Cases | What it means |
| --- | ---: | --- |
| no goal | 7 | NQ fragments with no goal at all ("how much for a passport in the philippines", "christmas though a christian holiday began as a celebration of") |
| malformed | 13 | The circuit checker rejects the circuit: goal-referred 4, wrong-value-kind 7 (property=user, property=asked, minimum=0.5), empty-wire 2 |
| wrong | 35 | A well-formed circuit with the wrong meaning: an arithmetic operation read as a list or a possessor, "atla" for atlas, a question read as a statement, scope and context errors |
| pass | 0 | |

## The fixes (switch group `extfail`, all off by default)

Every rule names function words or operator words only. Each switch has a unit test: the case fails with the switch
off and passes with it on (`tests/goal-external-fails.test.mjs`, 23 tests).

| Switch | Rule | Example (before → after) |
| --- | --- | --- |
| `arithop` | An arithmetic operation ("12 plus 37", "92 minus 13", "22 times 7", "8 divided by 2", "1 + 1") becomes one thing: concept add, subtract, multiply or divide, with the operands as ordered themes. It applies only between numbers or operations, so "three times a week" stays as it is. A fragment that is only an operation does not take anything from the clause before. Code: `strategies/goal-rules/arith.mjs`. | "One plus one is": `info quantity=1 topic=1` → `info concept="add" theme=1 theme=1` |
| `numargs` | Two or more numbers (or an operation) after "of" are the arguments of the thing. | "the average of 6, 17 and 28": possessors → ordered themes |
| `singular` | A noun whose only dependent is "a"/"an", and whose shortened form is not a known word, keeps its written form and counts as one. | "an atlas": `concept="atla" quantity=several` → `concept="atlas"` |
| `whosubject` | A clause that opens the piece with a question word as its subject is a question, with or without "?". | "who wrote the national anthem": info → query, agent=asked |
| `validwires` | No atom as a describing word (property=user becomes possessor; property=asked is left out). A thing that points back at its own goal loses that slot (settled case 2). An empty wire is left out, along with the slots that point at it. | nq-364 "the first woman to be canonized": goal-referred → valid |
| `insitu` | A thing asked by "which"/"what" and tied by a linking word is `asked` in that role, and the sentence around it becomes a question. This does not apply in a piece with "what if". | "fixed to what molecule": `destination="molecule"` statement → `destination=asked` query |
| `strandedend` | A linking word at the very end of a wh-question holds `asked` in its role. | "What universe is it set in": `location="universe"` → `location=asked` |
| `blank` | A gap to fill ("____") is `asked`. "the capital of france is ____" asks for the thing itself. A blank is not a code mark (`pieces.mjs`). | before: read as a code attachment |

### Suite counts per class (captured syntax)

| Class | Reported, off | Reported, extfail on | Contrast, off | Contrast, on |
| --- | ---: | ---: | ---: | ---: |
| operator | 0 / 12 | 12 / 12 | 4 / 13 | 13 / 13 |
| singular | 0 / 2 | 2 / 2 | 4 / 5 | 5 / 5 |
| operands | 0 / 6 | 4 / 6 | 1 / 3 | 3 / 3 |
| question | 0 / 9 | 6 / 9 (7 with strandedask) | 3 / 7 | 7 / 7 |
| invalid (malformed NQ) | 0 / 13 | 11 / 13 | 2 / 2 | 2 / 2 |
| context | 0 / 7 | 2 / 7 (4 with strandedask, pronounword) | 1 / 3 | 2 / 3 |
| scope | 0 / 4 | 0 / 4 | 1 / 3 | 1 / 3 |
| split | 0 / 3 | 0 / 3 | 1 / 3 | 1 / 3 |
| no goal | 0 / 7 | 0 / 7 | — | — |
| literal operator uses | — | — | 4 / 5 | 5 / 5 |
| title boundaries | — | — | 2 / 4 | 2 / 4 |
| controls (must not change) | — | — | 6 / 6 | 6 / 6 |
| relative-clause bindings | — | — | 4 / 4 | 4 / 4 |
| syntax | — | — | 3 / 3 | 3 / 3 |
| **All** | **0 / 55** | **34 / 55** (36 with the other two) | **22 / 41** | **37 / 41** |

A case can be in more than one class.

The live brainVSS reading gives the same picture (`run.mjs --live`): 2 → 34 of 55 reported; contrasts 20 → 36 of 40
(measured before the "what if" contrast was added).

### Measures

| Measure | Off | extfail on | Note |
| --- | --- | --- | --- |
| Gold set (`gold-metrics.mjs`, 300 turns): segmentation F1, act type, frame roles F1, references | 49.3, 96.8%, 58.9, 53.3% | unchanged | |
| Gold: linking-word roles | 52.0% of 636 | 51.9% | `validwires`: a slot that pointed at an empty wire is gone; it scored by its key alone |
| Gold: inferred precision | 47.5% of 40 | 50.0% of 38 | `validwires` |
| Gold: exact goals (long turns) | 6.7% (5.2%) | 6.8% (5.4%) | `validwires` |
| Gold, per switch | | | only `validwires` moves gold; the other seven leave it unchanged |
| dev-b (`goal-seg-dev.mjs score`, 818 training rows) | seg F1 64.0, act type 99%, frame F1 58, exact 7.1%, merged 235 | seg F1 64.0, act type 99%, frame F1 58, exact 7.2%, merged 234 | |
| Paired 2026-12-08 draw (seed 126595970), normal text | — | 17 goals in 10 of 300 rows change | every change read; below |

Changes on the paired draw, read one by one:

| Rows | Change | Reading |
| ---: | --- | --- |
| 7 | `validwires`: an empty wire, and the slots pointing at it, are left out; a back-reference to the goal is dropped | Now valid. Only empty wires, which carried nothing, are lost (for example, "tone … property=$" pointing at an empty wire). |
| 1 | "What universe is it set in": `location="universe"` → `location=asked` | better |
| 1 | "In what way was Windows 98 more advanced": `time="way"` → `time=asked` | better (the right role would be manner) |
| 1 | "One plus one is": the operation `add 1 1` | better |

An earlier version also changed six other things, all wrong:

- "activities" and "gorillas" lost their plural.
- "mid of 2024" changed.
- a "what if" scenario became a question.
- "—BEGIN RESPONSE—" was counted twice, because the fragment check converted a wire twice and so registered its
  mentions twice.
- "if it is in .gitignore" got `location=asked`.

The rules were narrowed, and the draw was read again:

- `singular` keeps a noun as one only when "a"/"an" is its only dependent and its shortened form is not a known word.
  The rule "an unknown -as/-os word is not a plural" and the "-ases/-uses" plural rule were removed: they get
  "databases" and "promises" wrong.
- `numargs` leaves one number alone after "of" as it was.
- `insitu` does not apply in a piece with "what if".
- The operation tests are now pure checks on the syntax wires.
- A stranded linking word must end the text. So few goals change on normal text that no paired judge run was needed (no pworker
job, no quota spent).

## What stays open, and why

| Cases | Why not fixed here |
| --- | --- |
| 7 NQ fragments with no goal | Search-style fragments ("how many episodes in game if thrones season 7"). Since the third batch (`fragsearch`), 4 of 7 get a goal; nq-424, nq-936 and nq-2839 stay open (see the third batch). |
| nq-850 | "more than half": `minimum=0.5` is a number where the schema wants a word. This is the stated limit (no fraction value kind). |
| nq-2729 | "in us" is read as the user: a reference decision, left for the reference-scorer work (`references.mjs` is not mine to edit). |
| nq-2866, Zen school, chat scope, garden carry-over (context, scope) | Reference binding across turns: the reference-scorer work. The other session's `strandedask` and `pronounword` fix two of them. |
| passage-0, -1, -3, encyclopedia-1 (split) | Coordination splits and root choice; "Pride and Prejudice" is cut by the syntax. |
| acceptance stale antecedent (operands) | Which earlier number a correction replaces: a reference decision. |
| "so far" → `manner="far"` | Fixed in the third batch (`sofar`, a row in `sequences.sop`). |
| "Average 6, 17 and 28." | The syntax reads the capitalised verb as a name. |

## Syntax findings (program checks, 27)

24 pass with the live reader. 3 fail; all three are syntax-reader issues, recorded for the syntax work:

| Case | Finding |
| --- | --- |
| "Calculate 6 times 8" (brainVSS); "22 times 7" (rVSS) | "times" is read as a nominal head, not as a relation between the numbers. `arithop` handles this form ("22 times" … 7), so the goal is right anyway. |
| "Pride and Prejudice", "War and Peace" | The name span is cut at "and": a title boundary needs knowledge of names or a name-span fix in the syntax reader. |

## Goals cited by downstream.md (not ours)

`fail-proposal/downstream.md` is about goal-to-tool routing and client presentation, so it is not ours to fix. Its
cited semantic goals were checked against [form.md](../../semantic-goal/form.md):

- task count: `location relation=across possessor=user`
- recap: `beneficiary=user`
- facts: `property` with a location

All three are correct. `missing-data.md` is about knowledge ingestion and cites no goal we write.

## Overlap with the other session

The reference-scorer session added `strandedask` ("What is it a school of?") and `pronounword` ("what us state"), and
later `rootgap` (fill.mjs), from the same suite. I removed my duplicate rules for these. The numbers above with
"extfail on" do not include those three switches. The suite with all of them on: 36 of 55 reported.

## Decision

The switches stay off by default. The task's rule is that a switch goes on when the suite, gold and the judge agree.
The suite and the read paired changes agree. Gold is flat, except for `validwires`, which is mixed (exact goals and
inferred precision up, linking-word roles down by one item of 636). No judge run was made, because so few goals
change. My recommendation: turn on the seven switches that leave gold unchanged (`arithop`, `numargs`, `singular`,
`whosubject`, `insitu`, `strandedend`, `blank`). Also turn on `validwires`, because a circuit the checker rejects is
worse than a lost slot that pointed at nothing. The owner or coordinator decides.

## 2026-12-11: new nlu-demo reports and two more switches (group `extfail2`)

nlu-demo added six failure files after the suite was built (`fails/convquestions-role-loss.json`,
`fails/discourse-reference-and-scope.json`, `fails/inherited-scope-and-tentative-source.json`,
`fails/mintaka-role-and-title-loss.json`, `fails/mintaka-reference-exception.json`,
`fails/proper-name-numeral-loss.json`) and new paragraphs in
`fail-proposal/semantic-goal.md`, plus two proposals (`semantic-reference-guidance.md`, `planning-hypotheses.md`).
All of them are now in `sources.json` (nlu-demo fd8ec7c); `check-sources.mjs` reports nothing new.

### The new cases

| Source | Cases | What they test |
| --- | ---: | --- |
| ConvQuestions role loss | 3 | "Published in what year?", "It operates from what country?": the asked value of a role; "Where is he from?" after a reply naming a person |
| Dialogue references and connective scope | 14 + 14 controls | 7 dialogues read with the syntax of both readers (rVSS, brainVSS): "When did that happen?" after "The bridge collapsed.", the returner in a loan dialogue, "the latter"/"the former", "Where did she go next?" with two people, and "Which event happened first?" after a before/after statement. The 7 controls per reader (a group, a possessor, if, unless, because, although) were right in nlu-demo and must stay right. |
| Inherited scope and tentative source | 4 | "When were they born?" after a reply that names a possible source: the person keeps `location="school"` from the earlier question, or "they" binds to the source title |
| Mintaka role and title loss | 6 (2 open) | award and song titles cut, "when he was executed" bound to the country, a relative clause with "born" |
| Mintaka reference exception | 1 | "Who was the Vietnamese general that led North Vietnam in their attack of Saigon in 1975?": the pronoun binder throws (`bindPronoun`, a candidate with no `reasons` list); reproduced here, no goal |
| Proper-name numeral | 2 | "Amenhotep I": the numeral dropped or read as the user |
| Authored contrasts | 17 | 12 for the asked value of a role ("Released in what year?", "The Hobbit was published what year?", "What day does the shop open?"; controls "Which book did she read?", "What color is the car?", "How many hours does the drive to Boston take?", "It was published in that year.") and 5 for order questions after a before/after statement (2 controls) |

Each case keeps its source file, index, both syntax readings as captured in nlu-demo, and the reviewed proposal. The
context replies of the ConvQuestions cases and the authored contrasts were read once with brainVSS v24-ka-c24-slim.
`build-cases.mjs` now keeps the stored syntax of a text read before, so a rebuild does not read older cases again.

New case classes: `asked` (a "what"/"which" noun in a role), `temporal` (order questions after a before/after
statement), `reference` (which earlier thing a pronoun or "that" points to), `connective`, `title`, `relative`.

### Status of the new cases (captured syntax)

| Group | Cases | Pass before | Pass after (`extfail2` on) | Wrong before → after |
| --- | ---: | ---: | ---: | ---: |
| reported, new | 44 | 17 | 21 | 26 → 22 |
| of which controls | 14 | 14 | 14 | 0 → 0 |
| contrasts, new | 17 | 11 | 15 | 6 → 2 |
| all 96 older cases | 96 | 71 | 71 | unchanged |

No new case is malformed; one has no goal (the Mintaka exception, a crash in the reference code). Per class
(reported / contrasts, before → after): asked 1/3 → 1/3 and 9/12 → 11/12; temporal 0/4 → 4/4 and 2/5 → 4/5;
reference 8/23 (unchanged; not ours to fix here); connective 8/8. The whole suite (157 cases): reported 51 → 55 of
99, contrasts 48 → 52 of 58.

### What the asked-value cases show

Both reported literal values ("Published in what year?": `time="year"`; "operates from what country": `source="country"`)
are already read right by the `insitu` switch of 2026-12-10 (`time=asked`, `source=asked`). The ConvQuestions
captures were made with an older nlu-demo bundle. The one reported asked case that still fails (convq-7707) fails on
its doer: "It" binds to "question" in the system reply, a reference decision.

The contrasts found a related gap: a "what"/"which" time noun with no linking word ("What day does the shop open?",
"The Hobbit was published what year?") became the goal itself with the action as its property, or a statement.

**The type of the asked value is not kept.** The schema has no place for it: a role holds a word, a number, an atom
or a wire, and `asked` is an atom with nothing attached. Writing `time=$t1` with a wire `concept="year"` would say "in
the year (to be found)" and lose the answer slot. So "year" and "country" are dropped, as the `insitu` comment
already records. The type matters to the planner ("the answer should be expressed as a year"). This needs an owner
decision on the schema, for example a key on the goal wire that names the type of the asked value.

### The switches (group `extfail2`, `SOP_GOAL_EXTFAIL2=on/off`)

| Switch | Rule | Example (before → after) |
| --- | --- | --- |
| `askedtime` | A noun after "what"/"which" (not "how many") that is a complement of the clause and that the time class of the noun kind head reads as a time is `asked` in the time role, like "what time" (form.md). A statement around it asks. Not in a piece with "what if". Code: `clauses.mjs`. | "The Hobbit was published what year?": `info concept="year" property=$i1` → `query concept="publish" … time=asked` |
| `ordergiven` | A question whose action carries a word of order (first, last, earlier, later, earliest, latest, sooner, before, after) keeps, by `given`, the user's latest earlier statement that holds a before/after edge. Code: `links.mjs` (the `given` links, not the reference code). | "The bell rang before the gate opened." … "Which event happened first?": the question alone → `given=$g2` with `open relation=before` |

The rules name function words only: question words, words of order, before/after. The time class comes from the
learned noun kind head, not from a word list.

Limits found:

- "What year was The Hobbit published?" (fronted) is not changed: the time head reads "year" there with p = 0.28 (the
  same word after the verb: 0.96). It keeps the older reading, "year" as the goal with "publish" as its property,
  which at least keeps the noun.
- "Did the music stop last?" after "The lights went out after the music stopped." fails for another reason:
  `headphrasal` joins "after" to the phrasal verb ("go-out-after"), so the edge is lost in the first sentence.
- "Anna arrived after Ben left.": brainVSS ties "after" to "Ben" and reads "left" as a manner word; the edge reaches
  the question, but on the wrong wire.

### Measures

| Measure | Off | `extfail2` on |
| --- | --- | --- |
| Suite, reported (99) | 51 pass, 39 wrong, 1 malformed, 8 no goal | 55 pass, 35 wrong, 1 malformed, 8 no goal |
| Suite, contrasts (58) | 48 pass | 52 pass |
| Suite, live brainVSS (`--live`, before the last two cases were added) | reported 52 of 98, contrasts 47 of 57 | reported 56, contrasts 51 (the same 8 cases change) |
| Gold set (`gold-metrics.mjs`, 300 turns) | seg F1 49.3, act type 96.8%, frame F1 58.9, linking roles 51.9%, references 53.3%, exact goals 6.8% | identical in every number |
| Paired 2026-12-08 draw (seed 126595970, 300 rows, `run-official.mjs read` only) | — | 0 goals change |
| dev-a / dev-b (`run-baseline.mjs goals`, 810 / 818 rows) | — | first version: 8 goals change, all worse; final version: 0 change |
| Goal tests (`node --test tests/goal-*.test.mjs`) | 144 / 144 | 143 / 144 before the test update below, then 144 / 144 |

The first version of `askedtime` also took "how many hours", "how many days", "how many mg" as a time (the time head
reads those nouns as times): on dev-a/dev-b it changed 8 goals, every one for the worse (`concept="hour"
quantity=asked` lost, `time=asked` added). The rule now needs "what" or "which" and no "how"; the dev sets then do
not change, and a control was added ("How many hours does the drive to Boston take?").

No judged comparison was made: no goal of the paired draw changes, so there is nothing to judge (no pworker job).
Question words with a time noun and order questions are rare in the fresh pool (one "what age" question in 3,000
texts; no order follow-up).

The goal test that changed: `goal-session-rules.test.mjs`, the answer "Tuesday." after the reply "Which day do you
want to fly?". With `askedtime` the reply has `time=asked`, and "Tuesday." becomes `answer time="Tuesday"` instead of
`answer name="Tuesday"` pointing at a goal `concept="day"`. This is the form form.md gives for exactly this example
("Which day?" … "Tuesday": `time="Tuesday"` when the question has `time=asked`). The test now accepts that form.

### Decision (2026-12-11)

Both switches are **on** by default (`switches.mjs`, `EXTFAIL2`). The suite improves (reported 51 → 55, contrasts
48 → 52; the 96 older cases and the 14 controls unchanged), the gold set is identical, dev-a, dev-b and the paired draw
do not change, and the goal tests pass. The evidence on normal text is thin: these questions are rare there.

### Reference cases left for the reference-scorer work

These cases are about which antecedent a pronoun or "that" binds to. They are in the suite; their code
(`references.mjs`, `refscore.mjs`) is another session's, so nothing was changed for them here:

| Case | Failure now |
| --- | --- |
| discourse-event-rvss, -brainvss | "When did that happen?" after "The bridge collapsed." binds to `concept="reply" possessor=assistant` (there is no reply) |
| discourse-answer-ref-brainvss | "When did he return it?": the lender Nora, not the borrower Max (rVSS is right) |
| discourse-latter-item-*, discourse-former-item-* (4) | "the latter"/"the former" stay words; "he" is the lender Mira, not Theo |
| discourse-ambiguous-rvss, -brainvss | "Where did she go next?": Mira only; the proposal wants an open human doer (Mira or Lena) |
| tentative-164390-rvss | "they" keeps `location="school"` from the earlier question (rVSS ties "at school" to the name) |
| tentative-164390-brainvss, tentative-239672-rvss, -brainvss | "they" binds to the possible source title (`concept="source" property="possible"`) |
| convq-7707-t3 | "It operates from what country?": "It" binds to "question" in the system reply, not FIFA |
| popqa-name-numeral-brainvss | "Amenhotep I": "I" read as the user (also a name-span matter) |
| mintaka-7ffb3a16 | the session throws in `bindPronoun` (references.mjs): a candidate with no `reasons` list in the cycle-exclusion branch; no goal |

convq-7930-t3 ("Where is he from?" after the reply "Justin Timberlake") already passes with the current rules.

## 2026-12-11, third batch: four switches (group `extfail3`)

Open failure classes of the suite that are not reference decisions, each fixed by a general rule behind its own switch
(`SOP_GOAL_EXTFAIL3=on/off` for the group, `SOP_GOAL_<NAME>` for one). The rules name function words only.

| Switch | Rule | Example (before → after) |
| --- | --- | --- |
| `phrasaltime` | `headphrasal` joins a linking word right after a phrasal verb's particle to the verb ("come up with"). It no longer does so when the linking word can have the time role (linking.sop) and opens a clause of its own, or when its only role is time. The word keeps its time role and its before/after relation. Code: `clauses.mjs`. | "The lights went out after the music stopped.": `concept="go-out-after"` → `concept="go-out" time=$i1`, `@i1 concept="stop" relation=after` |
| `sofar` | A new row of `sequences.sop` (webmeet-dataset): "so far" is the time up to now, written like "until now" (`time=$t`, `concept="now" relation=until`). It applies only as an adverb of a clause that is not "be", and not before a linking word or a particle, so "so far from the beach", "so far away" and "the station is so far" (a distance) stay as they were. A sequence row may now carry `relation=` and `switch=`. The goal checker accounts such a run by its role. Code: `clauses.mjs`, `lib/semantic-goal.mjs`. | "Summarize the discussion so far.": `manner="far"` → `time=$i1`, `@i1 concept="now" relation=until` |
| `fragsearch` | A narrower `segfragment`. A fragment with no thing as its theme gets a goal only when all of these hold: it is the root of its piece and every clause of the piece hangs under it; it opens its turn; there is no earlier goal it could continue; it has no discourse words ("Thanks for the answer"); and it is not "what if". The goal is a clause held by a linking word (not an "if" condition: the gold writes that as a supposition); or, with "how much"/"how many" and no noun, the amount asked (`concept="amount" quantity=asked`, form.md); or, when the piece asks, the thing a fragment inside it asks for, or its first thing. Code: `clauses.mjs` (`segfragment` itself is in `references.mjs`, which is not mine to edit). | "how much for a passport in the philippines": no goal → `query concept="amount" quantity=asked purpose=$q1` (passport, location philippines) |
| `titleowner` | A name of several capitalised words, owned by one capitalised word right before "'s", is one name, when the owner is a common word (its base form is in the lemma list) and has only articles or a question run ("how many", "which") before it. Those words move to the name. A person's name as the owner ("Tolkien's New Book") stays a possessor. Not in a text written in title case or in capitals. Code: `clauses.mjs` (beside the "Butcher's Daughter" rule). | "How many People's Choice Awards did the movie Rain Man win?": `possessor=$q3` (`concept="person" quantity=asked`) → `name="People's" name="Choice" name="Awards" quantity=asked` |

Why `segfragment` was off: on 2026-12-09 it lowered gold segmentation F1 by 0.1 (5 new goals, none in the gold: the
gold writes "What if …" with `mood=hypothetical`), and the judge accepted only 4 of its 15 new goals on fresh draws.
The split was right (13 rows better, 1 worse by the judge's goal verdict), but the new goals' wires were not.
`fragsearch` keeps only the cases where the fragment is the whole piece. The first versions of `fragsearch` were
narrowed four times after reading their changes:

- A fragment inside a longer piece became a goal ("then into a 5 sexond clip …").
- An "if" clause became a statement ("If I had two disks …, which will roll …").
- A scene-setting fragment became a query ("While in Pokémon Company, …"; "as a fellow data scientist …").
- A conjunct that continues the clause before it became a query ("What is off policy and on policy in RL").

All these goals are gone in the final version.

### Suite (captured syntax)

| | Off | `phrasaltime` | `sofar` | `fragsearch` | `titleowner` | All four |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Reported (99), pass | 56 | 56 | 58 | 60 | 57 | **63** |
| Reported, no goal | 7 | 7 | 7 | 3 | 7 | **3** |
| Contrasts (71), pass | 58 | 61 | 61 | 58 | 60 | **66** |
| Controls (14 reported, 19 contrast) | all pass | all pass | all pass | all pass | all pass | all pass |

The older 157 cases are unchanged with the switches off. Cases that change with all four on: c-order-did-last,
c-phrasal-time-clause, c-phrasal-time-until (`phrasaltime`); dialogue-workspace-inspection-3 (both readers),
c-scope-so-far, -fronted, -asked (`sofar`); nq-358, nq-3188, nq-3489, nq-3490 (`fragsearch`); mintaka-005ecb8d,
c-title-owner-children, -teacher (`titleowner`).

13 contrasts were added: 4 phrasal verbs with a linking word (2 controls: "came up with a new plan", "ran out of milk
after the party"), 4 "so far" (2 controls: "so far from the beach", "so far away"), 4 titles owned with "'s" (2
controls: "John's brother", "Tolkien's New Book") and one syntax case. The rebuild of `cases.jsonl` read only the new
texts with brainVSS. It records nlu-demo 985da89, where only two files that are not ours changed
(`check-sources.mjs`).

**Syntax case "Anna arrived after Ben left."** (c-syn-clause-after, new syntax check `clauseLink`). brainVSS ties "after"
to "Ben" and reads "left" as a modifier of "arrived", so "after" does not open the clause of "left". The goal is
`arrive … time=$q1` with `@q1 name="Ben" relation=after` and `manner="left"`. This is a syntax-reader case and stays in
the suite, failing; the reader was not retrained. The order question after it (c-order-who-first) still passes, on the
wrong wire. The syntax checks: 23 of 28 pass (this one is the new failure).

### Measures

| Measure | Off | All four on |
| --- | --- | --- |
| Gold set (`gold-metrics.mjs`, 300 turns) | seg F1 49.3, act type 96.8%, frame F1 58.9, linking roles 51.9%, references 53.3%, exact 6.8% | identical in every row |
| dev-a (810 rows) | — | 3 rows change (`phrasaltime`): "pop-out-after" → "pop-out" + time after the timeout; "throw-away-after" → "throw-away" + time after the expiration date; "sit-out-after" → "sit-out" + time after eating. All better. |
| dev-b (818 rows) | — | 2 rows change. `phrasaltime`: "leave-over-when" → "leave-over" + time (the "when" clause). `fragsearch`: "While on vacation in Hawaii, Steve and Georgia decided to ship pineapples to their home." was lost and is now a stated fact (`decide`, theme ship pineapples, time vacation). It is better, but not right: the syntax gives Steve and Georgia as places of the vacation, so the doer is missing. |
| Paired 2026-12-08 draw (seed 126595970, 300 rows, `run-official.mjs read` only) | — | 1 row changes (`phrasaltime`): "work-up-by" → "work-up" with the earning as instrument; 5 goals differ because 4 hold it by `given`. |
| Judged (`judge-differing.mjs`, pworker job `extfail3-paired-judge`, judge-devin = Devin SWE-2, 2 requests) | 3 of 5 differing goals accepted (flexible), 1 (normal) | 4 of 5 (flexible), 2 (normal); with `--links ignore` the one goal whose own wires changed is rejected both ways |
| Goal tests (`node --test tests/goal-*.test.mjs`, 3 new pair tests and one control test) | 159 / 159 | 159 / 159 |

The judged gain on the paired row comes from goals whose own wires did not change: it is judge variance, not
evidence. The paired draw holds no "so far", no search fragment and no title owned with "'s". So the evidence for
`sofar`, `fragsearch` and `titleowner` is the suite, the gold (identical) and the dev rows that were read.
`titleowner` and `sofar` change no dev row.

### Decision

All four on by default (`switches.mjs`, `EXTFAIL3`). The suite improves, the controls hold, the gold is identical, and
every dev change read is better or a partial gain. The paired draw changes one goal, and the judge rejects it both
ways.

### Still open after the third batch

| Cases | Why |
| --- | --- |
| nq-424, nq-2839 (no goal / wrong) | The question word is inside the fragment ("during the first world war against which country germany did not fight", "in the honour of which god is …"). The piece does not open with it, so `fragsearch` gives no thing goal, and the syntax hangs the clause on a thing. |
| nq-936 | "in another world with my smartphone japanese title": a title search with no question word. No goal (a thing goal for scene-setting pieces was wrong on normal text). |
| mintaka-113d3038, mintaka-61bfab8c | "How old was the last king of France when he was executed": which thing "he" is, a reference decision. |
| mintaka-c34aac93 | "When was the author that wrote Harry Potter born?": the syntax reads "Potter born" as one nominal. |
| mintaka-0501b70a, mintaka-d653484b (open) | Song titles cut by the syntax ("I Don't Want to Miss a Thing"); a broken relative clause ("that founded was in 1947"). |
| c-title-war-peace, c-title-read | Titles joined by "and" ("War and Peace", "Romeo and Juliet"): the syntax splits them; capitals alone cannot tell a title from two names. |
| c-ask-year-fronted, c-scope-tomorrow | Unchanged (see above: the time head reads a fronted "year" low; scope correction across turns). |
| c-syn-clause-after | Syntax reader (above). |

### Data

| Data | Where |
| --- | --- |
| Paired readings (off, on) | `$SOP_NLU_RUNS/2026-12-11-extfail3-{off,on}-semantic-goal-official-fresh-s126595970` |
| Judge requests, answers, verdict store | `local-data/soplang-nlu/semantic-goal/extfail3/{paired,store}` (pworker job `job-3eaaf8b2fdeb`) |
| dev readings | `local-data/soplang-nlu/semantic-goal/goal-seg/lw-{a,b}/baseline.ef3-{off,all}.jsonl` |
| Lexicon row | webmeet-dataset `lexicon/en.goal/sequences.sop` (`@en.goal.seq.so_far`), installed with `node tools/lexicon-sync.mjs` |

## Reproduce

```sh
cd soplang-nlu
node tests/benchmark/semantic-goal/external-fails/run.mjs                      # all off
SOP_GOAL_EXTFAIL=on node tests/benchmark/semantic-goal/external-fails/run.mjs  # add --live for brainVSS
SOP_NLU_DEMO=<nlu-demo checkout> node tests/benchmark/semantic-goal/external-fails/check-sources.mjs
node --test tests/goal-external-fails.test.mjs
SOP_GOAL_EXTFAIL2=off node tests/benchmark/semantic-goal/external-fails/run.mjs  # 2026-12-11 switches off (on by default)
SOP_GOAL_EXTFAIL3=off node tests/benchmark/semantic-goal/external-fails/run.mjs  # third batch off (on by default)
J=$SOP_NLU_LOCAL_DATA/semantic-goal/extfail3; A=$SOP_NLU_RUNS/2026-12-11-extfail3-off-semantic-goal-official-fresh-s126595970/baseline.jsonl; B=${A/-off-/-on-}
SEMANTIC_GOAL_JUDGED=$J/store node tests/benchmark/semantic-goal/judge-differing.mjs prepare $A $B $J/paired
pworker job batch --model judge-devin --kind goal-judge --in $J/paired/requests.jsonl --out $J/paired/answers.jsonl --purpose semantic-goal-judge --name extfail3-paired-judge
SEMANTIC_GOAL_JUDGED=$J/store node tests/benchmark/semantic-goal/judge-differing.mjs store $J/paired 2026-12-11-extfail3-paired
SEMANTIC_GOAL_JUDGED=$J/store node tests/benchmark/semantic-goal/judge-differing.mjs compare $A $B --level normal
SOP_GOAL_EXTFAIL=on node tests/benchmark/semantic-goal/gold-metrics.mjs
G=$SOP_NLU_LOCAL_DATA/semantic-goal/goal-seg
SOP_GOAL_EXTFAIL=on node tests/benchmark/semantic-goal/run-baseline.mjs goals $G/dev-b.rows.jsonl $G/lw-b --reader brainvss --tag ef-on
node tests/benchmark/semantic-goal/goal-seg-dev.mjs score $G/dev-b.csv $G/lw-b/baseline.ef-on.jsonl
```

| Data | Where |
| --- | --- |
| Paired readings (off, on) | `$SOP_NLU_RUNS/2026-12-10-extfail-{off,on}-semantic-goal-official-fresh-s126595970` |
| dev-b readings | `local-data/soplang-nlu/semantic-goal/goal-seg/lw-b/baseline.ef-{off,on}.jsonl` |
| 2026-12-11 paired readings | `$SOP_NLU_RUNS/2026-12-11-extfail2-{off,on}-semantic-goal-official-fresh-s126595970` |
| 2026-12-11 dev readings | `local-data/soplang-nlu/semantic-goal/goal-seg/lw-{a,b}/baseline.ef2-{off,on,on2}.jsonl` (on: first version, on2: final) |

Up: [Results](../README.md).

Update 2026-12-11 (nlu-demo 3627681): fails/ was retired upstream; all 19 retired sources stay in the suite with their sha. The 35 cases of fail-proposal/reader-cases.json (14 open, 14 resolved, 7 controls) all match existing cases and are linked (`readerCases` in cases.jsonl, add-reader-cases.mjs); counts unchanged (99 reported: 68 pass, 28 wrong, 3 no-goal).
