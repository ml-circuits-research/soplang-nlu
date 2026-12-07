# Semantic-goal layer: measurements of the rules baseline

This page: how the rules baseline `goal-rules` (`strategies/goal-rules`) does on the 26 seed rows of
`webmeet-dataset/semantic-goal/examples/0001.csv` and on 300 real rows, and the exact list of what the rules cannot
decide. Kind: Reference. The form is described in [docs/semantic-goal](../../../docs/semantic-goal/README.md).

**Read with care.** The seed rows were written by hand, and the rules were written while looking at
them: a high score on the seed shows that general rules reach the examples, not quality. No judge has read the goals
written on real rows; the real-row counts below need no judgment of meaning.

An earlier form (syntax wires kept inside goals, since rejected by the owner) was measured here on 14 seed rows and on the same 300 real rows; those
numbers describe a form that no longer exists and are in the history of this file (commit `34d9487`).

## Benchmark 1: written and judged circuits on held-out rows

100 held-out real rows with written and judged circuits (`webmeet-dataset/semantic-goal/eval/`, origin `benchmark-1`), the judge, the
Smatch-style overlap score and the measurement of this baseline with spaCy and brainVSS syntax:
[docs/results/2026-12-04-semantic-goal-1](../../../docs/results/2026-12-04-semantic-goal-1/README.md). Scripts here:
`sample.mjs` (draws the rows), `write-rows.mjs` (written wires to dataset rows, checked), `judge.mjs` with
`judge-rules.md` (Codex judge), `overlap.mjs` (the score), `run-baseline.mjs` (read, goals, score).

## How the baseline works

| Pass | File | What it does |
| --- | --- | --- |
| Cut | `pieces.mjs` | Cuts a message into sentences and attachments (colon after "the following"/"this", code block, quotation, list after a colon, long block next to an instruction that says "this"/"it"). |
| 1 | `clauses.mjs` | Converts each clause by itself: grammar removed, roles, base forms. |
| 2 | `references.mjs` | Binds pronouns, "the X", "one", names, attachments and fragments within the text and the session. |
| 3 | `links.mjs` | Gives the types of wires and the links: `given`, `depends`, standing constraints, the topic of an expressive. |
| 3 | `acts.mjs`, `session-rules.mjs` | The 14 types beyond the first six by cue words and position; the session rules: an answer fills the open question, a correction replaces a value, agreement attaches to the last proposal, "and …" re-uses the last request. |
| Session | `lib/goal-session.mjs` | The session and its entity registry: every thing mentioned keeps one id across turns, with number, person or group, gender and where it was said. |
| Write | `write.mjs` | Writes each goal circuit. |

Every word list and decision table is a SOP file under `lexicon/en.goal/` (function words, auxiliaries, linking
words, runs such as "at most", common verbs, the mood, kind and thing tables), read by one generic reader in
`lib/goal-words.mjs`. Base forms: the verb lemmas of `lexicon/en.valency`, the lemma list of its `pos.sop`, and the
irregular forms and number words of `lexicon/en.forms` (copied from sop-knowledge-worlds by `import.mjs` there).

Every choice among several possibilities is made in one function, `decide()` of `decisions.mjs`, which logs the kind
of decision, the candidates and the choice. Those logs are the input for the trained scorer that comes next.

## The judged circuits and the measuring tools

