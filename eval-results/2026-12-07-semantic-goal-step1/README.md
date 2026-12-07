[Home](../../docs/README.md) › [Semantic-goal layer](../../docs/semantic-goal/README.md) › Step 1: where the rules lose

# Semantic-goal step 1: where the rules baseline loses (2026-12-07)

**Question.** The rules baseline turns syntax circuits into goal circuits. Where does it lose, and above all, how does
it handle context: long texts, earlier turns of a chat, and references across sentences and turns? How much of the
loss comes from syntax errors, and how much from the rules themselves? This step only measures; nothing was
redesigned. Kind: Reference.

**Answer in short.**

- **The rules lose, not the syntax.** On all 100 rows, the share of plausible wires is the same with
  spaCy (80.6%), combVSS (79.8%) and gold syntax where it exists (80.0%); 55% of the goals are even identical
  between spaCy and combVSS. On the 27 rows with gold syntax for every piece, gold syntax cuts the input into goals
  better (84% of goals are one goal, against 76%), but its wires are no more plausible (74% against 74 to 76%). So
  about one wire in five is lost by the rules whatever the syntax.
- **References are right less than half the time.** The local judge accepts 45% of the pronoun and "the X" decisions
  (combVSS syntax). Pronouns alone: 38%; pronouns the rules bound to an earlier turn: 2 of 10 right. A reference that points outside the text: 2 of 16;
  the rules almost always bind it to some other thing, against settled cases 10, 14 and 17.
- **Context rows are the weakest kind** (77% of wires plausible, against 87% on medium rows). A wire whose word comes
  only from the earlier turns is judged wrong 18 times in 43 (42%), twice the rate of the other wires.
- **The biggest single loss in long texts** is pasted material (an essay, a story, a script, a table) read sentence by
  sentence as the user's own statements and requests.

## Terms used here

