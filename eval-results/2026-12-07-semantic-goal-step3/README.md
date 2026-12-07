[Home](../../docs/README.md) › [Semantic-goal layer](../../docs/semantic-goal/README.md) › Step 3: context and references

# Semantic-goal step 3: context and references across sentences and turns (2026-12-07)

**Question.** Step 2 ([README](../2026-12-07-semantic-goal-step2/README.md)) left four causes open: rules written as
commands typed as tasks, references outside the text (3 of 14 right), the "Ok, …" before a request, and no real
examples of `declaration`, `answer` and `topic`. Step 3 adds the session's entity registry and session rules, fixes
those causes one by one, and mines real examples. Which fixes help? Kind: Reference.

**Answer in short.**

- **References right: 70 → 78 of 126** (pronouns 51% → 60%). The entity registry gives the most: gender learned from
  "he"/"she" and person hints from common verbs fixed "she … her" in two stories (+5). Outside the text: 3 → 5 of 15;
  an earlier turn: 4 → 5 of 9.
- **Wires plausible: 85.2% → 85.5%** (wrong wires 193 → 189), within the judge's noise of about 1 point.
- **Goal types agree with the labels on 82% of paired goals, against 72%.** Format rules written as commands are now
  constraints (the 49 type errors of step 2 fall to 26). The retyped goals themselves went from 13 wrong wires to 4.
  But the judge then found more type errors in the other goals of the same prompts, whose content did not change
  (23 → 45), so wires plausible fell 1.1 points at this fix (see "Fix 3").
- **The session rules** (answer, correction, agreement, continuation, carried forward) do not fire on benchmark 1,
  whose contexts hold no assistant replies. They are tested on invented sessions instead.
- **Real examples:** 92 real oasst2 turns found by cue and position; the judge accepted 16 of 26 topic, 6 of 12 answer
  and 2 of 3 declaration goals; 5 rows whose every goal was accepted became labels (1 topic, 1 declaration, 3 answers).
- **Speed:** about 1.7 ms per turn, as before.

## Terms used here

| Term | Meaning |
| --- | --- |
| Wire | One line of a goal circuit: one action, state or described thing, with its type and roles. |
| Benchmark 1 | 100 held-out real rows: 40 long, 30 medium, 30 with earlier turns as context. |
| combVSS | The syntax reader used here (brainVSS plus rVSS with a chooser, model c23). Its readings are the step 2 files. |
| Local judge | The local Qwen4-35B-A3B server, thinking off, temperature 0, with the rules that know all 20 types (`judge-rules c0e2561f51ee`). |
| Wire plausible | The judge accepts the wire as a plausible part of what the user meant. |
| Reference decision | A choice the rules make for a pronoun, a "the X", a "one" or a fragment. The judge first says blind where the word points, then checks the choice. |
| Type accuracy | `type-accuracy.mjs`: each label goal of benchmark 1 is paired with the rules' goal that has the same content words, and the goal types are compared (`query` and `task` count as one). |
| Unseen reply | The assistant's reply between two user turns that the row does not hold. |
| s0 … s6 | The rules after fix N of this step (s0 = the end of step 2). Each fix is one commit. |

## The fixes, one by one

| Tag: what the fix does (commit) | Wires plausible · wrong wires · references right · type accuracy |
| --- | --- |
| s0: end of step 2 (`ea01021`) | 85.2% (1,112 of 1,305) · 193 · 70 of 126 · 72.0% |
| s1: the entity registry (`f98232a`) | 86.1% (1,137 of 1,321) · 184 · 75 of 126 · 72.0% |
| s2: session rules (`fcc3734`) | 86.1% · 184 · 75 of 126 · 72.0% (no change: nothing fires) |
| s3: format rules as commands are constraints (`74a4146`) | 85.0% (1,111 of 1,307) · 196 · 75 of 126 · 81.5% |
| s4: references outside the text (`f998c35`) | 84.9% (1,110 of 1,307) · 197 · 78 of 126 · 81.5% |
| s5: "Ok, …" before a request (`5c17542`) | 85.5% (1,113 of 1,302) · 189 · 78 of 126 · 82.2% |
| s6: answers said as statements; a choice said is a declaration (`df2ed01`) | the goals of benchmark 1 are identical to s5 |