Every goal circuit the local judge reads and every reference decision it checks is one line of the dataset's store
`webmeet-dataset/semantic-goal/verdicts/` (run <run>) (format in its README), written through
`judged-store.mjs`; nothing of the kind is kept in soplang-nlu. `local-wire-judge.mjs` (wires and references) and
`convert-types.mjs judge` write there; `loss-report.mjs` reads the verdicts of a baseline there (by text and circuit,
under the judge's rules named by `judge-rules.mjs`); `measure-step.sh` runs one step; a one-off tool (in git history) moved the
verdicts of 2026-12-07 there; `mine-types.mjs` finds real turns for the types with no label yet; `append-train.mjs
--store <run>` adds rows whose every goal the store accepts.

`run-official.mjs` is the official semantic-goal benchmark (a fresh 10% of the held-out real pool each run, brainVSS
syntax, the rules, the judging scheme label / reuse / local Qwen / DeepSeek once, accepted circuits published to the
column `accepted_goals` of their rows); how it works: [docs/semantic-goal](../../../docs/semantic-goal/README.md#official-semantic-goal-benchmark).
`local-wire-judge.mjs wires --engine deepseek` is its DeepSeek step (records with `appeal: true`).

**Colab annotation (2026-12-07).** `colab-prepare.mjs` draws 1,000 rows of the same held-out pool (seed
`colab-sg-2026-12-07`) and writes them with the writer prompt of `write-goals.mjs` (`head()`, one row per request, a
form checklist) into `webmeet-dataset/semantic-goal/colab/`, where a notebook runs the local Qwen model on a
Colab GPU (how to run it: the README there). `import-colab.mjs <semantic-goal-colab.csv> [--out checked.jsonl]` checks
the CSV the owner sends back with `checkForm` and `validateGoals` and reports the parse rate; judging comes after.

## Seed: 26 rows, 41 circuits

Run: `node tests/benchmark/semantic-goal/seed.mjs`. Syntax: the spaCy reader (`en_core_web_trf`, CPU), its circuits
kept in `tests/fixtures/semantic-goal/seed-syntax.sop` (written by `read-seed-syntax.mjs` beside it).

| Measure | Result |
| --- | --- |
| Circuits written exactly (equal `goalCore`) | 34 of 41 |
| Rows whose goals the checker accepts | 26 of 26 |
| Rows with the seed's number of goals | 25 of 26 (row 11: 2 goals for 3) |

The 7 circuits that differ, by cause:

| Cause | Circuits | Seed | Rules |
| --- | --- | --- | --- |
| "in" + a place: the role needs to know the noun | 3 (rows 1, 2, 12) | `location="Rome"`, `location="Paris"` | `in="Rome"`, `in="Paris"` (undecided, as "in February", "in Romanian", "in two sentences" in the seed itself) |
| "for" + an amount of time: the role needs to know the noun | 2 (row 4, goals 2 and 3) | `duration=$i1` ("for 3 hours") | `for=$i1` (undecided, as "for babysitting", "for my daughter") |
| Two requests joined under one "to" | 2 (row 11, goals 2 and 3) | "Remind me to call the dentist tomorrow" and "tell me what time my first meeting is" as two goals | spaCy reads "to" as governing both "call…" and "tell…"; the rules write `remind theme=$t1 theme=$t2`, one goal. Grammar allows both readings: only meaning separates them. |

No difference comes from a reference, a type, a tense, a base form or a link: those 34 circuits are equal in all keys.

## Real rows: real-sample-1 (300 rows)

Run: `node tests/benchmark/semantic-goal/real-sample.mjs [label]`. It reads nothing with a syntax reader: every part
comes from the syntax cache of the earlier-form run (`$SOP_NLU_LOCAL_DATA/semantic-goal/real-sample-1/syntax-cache.jsonl`, spaCy on
the CPU). Outputs (not in git): `goals.<label>.jsonl`, `counts.<label>.json`, `reading.<label>.md`.

Sample: 100 GSM8K word problems, 100 WildChat first turns, 50 OpenAssistant first turns, 50 OpenAssistant later turns
(the earlier user turns are the context), drawn from `webmeet-dataset/semantic-goal/train` by a fixed SHA-256
rank. The held-out rows (`semantic-goal/eval/`) were not read.

### What was written (2026-12-04; data label `draft1`)

| Measure | Count |
| --- | --- |
| Rows with a part missing from the cache (the new cut makes pieces the earlier run never read; not read now) | 23 rows, 65 parts |
| Rows where the strategy failed | 0 |
| Goals written | 1,024 (1 goal: 96 rows, 2: 62, 3: 47, 4: 27, 5: 29, 6 or more: 39) |
| Goal types | info 536, task 234, query 114, attachment 104, expressive 27, constraint 9 |
| By source | GSM8K: info 313, task 85, query 16, attachment 1. WildChat: info 175, task 108, attachment 99, query 24, expressive 11, constraint 8. OpenAssistant: query 74, info 48, task 41, expressive 16, attachment 4, constraint 1 |
| Wires of the goals themselves (copies of linked goals not counted) | 3,130: info 1,451, query 829, task 695, attachment 110, expressive 27, constraint 18 |
| Requests (query, task) by number of givens | 0: 157, 1: 52, 2: 58, 3: 18, 4: 23, 5: 14, 6 or more: 26 |
| Goals with `depends` | 24 |
| Attachments | 110 attachment wires, 104 attachment goals; 98 of them named by no phrase (no `concept`); named: story 4, pair 3, guideline 3, error 2 |

### Checker findings

| Finding | Rows (of 300) | Findings |
| --- | --- | --- |
| Rows the checker accepts | 196 (GSM8K 68, WildChat 57, OpenAssistant 71) | |
| `content-word-missing`: a content word of the input in no goal | 76 | 270 |
| `grammar-word-unaccounted`: a grammar word that became nothing its row allows | 51 | 75 |
| `vague-word`: "the", "can", "that", "you", "how", "why" as a value | 7 | 11 |
| `invented-word`: a value that is no base form of a word of the session | 3 | 3 |
| `empty-wire`, `goal-referred` (form) | 1 each | 8, 1 |

On the 277 rows read whole, the checker accepts 195; `content-word-missing` falls to 54 rows and 140 findings. The
words most often lost there: "based" ("based on": the marker is read by "on"), "get", "against", numbers inside
measures ("5", "12"), "up", "including", "minus", "whereas", "due" (linking words with no row). The rest are single
cases: words in syntax cycles, in fragments without a goal, or in pieces the syntax reader read as code. Grammar words left unaccounted: "in" 8, "out" 6, "has" 5, "as" 5, "like" 5,
"off" 4, "with" 4, "if" 4, "I" 4 (in clauses the rules lost).

### Undecided linking words

Of 3,833 role keys on the wires of the goals, **712 (18.6%) are a linking word kept as its own key** because its
role is not decided:

| Linking word | Keys |
| --- | --- |
| in | 158 |
| for | 128 |
| of | 100 |
| on | 68 |
| with | 52 |
| at | 39 |
| as | 37 |
| than | 20 |
| after | 17 |
| by | 16 |
| per, between | 15 each |
| like | 9 |
| while | 8 |
| before | 7 |
| over | 5 |
| within | 4 |
| since, through, around, against | 2 each |
| above, throughout, inside, until, across, without | 1 each |

The decided roles: theme 1,176, agent 1,004, possessor 381, manner 156, destination 90, recipient 73, purpose 71,
source 50, condition 48, topic 37, time 19, cause 10, frequency 4, location 2.

### References

| Measure | Count |
| --- | --- |
| Pronoun decisions in the inputs | 306 |
| Pronouns with no candidate: written as a query for the word (`concept="it"`) | 9 pronouns; 11 such query wires in the goals ("it" 3, "their" 2, "themselves" 2, "herself", "she", "this", "that" 1 each) |
| "the X" / "this X" taking up an earlier thing | 107 |
| "one" copying an earlier thing | 7 |

## What the rules cannot decide

The decision points logged by `decide()` in the inputs of the 300 rows. "Candidates" is the size of the set the rules
chose from; a decision with more than one candidate is a choice a trained scorer should make.

| Decision | Decisions | More than one candidate | Candidate-set sizes (0 / 1 / 2 / 3 / 4 / 5 / 6+) | What the rules choose now |
| --- | --- | --- | --- | --- |
| `linking-role`: the role of a linking word whose rows leave several | 657 | 621 | 0 / 36 / 96 / 53 / 191 / 15 / 266 | The word itself as a key (undecided), or, when the schema has no key for it, its first possible role |
| `reference`: which earlier thing a pronoun means | 306 | 259 | 9 / 38 / 36 / 33 / 31 / 28 / 131 | The heaviest by role, distance, person cue and parallel predicate (Lappin and Leass) |
| `bearing`: which earlier user statements bear on a request (`given`) | 348 | 107 | 175 / 66 / 44 / 17 / 19 / 8 / 19 | Statements sharing a thing with the request or with each other, plus all statements before it in the same text |
| `fragment`: which earlier goal a fragment continues | 114 | 6 | 106 / 2 / 4 / 1 / 0 / 0 / 1 | The latest; with none, the fragment's thing is a goal by itself |
| `definite`: which earlier thing "the X" takes up | 107 | 15 | 0 / 92 / 10 / 1 / 2 / 1 / 1 | The latest with the same concept and no description of its own that the earlier one lacks |
| `attachment-target`: which phrase names an attachment | 104 | 0 | 98 / 6 / 0 / 0 / 0 / 0 / 0 | The nearest pointing or demonstrative phrase; none in 98 cases |
| `expressive-topic`: what an expressive is about | 27 | 9 | 14 / 4 / 6 / 2 / 0 / 0 / 1 | The latest goal of an earlier request |
| `one-anaphora`: which thing "the last one" copies | 7 | 4 | 0 / 3 / 0 / 1 / 0 / 1 / 2 | The latest thing with a concept |

Other things the rules do not decide, counted but not chosen among candidates (`strategyStats` in the counts file):

| Gap | Count | What the rules do |
| --- | --- | --- |
| Adverbs that are no time word, question word or function word | 152 | Written as `manner` without checking that they are one |
| Relative clauses ("the box she wants to fill") | 114 | The clause is a `property` wire of the thing; the place of the thing inside the clause (the gap) is not filled |
| New or plural nouns that no lemma list knows (euro, dinosaur) | 70 | Base form by the plain regular ending, unverified; 5 such verb forms |
| Grammar words read by spaCy as describing words of a noun | 68 | Dropped |
| Fragments with nothing earlier to continue and no thing | 33 | Dropped |
| Particles of phrasal verbs ("go back", "pick up") | 27 | Dropped: the concept keeps one word |
| Syntax circuits where a wire holds itself through a relation | 23 | The cycle is cut |
| Two clauses under one linking word ("to call … and tell …") | 21 | Both in the same role: one goal |
| Heads of several words that are no name | 20 | Last word as concept, the others as descriptions |
| Repeated values of a one-value key | 15 | The first is kept |
| "be" with no description, a modal with no verb | 21 | A wire with no concept |
| Linking words with no row and no schema key ("including", "minus", "whereas", "versus", "due") | 13 | Dropped |
| Numbers that are not whole ("1/4", ".50") | 7 | Written as a `property` word |
| "how" + a describing word ("how old") | 7 | `manner=asked`, the describing word kept as manner |

## Changes in this version

| Change | Why |
| --- | --- |
| Checker, session and baseline rewritten to the current form | The owner's form: no syntax wire in the goal, references decided, grammar removed. |
| Word and decision tables moved to `lexicon/en.goal/*.sop` | Owner's direction: a decision table read by a small engine, not rules spread through the code. |
| Three named passes, one `decide()` with a log | The logged decision points are what a trained scorer replaces. |