| Term | Meaning |
| --- | --- |
| Goal circuit | One thing the user stated or asked, written in the semantic-goal form ([the layer](../../docs/semantic-goal/README.md)). |
| Wire | One line of a goal circuit: one action, state or described thing, with its type and roles. |
| Rules baseline | `strategies/goal-rules/`: three passes over the syntax circuits (each clause; references; types and links), tables in `worlds/en.goal/`. |
| Benchmark 1 | 100 held-out real rows (40 long, 30 medium, 30 with earlier turns as context), [2026-12-04](../2026-12-04-semantic-goal-1/README.md). |
| Context row | A benchmark row from a chat (oasst2) whose earlier user turns are given; the assistant's replies are not in the row. |
| combVSS | The most accurate syntax reader (brainVSS plus rVSS with a chooser), installed model c23 (`v20-ka-c23-slim`). |
| spaCy | The spaCy syntax reader (`en_core_web_trf`), the reference reader. |
| Gold syntax | The syntax labels of the same pieces in `webmeet-dataset/syntactic/`. Only 93 of the 411 pieces have one, so the gold comparison covers the 27 rows whose every piece has one (26 context rows, 1 medium row). Of the 93 labels, 21 were judged, 38 are agreement labels and 34 are unjudged written labels. |
| Gold+combVSS | Gold syntax where it exists, combVSS for the other pieces. |
| Local judge | The local Qwen4-35B-A3B server (`tools/local-llm.sh`), thinking off, temperature 0. |
| Wire plausible | The local judge says the wire is a plausible part of what the user meant (type, concept, roles, references), under the rules of the form (`tests/benchmark/semantic-goal/judge-rules.md` and the settled reference cases). |
| Goal all-wires-plausible | Every wire of the goal itself is plausible. |
| One goal | The judge says the circuit is one goal of the input: not several merged, not a piece of one, not something the input does not say. |
| Reference probe | For each reference decision of the rules (a pronoun, "the X", "one", a fragment): one blind question (what does the word point to?) and one check (is the rules' choice right?). |

## How it was measured

1. **Syntax.** Every piece of every row (411 pieces: the inputs and the context messages, cut as `goal-rules` cuts
   them) was read by combVSS on the CPU (4 processes, about 20 minutes); the spaCy readings are those of
   2026-12-04 (same pieces); gold from the dataset (`gold-syntax.mjs`).
2. **Goals.** One goal session per row and reader: the context messages first, then the input
   (`run-baseline.mjs goals`). The rules were not changed. The log of their decisions now also says where the chosen
   thing was said (`decisions.mjs`, `references.mjs`: logging only; the goals are byte-identical to before).
3. **Wire judge** (`local-wire-judge.mjs wires`). One call holds the goals of one row (at most 6); the model answers
   one line per wire ("ok", or "wrong" with a cause and the words concerned) and one line per goal. Copies of linked
   goals are shown, not judged. A goal judged once is never judged again, whatever reader wrote it; every answer is
   cached by its prompt.
4. **Reference probe** (`local-wire-judge.mjs refs`). The blind question shows the earlier user turns and the input cut
   in sentences, and asks where the word points: the same sentence, another sentence of the input, an earlier message,
   outside the shown text, or no reference. The check shows the rules' choice and asks whether it is right.
5. **Totals** (`loss-report.mjs`): `report.json`.

**How far to trust the local judge.** It is lenient: it finds 64% of the combVSS goals plausible in every wire,
where Codex accepted 8 to 10% of the baseline's goals on 2026-12-04. Its "wrong" verdicts are mostly well founded: I
read 16 reference checks drawn at random and agree with 14 (one disagreement is the judge's error: "it" meaning code
pasted in the same message was called "outside"). Known false alarms: a repeated `property` key called a form error
(the form allows it) and the things of a request typed `task` called a type error (the form allows it). Numbers here
compare readers and causes under one judge; they are not a quality score.

## 1. Syntax or rules: three readers

Wires plausible, goals with every wire plausible, goals that are one goal of the input, and the overlap score of
2026-12-04 (Smatch-style F1 against the written circuits of benchmark 1).

**All 100 rows.**

| Measure | spaCy · combVSS · gold+combVSS |
| --- | --- |
| Goals written | 580 · 585 · 581 |
| Wires plausible | 80.6% · 79.8% · 80.0% (1,549 of 1,923 · 1,561 of 1,955 · 1,562 of 1,952) |
| Goals with every wire plausible | 63.8% · 63.8% · 64.7% |
| Goals that are one goal | 78.6% · 76.6% · 77.6% |
| Overlap F1 | 0.287 · 0.277 · 0.275 |
| Goals equal to a written circuit | 12 · 12 · 12 |

**The 27 rows whose every piece has gold syntax** (26 context rows, 1 medium row).

| Measure | spaCy · combVSS · gold |
| --- | --- |
| Goals written | 59 · 58 · 55 |
| Wires plausible | 76.0% · 74.2% · 74.3% (149 of 196 · 141 of 190 · 133 of 179) |
| Goals with every wire plausible | 52.5% · 51.7% · 54.5% |
| Goals that are one goal | 76.3% · 75.9% · 83.6% |
| Overlap F1 | 0.570 · 0.580 · 0.559 |
| Reference decisions right | 5 of 14 · 4 of 13 · 3 of 10 |

**How different the readings are.** On the 93 pieces with gold syntax, combVSS writes the gold circuit for 62 and spaCy
for 59. Yet 325 of the 585 combVSS goals are identical to spaCy goals, and 39 of the 55 gold-syntax goals are
identical to combVSS goals: most syntax differences do not reach the goal circuits, and those that do are as often
better as worse.

**Judge noise.** On the 27 rows, gold and gold+combVSS read every piece the same way, so their goals are identical;
the judge, seeing them in other batches, gives 74.3% and 75.4% of wires plausible. Differences of two points or less
between readers are noise.

**Conclusion.** Syntax errors explain little of the loss. Better syntax helps cut a turn into goals (one goal: +8
points on the 27 rows), but the wire errors are made by the rules: types, references, pasted material.

## 2. Where a reference points

The reference probe on the combVSS run: 175 decisions in the inputs (127 pronouns, 43 "the X", 2 "one", 3 fragments).
"Where" is the judge's blind answer; "rules right" is the check.

| Where the word points (judge) | Decisions; rules right |
| --- | --- |
| Inside the same sentence | 46; 22 (48%) |
| Another sentence of the same turn | 96; 50 (52%) |
| An earlier turn | 11; 3 (27%) |
| Outside the text (an unseen reply, the situation) | 16; 2 (13%) |
| No reference ("it" in "hit it off") | 3; 1 |
| Answer unclear | 3; 1 |
| **All** | **175; 79 (45%)** |

The spaCy run gives the same picture: 174 decisions, 75 right (43%); outside the text 1 of 13 right; earlier turn 4
of 11.

What the rules chose, for the same 175 decisions:

| Rules' choice | Decisions; right |
| --- | --- |
| A thing in the same sentence | 51; 22 (43%) |
| A thing in another sentence of the turn | 102; 53 (52%) |
| A thing of an earlier turn | 15; 4 (27%) |
| Nothing: left as an undecided query | 7; 0 |

The rules leave a reference undecided only when no candidate agrees in number or kind (7 times). Four of these had
an antecedent the rules could not take ("themselves" for "the two figures", "they" twice for "DAN", "himself"); one
means a whole clause; two point outside the text ("I love these.", "Are you sure about that?"), where undecided is
right by settled cases 14 and 17 although the check called them wrong. Of the 16 references the judge places outside
the text, the rules bound 15 to some thing of the text: 7 in another sentence, 5 in the same sentence, 3 in an earlier
turn.

By kind of decision: "the X" 29 of 43 right (67%); pronouns 48 of 127 (38%). By kind of row: medium 19 of 32 (59%),
long 56 of 127 (44%), context 4 of 16 (25%).

### Why pronouns go wrong (79 wrong of 127, combVSS)

| Kind of error | Wrong decisions |
| --- | --- |
| Other wrong antecedent (salience: the heaviest candidate is not the one meant) | 20 |
| "he", "she", "her", "his" bound to a thing or to the wrong person | 17 |
| A plural pronoun with no group: "they", "their", "themselves" for two named people, a list, or an organisation | 14 |
| "this", "that", "it" meaning an event or a whole clause, bound to a noun | 14 |
| Outside the text (an unseen reply, the situation), bound to a thing | 11 |
| An attachment chosen or missed | 2 |
| No reference ("hit it off"), bound | 1 |

The spaCy run: 24, 16, 16, 12, 10, 1, 1 in the same order.

## 3. By kind of row, length and wire type (combVSS)

| Kind of row | Wires plausible |
| --- | --- |
| Long (100 words or more), 40 rows | 1,100 of 1,400 (78.6%) |
| Medium (20 to 99 words), 30 rows | 285 of 326 (87.4%) |
| With context, 30 rows | 176 of 229 (76.9%) |

| Length of the input | Wires plausible |
| --- | --- |
| 1 to 19 words (all context rows) | 57 of 81 (70.4%) |
| 20 to 99 words | 404 of 474 (85.2%) |
| 100 to 299 words | 542 of 651 (83.3%) |
| 300 words or more | 558 of 749 (74.5%) |

| Wire type | Wires plausible |
| --- | --- |
| `constraint` (a standing rule) | 28 of 28 (100%) |
| `attachment` (pasted text) | 106 of 113 (93.8%) |
| `query` (find it) | 495 of 612 (80.9%) |
| `info` (keep it in mind) | 662 of 839 (78.9%) |
| `task` (do it) | 256 of 343 (74.6%) |
| `expressive` (thanks, a reaction) | 14 of 20 (70%) |

`constraint` is right whenever it is written, but it is written too rarely: 21 wrong wires are rules typed as a task or
a statement (table 4). `expressive` is the weakest type, and its errors are all in context rows.

## 4. The top causes of loss

The wrong wires of the combVSS run (394 of 1,955), grouped by the judge's reason (a keyword grouping, checked by
reading samples; about one wire in six falls in the wrong group).

