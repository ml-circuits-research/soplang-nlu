[Home](../../README.md) › [Semantic-goal layer](../../semantic-goal/README.md) › Heads of form and pass 1, 2026-12-11

# Heads of form and pass 1 (2026-12-11): goals under another head word, clauses folded away

The page [Where the gold goals are lost](../2026-12-11-where-goals-are-lost/README.md) put 143 lost gold goals in class
(d), a goal produced under another head word or act family, and 89 in class (c), a clause the goal rules drop or fold.
This page groups the real form errors by the case of [form.md](../../semantic-goal/form.md) they break, fixes each group
with one general rule behind its own switch, and looks for the mechanism behind the pass-1 losses. Kind: Reference
(measurement record).

**Short answer.**

- Four switches go on by default: `causehave` (case 7), `semimodal` (case 7, semi-modals), `whatis` (case 1) and
  `existbe` (case 27). Together on the gold set:
  - goal recall 50.6 → 52.6% (526 → 547 matched goals);
  - precision 47.2 → 49.1%;
  - complete turns 35.7 → 38.0%;
  - whole message unchanged (content words held 92.8%).
- One pass-1 mechanism was found and fixed behind `coordsplit` (a clause with its own subject joined by "and" to a clause
  that is an argument is folded into that argument). It stays off: gold recall +1 goal, precision 47.2 → 47.0%.
- The rest of class (c) has no common mechanism in pass 1: syntax misreadings, prepositional verbs ("look like",
  "deal with"), whose form is not settled, and conventions of the gold. See "Class (c)" below.
- Not done here: the attachment nouns (d-attach, 32 goals) need `references.mjs` (`bindAttachment`) and the cutter,
  which belong to other work; the act-type errors (d-type, 34 goals) are fix 4 of the loss page.
- 17 lost gold goals in 11 turns are gold-convention artifacts: our form follows form.md and the gold has an older form.
  They are listed at the end, for a later gold conversion. No rule was changed for them.

## Method

- **Rules.** Each group is a switch in `strategies/goal-rules/switches.mjs` (list `HEADFORM`).
  - Wrappers are rows of `webmeet-dataset/lexicon/en.goal/wrappers.sop`, with three new row conditions read by
    `wrapperOf` in `clauses.mjs`: `inner=subject`, `nonspeaker=yes`, `person=yes`, and `subject=none` read by `unwrap`.
  - The rest is in `clauses.mjs` (`copula`, `definitionAsked`, `relation`).
  - The rules name only function words and common verbs ("have", "need", "require", "be", "possible", "what", "there").
- **No rule from the gold texts.** Each rule comes from form.md and general grammar. The gold was used to count, and its
  changed turns were read to find conventions, never to write a rule.
- **Measures**, each switch alone against all off, and the four together:
  - gold: `gold-metrics.mjs` (recall, precision, complete turns, whole-message recall);
  - the external-fails suite (`external-fails/run.mjs`, controls must pass);
  - the goal tests, with `tests/goal-meaning-conservation.test.mjs`, and a new `tests/goal-heads-pass1.test.mjs`;
  - dev-a and dev-b: the changed goals, at least 5 read per switch;
  - the paired 2026-12-08 draw (seed 126595970, `run-official.mjs read` only): the changed goals judged once (see the
    note on the judge below).
- **Other agents' switches.** The cutter switch `ownlists` (uncommitted work in the same tree) was held off in every run
  here (`SOP_GOAL_OWNLISTS=off`).

## The groups of class (d)

| Group (switch) | form.md | What changes | Example |
| --- | --- | --- | --- |
| Causative "have" (`causehave`) | Case 7: wrappers are dropped, the request inside is the goal | "have" in a request with a clause that has its own subject: the clause is the request | "Have each individual message reach the length limit." → `task concept="reach" agent=$i1 theme=$q1` (before: `concept="have"`) |
| Semi-modals (`semimodal`) | Case 7 and the wrapper table ("have to", "be able to", "be supposed to") | "X needs to …" when X is not the user (and not a passive); "you are required to …" with a pronoun subject; "it is possible to …": the clause with `modality=necessity` or `possibility` | "The letter of advice needs to examine key considerations" → `concept="examine" modality=necessity agent=$q1`; "Is it possible to run Python on Android?" → `concept="run" modality=possibility polarity=asked` |
| "What is X" (`whatis`) | Case 1: a question that asks what something is is `query topic=…` with no head word; a thing found by its description stays the thing | "what" + "be" + a subject with no definite word ("the", a possessive, "this", "'s"), no quantifier or number, no superlative, no describing word, no relative clause; a present question of its own | "what is cors error?" → `query topic=$q1`, `@q1 … concept="error" property="cors"`; "What is the capital of Australia?" and "What are some good seasonings …?" unchanged |
| Existence (`existbe`) | Case 27: "there is/are X" is `concept="be"` with X as theme | Also for one thing (before only for several, B5); not when the thing is asked ("How many days are there in February?" stays `day quantity=asked`, form.md Questions) | "Are there any weird Christmas traditions?" → `query concept="be" polarity=asked theme=$q1` |

