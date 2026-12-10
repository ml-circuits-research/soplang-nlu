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
| 7 NQ fragments with no goal | Search-style fragments ("how many episodes in game if thrones season 7"). `segfragment` gives goals to 3489 and 3490 but is off by an earlier measurement. These are open: a limit with no proposed goal. |
| nq-850 | "more than half": `minimum=0.5` is a number where the schema wants a word. This is the stated limit (no fraction value kind). |
| nq-2729 | "in us" is read as the user: a reference decision, left for the reference-scorer work (`references.mjs` is not mine to edit). |
| nq-2866, Zen school, chat scope, garden carry-over (context, scope) | Reference binding across turns: the reference-scorer work. The other session's `strandedask` and `pronounword` fix two of them. |
| passage-0, -1, -3, encyclopedia-1 (split) | Coordination splits and root choice; "Pride and Prejudice" is cut by the syntax. |
| acceptance stale antecedent (operands) | Which earlier number a correction replaces: a reference decision. |
| "so far" → `manner="far"` | Needs a lexicon row in `sequences.sop` (webmeet-dataset). |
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

## Reproduce

```sh
cd soplang-nlu
node tests/benchmark/semantic-goal/external-fails/run.mjs                      # all off
SOP_GOAL_EXTFAIL=on node tests/benchmark/semantic-goal/external-fails/run.mjs  # add --live for brainVSS
SOP_NLU_DEMO=<nlu-demo checkout> node tests/benchmark/semantic-goal/external-fails/check-sources.mjs
node --test tests/goal-external-fails.test.mjs
SOP_GOAL_EXTFAIL=on node tests/benchmark/semantic-goal/gold-metrics.mjs
G=$SOP_NLU_LOCAL_DATA/semantic-goal/goal-seg
SOP_GOAL_EXTFAIL=on node tests/benchmark/semantic-goal/run-baseline.mjs goals $G/dev-b.rows.jsonl $G/lw-b --reader brainvss --tag ef-on
node tests/benchmark/semantic-goal/goal-seg-dev.mjs score $G/dev-b.csv $G/lw-b/baseline.ef-on.jsonl
```

| Data | Where |
| --- | --- |
| Paired readings (off, on) | `$SOP_NLU_RUNS/2026-12-10-extfail-{off,on}-semantic-goal-official-fresh-s126595970` |
| dev-b readings | `local-data/soplang-nlu/semantic-goal/goal-seg/lw-b/baseline.ef-{off,on}.jsonl` |

Up: [Results](../README.md).
