# Semantic-goal layer: seed measurement

This page: how the goal-rules strategy (`strategies/goal-rules`) does on the 14 seed rows of
`webmeet-dataset/semantic-goal/seed/0001.csv`, with the seed's own syntax and with the spaCy reader. Kind: Reference.

Run: `node tests/benchmark/semantic-goal/seed.mjs [gold|spacy|both]` (CPU only; spaCy needs the model under
`~/models/sop-nlu-trf`, as `tests/benchmark/syntax/official/read-v2.mjs`).

**Read with care.** The rules were written while looking at these 14 rows, and the rows were written by hand for the
draft. A full score here shows that general rules can reach the examples. It does not measure quality on real
sessions. No judge has read the rows.

## Columns

| Column | Right when |
| --- | --- |
| Checker valid | `validateGoals` finds no error in the goals written (coverage, provenance, free reference…). |
| Kind | Every goal has the seed's kind, and the number of goals is the seed's. |
| Anaphora | Every goal binds the same words to the same words, and lists the same words as unresolved. |
| Givens | Every goal copies the same clauses as givens (compared by their words). |
| Whole circuit | Every goal equals the seed's by `goalCore`: the syntax wires too. |

## Results of 2026-12-04

| Measure | Gold syntax | spaCy syntax |
| --- | --- | --- |
| Checker valid | 14/14 rows | 14/14 rows |
| Kind | 14/14 rows, 21/21 goals | 13/14 rows, 20/21 goals |
| Anaphora | 14/14 rows, 21/21 goals | 13/14 rows, 20/21 goals |
| Givens | 14/14 rows, 21/21 goals | 13/14 rows, 20/21 goals |
| Whole circuit | 14/14 rows, 21/21 goals | 12/14 rows, 18/21 goals |

## The rows that fail with spaCy

| Row | Why |
| --- | --- |
| 11 | spaCy reads "Remind me to call the dentist tomorrow and tell me what time my first meeting is" as one command whose "to" governs both "call…" and "tell…". The two requests are then one task, and the query is lost. A syntax reading, not a goal rule. |
| 9 | Kind, anaphora and givens are right. spaCy adds `attachment=ambiguous` to "in two sentences", so the circuits differ from the seed's in that key. |

## Real sessions: real-sample-1 (2026-12-04)

Run: `node tests/benchmark/semantic-goal/real-sample.mjs <label>`. Outputs go to `.local-data/semantic-goal/real-sample-1/`
(not in git): the sample, the goals written, the counts and 60 goals laid out for reading. Every part read by spaCy
is kept in `syntax-cache.jsonl` there, so a run with changed goal rules reads nothing again.

**The sample.** 300 rows of `webmeet-dataset/semantic-goal/real-pending` (the training part; the held-out
`real-pending-eval` was not read), drawn by a fixed SHA-256 rank within four groups:

| Group | Rows |
| --- | --- |
| GSM8K word problems (one text, no context) | 100 |
| WildChat first turns (one text, no context) | 100 |
| OpenAssistant (oasst2), first turn of a conversation | 50 |
| OpenAssistant, a later turn (the earlier user turns are the context) | 50 |

Syntax: the spaCy reader (`strategies/spacy`, `en_core_web_trf`) on the CPU, one process.

**Read with care.** No judge has read these goals. The counts below need no judgment of meaning. The classes in
"Reading of 60 goals" are the reading of the agent that wrote the rules, not an official judgment; the same agent
then changed rules, so that reading is biased towards the changes.

### Counts

"Before" is the goal-rules strategy and checker of commit `fb150c0`. "After" adds the changes listed under
"Changes". The checker fix alone moves "checker accepts" from 242 to 284 and changes nothing else.