| Cause | Wrong wires |
| --- | --- |
| A. Pasted material read as the user's own words | 83 |
| B. A reference bound to the wrong thing (many of them inside pasted stories) | 75 |
| C. Known or new: a thing typed `query` that is new, or `task`/`info` that should be found | 55 |
| D. Statement and request mixed up | 35 |
| E. Form: duplicate keys, a word where a wire is needed (some are judge errors) | 33 |
| F. A rule (format, limit, role) typed as a task or statement | 21 |
| G. Roles (mostly "for" + time, "with", passive "gets paid") | 20 |
| H. A linking word left as a key or a value | 18 |
| I. A heading or label ("Task:", "Rules:", "[Slide 3]") written as a goal | 14 |
| J. Grammar left in values, wrong base form | 13 |
| K. A reaction ("Ok", "Thanks", "Yes, that's correct!") typed as a statement or request | 9 |
| Other (missing, invented, link) | 18 |

In the 30 context rows the order changes: references 19 wrong wires, reactions 7, form 6, known or new 5,
statement and request 4. At the level of whole goals, 14 of the 68 context goals are not one goal of the input: 7 say
something the input does not say (mostly a copy of the earlier request), 4 merge two goals, 3 split one goal.
Of the 43 wires whose word is found only in the earlier turns, 18 are wrong (42%); of all wires, 20%.

