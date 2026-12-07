# Semantic-goal benchmark 1 · 100 held-out real rows

This folder: the first benchmark of the semantic-goal layer (draft 1, [specification](../../docs/semantic-goal/README.md)):
100 real rows with goal circuits written and judged, and the measurement of the rules baseline `goal-rules` on them.
The rows were in `webmeet-dataset/semantic-goal/benchmark-1/0001.csv` (held out: evaluation only); since 2026-12-07 they are the rows of `webmeet-dataset/semantic-goal/eval/<source>/` with origin `benchmark-1`, and the commands below are as run then. Kind: Reference.

**Read with care.** The circuits were written by Claude Opus (the coordinator and parallel helpers working from the
same specification and notes), not by people. The judge is one language model (Codex `gpt-6.2-sol`, medium effort),
run once on the first writing and once more on the rows that were corrected. "Accepted" means that this judge found the
goal plausible under a compact statement of the rules (`tests/benchmark/semantic-goal/judge-rules.md`); it is the
final criterion of this layer, not a proof. Nothing of the baseline was tuned on these rows.

## The rows

Drawn by `tests/benchmark/semantic-goal/sample.mjs` (fixed salt `semantic-goal-benchmark-v1`; SHA-256 rank; sources
take turns; a copy of a text template ranks after every other text; rows with a credential or contact details and rows
whose input is in `real-pending/` are left out; a later batch skips every input of a `benchmark-*` folder).

| Kind | Rows by source |
| --- | --- |
| Long (100 words or more), 40 | WildChat 25, MT-Bench 9, IFEval-transfer 3, oasst2 3; 15 rows of 300 words or more (all WildChat; 4 of them one "Midjourney prompt generator" template, the pool holds only 12 different texts of that length) |
| Medium (20 to 99 words), 30 | 5 each from WildChat, MT-Bench, IFEval, IFEval-transfer, oasst2, GSM8K |
| With context, 30 | oasst2 (`real-pending-eval`), one row per conversation; the context holds the earlier user turns only (the source has no assistant replies in it) |

The 1,600-turn pool has only 116 long rows outside ARC, so a second batch of 900 cannot keep this share of long
inputs: its quotas must change (`--long`, `--very-long`, `--medium`, `--context`).

## The written circuits and the judge

| Measure | First writing | After one correction |
| --- | --- | --- |
| Goals | 483 | 479 |
| Goals the judge accepts | 293 (60.7%) | 376 (78.5%) |
| Rows judged complete (all goals there, none extra) | 33 | 59 |
| Rows the checker (`validateGoals`) accepts | 46 | 44 |
| Rejections by cause | missing 57, reference 42, type 41, link 13, role 11, form 10, split 8, grammar 6, merged 2 | missing 34, type 22, reference 16, form 13, grammar 5, role 5, split 4, invented 2, link 2 |

Accepted goals by kind of row (final): long 257 of 320, medium 75 of 96, with context 44 of 63.

The correction pass read every rejection; it changed the circuits it agreed with (60 rows) and kept 25 circuits with a
written reason (the "writer" field in `written-status.jsonl`). 103 goals stay disputed: 23 with a kept reason, the
others corrected once and still rejected. Most checker findings left are words the checker's tables do not place
(listed below); they are not errors of the form.

## The rules baseline

`goal-rules` with a session per row: the context messages sent first with their roles, then the input as a request.
Syntax: the spaCy reader (`en_core_web_trf`, CPU) and brainVSS (`v11-ka-c9-slim`, CPU), one reading per piece, 411
pieces each, every piece read (no missing circuit). No crash; nothing was changed in the strategy or its tables.

