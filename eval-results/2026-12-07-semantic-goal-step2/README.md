[Home](../../docs/README.md) › [Semantic-goal layer](../../docs/semantic-goal/README.md) › Step 2: the rule fixes, one by one

# Semantic-goal step 2: the rule fixes, measured one by one (2026-12-07)

**Question.** Step 1 ([README](../2026-12-07-semantic-goal-step1/README.md)) found where the rules baseline loses.
Step 2 made six rule fixes, added the 14 new wire types, and converted the existing labels to the 20 types. Which
fixes help, which hurt, and how fast are the rules? Kind: Reference.

**Answer in short.**

- **Wrong wires fell from 394 to 174** on benchmark 1 (combVSS syntax, same judge as step 1). The share of plausible
  wires rose from 79.8% to 86.8%. Most of the gain comes from fix 3: pasted material stays one attachment.
- **Pronouns and "the X" are right 56% of the time, against 45%.** Pronouns alone: 51% (47 of 92), against 38%.
  References that point outside the text are still weak: 3 of 14.
- **Fix 6 was negative as first written.** One part of it made "he" or "she" undecided when no named person came
  before ("the villain … he"). That part lost 10 right bindings and gained none, so it was dropped. The rest of fix 6
  was kept; with it, references reach their best value (71 of 126 right).
- **The 14 new wire types are neutral to slightly negative** under a judge that knows them: 85.0% of wires plausible
  with the type rules, 86.0% without. This is within judge noise, but most of the extra wrong wires are type errors.
- **Type conversion of the labels:** the rules proposed 484 type changes; the local judge accepted 360 (74%). The
  rules baseline now agrees with the written types on 72% of the paired goals.
- **Speed:** about 2 ms per turn for the rules (1.1 to 2.5 ms over 7 runs; turns average 89 words; the syntax reading
  is not counted).

## Terms used here