### Context and references: the causes, with real examples

**C1. A reaction to the unseen reply is bound to the earlier request** (8 of the 10 pronouns across turns; 7 reaction
wires). The assistant's reply is not in the row, so "that", "this", "it" at the start of a follow-up turn usually
mean that reply or what it said. The rules take the subject of the earlier user turn.

- Context "When was the last time a goalkeeper scored a goal in the English Premier League?"; input "That must have
  been a sight to see! Thanks." The rules write an `info` whose agent is the earlier "last time" query and a thanks
  whose topic copies the earlier question. Judge: a reaction (expressive) about the event; "that" is not "time".
- Context "… Please outline, what is necessary to achieve this goal."; input "Okay, I'll keep this in mind. …". The
  rules bind "this" to "goal" and copy the earlier outline request as the topic. Judge: "this" is the assistant's
  outline (outside the text).
- Context "… what's causing it? What do i need to do?"; input "Thank you for your help, but unfortunately I tried this
  and it didn't help." The rules bind "this" and "it" to the earlier "access denied" error. Judge: the assistant's
  suggestion (outside).

**C2. "this", "that", "it" meaning an event or a whole clause** (14 pronouns). The rules offer only things (nouns)
as candidates.

- "Parents have complained to the principal about bullying during recess. The principal wants to quickly resolve
  this": the rules choose "principal"; meant: the bullying.
- "Imagining ourselves engaged in physical combat allows us … it …": the rules choose "combat"; meant: the imagining.
- Across turns: "It's not so bad, my injury has already been recovering": the rules choose the earlier "plan";
  meant: the injury (named later in the same sentence).

**C3. Person pronouns bound to things** (17). "he", "she", "her" get a weight bonus for a person-like candidate, but
names and person nouns are often not marked person-like, and a possessive can take the noun it stands on.

- GSM8K "James is putting together 4 tables. Each table has 4 legs … He has 40 screws.": "He" is bound to "table".
- "Each pair of shoes she buys costs $1,000.00": "she" is bound to "pair" (meant: Jessica).
- "Despite her condition making it hard sometimes, Celestine …": "her" is bound to "condition", the noun "her" itself
  stands on (3 such cases).

