[Home](../../README.md) › [Semantic-goal layer](../../semantic-goal/README.md) › Gold conversion, 2026-12-11

# The gold set converted to the form of 2026-12-11

The settled cases of form.md changed on 2026-12-11 (2, 32-38, and 39), but the gold labels kept the older forms. So the
gold counted correct new output as wrong. The owner wants development measured on the gold (deterministic, seconds) and
LLM judging only once per release, so the gold has to follow the current form. This page converts the gold by program,
fixes by hand only the artifacts the 2026-12-11 pages name, and measures HEAD on both versions. Kind: Reference
(measurement record). No LLM was used.

**Short answer.**

- **New file beside the old one:**
  - `webmeet-dataset/semantic-goal/eval/gold/rows.form-2026-12-11.csv`, 1,035 goals; the old `rows.csv` has 1,040.
  - Column `form_version` records form.md ab44319 (2026-12-11). Column `conversion` lists, per goal, the old goals it
    comes from, the cases applied and the reasons.
  - `gold-metrics.mjs` and `goal-loss.mjs` read the new file by default; `--gold` reads any other.
- **Converted by program:** 151 goals in total.
  - Case 2 (relative-clause gap): 45 goals.
  - Case 32 (one referent, one wire): 43 goals.
  - Case 33 (`either`): 5 merges.
  - Case 36 (`measure`): 10 goals.
  - Case 37 (`result`): 1 goal.
  - Case 38 (dates): 2 goals.
  - An attachment noun not said: 32 goals.
- **Fixed by hand:** 17 goals, each with a one-line reason, plus 1 goal dropped. These are the artifacts named on the
  [where-goals-are-lost](../2026-12-11-where-goals-are-lost/README.md) and
  [heads-and-pass1](../2026-12-11-heads-and-pass1/README.md) pages.
- **HEAD 2028620 on the gold, old form → new form:**
  - Segmentation P / R / F1: 46.9 / 56.1 / 51.1 → 48.2 / 57.9 / 52.6.
  - Frame roles F1: 58.4 → 58.8.
  - Complete turns: 38.0 → 40.3%.
  - Lost gold goals: 457 → 436.
- **Scorer:** the exact-goal match now treats query and task alike on every wire, as case 18 allows. HEAD scores the same
  with the old and the new scorer.

## What the converter does

`tests/benchmark/semantic-goal/gold-convert.mjs` reads only the gold circuit and the text of the turn, never a
reader's output. Each rule is one settled case.

| Rule (case) | What changes | Goals |
| --- | --- | --- |
| relgap (2) | A relative clause under `property` gets its gap role pointing back to the thing. The gap is read from the words between the thing and the clause verb: "who/that [aux] V" → `agent` ("be" + participle → `theme`); "that/which <subject> V" or "the conversation we had" → `theme`; "V-ing" → `agent`; "V-ed" → `theme`; "where" → `location`; "when" → `time`. Anything else, or a role already filled, is left. | 45 (47 roles) |
| identity (32) | A proper name written in two or more role slots of one goal becomes one `query name=…` wire that every slot points at. Common nouns are left, because two plain mentions may be two things. | 43 (51 names) |
| goalor (33) | Two consecutive goals whose clauses the input joins by "or" become one goal with no head that lists both in `either`. The test: "or", then only auxiliaries or a subject pronoun, then the second head word. Equal query leaves of the two goals become one wire. | 5 merges (gold-027, 146, 154, 230, 241) |
| measure (36) | A number with a fractional part (written as `name`, `quantity`, `property` or `concept`) becomes `measure=<n>`. The plural's `quantity=several` on that wire is dropped. | 10 (20 values; gold-158) |
| frames (37) | A `predicative=object` verb holding a recipient and a theme: the old recipient becomes the `theme`, the old theme the `result`. | 1 (gold-050 "Consider this a blind audition") |
| dates (38) | A month name with day and year numbers as `name` becomes `concept="date" year= month= day=`. | 2 (gold-044, 079) |
| said (8, "Said or inferred") | An attachment `concept` that no word of the input says (outside the material) is dropped ("text", "message", "exchange"). One taken from the context is marked `inferred=concept`. | 32 |
| aspects (6), quantneg (35) | "has been V-ing" gets both aspects; "not all/every" gets `quantity=all polarity=negative`. | 0: no gold goal needed it |