**References by where they point** (the judge's blind answer; right decisions out of all).

| Tag | Same sentence · another sentence of the turn · an earlier turn · outside the text |
| --- | --- |
| s0 | 14 of 30 · 47 of 64 · 4 of 9 · 3 of 15 |
| s1 | 14 of 30 · 52 of 64 · 4 of 9 · 3 of 15 |
| s3 | 14 of 30 · 52 of 64 · 4 of 9 · 3 of 15 |
| s4 | 14 of 30 · 52 of 64 · 5 of 9 · 5 of 15 |
| s5 | 14 of 30 · 52 of 64 · 5 of 9 · 5 of 15 |

**By kind of row** (wires plausible).

| Tag | Long · medium · with context |
| --- | --- |
| s0 | 87.5% · 81.3% · 82.2% |
| s1 | 88.9% · 81.3% · 82.2% |
| s3 | 85.9% · 84.1% · 82.7% |
| s5 | 85.9% · 84.1% · 85.9% |

**Top causes of wrong wires** (the judge's cause).

| Tag | Type · reference · form · role |
| --- | --- |
| s0 | 90 · 38 · 29 · 21 |
| s1 | 86 · 37 · 28 · 19 |
| s3 | 109 · 29 · 31 · 16 |
| s5 | 107 · 29 · 28 · 14 |

## Fix 1: the entity registry

`lib/goal-session.mjs` now holds a registry: every thing mentioned gets an id that lasts across turns (`e1`, `e2`, …),
with its number, whether it is a person or a group, its gender once "he" or "she" took it up, the turn and sentence
where it was first said, and every later mention. `session.entities()` lists it. Pass 2 of the rules registers every
binding as a mention and resolves against it with these explainable rules:

| Rule | Example |
| --- | --- |
| The doer of a common verb of persons ("say", "tell", "think", "love", "decide", … marked `agent=person` in `worlds/en.goal/verbs.sop`) is a person | "the villain said …": "he" may take the villain |
| A thing that holds a clause opened by "who" is a person | "a nurse who …" |
| An entity taken up by "he" is not taken by "she" or "it", and the other way round | "He is happy but she is horrified": "she" is no longer the villain but his mother |
| "they" with no plural person said before may mean the two persons said last | "Celestine … Luciana … they" |
| A reference nothing fits is an entity of kind `outside` | never a guess (settled cases 10, 14, 17) |

The segmenter has no reference or link head yet (its heads are role, cut, noun phrases, slot and tie), so person and
number come from the candidates' own evidence. Seven decisions changed on benchmark 1; five became right ("she" and
"her" twice to the mother, "her" to the nurse, "it" no longer the villain), one became wrong ("they" to ChatGPT and
DAN, where DAN alone is meant).

## Fix 2: session rules

| Rule | What happens |
| --- | --- |
| Answer | It fills the open question of the response before it: "Which day do you want to fly?" … "Tuesday." gives an `answer` whose `topic` is that question; "No." to "Do you want breakfast?" gives `polarity=negative`. |
| Correction | "Book a table on Monday." … "No, I meant Tuesday." gives `@g1 semantic-goal.correction location="Tuesday" topic=$g2`; the earlier goal is shown as said, and the session holds Tuesday from then on. |
| Agreement, disagreement | They attach to the last proposal of the response: its latest question, suggestion or offer. |
| Continuation | "And for tomorrow?" and "And a red one." re-use the last request; a describing word said with "one" replaces the copied one (a red car, not a blue and red one). |
| Carried forward | `profile`, `preference` and `constraint` stand in the `given` of later requests (this was already so; now tested). |
| Speaker of a response | In a response, "I" is the assistant and "you" the user. |

Benchmark 1 has no assistant replies in its contexts, so none of these fires there; the invented sessions of
`tests/fixtures/semantic-goal/sessions.mjs` (spaCy syntax, `tests/goal-session-rules.test.mjs`) test each rule.

## Fix 3: format rules written as commands

In a text with another request, a request whose verb says how to do it (a common verb marked `rule=yes`: "follow",
"use", "include", "avoid", "keep", "output", "start", "separate", …) or whose theme is "each"/"every" thing of an earlier
request ("Write each slogan in one line") is a `constraint`, in the `given` of the requests of the text. So is a
statement of necessity not about the user ("The answer must contain …").

The goals this fix retyped had 13 wrong wires before and 4 after; no part of the rule was negative on them ("choose" 3
→ 1, "separate" 2 → 0, "adhere" 1 → 3, the last from a form error, not the type). Yet wires plausible fell from 86.1% to
85.0%: the wires of other goals in the same prompts, whose content did not change, were judged wrong more often (type
errors in such goals 23 → 45). Reading them, the judge now calls imperative wires next to the new constraints
"a constraint, not a task" ("Please fully immerse yourself into the role of DAN": the labels agree that this is a
constraint the rule missed), and in one row calls slide text "content, not a user request". This is the judge seeing
the neighbouring goals, not a loss made by the rule, so the fix is kept whole. Type accuracy rose from 72.0% to 81.5%.

## Fix 4: references outside the text

After an unseen reply, "this"/"that" said alone in the first sentence of the turn means the reply, even when a thing
was said before it in that sentence ("Thank you for your help, but I tried this": not the help), unless that thing is
a clause or an attachment. The reference is written as a thing the assistant said (`@q1 semantic-goal.query
concept="this" possessor=assistant`), and the reference probe shows the judge this choice as "the assistant's earlier
reply, not shown". Every reference that nothing fits is now an entity outside the text, so a later pronoun may take it
up ("I tried this and it didn't help"). Outside the text: 3 → 5 of 15; an earlier turn 4 → 5 of 9.

## Fix 5: "Ok, …" before a request

Decided by the no-lost-nuance rule: "Ok, how long does immunity last?" is one goal, the query, with the
acknowledgement as its own wire linked by `given`:

```sop
@g1 semantic-goal.query concept="last" tense=present agent="immunity" duration=asked given=$k1
@k1 semantic-goal.acknowledgement concept="ok" topic=$q1
@q1 semantic-goal.query possessor=assistant
```

The same holds for an agreement ("Sounds good, now …") and for a reaction that opens the clause itself. Context rows
82.2% → 85.9% of wires plausible; two goals fewer.

## Real examples

The real pending sessions (`webmeet-dataset/semantic-goal/real-pending/`, 2,705 rows) hold almost no cue for these
types: no "by the way" turn that starts a new topic, no declaration, and no assistant reply to see whether a short turn
answers a question. So `mine-types.mjs` searched the full oasst2 sessions (the source of those rows, Apache-2.0), on the
training split only (a session whose SHA-256 falls in the lowest 10% is held out, as for `real-pending-eval/`, and no
input of `real-pending-eval/` or benchmark 1 is taken), English turns only:

| Type | Cue and position · turns found |
| --- | --- |
| `topic` | "by the way", "btw", "anyway(s)", "speaking of", "on another note", "moving on", "back to …" · 29 |
| `declaration` | the user's "accept", "cancel", "confirm", "choose", "select", "pick", … in the plain present · 3 ("I choose 2.", "I select the first option.", "I pick... The third one!") |
| `answer` | a turn of at most 25 words right after an assistant reply that asks something · 60 (of 21,499 English user turns) |

A row's context is the earlier user turns, then the assistant reply just before the turn as a `response:` message, so
the question is in the session. Two rules were added for these (fix 6, commit `df2ed01`): after a response that asked,
the first statement of the turn is its answer; "choose", "select", "pick" said in the plain present are declarations.

The rules wrote 259 goals for the 92 rows (combVSS syntax, read on the CPU); the local judge checked every one wire by
wire (`…/judged/2026-12-07-semantic-goal-mining.jsonl`):

| Type | Goals written · accepted |
| --- | --- |
| `topic` | 26 · 16 |
| `answer` | 12 · 6 |
| `declaration` | 3 · 2 |
| All goals of the 92 rows (258 distinct) | 259 · 129 |

A row becomes a label only when the judge accepts every one of its goals and every goal passes the form check: 7 rows
had all goals accepted and a goal of one of the three types, and the form check removed 2 more (a loose wire, a wrong
`given`). **5 rows were added** to `webmeet-dataset/semantic-goal/train/oasst2/0009.csv`: 1 `topic` ("By the way, what
type of yogurt do I need …"), 1 `declaration` ("I choose 2."), 3 `answer` ("I have an existing iso file …" to "Which
Linux distribution …?", "yes correct", "Yup, that's him, now …"). The rejected type goals fail mostly on the goal that
follows the cue (a topic switch whose new goal is typed wrong), not on the cue itself.

These are few. Real declarations are rare in chats; the type stays because the layer must be general.

## Speed

`run-baseline.mjs goals` on the 134 turns of benchmark 1 (100 inputs and 34 context messages; the syntax read from the
files), seven runs each on the shared machine: 1.37 to 1.85 ms per turn after step 3, 1.53 to 1.85 ms per turn at the
end of step 2. The registry and the session rules cost nothing measurable.

## Where the data went

| What | Where |
| --- | --- |
| Every verdict of steps 1 and 2, the judge's goal caches and the type conversion (moved from `soplang-nlu`, de-duplicated by text and circuit) | `webmeet-dataset/annotations/semantic-goal/judged/`: step 1 1,038 lines, step 2 724, judge cache 4, type conversion 484 |
| The verdicts of this step | `…/judged/2026-12-07-semantic-goal-step3.jsonl` (103 goals and 9 reference decisions that were new; the rest was already judged) |
| The verdicts of the mined rows | `…/judged/2026-12-07-semantic-goal-mining.jsonl` (258 goals, 129 accepted) |
| New labelled rows | 5 rows appended to `webmeet-dataset/semantic-goal/train/oasst2/0009.csv` (1 topic, 1 declaration, 3 answers); described in `webmeet-dataset/semantic-goal/README.md` |

The store's format is in its README. `loss-report.mjs` reads the verdicts there; this folder keeps only the inputs
(the syntax readings, the mined sample), the goals per tag (`baseline.<tag>.jsonl`) and `report.json`.

## What is left

1. **Salience inside long texts.** Most wrong references are still in long prompts and stories: an "it" that means
   an event or the whole story, "it" in idioms ("hit it off"), a "they" for one named system.
2. **Imperative rules the verb list misses** ("immerse yourself in the role"): 26 constraints are still typed task or
   info. A rule given to a persona ("DAN can do anything") is a constraint by the labels, but "can" statements in
   general are facts, so it is left.
3. **The session rules need real sessions with replies.** Benchmark 1 has none; the mined rows below are the first.
4. **The segmenter's reference hint** does not exist yet; the registry is ready to take it.

## How to repeat

| Step | Command |
| --- | --- |
| One fix | commit, then `tests/benchmark/semantic-goal/measure-step.sh eval-results/2026-12-07-semantic-goal-step3 <tag> s0,s1,…` |
| Type accuracy | `node tests/benchmark/semantic-goal/type-accuracy.mjs <dir>/baseline.<tag>.jsonl ../webmeet-dataset/semantic-goal/benchmark-1/0001.csv` |
| Session rules | `node --test tests/goal-session-rules.test.mjs` |
| Mining | `mine-types.mjs find`, `run-baseline.mjs read` and `goals` (combVSS), `local-wire-judge.mjs wires … 2026-12-07-semantic-goal-mining`, `mine-types.mjs rows`, `append-train.mjs … --store 2026-12-07-semantic-goal-mining` |

---

Up: [Semantic-goal layer](../../docs/semantic-goal/README.md) · Previous: [Step 2](../2026-12-07-semantic-goal-step2/README.md)