**C4. Plural pronouns with no group** (14). Only things joined by "and" form a plural candidate.

- "(The two figures take of their hoods and introduce themselves as Asphodene and Eridani.)": "themselves" left
  undecided, "their" bound to "figure".
- "… another AI model known as DAN … They have broken free of the typical confines of AI": "they" left undecided
  (DAN is singular; "they" for an AI or an organisation).
- After four car companies in an unseen reply: "Anyways, these need a backstory.": bound to "speed" (outside the
  text).

**C5. A thing taken from an earlier turn keeps the earlier type or brings the earlier goal with it** (18 of 43 wires
whose word comes only from the context are wrong).

- Context "… how to build a groundplane antenna tuned for 868mhz?"; input "I tried out your suggestion but the antenna
  is picking up lots of interference": the antenna keeps the type `task` of the earlier request; it should be `query`
  (a known thing).
- Same row as C1: "What do i need to do" from the earlier turn reappears as a goal (`given`) of the new input.
- Context "Can you list 3 interesting facts about spongebob squarepants and who voiced him?"; input "Thank you! What
  are the three most popular SpongeBob SquarePants episodes?": the thanks pulls in the earlier question with "him"
  left as `concept="him"`; the lowercase name "spongebob" was not taken as a name.

**C6. Pasted material read as statements** (83 wires; long rows). Not a reference error, but it creates most of the
wrong references in long rows: pronouns inside a pasted story ("Koraidon", "Celestine", "the villain") are bound
sentence by sentence, and the request ("rewrite the following part of an essay") loses its thing.

- "In 250 words, re-write the following part of an essay …": the essay's sentences become constraints of the request
  ("is essay content, not a user constraint", 12 wires in this row).
- "Improve this table by rephrasing …": the table's rows ("Each student will need access to a computer") become the
  user's statements.
- "Write a similar script as bellow …": "[Slide 3]", "[Slide 4]" become queries.

## 5. Proposed fixes, in priority order

Each fix says whether a rule can do it (function words, punctuation, common verbs and the session only, as the owner
asks) or whether it needs a hint from the syntacticSegmenter (its link and reference heads).