The group "a wish around a request" of the loss page needs no rule: the rules already write the request with the wish as
a `desire` linked by `given` (form.md type table); the lost goals there are gold artifacts (below). "be" as a wrapper of
other kinds ("You are SakhiCare, a friendly chatbot", "that is what I worry about") was read case by case; each is a
syntax misreading or a single construction, so no rule was written.

### First versions cut back after reading

- `whatis` first took every "what is/are X" with no definite word. On the gold it lost 7 goals: "What are some good
  seasonings …", "What are some French dishes that I can cook?", "what is latest iPhone?". These ask for instances, not
  for what a kind is. The rule now leaves a quantifier, a number, a superlative, a describing word or a relative clause
  alone. Recall went from −2 to +5 goals.
- `semimodal` first read "What tools are required to start …" and "How many cans would be needed to feed …" as
  necessity. Now `required_to` needs a pronoun subject and the passive "be needed" is left alone.
- `existbe` first changed "how many X are there"; a thing asked now stays the goal.
- `coordsplit` first kept the conjuncts inside when any of them asked; now only a later conjunct that asks ("explain what
  it is, and how that offers …") keeps them inside.

## Results

### Gold set (300 turns, 1,040 gold goals)

| Switch | Recall | Precision | Complete turns | Whole message |
| --- | --- | --- | --- | --- |
| all off | 50.6% (526) | 47.2% | 35.7% | 92.8% |
| `causehave` | 51.5% (+10) | 48.1% | 35.7% | 92.8% |
| `semimodal` | 50.9% (+3) | 47.4% | 36.0% | 92.8% |
| `whatis` | 51.1% (+5) | 47.6% | 37.3% | 92.8% |
| `existbe` | 50.9% (+3) | 47.4% | 36.0% | 92.8% |
| `coordsplit` | 50.7% (+1) | 47.0% | 35.7% | 92.8% |
| **new defaults** (first four) | **52.6% (547)** | **49.1%** | **38.0%** | 92.8% |

With the cutter's `ownlists` on (its default since ab44319, committed while this work ran), the four switches move the
gold the same way: recall 53.9 → 56.1% (+22 goals), precision 45.2 → 46.9%, complete turns 35.7 → 38.0%.

With the new defaults: act type 96.9% of matched goals (48.9 → 51.0% of all gold goals); references 55.2 → 56.5%;
frame roles F1 58.6 → 58.4 on matched goals (21 more goals matched, many from long story prompts with many roles) and
29.3 → 30.8 of all gold goals. Of 16 turns that change, one loses matches: gold-164 (2 goals), whose gold keeps the
causative "have" as head in three of its goals while its copies drop it (an artifact, listed below).

`causehave` gains only in one system prompt copied 7 times in the gold (gold-164, 184, 192, 194, 209): +12 goals there,
−2 in gold-164, net +10. The rule itself is general (case 7); the size of the gain is not.

### Controls and tests

- External fails: reported 68 of 99, controls 14 of 14, contrasts 85 of 93, for every switch and for the new defaults:
  no case changes its status.
- Goal tests 217 of 217 pass with the new defaults (meaning conservation 21 of 21). The new file
  `tests/goal-heads-pass1.test.mjs` checks each switch off and on with captured syntax, and the cases each rule must leave
  alone.

### dev-a / dev-b

| Switch | Rows changed (dev-a / dev-b) | Read |
| --- | --- | --- |
| `causehave` | 0 / 0 | The dev sets have no causative "have" |
| `semimodal` | 11 / 12 | Right: "it is possible to implement …", "How much does he need to pay", "The project needs to solve a real life problem", "how many tickets need to be sold". "it needs to be modular" becomes `modular modality=necessity` typed opinion (a typing question, not a head question) |
| `whatis` | 15 / 12 | Right: "What is a Compute Unit?", "What is VIEW in SQL?", "What is disodium guanylate and what is it used for?" (the second question now points at the thing inside the topic); other changed rows only rename the wire a later turn points at |
| `existbe` | 36 / 29 | Right by case 27: "Is there any way to add color to the text?", "Are there any other potential reasons for this?", "is there a privacy policy yet?". Many changed rows only rename wires of later turns |
| `coordsplit` | 3 / 4 | Right: "the plumber makes 250% of a worker's salary" leaves a condition and becomes its own fact; "you been prompted to write …" leaves "imagine" |

### Paired 2026-12-08 draw, changed goals judged (development check only)

The changed goals (109 in 24 rows) were judged once, before the owner's process change of 2026-12-11 (LLM judging once
per release, by the coordinator). Job `heads-pass1-paired-judge-luna` (job-5128be0247fe, 15 calls, 0 failed, $0.02),
virtual model `openai-luna` (GPT-6 Luna), judge rules `ce7ef15a1c83`, a store of its own
(`local-data/soplang-nlu-heads-pass1-2026-12-11/store`), both sides in the same job. **Luna is stricter than Devin**
([judge agreement](../2026-12-10-judge-agreement/README.md)); these are not headline numbers.