| Measure | spaCy | brainVSS |
| --- | --- | --- |
| Goals written by the baseline (written circuits: 479) | 580 | 589 |
| Goals whose core (`goalCore`) equals a written circuit | 14 | 13 |
| Overlap in the manner of Smatch: precision / recall / F1 over all triples | 0.262 / 0.322 / 0.289 | 0.235 / 0.308 / 0.267 |
| Mean F1 of a row | 0.455 | 0.440 |
| Goals the judge accepts | 59 of 580 (10.2%) | 49 of 589 (8.3%) |
| Rows judged complete | 2 | 2 |
| Rejections by cause | type 156, split 107, reference 86, role 49, missing 37, link 32, form 20, invented 13, grammar 12, merged 9 | split 138, type 137, reference 86, role 49, missing 41, merged 24, link 23, invented 17, grammar 16, form 9 |
| Undecided linking words kept as keys / all role keys of the goals | 420 / 2,212 (19.0%) | 393 / 2,088 (18.8%) |

By kind of row (spaCy): long, 418 goals for 320 written, 4 equal cores, 32 accepted, mean row F1 0.286; medium, 94 for
96, 5 equal, 15 accepted, 0.542; with context, 68 for 63, 5 equal, 12 accepted, 0.592. brainVSS: long 4 / 28 / 0.275;
medium 5 / 13 / 0.538; with context 4 / 8 / 0.563.

The overlap score (`tests/benchmark/semantic-goal/overlap.mjs`, tested in `tests/semantic-goal-overlap.test.mjs`)
reads a circuit as triples (wire, key, value): one type triple per wire, one triple per word, number or atom value, one
per reference; a row is the union of its goal circuits. The alignment of wires is found by hill climbing from a greedy
start and four seeded random starts (rows with more than 2,500 wire pairs: the greedy start only), so it is a lower
bound of the best alignment, as in Smatch.

### Decision points logged in the inputs

"More than one" counts the decisions where the rules chose among several candidates (what a trained scorer would make).

| Decision | spaCy: decisions (more than one candidate) | brainVSS |
| --- | --- | --- |
| `linking-role`: the role of a linking word | 352 (334) | 365 (347) |
| `bearing`: which statements bear on a request | 151 (49) | 160 (57) |
| `reference`: what a pronoun means | 137 (119) | 136 (119) |
| `attachment-target`: what phrase names an attachment | 91 (0) | 91 (0) |
| `fragment`: which goal a fragment continues | 84 (1) | 85 (2) |
| `definite`: which earlier thing "the X" takes up | 40 (3) | 41 (5) |
| `expressive-topic` | 20 (6) | 33 (8) |
| `one-anaphora` | 2 (2) | 2 (2) |

### Why the baseline fails: 30 rejected goals (spaCy)

30 rejected goals, one per row, drawn by SHA-256 rank (`cause-sample` salt). For each, the input, the baseline goal,
the syntax circuit of its piece and the written goals were read. **27 of 30 are wrong decisions of the semantic step,
3 are errors already in the syntax circuit.** Of the 27: attachment boundary 13, type 5, reference 4, link 2, goal cut
2, role 1. No case where the judge was clearly wrong; row 26 was not checked against its piece.

