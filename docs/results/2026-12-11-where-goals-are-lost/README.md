[Home](../../README.md) › [Semantic-goal layer](../../semantic-goal/README.md) › Where goals are lost, 2026-12-11

# Where the gold goals are lost (2026-12-11): segmentation, syntax, rules, conventions

The independent audit of 2026-12-11 (sections 3, 9 P2 and 10, experiments X1, X4 and X6) asks where the remaining loss
is. After the evaluation fixes, on the gold set the act type is right for 96.8% of the matched goals, but only for 48.9%
of all gold goals, because about half the gold goals have no matched prediction. This page follows each lost gold goal
back to the stage that loses it. It also measures what lower-ranked syntax readings and the rules' other options could
give back, and checks whether the gold labels list every goal. Kind: Reference (measurement record). No LLM was used.

**Short answer.**

- 514 of the 1,040 gold goals (49.4%) have no matched prediction. By stage:
  - (a) the cutter: 218;
  - (b) the syntax: 38;
  - (c) the goal rules: 89;
  - (d) a goal is produced but with another head word or act family: 143;
  - (e) the gold head is not in the input: 26.
- **The largest single cause is the cutter** (`strategies/goal-rules/pieces.mjs`). 197 gold goals lie inside text it
  cuts out as an attachment and never reads: instruction lists, system-prompt rules and the user's own statements after
  a colon or a forward-pointing lead. If those parts are read as text, the rules match 159 instead of 49 gold goals in
  these 28 turns (+110 goals, recall 50.6% → 61.2%). The predicted goals in those turns rise from 107 to 552.
- **More syntax readings give little.** Readings 2 and 3 (k=3) hold 14 lost goals. An oracle that picks the best
  reading per piece raises goal recall from 50.6% to 51.7%, and complete turns from 35.7% to 36.7%. Flipping the
  goal-segmentation decisions one at a time gives back 1 goal. None of the syntax losses (b) is fixed by a lower reading.
- **At the rules' choice points, the right option is often missing from the candidates.** Act type: the gold type was
  among the allowed types for 7 of 30 goals with the wrong family. Linking roles: 26 of 84 wrong roles had the gold role
  among the candidates. References: 7 of 25 traced wrong fillers had the gold filler among the candidates, and 136
  gold references have no filler at all.
- **The gold is close to complete.** 19 of 20 sampled turns list every goal; at most 2 of 52 goals are arguably missing.
  Of the 41 unmatched predictions in those turns, at most 2 are real goals. The "of all gold goals" recall is therefore
  not a meaningful lower bound: at most about 1 point either way. Precision is underestimated by at most about 5%
  relative.

## Method

- **Predictions.** The HEAD rules (017c3e1; `strategies/` and `lib/` clean) on the cached brainVSS v24-ka-c24-slim
  readings of the gold, hints off: the same predictions as `gold-metrics.mjs`.
  - Checks: 526 matched goals, references 55.2% of 455 (equal to gold-metrics).
  - Matching: the gold-metrics matcher (head word and act family; maximum-weight bipartite).