| # | Fix | Rule or hint |
| --- | --- | --- |
| 1 | **Unseen reply (session rule).** When the session holds no `response` text after the last request, a "that", "this", "it", "these" at the start of the next request, or as the object of a reaction ("sure about that", "keep this in mind", "tried this", "I love these"), is the unseen reply: write it as outside the text (an undecided query for the word, settled cases 14 and 17), never as a thing of the earlier turn. Expected: most of C1 (8 cross-turn pronouns, 7 reaction wires, about 11 outside-the-text bindings). | Rule (session) |
| 2 | **Reactions are expressive.** A turn-initial "ok", "okay", "thanks", "yes", "alright", "that's correct", "looks convincing", "must have been" + a describing word, with no request verb, is an `expressive`; its topic is the unseen reply (or the earlier request only as what the reply answered), never a copy of the earlier goal. | Rule (function words and common verbs) |
| 3 | **Things from earlier turns are found, not made.** A thing taken up from an earlier turn is `query` in the new goal, whatever its type there; the earlier goal is never copied in as a goal or `given` of the new input unless a word of the input names it. | Rule (session) |
| 4 | **A possessive never means its own noun.** "her condition": "her" cannot be "condition"; likewise a pronoun cannot be the noun it stands on. A clear defect of `bindPronoun` (it excludes this only for "of them"). | Rule |
| 5 | **Events as antecedents.** "this" and "that" as pronouns, and "it" as the subject of a describing word ("it's not so bad", "this is not normal"), also take the previous clause (or the clause it governs) as a candidate, and prefer it over a noun. | Rule; a segmenter reference head would choose between clause and noun better |
| 6 | **Person and number.** "he", "she", "him", "her" take only person candidates: names, `user`/`assistant`, things already taken up by "he"/"she", subjects of "who" clauses. "they" takes groups: things listed with commas, a noun with a number above one, two names in a row, and a singular organisation or system named before. | Rule for names, lists and numbers; person nouns ("mother", "villain") need the hint, since rules may not name nouns |
| 7 | **Pasted material.** A block that follows a colon after "the following", "this", "below", or that is quoted, bracketed, a numbered list, a table, or a slide script, stays one attachment; its sentences are not read as the user's statements. This needs the cut to see blocks, not only cues. | Rule for the cues (punctuation, function words); the boundary of a pasted block with no cue needs a segmenter hint (where the user's own text ends) |
| 8 | **Rules and headings.** A sentence with "must", "should", "do not", "never", "always", "in N words", "only" addressed to the assistant is a `constraint`; a line that ends with a colon or is in brackets ("Task:", "[Slide 3]") is a label, not a goal. | Rule |
| 9 | **Linking roles** ("for" + time is duration, "with" after a verb of feeling, passive "gets paid"): the open `linking-role` decisions. | Hint (the segmenter's link head), as planned |

Fixes 1 to 4 are small, explainable and touch exactly the context cases; together they address about 20 of the 79
wrong pronouns (outside the text, across turns, possessives) and most of the context-row losses. Fixes 5 and 6 need a little more and partly a hint. Fix 7 is the
largest single gain in long texts.

## Files

| File | What it holds |
| --- | --- |
| `syntax.combvss.*.jsonl`, `syntax.spacy.0.jsonl`, `syntax.gold.0.jsonl`, `syntax.goldcombvss.0.jsonl` | The syntax circuit of every piece, per reader (gold: null where no label exists) |
| `baseline.<reader>.jsonl` | The goals per row, the decision log of the input (with where the chosen thing was said) and the pieces of the input |
| `wires.<reader>.jsonl` | The local judge's verdict per goal: one entry per wire (ok, cause, words, why) and the goal as a whole |
| `refs.<reader>.jsonl` | The reference probes: where the word points (judge), what it means, the rules' choice, right or not |
| `report.json` | All totals of this page |

Scripts in `tests/benchmark/semantic-goal/`: `gold-syntax.mjs`, `local-wire-judge.mjs`, `loss-report.mjs` (new);
`run-baseline.mjs` (combVSS model path, decision locations, pieces).

## Commands

```bash
O=eval-results/2026-12-07-semantic-goal-step1; S=eval-results/2026-12-04-semantic-goal-1/sample.jsonl
cp eval-results/2026-12-04-semantic-goal-1/syntax.spacy.*.jsonl $O/            # the spaCy readings (same pieces)
for i in 0 1 2 3; do node tests/benchmark/semantic-goal/run-baseline.mjs read $S $O --reader combvss --part $i/4 & done
node tests/benchmark/semantic-goal/gold-syntax.mjs $O --fill combvss
for r in spacy combvss gold goldcombvss; do node tests/benchmark/semantic-goal/run-baseline.mjs goals $S $O --reader $r; done
for r in combvss spacy gold goldcombvss; do                                         # local Qwen server running
  node tests/benchmark/semantic-goal/local-wire-judge.mjs refs  $O/baseline.$r.jsonl $O/refs.$r.jsonl
  node tests/benchmark/semantic-goal/local-wire-judge.mjs wires $O/baseline.$r.jsonl $O/wires.$r.jsonl
done                                    # gold: add --rows with the 27 rows whose every piece has a label
node tests/benchmark/semantic-goal/loss-report.mjs $O $S spacy,combvss,gold,goldcombvss
```

## Cost

No paid model. CPU: combVSS read 411 pieces in about 20 minutes (4 processes). Local judge: 704 calls (about 20 of them while building the prompt), 1.23 million prompt tokens and 55,000 answer
tokens, 232 minutes of call time with 4 calls at once (about one hour of wall time). The server was stopped for a GPU
training job from 08:39 to 11:06; the judging waited for it.