| # | Input (first 8 words) | Baseline goal (short) | Syntax or decision | Cause in plain words |
| --- | --- | --- | --- | --- |
| 1 | "What is a name that people call God?" | task separate responses with 6 asterisks | Decision: type | A format rule ("Separate the responses with…") typed as a task instead of a constraint. |
| 2 | "Given the following data, identify the company with" | task provide CEO name, depends identify | Decision: link | The copied goal in `depends` keeps its own `given` link; a copy must carry no links. |
| 3 | "(Terraria - a land of adventure, mystery, and" | info Terraria land of adventure | Decision: attachment boundary | A pasted story with no cue is read sentence by sentence as statements, not kept as one attachment. |
| 4 | "Looks convincing but given the fact that I" | info look convincing | Decision: reference | The thing that looks convincing (the earlier Russian answer) is not filled in; the subject was left out. |
| 5 | "As a prompt generator for a generative AI" | task follow the guidelines (attachment) | Decision: type | "Follow these guidelines" is a standing rule, typed as a task. |
| 6 | "A new subdivided township is proposed to have" | task calculate peak wet weather flow | Decision: link | The later calculation needs the earlier one's result; no `depends` is written. |
| 7 | "does the company "business made simple" offer a" | info do: offer + how much, one goal | Syntax | spaCy makes "does" the main verb and the quoted name the subject of "offer"; the yes-no question and the price question end up merged. |
| 8 | "As a video script visualiser, your job is" | attachment of the opening instructions | Decision: attachment boundary | The instructions before "here is example" are swallowed into an attachment instead of read as rules. |
| 9 | "A builder works for 4 weeks every month" | query pay: agent builder, recipient 50 | Decision: role | "gets paid" is not handled as a passive: the builder becomes the payer and $50 the recipient. |
| 10 | "I am thinking of a number. Multiply it" | query original number | Decision: type | A question to be worked out from the given steps is typed query, not task; the multiply/add steps are lost. |
| 11 | "I used your code: lookback = 10080 quantity" | constraint print, agent = code attachment | Decision: type | The user's report of what the code prints is typed as a constraint instead of a statement. |
| 12 | "please rewrite the next paragraph " Obtained data" | task rewrite paragraph with 60 property words | Decision: attachment boundary | The quoted paragraph is not cut out as an attachment; its words become property values of "paragraph". |
| 13 | "CONSTRAINTS: 1. ~4000 word limit for memory. Your" | attachment of a whole rules section | Decision: attachment boundary | The numbered rules and command list are kept as one attachment; the rules in it are never read. |
| 14 | "Using track components available in Scalextric, design an" | task design, manner available, in Scalextric | Syntax | spaCy attaches "available" and "in Scalextric" to "design" instead of to "components". |
| 15 | "Are you sure about that? I don't think" | info appear: concept time, property relic | Decision: attachment boundary | The quoted lyric is cut into words (time, relic) instead of kept whole as an attachment. |
| 16 | "Read the below passage carefully and answer the" | attachment passage | Decision: attachment boundary | The attachment runs on past the passage and takes in the question that should be a request. |
| 17 | "Identify the named entities (people, organizations, locations) mentioned" | info joint venture of Faraday and Daimler | Decision: attachment boundary | A sentence of the pasted article is read as the user's statement instead of staying inside the attachment. |
| 18 | "Jessica makes $2,000.00 a month. She sets 25%" | info make: theme month, recipient 2,000.00 | Syntax | spaCy makes "a month" a second object of "makes"; the rules then put the amount in `recipient` and the month in `theme`. |
| 19 | "Write a similar script as bellow for the" | info name Slide 3 | Decision: attachment boundary | A slide label of the sample script is read as a statement outside the attachment. |
| 20 | "(In the clubroom…) Monika: "Um…where's Natsuki?" Sayori: "Hmm…" | attachment of one line of the scene | Decision: attachment boundary | The pasted scene is cut into many small attachments; one line stands as its own goal. |
| 21 | "In 250 words, re-write the following part of" | task re-write part of essay | Decision: attachment boundary | "the following part" is not bound to the pasted essay attachment; the conditions after "while" are merged in. |
| 22 | "As a prompt generator for a generative AI" | info task of the assistant | Decision: goal cut | The label "Your task:" becomes a goal of its own, cut from the request that follows it. |
| 23 | "In python, make a machine learning moudel to" | info make: model predicts 2 same results | Decision: goal cut | The request and the prohibition are merged into one statement; the "if a new game" condition is lost. |
| 24 | ""The vertical axis is time, the horizontal axis" | info traveler cannot send a signal back | Decision: attachment boundary | The quoted passage is read sentence by sentence as statements instead of one attachment. |
| 25 | "A DVD can be played 1000 times before" | info play: theme "other", 135 times | Decision: reference | "the other" is kept as a word instead of the second of the two DVDs. |
| 26 | "I want you to write me an interesting" | info many on the gender-neutral side | Decision: reference | The sentence's subject (the villain) is lost; "more on the gender-neutral side" has no theme. Not verified against its piece. |
| 27 | "Parents have complained to the principal about bullying" | info want: resolve, theme principal | Decision: reference | "this" (the bullying) is bound to the principal. |
| 28 | "I tried out your suggestion but the antenna" | info pick up interference, antenna typed task | Decision: type | The antenna taken up from the context keeps the type task of the earlier request instead of query. |
| 29 | "Improve this table by rephrasing the writing to" | info make sure data encrypted | Decision: attachment boundary | A sentence inside the pasted table is read as the user's statement. |
| 30 | "CONSTRAINTS: 1. ~4000 word limit for short term" | attachment of the numbered rules | Decision: attachment boundary | The rules block is kept as one attachment; its rules are never read as constraints. |