| Measure | Before → after |
| --- | --- |
| Rows where the syntax reader failed on a part | 0 → 0 |
| Goals written | 1,239 → 1,239 (the rules do not change the split into goals) |
| Goals per row | 1: 102 rows, 2: 56, 3: 49, 4: 26, 5: 28, 6 or more: 39 (both) |
| Kinds | info 693 → 693, task 400 → 418, query 131 → 113, material 9 → 9, constraint 6 → 6 |
| GSM8K questions written as query | 21 → 7 (a word problem's question needs its statements: a task) |
| Rows the checker (`validateGoals`) accepts | 242 → 284 of 300 |
| Third-person pronouns in own parts | bound 246, marked unresolved 28, unmarked 3 (both; the bindings changed, see below) |
| Definite phrases ("the X") in own parts | bound 165 → 129, unmarked 418 → 454 |
| Possessive and demonstrative words as dependents ("her brother", "this code") | bound 5 → 17, unmarked 184 → 172 |
| Goals whose content is a fragment (no verb) | 299: bound to an earlier clause 253, unresolved 42, unmarked 4 (both) |
| Material goals | 9; their own parts hold 12, 25, 43, 117, 215, 226, 231, 352 and 405 words |
| Givens per query, task or constraint goal | 0: 287 → 209, 1: 139 → 127, 2: 50 → 57, 3: 26 → 44, 4: 13 → 20, 5: 5 → 24, 6 or more: 17 → 56 |
| Goals with more than 5 givens | 17 → 56 |

"Bound" means the word heads or opens an anaphor of an `anaphora` wire; "unresolved" means the goal lists it as
`unresolved`; "unmarked" means neither. The unmarked pronouns are inside material goals, where nothing is resolved.

**Checker findings, before** (rows with the finding; a row can have several):

| Finding | Rows |
| --- | --- |
| `not-the-syntax-of-its-clause` (own part differs from the syntax circuit of its part) | 57 |
| `uncovered-word` (a word of the input in no goal) | 51 |
| `own-words-not-in-input` (a value of the own part not found in the input) | 49 |
| `copy-not-from-one-sentence` (a copied clause matches no sentence of the session) | 25 |
| `wire-in-own-and-copied-part`, `antecedent-in-own-part` | 2 each |
| `wrong-wire-type` | 1 |

42 of the 58 rejected rows were one checker defect: a clitic written alone in a value ("'s", "’re", "'m") was split
by `wordsOf` into "s", so it never matched the input. Fixed (see "Changes"). **After**, 16 rows are rejected:
`not-the-syntax-of-its-clause` 15, `uncovered-word` 4, `wire-in-own-and-copied-part` 2, `antecedent-in-own-part` 2,
`own-words-not-in-input` 2, `wrong-wire-type` 1. The ones looked at come from the checker's alignment: it places each
value at the earliest free run of the same words, so when a word repeats inside one part ("blue chairs, green chairs,
and white chairs … the green and blue chairs") a goal can take another goal's occurrence. Two rows come from long
pasted lists where material is copied as a given.

**The most frequent reference words left unbound, after** (word, its place, its state: count):

| Word | Count |
| --- | --- |
| her (dependent, unmarked) | 42 |
| his (dependent, unmarked) | 41 |
| this (dependent, unmarked) | 23 |
| their (dependent, unmarked) | 16 |
| one (head, unmarked) | 12 |
| same (dependent, unmarked) | 10 |
| following (dependent, unmarked) | 10 |
| other (dependent, unmarked) | 9 |
| it (pronoun, unresolved) | 9 |
| its (dependent, unmarked) | 8 |
| he (pronoun, unresolved) | 6 |
| these (dependent, unmarked) | 5 |
| that (dependent, unmarked) | 4 |
| them, that (pronoun, unresolved) | 3 each |
| they, this (pronoun, unresolved); it (pronoun, unmarked); such (dependent, unmarked) | 2 each |
| the same, the other, either, both, ones (head, unmarked); herself, him, themselves (pronoun, unresolved); them (pronoun, unmarked); those, above (dependent, unmarked) | 1 each |

Before the changes "this" (dependent) was 31, "these" 8 and "that" 8.

### Reading of 60 goals

60 goals of the "before" run, 20 per source, drawn by a fixed SHA-256 rank over all goals (so long texts with many
goals are drawn more often: four of the 20 WildChat goals come from one pasted program). Each goal was put in one
class: the first error that a reader of the context and the input would see.

| Class | Before → after |
| --- | --- |
| Plausible | 21 → 26 |
| Wrong split (pasted code, lists, headings or a story read as many goals) | 11 → 11 |
| Missed reference (a reference that has its antecedent in the session left unbound) | 9 → 11 |
| Wrong antecedent | 9 → 5 |
| Wrong kind | 5 → 5 |
| Wrong givens | 4 → 1 |
| Syntax reader error | 1 → 1 |

"After" re-reads only the 15 of the 60 goals whose kind, givens or anaphora changed. By source, before: GSM8K 7
plausible, 4 wrong antecedent, 6 missed reference, 3 wrong givens; WildChat 2 plausible, 11 wrong split, 4 wrong
kind, 2 missed reference, 1 wrong antecedent; OpenAssistant 12 plausible, 4 wrong antecedent, 1 missed reference,
1 wrong givens, 1 wrong kind, 1 syntax reader error.

| Class | Examples (source id: clipped text, what the baseline did) |
| --- | --- |
| Wrong split | WildChat ee8d14f8…: "Optimize the clip by keeping same functionality. code :import os …" — every line of the program is a goal ("import create_final_clip", task). WildChat 4a61a2d2…: "CONSTRAINTS: 1. ~4000 word limit … COMMANDS: 1. Google Search …" — 31 goals, the list items as fragments bound to an earlier clause. WildChat 3a5fda10…: "Translate the value of the following key-value pair … "yes": "Yes", …" — 43 goals. |
| Missed reference | GSM8K train/4459: "Kendall is counting her change." — "her" stays unbound (no wire can hold a possessive dependent). GSM8K train/7009: "Pablo’s mother agrees to pay him one cent for every page he reads." — "him", "he" unresolved; the antecedent is in the same clause. oasst2 a86c6f03…: "Could you produce a short example … to elucidate each of these concepts" — "these concepts" (the four noble truths of the context) unmarked. |
| Wrong antecedent | GSM8K train/6959: "Debelyn had 20 dolls before she gave Andrena 2 dolls." — "she" → Andrena. oasst2 9e0fcc16…: context "write a c++ program that calculates the perimeter of a square", input "Could you rewrite this to be generic?" — "this" → "the perimeter". oasst2 ca6acc6e…: "I have heard people talking about the chess move "en passant", but I don't know what it is" — "it" → "people". Fixed by the changes: GSM8K train/710 "Travis and his brother … They" → "his brother"; GSM8K train/7445 "the next stop" → "the first stop". |
| Wrong kind | WildChat 45908608…: "write a formal letter about the problems in your city and how to solve them" — info (spaCy read the command as a coordination, which the kind rule does not see as an instruction). WildChat 905e99ed…: "The content will go inside H3 heading" — info, a constraint on the request. oasst2 7e08d6f6…: a pasted continuation "due to the inefficient distribution of goods and services." — a fragment that continues the earlier request and becomes a task. |
| Wrong givens | GSM8K train/3630: "How many doors does the company need to buy?" — only the first statement is a given; "Each floor has 6 apartments …" is missing (fixed). oasst2 0cf13b82…: "Please provide me with a list of 10 names … so the city names should reflect that." — the second sentence does not reach the request. |
| Syntax reader error | oasst2 54e3942b…: "What are the most respected and/or recent studies about coffee consumption and whether it's healthy?" — spaCy detaches "whether it's healthy" as a clause of its own, which becomes a goal. |

### Changes

| Change | Effect on the 300 rows |
| --- | --- |
| Checker: a clitic written alone in a value ("'s", "’re") is one word, as in `validateSyntax` (`lib/semantic-goal.mjs`) | Checker accepts 242 → 284 rows. |
| Nominals joined by "and" are one plural candidate antecedent; "or" offers a choice and is not | 6 pronouns of own parts change antecedent, 4 rightly: "Travis and his brother … They" (twice), "MC and Sayori … They", "Steve and Georgia … they buy a dozen". Wrong: "ship all of them" (the pineapples), "Give reasons why these should be mandatory" (the strategies, not "production and consumption"). |
| A definite phrase takes up an earlier nominal with the same head only when its descriptive dependents (all but determiners and possessives) are among the earlier one's | Of the own-part bindings of "the" phrases, about 45 are removed or moved, nearly all wrong ones: "The second rose bush → the first rose bush", "The green chairs → 10 blue chairs", "the next stop → the first stop", "the Christian bible → the bible", "the other two cookies → another 3 cookies", "the largest cow → the smallest cow". Right ones lost: "the city names → 10 names", "the step-by-step recipe → a cooking recipe", "the good candies → 300 candies", "the main video → a video". |
| A demonstrative phrase ("this car", "these shoes") is taken up by the same head rule as "the" | Demonstrative dependents bound 5 → 17: "this car → An old car", "this movie → a movie", "that code → Python code". |
| A question or a request takes as givens the statements made before it in the same text | GSM8K questions written as query 21 → 7; goals with no given 287 → 209; goals with more than 5 givens 17 → 56 (long word problems and pasted texts). |

Each change has a unit test in `tests/semantic-goal.test.mjs`. The word lists name only function words
(determiners, demonstratives, possessive pronouns, "and", "or").

**Not changed, and why:**

| Gap | Why not now |
| --- | --- |
| Possessive pronouns as dependents ("her brother": 107 unmarked "her", "his", "their", "its") | The schema cannot express it: an `anaphora` wire ties a nominal or a clause, and "her" is a value inside the nominal "her brother". Binding the nominal would say that the brother is the woman. Needs a schema decision. |
| An antecedent in the same clause ("Kendall is counting her change", "Pablo’s mother agrees to pay him") | Tried: 23 unresolved pronouns found an antecedent, but the checker rejects an antecedent in the goal's own part (`antecedent-in-own-part`), as the draft says antecedents are copied from where they were stated. Needs a schema decision. |
| "one"-anaphora ("the first one", "which one") | 12 unmarked "one" heads in 300 rows, most of them "one of the cookies" (a part, not an anaphor). Too rare here to tune. |
| A repeated predicate as a cue ("My laptop is slow … Why is it slow?") | Not seen in the 60 goals read; would need a measure of its own. |
| Pasted programs, lists, headings and stories read as many goals | The most frequent failure on WildChat (11 of 20 goals). Material is recognised only after an instruction that ends with a colon. A general rule needs the layout parts (code blocks, list items) of the syntax reader and a decision on question 6 of the docs ("where does supplied material end"). |
