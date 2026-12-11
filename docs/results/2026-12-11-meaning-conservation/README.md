[Home](../../README.md) › [Semantic-goal layer](../../semantic-goal/README.md) › Meaning conservation, 2026-12-11

# Meaning conservation: the defects of the independent audit of 2026-12-11, fixed

This page: for each defect the audit found in the conversion from syntax to goals (B1-B9), plus B12 (dates, from
nlu-demo) and the relgap defects of the reference diagnosis: the cause, the fix, an example before and after, and
the measurements after all fixes. Kind: Reference (measurement record).

**Short answer.** Every defect the audit demonstrated is fixed with a correct syntax reading, each behind its own
switch of the group `meaning` (all on), each with tests in `tests/goal-meaning-conservation.test.mjs` (captured syntax,
no LLM, noun-kind head and linking-role scorer off, as the audit's probe). Every contrast pair of the audit now gives
different goals, and each case asserts the correct reading. Seven form changes (settled cases 32-38 of
[form.md](../../semantic-goal/form.md)), new schema keys `measure`, `result`, `year`, `month`, `day` and the value kind
`decimal`. The measurements are at the end, under [Measurements](#measurements).

## Defects, causes and fixes

| Defect | Cause | Fix (switch) | Before → after |
| --- | --- | --- | --- |
| B1. False cycles drop clauses | `convertArg` put the id in the visiting set, then `convertClause` saw the same id and aborted as a cycle | One guard owner per syntax wire (`enterWire`): an active traversal (real cycle, `syntaxCycles`), a wire converted before (shared subgraph, `syntaxShared`, converted again) and a first visit are told apart; `convertArgOnce` calls `convertClauseOnce` (no switch: a bug) | "John enjoys singing and dancing": `enjoy agent="John"` → `enjoy agent="John" theme=$i1 theme=$i2`, `sing`, `dance`. dev-a false cycles 44 → 8 (the 8 are real) |
| B2. The writer erases identity | `oneWord()` wrote any one-word thing as its word, also when several slots pointed at it | The writer counts the slots of the circuit that point at each node; a node pointed at twice keeps its wire. A plain word stays a mention of its own (`identity`; case 32) | "A dog bit itself": `agent="dog" theme="dog"` (same as "A dog bit a dog") → `agent=$i1 theme=$i1`, `@i1 concept="dog"` |
| B3. "or" between requests = "and" | `convertRoot` made one unit per conjunct whatever the conjunction | Clauses joined by "or" are one goal with no head word listing them in `either`, as "or" between things (`goalor`; case 33) | "Open the door or close the window": two tasks → `@g1 semantic-goal.task either=$t1 either=$t2` |
| B4. Negation on a linking word dropped | `relation()` read the marker and the target, never `negation` on `syntax.relation` | `polarity=negative` on the thing of the link, as "without" does; a thing with such a value keeps its wire (`linkneg`; case 34) | "Send the report not to Alice": `destination="Alice"` → `destination=$q2`, `@q2 name="Alice" polarity=negative` |
| B5. "Not every" = "No" | "not" gave `quantity=none`, then `every` gave `quantity=all`, and the writer kept the first value | "not" before a quantifier or number puts `polarity=negative` on the thing and keeps the quantifier; the writer writes both of two different values of a one-value key and counts `valueConflicts` (`quantneg`; case 35) | "Not every student passed": `quantity=none` → `quantity=all polarity=negative` |
| B6. Coordinated relative clauses lost | B1 (the coordination was a clause met as an argument), with `relcoord` off | After B1 the factorial below; `relcoord` on by default (the clauses get the form of case 2) | "a program that takes … and returns …": no clause → `property=$i1 property=$i2`, `take agent=$t1`, `return agent=$t1` |
| B7. Control and predicatives | The controller was the recipient, else the doer; `isPerson()` knew no names; two things after a verb were always recipient + theme | Verb frames as data in `webmeet-dataset/lexicon/en.goal/verbs.sop` (`control=object|subject`, `predicative=object`); a name or a living noun is a person for the recipient; new role `result` (`frames`; case 37) | "John told Mary to leave": `leave agent="John"` → `leave agent=$q1` (Mary). "They elected John president": `recipient="John" theme="president"` → `theme="John" result="president"` |
| B8. Decimals | `numberOf("2.5")` is null; the plural added `quantity=several` | A number with a fractional part is `measure` (value kind `decimal`); `minimum`/`maximum` take decimals (`measure`; case 36) | "Use 2.5 liters": `property="2.5" quantity=several` → `concept="liter" measure=2.5` |
| B9. Perfect progressive | `aspect = 'perfect'` replaced `progressive` in one variable | Both, perfect first (`aspects`; case 6) | "John has been running": `aspect=perfect` → `aspect=perfect aspect=progressive` |
| B12. Dates (nlu-demo) | arithop read "2020-01-01" as 2020 − 1 − 1 | One wire `concept="date"` with the said ISO 8601 parts `year`, `month`, `day` and its relation; an impossible date kept as written (query, `name`); arithop skips date tokens (`dates`; case 38) | "since 2020-01-01": `concept="subtract" theme=2020 theme=1 theme=1` → `concept="date" year=2020 month=1 day=1 relation=since` |
| relgap defects (reference diagnosis) | The gap went back to the thing for any clause hanging on it | Only for relative clauses (no linking word, or a relative or question word); a bare past participle takes the thing as theme; a copula's description keeps one wire (`relgapfix`; case 2 note) | "a sandwich to eat": `eat agent=$i1` (the sandwich) → no wrong doer; "a witch named Steven": `name agent=$i1` → no doer; "My uncle is a teacher who loves chess": a second `teacher` wire → `love agent=$g1` |

The goal test "fill 1" failed at 01dfbde already (before this work): it was a relgap defect ("a sandwich to eat" gave the
sandwich as the eater). The relgap fix makes it pass.

## Open after this work

| Point | State |
| --- | --- |
| Multipliers read as counts ("5 times as many marbles") | Now visible: `quantity=5 quantity=several`, an invalid circuit, counted `valueConflicts` (11 on dev-a); the form is case 13 |
| A negated link to a clause ("not because …") | Counted `linkNegationsOnClauses`; no wire carries it yet |
| A strict bound on a measure ("more than 2.5") | Written `minimum=2.5`; strictness not expressed |
| Whole numbers with a unit ("2 liters") | Stay `quantity` (the rules name no nouns, so no unit list) |
| The doer of a gerund complement ("enjoys singing") | Left out (incomplete, not wrong) |
| Syntax hangs a clause on the wrong noun (5 cases of the reference diagnosis) | A limit of the syntax reading; the gap follows it |
| `validateGoals` (lib/semantic-goal.mjs, another owner) | Does not count `decimal` values, so "2.5" is reported as a missing content word |

## Measurements

Base: 01dfbde (before this work). After: 271b2b0 (all fixes, and the commits of other agents landed in between:
aaa0fe6 name values / paired doers, 22c8004 B10 context boundary, 4768a4f, d47af50 and others). Where it matters, a
third reading of the same draw at 271b2b0 with `SOP_GOAL_MEANING=off SOP_GOAL_RELCOORD=off` tells this work apart
from theirs.

### Tests and the audit's probe

| Measure | Before | After |
| --- | --- | --- |
| `tests/goal-meaning-conservation.test.mjs` | The audit's contrast pairs gave equal goals | All cases pass; every contrast pair differs |
| Goal tests (`npm run test:goal`) | "fill 1" failing | 259 pass, 0 fail |
| External fails (`external-fails/run.mjs`): reported fixed | 67 / 99 (1 malformed) | 68 / 99 (0 malformed; nq-850 fixed) |
| External fails: open set | 8 / 16 | 9 / 16 |
| External fails: controls | 14 / 14 | 14 / 14 |
| External fails: contrast pairs told apart | 85 / 93 | 85 / 93 |

### Gold metrics (`gold-metrics.mjs`)

| Measure | 01dfbde | After |
| --- | --- | --- |
| Segmentation F1 | 49.3 | 48.8 (merged 170 → 177: "or" between requests is now one goal; the gold labels keep two, the old form) |
| Act type | 96.8 | 96.8 |
| Frame roles F1 | 58.0 (P 55.7, R 60.4) | 58.6 (P 56.5, R 60.9) |
| Linking roles | 52.2 | 52.6 |
| References | 54.2% of 469 | 55.2% of 455 |
| Inferred precision | 55.9% of 34 | 47.5% of 40 |
| Given / depends | 71.9 | 72.4 |
| Exact | 6.4 | 6.3 |

The gold labels use the old form for: a name said twice written as two words (B2), the doer of a clause hanging on a
thing after "of"/"to" (relgap), perfect without progressive, decimals as properties and dates. Those items count
against the fixes until the labels are converted.

### B6 factorial (guard × relcoord × relgap)

Clause recall on the development samples, overall (on things in parentheses); gold frame-role F1 and references.

| Guard | relcoord | relgap | dev-a | dev-b | Frame F1 | References |
| --- | --- | --- | --- | --- | --- | --- |
| Old | off | off | 89.8 (92.3) | 89.6 (85.3) | 59.0 | 53.7 |
| Old | off | on | 89.8 (92.3) | 89.6 (85.3) | 58.0 | 54.2 |
| Old | on | off | 90.6 (97.2) | 91.3 (94.9) | 59.2 | 54.6 |
| Old | on | on | 90.6 (97.2) | 91.3 (94.9) | 58.2 | 55.0 |
| New | off | off | 90.6 (97.2) | 91.1 (94.9) | 59.4 | 54.9 |
| New | off | on | 90.6 (97.2) | 91.1 (94.9) | 58.7 | 55.2 |
| New | on | off | 90.6 (97.2) | 91.1 (94.9) | 59.4 | 54.9 |
| New | on | on | 90.6 (97.2) | 91.1 (94.9) | 58.6 | 55.2 |

With the fixed guard the coordinated relative clauses are kept whether relcoord is on or off. relcoord changes 9
(dev-a) and 16 (dev-b) rows, all into the form of settled case 2 (property + gap), with the same recall and gold.
Decision: relcoord on.

### Development samples (dev-a 810 rows, dev-b 818 rows)

| Measure | dev-a | dev-b |
| --- | --- | --- |
| Rows changed | 218 | 244 |
| Goals only before / only after | 348 / 342 | 387 / 382 |
| False cycles (`syntaxCycles`) | 44 → 8 | 77 → 9 |
| `valueConflicts` (new count) | 11 | 30 (24 are multipliers: `quantity=N` and `several`) |

Ten dev-b changes read: names said twice now share one wire (Monty, Wade, Gabrielle, "family"); story clauses lost by
false cycles come back; wrong relgap doers are gone ("music to listen to", "resources … how AI works"); a copula's
description points at its subject (`agent=$g1`) instead of a second wire; multiplier conflicts are now visible;
"Exercise to lose weight": `property` → `purpose`.

### Paired draw of 2026-12-08 (seed 126595970, 300 turns), changed goals judged

`run-official.mjs read` only (never report or publish). The 189 changed goals were judged by
`judge-differing.mjs` with judge rules `ce7ef15a1c83`, as one pworker job (job-13b624c7615a, judge-devin, 21 calls,
0 failed). 84 rows differ; 82 of them change under this work's switches (the `off` reading), 2 only by the other
commits.

| Level | Accepted before | Accepted after | Rows better / worse | p (sign test) |
| --- | --- | --- | --- | --- |
| flexible | 217 / 242 | 206 / 237 | 9 / 11 | 0.82 |
| normal | 101 / 242 | 103 / 237 | 19 / 21 | 0.87 |
| perfect | 48 / 242 | 55 / 237 | 13 / 6 | 0.17 |

No level changes significantly. Flexible dips by 11 accepted goals; read honestly, row by row:

- One row ("SIDE CHAPTERS", a story-series prompt) accounts for 7 of them: its given goal repeats in 7 goals. The only
  change there is the relgap fix (`make theme=$g2`, "a series made for audiobook", instead of a second `series` wire
  as the maker). The judge's reasons for the 7 rejections name other wires that did not change (a prohibition typed
  as a task, "their lives", "ASK ME"); the before verdicts were accepted in an earlier call. This is judge
  inconsistency on unchanged content, not a new error.
- "Teach me english … how we gonna do it": `plan` now one wire shared by "create" and "do it" (B2); the rejection names
  "gonna" kept as a content word, unchanged.
- "Do they send DM's …", "obligated to flag it", "aperture f/2.8": the reasons name readings present before
  ("polarity=asked", the doubled theme of "obligate", "f/2.8" as words).
- Tesla ("they don't seem to be selling"): "they" now bound to "features", a real new error, from the reference
  changes of other agents (the `off` reading gives the same goals).

Perfect gains 7 accepted goals (13 rows better, 6 worse), from shared name wires, the `either` goal and the removed
wrong doers.

### Reproduce

```
node --test tests/goal-meaning-conservation.test.mjs
node tests/benchmark/semantic-goal/external-fails/run.mjs
node tests/benchmark/semantic-goal/gold-metrics.mjs
bash $LOCAL_DATA/semantic-goal/meaning-2026-12-11/factorial.sh <checkout> <old|new>
node tests/benchmark/semantic-goal/run-official.mjs read --run <copy of the 2026-12-08 draw>
SEMANTIC_GOAL_JUDGED=<store> node tests/benchmark/semantic-goal/judge-differing.mjs compare <A> <B> --level normal
```

Raw files: `local-data/soplang-nlu/semantic-goal/meaning-2026-12-11/` (factorial cells, gold, external fails) and
`local-data/soplang-nlu-meaning-2026-12-11/` (judge store, rules, paired requests and answers).