Checked, with no change needed:

- **Case 34 (a negated linking word).** 3 hits. Two are inside pasted material (gold-156, 213). One is sentence
  negation ("it is not on the Google Play store", gold-169).
- **Case 37, `control=object` verbs.** The gold already has the recipient do the infinitive.
- **Case 39.** The where-goals-are-lost page found the gold right in 25 of 28 cutter turns. It does not name the 3 turns
  of pasted material, so none was changed.

The rules run on every goal and every variant, not only on goals the reader loses. So the conversion does not favour
the reader.

## Hand fixes

Each is one line of `hand-fixes.form-2026-12-11.jsonl`, keyed by turn and old goal number. The old head word is
checked before the fix is applied.

| Turn | Case | Change |
| --- | --- | --- |
| gold-156 | 1 | "What is its Korean translation?": the thing itself, not `topic` |
| gold-048 | 9 | A Chinese request: values in Chinese (as gold-029), not translated |
| gold-066 | 9 | Arabic "سؤال 37 … صح خطأ": values in Arabic |
| gold-223 | values | "Ensure no repetition of …": `concept="repetition" quantity=none`, not the unsaid verb "repeat" |
| gold-182 | 33 | "Do they work or study?": no "do" head; two questions in `either` |
| gold-241 | 33 | The "by the way" topic wire names the merged `either` goal |
| gold-080, 267 | type table | "I need ideas …", "i need a grill grate …": the request is the goal, with the wish as a `desire` linked by `given` |
| gold-274 | type table | "I need to describe …": the user's own action, so `desire` |
| gold-164 (4 goals) | 7 | Causative "Have X do Y": the clause is the goal. "Have Steven not be poetic and just talk …" becomes 2 goals |
| gold-070 | 27 | "Are there any weird Christmas traditions?": `concept="be"` |
| gold-063 (3 goals) | 2 | "I'm a woman who has to walk home …": the clause goes under `property`; its separate goal is dropped |

Not changed, with the reason:

- **gold-200.** "We handle that by …; or we create … and link …". One alternative is two clauses joined by "and", and
  the "or" restates rather than offers a choice. The rule does not fire there (the first head is too far), and it is
  also held in the converter.
- **gold-076.** "can you do that" is a request, so the gold task is right.
- **gold-010, 087, 187, 267 (goal 2), 297.** Inferred or paraphrased heads that no settled case decides. See
  "Unclear in the form".
- **d-type and d-wrap pairs where both readings may be right.** The pages give no turn ids, and the form does not list
  these pairs.

## Read against form.md

| Goal | Converted circuit (main lines) | Form |
| --- | --- | --- |
| gold-027 "send me link or tell where can i download it" | `@g1 task either=$ag1 either=$bg1`; both alternatives share one wire for the game | Case 33 (and 32 for the shared "it") |
| gold-158 "It heals 12.48 every 0.192 seconds" | `concept="healing" measure=12.48 rate=$i2`, `@i2 concept="second" measure=0.192` | Case 36 |
| gold-044 "Write a news article 24 June 2004" | `time=$i1`, `@i1 concept="date" year=2004 month=6 day=24` | Case 38 (no order word, so no `relation`) |
| gold-050 "Consider this a blind audition" | `concept="consider" theme=$q1 result=$c1` (`$q1` is "this", `$c1` the audition) | Case 37 |
| gold-290 "the conversation we had a few days ago" | `@i1 concept="have" … theme=$q1`, `$q1` the conversation | Case 2 (object gap) |
| gold-164 "He learned his roommate, John, is a womanizer" | `agent=$n1`, `possessor=$n1`, `@n1 query name="Steven"` | Case 32 |

All six follow form.md. I also read 32 of the 47 relative-clause additions against their input words, and all 5 "or"
merges. Each matches its pattern ("that", "who", "where", "-ing", "-ed", or "or" between clauses).

## Measures

HEAD 2028620 (`strategies/` clean), hints off, cached brainVSS v24-ka-c24-slim readings. The predictions are the same
in every run: 1,242 goals.

