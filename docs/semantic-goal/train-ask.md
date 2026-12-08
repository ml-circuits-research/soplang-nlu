[Home](../README.md) › [Semantic-goal layer](README.md) › Training rows by asking

# Training rows by asking

This page: a fast route to semantic-goal training rows from the syntax dataset. The goal rules write the circuits; the local Qwen only answers a few short questions where the rules left something open. Part of [the semantic-goal layer](README.md). Kind: How-to.

## The idea

The goal rules already write most of a goal circuit. What they cannot decide is small: what a pronoun means, who does an action, what a verb is done to, what a vague thing ("each", "everything") is. A full rewrite by the LLM costs a long prompt and a long answer per row. Here the LLM answers one short line per text, in large batches, and a program puts the answers into the rules' circuits.

Owner's idea, 2026-12-08. The rows come from `webmeet-dataset/syntax/train/` (training side only), mostly long texts.

## What is asked, and in what order

The owner's refinement (2026-12-08): ask only where the text itself holds the answer and the rules struggle. When the answer is outside the line (a thing said in an earlier turn), the rules already handle it: they write a query with criteria. Such rows teach little.

| Rule | Detail |
| --- | --- |
| Answer in the text | A question is kept only when a thing that can answer it is named near it: in its own sentence (before the pronoun), or in the sentence before. For a pronoun, the thing must have the pronoun's number ("it" a singular thing, "they" a plural one or a name). For a missing doer, it must be a name or the subject of a clause, or the sentence says "I", "we" or "you". |
| The rules' links | A pronoun the rules already linked is asked only when their choice is uncertain: two or more things of its number near it, or the chosen thing two or more sentences back. A disagreement there means the rules were wrong. These are the most useful examples, and the batch report keeps them apart (`checks-differ.jsonl`, `checks-agree.jsonl`). |
| Score | Each kept question adds to the line's score. A thing the rules left unknown, or a pronoun left as the word: 3. An uncertain link: 2, or 3 when three or more things fit or the chosen thing is far back (counted at most three times). A missing doer, object, holder, or a thing with no word: 2. A text of several sentences: 1. Bands: high 6 or more, middle 3 to 5, low 1 or 2. |
| Chains | When the rules took a pronoun from an earlier pronoun that names no thing ("he" ... "his" ... "him"), their answer is "outside". Such a link is checked only when the text names a thing of the pronoun's number near it, and Qwen's 0 counts as agreement. |
| At most 8 questions a line | The heaviest kept, in text order. |
| Batches | Long texts by score, highest first. Lines of one sentence fill at most 15% of a batch, also by score. When no long text is left, short lines fill the batch. |

## The steps