The three main causes: (1) the attachment boundary: pasted or quoted text with no cue is read sentence by sentence
as the user's statements, or a block of rules is kept whole as an attachment and its rules are never read; (2) the
type: a format rule typed as a task, a question to be worked out typed as a query, a thing taken from the context
keeping the type of the earlier request; (3) references not decided ("the other", "this", a left-out subject). Case 2
shows a defect of the writer: a copy of a linked goal keeps its own `given` (the form says a copy carries no links).
It was not fixed here (this is a held-out measurement; it is no crash).

## Ten examples

Copies of linked goals are left out below (each goal shows its own wires); attachment texts are shortened with "…".

**oasst2.** Context: "What is the volume of Earth's moon?". Input: "Ok, what is the distance from the Earth to the Moon in kilometers?"

```sop
# goal 1: judge accepts
@g1 semantic-goal.expressive concept="ok" topic=$q1
@q1 semantic-goal.query concept="volume" possessor=$q2
@q2 semantic-goal.query concept="moon" possessor="Earth"
# goal 2: judge accepts
@g1 semantic-goal.query concept="distance" source="Earth" destination=$q1 in="kilometer"
@q1 semantic-goal.query concept="moon" possessor="Earth"
```

A reference across turns: "the Moon" is the wire of "Earth's moon" from the context; "in kilometers" keeps its linking word.

**gsm8k.** Input: "James is putting together 4 tables. Each table has 4 legs and each leg needs 2 screws. He has 40 screws. How many screws will he have left over?"

```sop
# goal 1: judge accepts
@g1 semantic-goal.info concept="put" tense=present aspect=progressive agent="James" theme=$i1 manner="together"
@i1 semantic-goal.info concept="table" quantity=4
# goal 2: judge rejects (missing: The four legs are per table.)
@g1 semantic-goal.info concept="have" tense=present agent=$i1 theme=$i2
@i1 semantic-goal.info concept="table" quantity=4
@i2 semantic-goal.info concept="leg" quantity=4
# goal 3: judge rejects (missing: The two screws are per leg.)
@g1 semantic-goal.info concept="need" tense=present agent=$i1 theme=$i2
@i1 semantic-goal.info concept="leg" quantity=4
@i2 semantic-goal.info concept="screw" quantity=2
# goal 4: judge accepts
@g1 semantic-goal.info concept="have" tense=present agent="James" theme=$i1
@i1 semantic-goal.info concept="screw" quantity=40
# goal 5: judge rejects (missing: The givens omit that the counts apply per table and per leg.)
@g1 semantic-goal.task concept="have" tense=future agent="James" theme=$t1 given=$g2 given=$g3 given=$g4 given=$g5
@t1 semantic-goal.task concept="screw" property="left" quantity=asked
```

A word problem: statements are info, the question is a task with every statement in `given`. The correction reused the four-table wire for "each table" and the judge then asked for "per table": the form has no clean way to say "each".