- **Classes.** Each unmatched gold goal is placed by a fixed order of tests (`goal-loss.mjs analyse`):
  1. A predicted goal has the same head but another act family: **d-type**.
  2. A gold attachment, or a gold head word inside a piece the cutter keeps as an attachment: **a**.
  3. An unmatched predicted goal for the same clause (the gold head is among its words, or its head is among the
     gold's), with a different head:
     - "what is X": **d-form**;
     - a phrasal verb: **d-form**;
     - "or" between requests: **d-art**;
     - a wrapper or light verb over the other's head: **d-wrap**;
     - an attachment under another noun: **d-attach**;
     - otherwise a wrong head word: **c** when the syntax has the gold head as a clause verb or a noun head, else
       **b**.
  4. The gold head is not a word of the input: **e** (non-English, misspelled, or inferred).
  5. Otherwise, by where the head word is found:
     - the syntax reading of the piece;
     - the units of pass 1 (`clauses.mjs`);
     - the goals of pass 3 (`links.mjs`);
     - the written circuits.
- **Checks by reading.** I read samples of each class to check the tests and to judge the conventions against
  [form.md](../../semantic-goal/form.md):
  - all 28 turns of the cutter class;
  - 20 wrapper cases;
  - 10 type cases;
  - all 32 attachment cases;
  - all 16 "what is X" and "or" cases;
  - all 26 cases whose head is not in the input.
- **k=3.** Every gold piece was read again by brainVSS with readings=3 (delta 1, the package default; CPU). 367 of the
  852 input pieces have more than one reading. Reading 1 equals the cached reading for every piece.
  - Oracle: for each input piece with more than one reading, in order, keep the reading that matches the gold best
    (coordinate ascent).
  - Union: the gold goals matched by any assignment tried.
- **Goal-segmentation decisions.** Each decision of the input (`segDecide`) is flipped alone with the existing
  `setFlip` hook, as `goalscore-data.mjs` does.
- **Cutter counterfactual.** On the 28 turns with lost goals inside an attachment, the input's attachments are cut into
  sentences as plain text. The 274 new pieces are read by brainVSS (readings=1), and the rules run unchanged. The turns
  were chosen with the gold, so this is the gain of a cutter that decides right, not of a given rule.

## Where the 514 lost goals are

| Class | Lost goals (share of lost) |
| --- | --- |
| (a) Segmentation: the cutter never gives the piece to the reader | 218 (42.4%) |
| (b) The syntax reading has no clause for it | 38 (7.4%) |
| (c) The syntax has it, the goal rules drop or misplace it | 89 (17.3%) |
| (d) A goal is produced but differs by head word, act family or an attachment noun | 143 (27.8%) |
| (e) The gold head is not in the input (non-English, misspelled, inferred) | 26 (5.1%) |

By kind of turn: long turns 344 (187 of them in class a), short 119, with context 51.

### (a) Segmentation: 218

| Step | Goals |
| --- | --- |
| Inside an attachment cut after a forward-pointing lead ("the following", "this:") | 136 |
| Inside an attachment cut after a colon | 54 |
| Inside a quotation, after a separator, or a long block next to an instruction | 7 |
| A gold attachment the cutter does not find | 21 |

- The 197 goals inside attachments come from 28 turns. 80 of them are in 7 near-copies of one "binary classifier"
  system prompt, which weighs heavily in a 300-turn set.
- By form.md, the gold is right in 25 of the 28 turns:
  - settled case 8: "a system prompt of rules is its constraints";
  - case 25 is meant for material the user hands over, not for the user's own lists.
  - In 3 turns (6 goals) the text is pasted material, and the gold labels its content (class e in spirit).
- Example: "Thank you very much! Please develop as follows:\n- Add a third character to the Roman story, …" (gold-002).
  - Gold: seven tasks (add, deepen, center, continue, write, redo, upscale).
  - The cutter: the list is one colon attachment, so 1 of 8 goals matched. Read as text: 8 of 8.
- Example: "[ Instructions: 1. Be adorable 2. Don't roleplay actions … 8. Name of user is KAmir ] Hi" (gold-128).
  - Gold: ten constraints.
  - The cutter: one colon attachment, 0 matched. Read as text: 3 of 10.

### (b) Syntax: 38

| Step | Goals |
| --- | --- |
| The gold head is a clause modifier in the reading (a predicate adjective: "angry", "controlling", "sassy") | 19 |
| A wrong head, with the gold head only as a noun dependent or absent from the reading | 9 |
| The gold head is an auxiliary, a marker or a dependent | 7 |
| Merged into another goal because the reading has no clause for it | 2 |
| Piece not read | 1 |

- None is recovered by readings 2-3. In 1 case a lower reading puts the head as a clause verb.
- Example: "Mighty aliens spawned cube of ice with 10 km edge at Earth's south pole." (gold-098).
  - The reading makes "spawned" a dependent of the noun "cube", so the rules write `query concept="cube"
    property="spawn"`.
  - Gold: `info concept="spawn" tense=past`.
- Example: "My sister gets really controlling sometimes and …" (gold-187).
  - Gold: `info concept="controlling"`.
  - The reading has "controlling" as a modifier of "gets", and no goal holds it.

### (c) The goal rules: 89

| Step (file) | Goals |
| --- | --- |
| Wrong head word: the syntax has the gold head as a clause verb (24) or noun head (10); the rules head the goal with another word | 34 |
| The syntax has it, pass 1 makes no node of it (`clauses.mjs`) | 26 |
| Merged: pass 1 makes the clause an argument of another clause (`clauses.mjs`) | 20 |
| Inside a unit, left out later (`references.mjs`, `write.mjs`) | 6 |
| Its own unit, joined to another goal in pass 3 (`links.mjs`) | 2 |
| An expressive unit not made a goal (`links.mjs`) | 1 |

- Example: "Don't think, just output ON" (gold-012).
  - The syntax has "output" as a clause verb, and pass 1 makes no node of it.
  - Gold: `task concept="output" focus=only theme="ON"`.
- Example: "… what bothers me is these accusations and i feel like they are made up" (gold-007).
  - The "feel" clause becomes an argument of "bother".
  - Gold: a separate `opinion concept="feel"`.

### (d) A goal is produced, but under another head: 143

| Kind | Goals | Who follows form.md (from the samples read) |
| --- | --- | --- |
| Wrapper or light verb ("have X do Y", "I need to X", "I want to know", "be") | 61 | Gold in about 13 of 20 (cases 7, 27, a wish linked by `given`); ours or both in about 3; 4 are wrong pairings of the heuristic |
| Same head, other act family | 34 | Gold in about 7 of 10 (rules' typing errors); both right in 2; gold doubtful in 1 |
| Attachment under another noun | 32 | Gold in 23: the noun is in the input ("this prompt" → `concept="prompt"`, cases 8 and 14), the rules write none. In 9 the gold infers a noun not said ("text", "exchange") |
| "What is X" | 8 | Gold in about 6 (case 1, `topic`); in 2 the thing is found by its description ("its Korean translation"), so ours is right |
| "Or" between requests | 8 | Ours in at least 6: one goal with `either`, settled case 33 of today; the gold predates it. 1 looks like a rules error ("since" read as "or") |

Wrong act families: constraint read as info 10, info read as task 7, query read as info 5, and others 12.

- Example: "Have each individual message reach the length limit." (gold-194).
  - Ours: `task concept="have"`.
  - Gold: `constraint concept="reach"`. Wrappers are dropped (form.md case 7), so this is a rules error.
- Example, an evaluation artifact: "send me link or tell where can i download it" (gold-027).
  - Ours: `task either=$t1 either=$t2` (case 33).
  - Gold: two tasks. The gold needs converting, as the meaning-conservation page already says.

Of the 143, about 95 are real rule errors of form, about 30 are evaluation artifacts (ours follows form.md, or both are
right), and about 15 are wrong pairings of the heuristic.

### (e) Gold head not in the input: 26

- 4 are misspelled in the input ("agressor", "expalin"); the gold writes them corrected (spelling is a separate
  component).
- 6 are inputs not in English (Chinese, Roman Urdu), whose heads the gold translates.
- About 6 are derivations or abbreviations ("explanation" → explain, "kg" → kilogram).
- About 10 are heads the gold infers or paraphrases. These are questionable, because a value should be a word of the
  text.
  - "what is god's spirit made of?" (gold-010) → `concept="material"`.
  - "avoid formulaic repetition" → `concept="repeat"`.

## Candidate recall against selection (audit X4)

| Choice point | Candidate recall (the right option is among the candidates) | Selection |
| --- | --- | --- |
| Syntax readings, k=3 | 14 of 514 lost goals are in some lower reading (2.7%); goal recall 50.6% → 51.9% (union) | Oracle 51.7%: a perfect reranker over 3 readings gives back 12 goals (+1.2 points); complete turns 35.7% → 36.7% |
| Goal segmentation (`segDecide`, each flipped alone) | 1 lost goal | 1 goal (+0.1) |
| Act type (`typeDecide`), lost goals with the same head and another family | 7 of 30 logged (23%); 4 have no logged decision | The rules choose wrong among the allowed types for those 7 |
| Linking roles (`linking-role` decisions), matched goals | 414 gold triples held, 330 right (79.7%). Of the 84 wrong: 26 had the gold role among the candidates, 16 did not, 42 had no decision (the table gave one role) | 26 selection errors at most; 58 errors are not a choice among candidates |
| References (`reference`, `definite`, `one-anaphora`), matched goals | 455 gold references: 251 right, 136 with no filler, 68 wrong. 25 of the wrong ones are traced to a decision: the gold filler was a candidate in 7 | 7 selection errors at most |

A trained scorer at these points can fix little until the candidates hold the right option. The goals are lost before
any choice is made: in the cutter, in pass 1, or in the head and type tables.

## The oracle bound (audit X6)

| Readings | Goal recall (of 1,040) | Exact goals | Complete turns (all gold matched, nothing spurious) |
| --- | --- | --- | --- |
| k=1 (now) | 50.6% (526) | 6.3% | 35.7% |
| k=3, reading 1 | 50.6% (526) | | |
| k=3, oracle | 51.7% (538) | 6.3% | 36.7% |
| k=3, union of all assignments tried | 51.9% (540) | | |

A reranker of syntax readings is not worth building now. Its ceiling (+1.2 points) is a tenth of the cutter's
measured gain.

## Are the gold labels complete? (audit D1)

- **Sample.** 20 turns, drawn with a fixed seed: 14 short, 3 long, 3 with context; 52 gold goals. I read each input in
  full against its gold goals and against the rules' unmatched predictions.
- **Complete turns.** 19 of 20 turns list every goal. Two goals are arguable:
  - "keep me in the loop" inside an e-mail request (gold-021); it may be the e-mail's content;
  - a second "ask" in a bullet list (gold-190).
- **Unmatched predictions.** 41 in these turns; at most those 2 are real goals. The rest come from reading pasted
  material (a response to refine, an e-mail, a story text), from wrong types, or from wrong cuts.
- **What this means.** The gold is not partial in the sense of D1.
  - The "of all gold goals" recall changes by at most about ±1 point if the arguable goals are added.
  - Precision is underestimated by at most about 5% relative.
  - The labels are less literal than the rules' circuits (content words held 84.6% vs 92.8%, evaluation page). That is
    a question of form, not of missing goals.

## What to fix next, ranked by expected gain

Gains are in goal recall over all 1,040 gold goals (now 50.6%).

| Fix | Expected gain |
| --- | --- |
| 1. **Cutter** (`pieces.mjs`): a colon or forward lead followed by the user's own instructions, rule list or statements is read as text. Pasted material (a reply, an e-mail, a story, code) stays one attachment. A list item is one goal. | Measured +110 goals (+10.6 points) with a cutter that decides right on the 28 turns; +7.5 points without the 7 copies of one prompt. Precision falls unless pasted material is still kept whole (the 28 turns go from 107 to 552 predicted goals). Realistic: +5 to +8 points |
| 2. **Head words of form** (rules, no learning): drop wrappers and causative "have" (case 7); "be" only for place, time or existence (case 27); a wish around a request is a linked `desire` (the request is the goal); "what is X" as `topic` (case 1); the noun of a pointing phrase as the attachment's `concept` (cases 8, 14) | About 69 goals are already produced under a wrong head (d-wrap about 40, d-attach 23, d-form about 6): up to +6.6 points, realistic +4 to +6 |
| 3. **Pass-1 clause conversion** (`clauses.mjs`, after the meaning-conservation work): a clause verb the syntax has but pass 1 makes no node of; clauses folded into an argument; a wrong head chosen over the syntax's clause verb | 86 goals: up to +8.3 points; the causes are varied, realistic +3 to +4 |
| 4. Act-type tables: constraint vs info in system prompts, past statements vs requests | About 24 goals: up to +2.3 points. The right type is a candidate for only 7, so this needs table rules, not the type scorer |
| 5. Syntax reader: predicate adjectives ("gets angry", "is sassy") as the head of their clause | 19-38 goals: up to +3.7 points; needs reader training, not a reranker |
| Not now: a reranker over syntax readings, the goal-split scorer | +1.2 and +0.1 points at most |

Also convert the gold to today's forms (settled case 33 "or", and the rest named on the meaning-conservation page).
About 30 lost goals are evaluation artifacts. Weigh the 7 copies of one system prompt when the gold set is next drawn.

## Weak points

- The classes come from word tests (base forms, head equality), not from a full trace of each rule. A goal sits in the
  first class whose test it passes.
  - "Wrong head word" and the wrapper class depend on the overlap test.
  - About 15 of the 143 (d) goals are pairings with an unrelated prediction.
- The share of rule errors versus artifacts within (d) and (e) comes from samples I read (20, 10, 32, 16, 26 cases),
  not from a judge.
- The cutter counterfactual picks the turns with the gold. It bounds what a right cutter gives; it is not a rule.
- One brainVSS model (v24-ka-c24-slim). k=3 uses delta 1: lower readings more than 1 nat below the best are not offered.
  Long pieces cut by `segmented-reader` keep one reading per part.
- The gold set is evaluation only. No rule was written from these texts, and the per-goal file stays outside the
  repository.

## Reproduce

```sh
cd soplang-nlu
node tests/benchmark/semantic-goal/goal-loss.mjs read --part 0/4   # … 3/4: readings=3 of the gold pieces (CPU, about 5 min)
node tests/benchmark/semantic-goal/goal-loss.mjs analyse           # classes, k=3 oracle and union, segDecide flips (about 70 s)
node tests/benchmark/semantic-goal/goal-loss.mjs cutter            # attachments read as text on the affected turns
node tests/benchmark/semantic-goal/goal-loss.mjs choices           # linking-role and reference candidates
```

- Output: `$SOP_NLU_LOCAL_DATA/semantic-goal/gold/goal-loss/` (`loss.json`, `lost-goals.jsonl`, `turns.jsonl`,
  `cutter.json`, `choices.json`).
- Readings: `semantic-goal/gold/syntax-k3/v24-ka-c24-slim/`.
- Files here: `loss.json` (totals and classes), `cutter.json`, `choices.json`.

Up: [Results](../README.md).