| Measure | Old gold (rows.csv) | New gold (form 2026-12-11) |
| --- | --- | --- |
| Gold goals | 1,040 | 1,035 |
| Segmentation P / R / F1 | 46.9 / 56.1 / 51.1 | 48.2 / 57.9 / 52.6 |
| Short / long / context F1 | 63.1 / 44.2 / 59.1 | 65.0 / 45.2 / 62.5 |
| Act type of matched goals | 97.1% of 583 | 97.2% of 599 |
| Frame roles P / R / F1 | 56.4 / 60.6 / 58.4 | 57.1 / 60.6 / 58.8 |
| References (matched goals) | 56.8% of 505 | 54.5% of 606 |
| Exact goals | 6.5% | 7.0% |
| Complete turns | 38.0% | 40.3% |
| Lost gold goals (goal-loss) | 457 | 436 |

- **References fall** (56.8 → 54.5%) mostly because there are 101 more of them. The shared name wires (case 32) make the
  pronoun slots of the story prompts real references, and the rules miss many of them. That is a true measure of
  coreference, not an artifact.
- **Old vs new scorer.** On both golds the two scorers give the same numbers: no matched goal of HEAD differs only by
  query/task on an inner wire today.

Lost goals by class (goal-loss, same HEAD):

| Class | Old gold | New gold |
| --- | --- | --- |
| (a) cutter | 151 | 151 |
| (b) syntax | 42 | 43 |
| (c) goal rules | 100 | 98 |
| (d) wrapper / type / attachment noun / "what is X" / "or" | 56 / 37 / 32 / 4 / 9 | 50 / 39 / 26 / 2 / 3 |
| (e) head not in the input, misspelled | 22 + 4 | 20 + 4 |

- **"or".** Of the 9 lost goals, 6 are recovered. The 3 left are gold-200 (held, above).
- **Type.** The 2 new type losses are `either` goals the rules type `info`. Case 33 gives the type of the first
  alternative, here `query`. These are real rule errors.

## Unclear in the form

- **Case 12 and case 27 disagree on "are there X".** Case 12 says a wire with no `concept`; case 27 says
  `concept="be"`. The newer case 27 was followed (gold-070).
- **Case 33 with a compound alternative.** The case does not say what to do when one alternative is two clauses joined
  by "and" ("X; or we create … and link …", gold-200).
- **The possessive "have" of a request** ("Have no introduction", "Have 5 chapters") is not settled. The gold keeps
  "have", as the heads-and-pass1 page notes.
- **Heads the text does not say.**
  - Derivations: "repetition" → repeat; "what they are meaning" → explain.
  - Material asked about: "what is X made of" → material.
  - Abbreviations: "AITA" → asshole.
  - The form says a value is a word of the text, but it settles no case for these.
- **Case 36 bounds.** A strict bound on a measure is still open in the form; the gold had none.

## Weak points

- The relative-clause and "or" tests are word patterns, not syntax. I read 32 of the 47 gap roles and all 5 merges. A
  gap they cannot place is left unconverted: about 70 of the 119 relative clauses without a gap role still lack one.
- Case 32 is applied to proper names only. A repeated common noun that is one referent ("mackerel" in gold-187) keeps
  its plain words.
- The hand fixes come from pages that found artifacts through the reader's losses. Artifacts where the reader agrees
  with an old gold form are found only by the program rules.

## Reproduce

```sh
cd soplang-nlu
node tests/benchmark/semantic-goal/gold-convert.mjs                     # dry run: counts per case
node tests/benchmark/semantic-goal/gold-convert.mjs --write yes         # writes rows.form-2026-12-11.csv
node tests/benchmark/semantic-goal/gold-metrics.mjs --json new.json     # the new gold (default)
node tests/benchmark/semantic-goal/gold-metrics.mjs --gold ../webmeet-dataset/semantic-goal/eval/gold/rows.csv --json old.json
node tests/benchmark/semantic-goal/goal-loss.mjs analyse --out <dir> [--gold <rows.csv>]
```

- Files here:
  - `gold-old-form.json`, `gold-form-2026-12-11.json`: gold-metrics output;
  - `loss-old-form.json`, `loss-form-2026-12-11.json`: goal-loss classes.
- Per-goal loss lists: `local-data/soplang-nlu/semantic-goal/gold/goal-loss-form-2026-12-11/` and
  `goal-loss-oldgold-2028620/`.
- The gold is evaluation only. No reader rule was written from it, and no reader output was copied into it.

Up: [Results](../README.md).