**wildchat.** Input: "Can you decrease the formality of these sentences. The purpose of this letter is to address some issues that were not properly conveyed during a previous conversation. Firstly, I would like to apologize for not having th…"

```sop
# goal 1: judge accepts
@g1 semantic-goal.task concept="decrease" agent=assistant theme=$t1
@t1 semantic-goal.task concept="formality" possessor=$a1
@a1 semantic-goal.attachment concept="sentence" text="The purpose of this lette…"
# goal 2: judge accepts
@g1 semantic-goal.attachment concept="sentence" text="The purpose of this lette…"
```

A request on pasted text: the text is one attachment, named by what the user calls it ("these sentences").

**ifeval.** Input: "Write a riddle about embroidery that has the answer "needle". Include keywords 'afternoon' and 'distressed' in the response. Don't use any commas in your answer."

```sop
# goal 1: judge accepts
@g1 semantic-goal.task concept="write" agent=assistant theme=$t1 given=$g2 given=$g3
@t1 semantic-goal.task concept="riddle" property=$t2 topic="embroidery"
@t2 semantic-goal.task concept="have" theme=$t3
@t3 semantic-goal.task concept="answer" name="needle"
# goal 2: judge accepts
@g1 semantic-goal.constraint concept="include" agent=assistant theme=$c1 theme=$c2 in=$c3
@c1 semantic-goal.constraint concept="keyword" name="afternoon"
@c2 semantic-goal.constraint concept="keyword" name="distressed"
@c3 semantic-goal.constraint concept="response" possessor=assistant
# goal 3: judge accepts
@g1 semantic-goal.constraint concept="use" polarity=negative agent=assistant theme="comma" in=$c1
@c1 semantic-goal.constraint concept="response" possessor=assistant
```

Format rules are constraints that the request carries in `given`; quoted words are names of a `keyword` wire.

**oasst2.** Context: "Can you list 3 interesting facts about spongebob squarepants and who voiced him?". Input: "Thank you! What are the three most popular SpongeBob SquarePants episodes?"

```sop
# goal 1: judge accepts
@g1 semantic-goal.expressive concept="thank" agent=user recipient=assistant topic=$t1 topic=$q1
@t1 semantic-goal.task concept="list" agent=assistant theme=$t2
@q1 semantic-goal.query concept="voice" tense=past agent=asked theme=$q2
@t2 semantic-goal.task concept="fact" property="interesting" quantity=3 topic=$q2
@q2 semantic-goal.query name="SpongeBob" name="SquarePants"
# goal 2: judge accepts
@g1 semantic-goal.query concept="episode" most="popular" quantity=3 possessor=$q1
@q1 semantic-goal.query name="SpongeBob" name="SquarePants"
```

Thanks for the earlier answer (an expressive about the earlier requests) and a new question that reuses the name wire of the context.

**mtbench.** Input: "Now you are a machine learning engineer. Your task is to explain complex machine learning concepts in a simplified manner so that customers without a technical background can understand and trust your products. Let's sta…"

```sop
# goal 1: judge accepts
@g1 semantic-goal.constraint concept="engineer" property="machine" property="learning" theme=assistant
# goal 2: judge rejects (missing: The circuit leaves out what the customers should understand.)
@g1 semantic-goal.constraint concept="explain" agent=assistant theme=$c1 manner="simplified" purpose=$c2 purpose=$c3
@c1 semantic-goal.constraint concept="concept" property="complex" property="machine" property="learning" quantity=several
@c2 semantic-goal.constraint concept="understand" modality=possibility agent=$c4
@c3 semantic-goal.constraint concept="trust" modality=possibility agent=$c4 theme=$c5
@c4 semantic-goal.constraint concept="customer" quantity=several without=$c6
@c5 semantic-goal.constraint concept="product" quantity=several possessor=assistant
@c6 semantic-goal.constraint concept="background" property="technical"
# goal 3: judge rejects (missing: The circuit identifies a language model but omits the request to define it.)
@g1 semantic-goal.query concept="model" property="language" given=$g2 given=$g3
# goal 4: judge rejects (missing: The copied explanation rule omits what the customers should understand.)
@g1 semantic-goal.query concept="train" tense=present theme=$q1 instrument=$q2 given=$g2 given=$g3
@q1 semantic-goal.query concept="model" property="language"
@q2 semantic-goal.query either=$q3 either=$q4
@q3 semantic-goal.query concept="data" property="labeled"
@q4 semantic-goal.query concept="data" property="unlabelled"
```