| Term | Meaning |
| --- | --- |
| Wire | One line of a goal circuit: one action, state or described thing, with its type and roles. |
| Benchmark 1 | 100 held-out real rows: 40 long, 30 medium, 30 with earlier turns as context ([2026-12-04](../2026-12-04-semantic-goal-1/README.md)). |
| combVSS | The syntax reader used here (brainVSS plus rVSS with a chooser, model c23). The syntax is read once and kept in `syntax.combvss.*.jsonl`. |
| Local judge | The local Qwen4-35B-A3B server, thinking off, temperature 0. It answers "ok" or "wrong" with a cause for each wire. |
| Wire plausible | The local judge accepts the wire as a plausible part of what the user meant. |
| Reference decision | A choice the rules make for a pronoun, a "the X", a "one" or a fragment. The judge first says blind where the word points, then checks the rules' choice. |
| Six-type judge | The judge's rules of step 1, which know only `info`, `query`, `task`, `constraint`, `expressive` and `attachment`. Used for fix 0 to fix 6 so that every row of the first table is judged the same way. |
| Twenty-type judge | The same judge with all 20 types of [The kinds](../../docs/semantic-goal/README.md#the-kinds). It is needed to judge the new types fairly. |
| fixN | The rules after fix N (fix 0 = the baseline of step 1). Each fix is one commit. |
| fix6-kept | Fix 6 without its negative part (see below). |
| kept20, final20 | The rules of fix6-kept, without and with the type rules of the 14 new types, both judged by the twenty-type judge. |

## 1. The fixes, one by one (six-type judge)

The goals of each tag were written with the rules of that commit. Fixes 3 and 4 change how a turn is cut, so the
number of wires changes. The count of wrong wires is therefore a better guide than the share.

| Tag: what the fix does | Wires plausible · wrong wires · references right |
| --- | --- |
| fix0: the step 1 baseline | 79.8% (1,561 of 1,955) · 394 · 45.1% (79 of 175) |
| fix1: a possessive never means its own noun ("her condition") | 80.2% · 388 · 46.9% (82 of 175) |
| fix2: session rules: the unseen reply, "Ok"/"Thanks", things from earlier turns | 80.4% · 378 · 48.0% (83 of 173) |
| fix3: pasted material stays one attachment | 85.6% (1,150 of 1,344) · 194 · 48.4% (62 of 128) |
| fix4: format rules and headings are constraints, not tasks | 86.1% · 182 · 47.2% (60 of 127) |
| fix5: "this"/"that" may mean a whole earlier clause | 87.0% · 173 · 48.8% (62 of 127) |
| fix6 as first written: person and number of pronouns | 85.4% · 201 · 44.9% (57 of 127) |
| fix6-kept: fix 6 without its negative part | 86.8% (1,144 of 1,318) · 174 · 56.3% (71 of 126) |

The number of reference decisions falls at fix 3 because pronouns inside pasted material are no longer read as the
user's own words.

**References by where they point** (the judge's blind answer). Each cell gives right decisions out of all decisions.

| Tag | Same sentence · another sentence of the turn · an earlier turn · outside the text |
| --- | --- |
| fix0 | 22 of 46 · 50 of 96 · 3 of 11 · 2 of 16 |
| fix1 | 24 of 46 · 51 of 96 · 3 of 11 · 2 of 16 |
| fix2 | 24 of 46 · 51 of 96 · 4 of 9 · 2 of 16 |
| fix3 | 18 of 34 · 36 of 63 · 4 of 9 · 2 of 14 |
| fix4 | 16 of 33 · 36 of 63 · 4 of 9 · 2 of 14 |
| fix5 | 16 of 33 · 37 of 63 · 4 of 9 · 3 of 14 |
| fix6 | 15 of 33 · 33 of 63 · 4 of 9 · 3 of 14 |
| fix6-kept | 16 of 33 · 46 of 62 · 4 of 9 · 3 of 14 |

**Top remaining causes** (wrong wires by the judge's cause; "type" = wrong wire type, "reference" = bound to the wrong
thing, "form" = a value or key the form does not allow, "role" = wrong role).

| Tag | Top four causes |
| --- | --- |
| fix0 | type 181 · reference 107 · form 49 · role 23 |
| fix1 | type 175 · reference 114 · form 48 · role 22 |
| fix2 | type 170 · reference 111 · form 46 · role 22 |
| fix3 | type 63 · reference 58 · form 37 · role 15 |
| fix4 | type 54 · reference 51 · form 38 · role 15 |
| fix5 | reference 51 · type 47 · form 36 · role 15 |
| fix6 | reference 79 · type 52 · form 34 · role 13 |
| fix6-kept | reference 48 · type 47 · form 36 · role 15 |

**What was kept.** Fixes 1 to 5 help or are neutral, and all are kept. Fix 4 costs two reference decisions (60
against 62, within noise) but removes 12 wrong wires.

**Fix 6: the negative part, found and dropped.** Fix 6 had three parts:

1. "he", "she" take only person candidates when there is one;
2. "they" may take a singular name (an organisation, a person of unstated gender);
3. "he", "she" with no person candidate stay undecided, with the three heaviest things kept as `either` alternatives.

Decision by decision against fix 5, part 3 turned 10 right bindings into wrong ones and fixed none. The cause is
"the villain … he", "the builder … he", "the princess … her": rules may not name person nouns, so such a noun is no
person candidate. The alternatives also added wires that the judge called reference errors (reference causes 51 →
79). Part 1 fixed 4 bindings ("he" → James, "she" → Jessica) and broke none; part 2 fixed 1 and broke none. Part 3
was dropped (`references.mjs`, `write.mjs`); parts 1 and 2 stay. Result (fix6-kept): references 71 of 126 right,
the best of all tags, and wires as plausible as fix 5.

## 2. The 14 new wire types (twenty-type judge)

The six-type judge does not know the new types and calls them wrong. So both versions were judged again with the
twenty-type judge (`judge-rules.md`, now with all 20 types).

| Tag | Wires plausible · wrong wires · long · medium · context rows |
| --- | --- |
| kept20 (no type rules) | 86.0% (1,127 of 1,310) · 183 · 88.4% · 81.3% · 83.9% |
| final20 (with type rules) | 85.0% (1,112 of 1,309) · 197 · 87.1% · 81.3% · 82.2% |

The difference (1 point) is within the noise of step 1 (2 points), but the extra wrong wires are mostly type errors
(type causes 82 → 92). The type rules wrote 26 wires of the new types on benchmark 1, and the judge accepted 17 of
them: desire 2 of 2, preference 2 of 2, topic 1 of 1, profile 2 of 3, agreement 2 of 3, acknowledgement 3 of 5,
opinion 4 of 7, intention 1 of 3.
The judge rejected some cases where a verb of opinion was not an opinion. One was fixed here: a verb of opinion in the
progressive ("I am thinking of a number") is an activity, not an opinion (`acts.mjs`). Still open: an "Ok" or
"Alright" before a new request is written as an acknowledgement of the unseen reply; the judge often wants the
request alone.

The twenty-type judge is also stricter on some old cases: medium rows drop from 89.2% to 81.3% for the same goals
(fix6-kept against kept20). So compare tags only under the same judge.

## 3. Type conversion of the existing labels

`convert-types.mjs` proposes a new type for the goal wire of a label circuit by rule: the same cue words as the rules
baseline (`worlds/en.goal/acts.sop`). Then the local judge checks every proposal: NEW (the new type is right), OLD (the
old type is right) or UNSURE. Accepted conversions are written to a new column `typed` of the same CSV. Rejected ones
keep the old type, with the judge's reason in the column `typed_note`. Rows are found by their text. The judge never
answered UNSURE.

| Part | Proposals · accepted |
| --- | --- |
| Seed (26 rows, 41 circuits) | 3 · 3 |
| Benchmark 1 (100 rows, 479 circuits) | 28 · 21 |
| Training rows (4,459 rows, 6,646 circuits) | 453 · 336 |
| **All** | **484 · 360 (74%)** |

| Change of type | Proposals · accepted |
| --- | --- |
| info → profile | 151 · 101 |
| info → desire | 49 · 43 |
| info → preference | 47 · 39 |
| info → intention | 43 · 35 |
| info → opinion | 41 · 29 |
| expressive → agreement | 37 · 31 |
| task → task with a desire wire (a request said as a wish) | 29 · 22 |
| expressive → acknowledgement | 23 · 20 |
| info → commitment | 14 · 13 |
| task → desire | 14 · 10 |
| query → suggestion | 10 · 1 |
| query → desire | 9 · 1 |
| expressive → disagreement | 8 · 8 |
| info → agreement | 3 · 3 |
| task → suggestion | 2 · 2 |
| info → disagreement | 2 · 1 |
| query → query with a desire wire | 1 · 0 |
| query → correction | 1 · 1 |

**Goal wires per type after the conversion** (all 7,166 label circuits).

| Type | Goal wires |
| --- | --- |
| info | 2,531 |
| task | 1,778 |
| query | 1,531 |
| constraint | 466 |
| attachment | 311 |
| expressive | 211 |
| profile | 101 |
| desire | 54 |
| preference | 39 |
| intention | 35 |
| agreement | 34 |
| opinion | 29 |
| acknowledgement | 20 |
| commitment | 13 |
| disagreement | 9 |
| suggestion | 3 |
| correction | 1 |
| declaration, answer, topic | 0 |

Three types have no label yet. The types stay, because the layer must be general; they need mining from real chats.

**Type accuracy of the rules** (`type-accuracy.mjs`, benchmark 1, combVSS syntax). Each written goal is paired with the
rules' goal that has the same content words; `query` and `task` count as one (settled case 18). 232 of the 479
written goals find a pair. Their goal types agree in 167 cases (72%); for the new types, in 8 of 10. The main
disagreement: 49 rules written as `constraint` in the labels ("Do not use the word …", "Write each prompt in one
line") are typed `task` (29) or `info` (20) by the rules.

The seed test now reads the seed with its judged types: 25 of 41 seed circuits are written exactly, against 28. The
three new differences are plausible either way: "My laptop is slow" (rules: profile; seed: info), "She loves dinosaurs"
said of the user's daughter (rules: info; seed: profile), "I am planning a party" (rules: intention; seed: info).

## 4. Speed

`run-baseline.mjs goals` times the sessions (the syntax comes from the files): 134 turns of benchmark 1 (100 inputs
and 34 context messages, about 12,000 words). Seven runs on the shared machine gave 1.1 to 2.5 ms per turn, about 2 ms
on average. The rules are not the slow part; the syntax reader is.

## What is left

1. **Rules said as instructions** (49 wrong types in the labels): imperative format rules in prompts ("Do not …",
   "Write each … in one line") are still tasks or statements.
2. **References outside the text** (3 of 14) and across turns (4 of 9). Person nouns ("the villain") need the
   segmenter's reference hint, since rules may not name nouns.
3. **The reaction before a request** ("Ok, what is …"): settle whether it keeps an acknowledgement goal.
4. **Mine real chats** for `declaration`, `answer` and `topic`, which have no label yet.

## How to repeat

| Step | Command |
| --- | --- |
| One tag, six-type judge | `JUDGE_RULES=.local-data/semantic-goal/judge-rules-six-types.md tests/benchmark/semantic-goal/measure-step.sh <dir> <tag> <tags>` (the step 1 text of `judge-rules.md`) |
| One tag, twenty-type judge | `tests/benchmark/semantic-goal/measure-step.sh <dir> <tag> <tags>` |
| Type conversion | `convert-types.mjs propose`, then `judge`, then `write` (`.local-data/semantic-goal/convert-types/`) |
| Type accuracy | `type-accuracy.mjs <baseline.jsonl> <labels.csv> --out type-accuracy.b1.json` |

The judge caches each answer by its prompt, and each judged goal per version of the judge's rules
(since 2026-12-07 the verdicts are in the dataset: `webmeet-dataset/annotations/semantic-goal/judged/2026-12-07-semantic-goal-step2.jsonl`).

## Files

| File | What it holds |
| --- | --- |
| `baseline.<tag>.jsonl` | The goals per row under the rules of that tag, with the decision log |
| Verdicts | Moved on 2026-12-07 to `webmeet-dataset/annotations/semantic-goal/judged/2026-12-07-semantic-goal-step2.jsonl` (one line per goal and per reference decision, de-duplicated by text and circuit); `loss-report.mjs` reads them there |
| `report.json` | The totals of every tag (`loss-report.mjs`) |
| `baseline.b1.jsonl`, `type-accuracy.b1.json` | The final rules on the benchmark 1 CSV and their type accuracy |
| `final.*` | The final rules judged by the six-type judge (not comparable for the new types; kept for the record) |

---

Up: [Semantic-goal layer](../../docs/semantic-goal/README.md) · Previous: [Step 1](../2026-12-07-semantic-goal-step1/README.md)