| Switch | Rows | Accepted flexible (off → on) | Accepted normal (off → on) |
| --- | --- | --- | --- |
| `causehave` | 3 | 17 → 14 of 20 | 3 → 4 |
| `semimodal` | 7 | 7 → 7 of 14 | 1 → 1 |
| `whatis` | 3 | 2 → 2 of 3 | 2 → 1 |
| `existbe` | 10 | 10 → 10 of 15 | 0 → 1 |
| `coordsplit` | 1 | 2 → 3 of 2-3 | 0 → 0 |

No sign test is near significance (all p = 1). The `causehave` flexible dip is one story prompt: the rejection reasons
name wires that did not change or read the new goal as it is written ("the message is what reaches the limit" for
`reach agent=message`); the "have" goals before were rejected for "the request is to write, not have". The `whatis`
normal dip is "what is CMT Infant Scale?", rejected both ways (before: no head word; after: "asks what the scale is",
which is what `topic` says).

## Decisions

| Switch | Default | Why |
| --- | --- | --- |
| `causehave` | on | Gold recall +10, precision up; controls hold; judged normal up, flexible dip read as judge variance |
| `semimodal` | on | Gold +3, precision up; dev changes read right; judged equal |
| `whatis` | on | Gold +5, precision up, complete turns +1.6 points; judged equal at flexible |
| `existbe` | on | Gold +3, precision up; follows case 27; judged equal or up |
| `coordsplit` | off | Gold +1 goal but precision down (the split statements in long texts are mostly not gold goals) |

## Class (c): where pass 1 drops or folds clauses

The 89 goals of class (c) were listed and the 80 of pass 1 and the head choice were read. One mechanism was found in pass 1 itself:

- **A clause joined by "and" folded into an argument** (`coordsplit`). "what bothers me is these accusations and i feel
  like they are made up": the syntax hangs a coordination of two finite clauses, each with its own subject, on "bothers"
  with no linking word; `relation()` turned all conjuncts into the theme of "bothers". With the switch the later
  conjuncts are clause units of their own. Off by default (above).

The other losses come from elsewhere:

| Cause | Goals (about) | Where it belongs |
| --- | --- | --- |
| Prepositional verbs as one concept: "look like", "deal with", "think of", "turn into", "get along" | 7 | Open form question: case 3 settles phrasal verbs with a particle; the gold also joins verb + preposition. A rule needs the owner's decision (WordNet lists "look like", "think of", but not "deal with") |
| An adverbial clause of a request as a constraint of its own ("refine the response …, all while maintaining the original length") | 5 (one prompt copied) | Open form question (goal segmentation) |
| Syntax misreadings: "ffmpeg speed up a .mp4 video" read as a noun phrase, "Start with a proper hierarchy" as a relative clause, "output ON" with "ON" as a particle | about 25 | Reader (brainVSS), not pass 1 |
| Headings, labels and pieces cut by the cutter | about 10 | Cutter |
| Wrong references and links (`references.mjs`, `links.mjs`) | 8 | Other work |
| Gold conventions (relative clause as a separate goal, the user's own wish as a task) | 6 | Artifacts, below |

## Gold-convention artifacts (for a later gold conversion; no rule changed for them)

| Turn | Gold goals | Text | Gold form | Our form (form.md) |
| --- | --- | --- | --- | --- |
| gold-027 | 2 | "send me link or tell where can i download it" | two tasks | one goal with `either` (case 33) |
| gold-146 | 2 | "What I should say next or should I say I agree?" | two queries | one goal with `either` (case 33) |
| gold-200 | 3 | a PhD-advisor prompt with "or" between statements | separate goals | one goal with `either` (case 33); to be checked when converting |
| gold-080 | 1 | "I need ideas on what gifts can I give my 5 year old" | `desire concept="need"` as the goal | the request, with the wish as a `desire` linked by `given` (type table) |
| gold-267 | 1 | "i need a grill grate thats will fit …" | `desire concept="need"` | the same |
| gold-274 | 1 | "I need to describe her cutting off her hair …" | `task concept="describe" agent=assistant` | `desire concept="need"`: the user's own action (type table) |
| gold-076 | 1 | "i want to hide videos based on their titles …" | `task concept="hide" agent=assistant` | `desire concept="want"`, the user's own action |
| gold-164 | 3 | "Have Steven talk like …", "Have each individual message reach …" | `constraint concept="have"` with the clause as theme | the clause as the goal (case 7); its copies gold-184/192/194/209 already drop "have" |
| gold-070 | 1 | "Are there any weird Christmas traditions?" | `query polarity=asked theme=…` (case 12, no head) | `concept="be"` (case 27, 2026-12-07) |
| gold-063 | 1 | "I'm a woman who has to walk home from work at night." | the relative clause as a `profile` goal of its own | the clause under `property` (case 2) |
| gold-156 | 1 | "What is its Korean translation?" | `query topic=…` | the thing itself, found by its description (case 1) |

17 goals in 11 turns. Also worth a decision with the conversion: the gold heads the possessive "have" of a request
("Have no introduction", "Have 5 chapters") as "have"; the rules do too, and form.md does not settle it.

## Weak points

- `causehave` is measured mostly on one prompt copied 7 times; the dev sets have no case of it.
- `whatis` cannot tell a classifying adjective ("renewable energy") from an evaluating one ("good ideas") without a word
  list, so every describing word keeps the thing; some definition questions keep the old form.
- The judged check is Luna on small numbers of goals; it is a development check only.
- The gold counts in "Class (c)" are from reading, not from a full trace of each rule.

## Reproduce

```sh
cd soplang-nlu; H=../local-data/soplang-nlu/semantic-goal/heads-pass1
node --test tests/goal-heads-pass1.test.mjs tests/goal-meaning-conservation.test.mjs
$H/gold-switches.sh "" off causehave semimodal whatis existbe coordsplit   # gold per switch (SOP_GOAL_OWNLISTS=off)
$H/dev-switches.sh off causehave semimodal whatis existbe coordsplit       # dev-a/dev-b (tag hp1-<switch>)
node $H/devdiff.mjs <off baseline> <switch baseline> --show 6              # changed rows
$H/paired-read.sh off causehave semimodal whatis existbe coordsplit        # the 2026-12-08 draw, read only
node tests/benchmark/semantic-goal/external-fails/run.mjs
J=../local-data/soplang-nlu-heads-pass1-2026-12-11
SEMANTIC_GOAL_JUDGED=$J/store node tests/benchmark/semantic-goal/judge-differing.mjs compare <off> <switch> --level normal --rules $J/judge-rules-ce7ef15a1c83.md
```

- Lexicon rows: `webmeet-dataset/lexicon/en.goal/wrappers.sop` at 930d8145ba (`have_cause`, `need_to_other`, `required_to`,
  `possible_to`), installed with `node tools/lexicon-sync.mjs`.
- Files here: `gold-off.json`, `gold-defaults.json` (gold-metrics), `paired-judged-luna.txt` (compare output).
- Data: `local-data/soplang-nlu/semantic-goal/heads-pass1/` (gold per switch, predictions, scripts);
  `local-data/soplang-nlu-heads-pass1-2026-12-11/` (judge requests, answers, store);
  `$SOP_NLU_RUNS/2026-12-11-hp1-<switch>-semantic-goal-official-fresh-s126595970` (paired readings);
  `goal-seg/lw-{a,b}/baseline.hp1-<switch>.jsonl` (dev readings).

Up: [Results](../README.md).