| Step | What happens |
| --- | --- |
| Select | `ask-select.mjs` reads every syntax training line with a circuit. The circuit is cut per sentence, the goal rules read it, and the line is kept when it has a question the text can answer (see above). It gets a score. Texts already in `semantic-goal/train` or `eval`, evaluation texts and their near duplicates, and texts with credentials are left out. |
| Read | The judged syntax circuit is used, cut per sentence (about 95% of the sentences of long texts). A sentence that cannot be cut is read by brainVSS on the CPU. |
| Ask | One request per text, many texts per call. The text, the numbered noun phrases ("things") and the numbered questions. One line answers all: `3 \| user \| 0`. |
| Ask again | The same questions with the things numbered in reverse order, in another call. An answer counts only when both runs name the same thing. |
| Fill | The agreed answers go into the circuits. A role the text did not say is marked `inferred=<key>` ([Said or inferred](form.md#said-or-inferred)). |
| Check | Schema, form and completeness checks (`checkComplete`). A goal that fails is dropped. |
| Judge | The wire-by-wire Qwen judge, only on the changed goals and, in each, only on the wires the answers touched. |
| Store | Accepted goals and the agreed answers about pronouns (column `refs`) become training rows. |

## The questions

| Kind | Question and answers |
| --- | --- |
| Pronoun, unknown thing | "What does the word «it» refer to (the theme of «fix»)?" A thing number, `0` (not in the text), or `none` (refers to nothing: "it rains"; a new thing: "something else"). Asked only when a thing of the word's number is named before it, near it. |
| Pronoun the rules linked, choice uncertain | The same question, blind. The answer is stored as a reference entry only; the circuit is not changed. The report counts agreements and disagreements with the rules. |
| Missing doer | "Who does «drive»?" A thing number, `user`, `assistant` or `0`. Filled as `agent`, marked inferred. |
| Missing object | "What is «send» done to?" A thing number or `0`. Filled as `theme`, marked inferred. |
| Nothing it is said of | "What or who is «slow» said of?" As a doer. Filled as `theme`, marked inferred. |
| Thing with no word | "The thing written only as «quantity=all»: which thing is it?" A thing number or `0`. Filled as `concept`, marked inferred. |

An answer `0` changes nothing. When a gap stays open, its goal is not stored. A number gives the thing's wire: the same wire when the goal already holds it, a copy of the rules' wire for that noun from another goal of the text, or a new wire.

## Example

"How long is the drive to Charlotte". The rules wrote:

```sop
@g1 semantic-goal.query concept="drive" destination="Charlotte" duration=asked
```

The completeness check finds no doer for «drive». The question is "Who does «drive»?". Both runs answer `user`. The completed goal is:

```sop
@g1 semantic-goal.query concept="drive" agent=user destination="Charlotte" duration=asked inferred=agent
```

Only `g1` goes to the judge.

## The rows

| Column | Value |
| --- | --- |
| Folder | `semantic-goal/train/sentences/<source>/` for one sentence, `texts/<source>/` for several. `<source>` is the syntax folder without `general/`, with `-` for `/`; the WebMeet tabs are `webmeet-<tab>`. |
| `written_by` | `goal-rules-<commit>+qwen-ask`. Since 2026-12-08 the engine that answered the questions (pworker's header `x-pworker-upstream`) gives the name: `+copilot-ask`, `+devin-flash-ask`; several engines give several names joined by `+` (`tests/benchmark/llm-engine.mjs`). |
| `accepted_by` | The judge of the touched wires and, when there are references, the reference questions. The judge is named by the engine that answered: the old Qwen label for qwen, else e.g. `devin-flash (pworker, thinking off, temperature 0), batched, one line per request, touched wires only`. |
| `rules` | `<judge rules> touched-wires`: the other wires are the rules' own and were not judged here. |
| `complete` | `0`: only the changed goals are stored. |
| `fixed` | Every goal column. |
| `asked` | JSON: per goal column, the questions and the agreed answers. |
| `refs` | The agreed answers about pronouns, `by: "ask"`. |
| `source_id` | `syntax/train/<folder>` |

## Run it

| What | Command |
| --- | --- |
| Candidates | `node tests/benchmark/semantic-goal/ask-select.mjs --shards 10` (about 2 minutes) |
| Offline test, fake answers | `node tests/benchmark/semantic-goal/train-ask.mjs batch 1 --size 30 --fake` |
| One batch | `node tests/benchmark/semantic-goal/train-ask.mjs batch <N> [--size 200] [--dry-run]` |
| Recount a batch from saved answers | `node tests/benchmark/semantic-goal/train-ask.mjs batch <N> --replay <pworker home>/audit/audit-<date>.jsonl [--dry-run]` (no model call; questions new since are left out, goals whose judge request changed are not judged) |
| Withdraw a batch | `node tests/benchmark/semantic-goal/train-ask.mjs unstore <N>` (its rows and its verdict lines) |
| The loop | `workflows/scripts/semantic-train-ask-loop.sh` (pworker priority 50, purpose `sop:semantic-train-ask`; commits each batch, no push; stops at the file `STOP` in `$SOP_NLU_LOCAL_DATA/semantic-goal/train-ask/`) |

The workflow is `workflows/pworker/sg-ask.md`. The code: `tests/benchmark/semantic-goal/ask-lib.mjs` (cut, questions, answers, filler), `flow/ask-engine.mjs` (the pworker engine and the fake model), `train-ask.mjs` (batches, storage). Unit tests: `tests/semantic-goal-ask.test.mjs`. Reports: `$SOP_NLU_RUNS/2026-12-08-train-ask/`.

## State (2026-12-08)

| Item | State |
| --- | --- |
| Candidates | 159,630 lines of 1,322,071. 55,177 lines had only questions whose answer is outside the text, or links the rules are sure of, and were left out. |
| Long texts (2+ sentences) | 38,187 lines, 1.36 questions a line. High band 5,797 (2.97 questions a line), middle 32,390 (1.07). |
| Short lines | 121,443 lines, 1.19 questions a line. High 5,591 (2.90), middle 44,788 (1.28), low 71,064 (1.00). At 15% of a batch, mostly the high band is used. |
| Questions (long) | Uncertain links 19,187, unknown things 11,427, things with no word 8,888, missing doer 6,321, missing object 5,855, holder 323. |
| Offline test | 40 lines with fake answers (34 long, 6 short, all high band): 318 questions, 8 a line in this first batch (the top lines are full); 2 asking requests a line and 1 judge request for 40 of 40 lines. Nothing written. Questions a line fall with the score: about 3.6 at score 9, 1.4 at score 4. |
| First real batch (b0001, 50 lines, recounted with the fixes) | 329 questions, 277 agreed in both orders. Uncertain links checked: 76; agree 39, differ 25 (the rules wrong: "he" given to "lady" next to "gentleman", "she" to "Tin Woodman", "it" to "group" for "why they picked it"), unsettled 9. Before the chain rule 92 of 132 differed, 56 of them only because the rules' chain ended at a pronoun. 9 changed goals failed the checks, 8 for gaps the rules left elsewhere in the goal. 38 rows stored (17 goals, 91 reference answers). |

---

Next: [Research and limits](research.md) · Up: [Semantic-goal layer](README.md)