A role and a standing rule, then two quoted questions. The judge rejects "What is a language model?" written as the thing itself (the specification's "capital of Australia" form): a definition question needs its own sign (open question 1).

**oasst2.** Input: "Are you sure about that? I don't think "a relic from another time" ever appears as a lyric in the song..."

```sop
# goal 1: judge accepts
@g1 semantic-goal.query concept="sure" tense=present polarity=asked theme=assistant topic=$q1
@q1 semantic-goal.query concept="that"
# goal 2: judge accepts
@g1 semantic-goal.info concept="think" tense=present polarity=negative agent=user theme=$i1
@i1 semantic-goal.info concept="appear" tense=present agent=$a1 location=$q1 frequency="ever" as="lyric"
@a1 semantic-goal.attachment text="a relic from another time"
@q1 semantic-goal.query concept="song"
```

An undecided reference ("that" points to an earlier reply the row does not hold) is a query for the word; a quoted lyric is an attachment thing, not a goal.

**wildchat.** Input: "Story prompt: They all screamed in a mix of pure terror and confusion. She was dressed so casually and had the demeanor of an otherwise normal girl who enjoyed going out with her friends. Which is why it was scary. The g…"

```sop
# goal 1: judge accepts
@g1 semantic-goal.attachment concept="prompt" property="story" text="They all screamed in a mi…"
```

Pasted material with no request: one attachment goal; the implied request (continue the story) is not written (open question 8).

**mtbench.** Input: "Parents have complained to the principal about bullying during recess. The principal wants to quickly resolve this, instructing recess aides to be vigilant. Which situation should the aides report to the principal? a) An…"

```sop
# goal 1: judge accepts
@g1 semantic-goal.info concept="complain" tense=present aspect=perfect agent=$i1 recipient=$q1 topic=$i2
@i1 semantic-goal.info concept="parent" quantity=several
@q1 semantic-goal.query concept="principal"
@i2 semantic-goal.info concept="bullying" during="recess"
# goal 2: judge accepts
@g1 semantic-goal.info concept="want" tense=present agent=$q1 theme=$i1
@q1 semantic-goal.query concept="principal"
@i1 semantic-goal.info concept="resolve" agent=$q1 theme=$i2 manner="quickly"
@i2 semantic-goal.info concept="bullying" during="recess"
# goal 3: judge accepts
@g1 semantic-goal.info concept="instruct" tense=present aspect=progressive agent=$q1 theme=$i2 recipient=$i1
@q1 semantic-goal.query concept="principal"
@i1 semantic-goal.info concept="aide" property="recess" quantity=several
@i2 semantic-goal.info concept="vigilant" theme=$i1
# goal 4: judge rejects (missing: The circuit gives the options but omits the requested selection.)
@g1 semantic-goal.task concept="report" modality=necessity agent=$i1 theme=$t1 recipient=$q1 given=$g2 given=$g3 given=$g4
@i1 semantic-goal.info concept="aide" property="recess" quantity=several
@t1 semantic-goal.task concept="situation" source=$a1
@q1 semantic-goal.query concept="principal"
@a1 semantic-goal.attachment concept="situation" text="a) An unengaged girl is s…"
# goal 5: judge accepts
@g1 semantic-goal.attachment concept="situation" text="a) An unengaged girl is s…"
```

Statements of a scenario as info goals; "this" is decided as the bullying wire.

**wildchat.** Input: "przekonwertuj ten kod na PyQt6: import customtkinter as ctk import keyboard class BindingEntry(ctk.CTkEntry): def __init__(self, root, focus_on=None, hotkey_function=None): ctk.CTkEntry.__init__(self, root, placeholder_t…"

```sop
# goal 1: judge accepts
@g1 semantic-goal.task concept="przekonwertować" agent=assistant theme=$a1 destination="PyQt6"
@a1 semantic-goal.attachment concept="kod" text="import customtkinter as c…"
# goal 2: judge accepts
@g1 semantic-goal.attachment concept="kod" text="import customtkinter as c…"
```

A Polish request on English code: values in the user's own language; the English tables cannot place "ten" and "na" (open question 9).

## Open questions of the specification

Each was met on these rows; the reading chosen is the one closest to the stated principles, and no key was added.

1. **A question that asks for a definition** ("What is a language model?", "What kind of architecture…") written as
   the thing itself, as the specification writes "What is the capital of Australia?". The judge rejects it in 6 rows
   as "the request to define is missing". A definition and a referent need different signs.
2. **The gap of a relative clause** ("Which movies did John Wick take part in?"): the asked thing is the goal wire;
   its place inside the clause would need a reference back to the goal, which the form forbids.
3. **Particles of phrasal verbs and idioms** ("break down", "make up", "find out", "hit it off"): `concept` is one
   word, so the particle is lost; "make up the information" is not "make".
4. **"each" and "per"** ("Each table has 4 legs"): no key says that a quantity holds per member. Reusing the four-table
   wire was rejected by the judge ("the four legs are per table").
5. **Amounts without a degree**: "more details", "tell me more", "~4000" (about), "less than 4" (written maximum=3).
6. **Perfect progressive** ("has been recovering"): `aspect` takes one value.
7. **Wrappers and adverbs**: "make sure that", "your task is to", "my first request is", "let's start with the
   question", section labels ("Task:", "CONSTRAINTS"); "so", "just", "really", "already", "also", "as well",
   "instead", "unfortunately". They were dropped; the specification does not say whether they may be.
8. **Material with no request** (a story prompt, a pasted scene, an essay part, a whole system prompt): one attachment
   goal, or only constraints; the implied request is not written.
9. **A request in another language** (Polish on English code): values in the user's language; the English word
   tables cannot place its function words ("ten", "na").
10. **Implicit arguments from the context** ("FOSS alternatives" to Adobe CC, "say 'I love you'" in Toki Pona): the
    correction pass linked them to the context wire after the judge asked; the specification does not say whether a
    role with no word in the input is written.
11. **Signs**: "$2,000.00" and "25%" written `concept="dollar"`/`"percent"`, words that are not in the text.
12. **Wires with no concept**: "are there pros and cons", "Burstiness is on a scale of 0-100", "how much does he
    earn"; and "or" between descriptions ("may be true, false, or uncertain").
13. **Labels and multipliers**: "story 1", "size five", "[1]" written `name=`; "five times the size of Sophie's".
14. **Pointers into a text**: "(line 3)", "the structure of this one", "this reply" (the reply is not in the row).
15. **A request said twice in one text**, and two verbs on one object ("selected and preprocessed"): one goal or two.
16. **Misspelled or coined words** ("moudel", "bellow", "Nowords", "Al" for AI): corrected values are "invented" for
    the checker; kept values carry the user's spelling.
17. **Text-only context**: the oasst2 context has the user's turns only; "your suggestion", "this reply" point into
    replies the row does not hold (written as undecided references).

## Where the checker is wrong and the specification right

Kept as written; recorded for the checker's tables (`lib/semantic-goal.mjs`, `worlds/en.goal/`), not changed here.

| Case | Example |
| --- | --- |
| A statement after the request named in `given` is flagged `given-a-later-goal`; goals.md allows "before or after the request". | "give me the best short caption … they are UV sterilized" |
| Runs not in `sequences.sop` | "such as", "as if", "a lot of", "lots of", "based on", "given the fact that", "left over" |
| Linking words with a schema key but no table row count as content words | "across", "despite", "without", "inside", "towards" |
| Discourse words flagged as content words | "Hm", "Hmm", "Okay" |
| A verb that is also a linking word | "I like cooking": "like" flagged though it is the `concept` |
| A role marked by "with" after "provide" | "provide me with a good plan" |
| A decided reference with another noun flags the noun | "my issue" (the error), "such replacement" (the replacing) |
| Irregular plurals | "criteria" makes `concept="criterion"` "invented" |
| Reciprocals | "each other" (agent and theme the same wire) flags "other" |
| The word splitter | "P.S." into "P" and "S", "cannot" into "ca" and "not", "e.g." into "e" and "g"; "mine" (a noun) read as a pronoun |

## Files

| File | What it holds |
| --- | --- |
| `sample.jsonl` | The 100 drawn rows: key (SHA-256 of context and input), kind, source, source id, words, context, input |
| `written-round1.jsonl`, `written-final.jsonl` | The written circuits as the judge read them, first writing and final |
| `written-status.jsonl` | The final state of every row and goal: accepted or disputed, the judge's cause and reason, the writer's reason when the circuit was kept |
| `verdicts.written-round1.*.jsonl`, `verdicts.written-round2.*.jsonl` | The judge's verdicts on the written goals (round 2: the 60 corrected rows); `.log` files: size and seconds of each call |
| `syntax.<reader>.*.jsonl` | The syntax circuit of every piece, per reader |
| `baseline.<reader>.jsonl` | The baseline's goals per row, with its decision points and counters; `judge-input.<reader>.jsonl` the same goals as the judge read them |
| `verdicts.<reader>.*.jsonl` | The judge's verdicts on the baseline's goals |
| `results.<reader>.json` | The totals of the tables above and one line per row |

## Commands

```bash
node tests/benchmark/semantic-goal/sample.mjs --batch 1                       # draw the rows
node tests/benchmark/semantic-goal/write-rows.mjs <written.sop> eval-results/2026-12-04-semantic-goal-1/sample.jsonl \
  ../webmeet-dataset/semantic-goal/benchmark-1/0001.csv --judge <rows.jsonl>  # hand-written wires -> rows, checked
O=eval-results/2026-12-04-semantic-goal-1
for i in 0 1 2; do node tests/benchmark/semantic-goal/judge.mjs <rows.jsonl> $O/verdicts.<label>.$i.jsonl --part $i/3 < /dev/null & done
for i in 0 1 2 3; do node tests/benchmark/semantic-goal/run-baseline.mjs read $O/sample.jsonl $O --reader spacy --part $i/4 & done
node tests/benchmark/semantic-goal/run-baseline.mjs goals $O/sample.jsonl $O --reader spacy
node tests/benchmark/semantic-goal/run-baseline.mjs score ../webmeet-dataset/semantic-goal/benchmark-1/0001.csv $O --reader spacy
node --test tests/semantic-goal-overlap.test.mjs
```

## Cost

| Step | Cost on these 100 rows |
| --- | --- |
| Judge (Codex) | 67 calls in all (16 + 13 on the written circuits, 19 + 19 on the two baselines), 25 to 45 seconds each, about 630,000 tokens reported by Codex; with 3 jobs in parallel a pass over 100 rows takes about 3 minutes |
| Reading (CPU, 4 processes) | spaCy about 5 minutes, brainVSS about 10 minutes for 411 pieces |
| Writing and correcting (Claude Opus) | About 2.5 hours of work; the helpers that wrote and corrected the long rows used about 2.5 million tokens, most of it repeated context |
