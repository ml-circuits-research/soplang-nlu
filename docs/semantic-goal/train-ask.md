[Home](../README.md) › [Semantic-goal layer](README.md) › Training rows by asking

# Training rows by asking

This page: a fast route to semantic-goal training rows from the syntax dataset. The goal rules write the circuits; the local Qwen only answers a few short questions where the rules left something open. Part of [the semantic-goal layer](README.md). Kind: How-to.

## The idea

The goal rules already write most of a goal circuit. What they cannot decide is small: what a pronoun means, who does an action, what a verb is done to, what a vague thing ("each", "everything") is. A full rewrite by the LLM costs a long prompt and a long answer per row. Here the LLM answers one short line per text, in large batches, and a program puts the answers into the rules' circuits.

Owner's idea, 2026-12-08. The rows come from `webmeet-dataset/syntax/train/` (training side only), short lines and long texts.

## The steps

| Step | What happens |
| --- | --- |
| Select | `ask-select.mjs` reads every syntax training line with a circuit. The circuit is cut per sentence, the goal rules read it, and the line is kept when it has a question to ask. Texts already in `semantic-goal/train` or `eval`, evaluation texts and their near duplicates, and texts with credentials are left out. |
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
| Pronoun, unknown thing | "What does the word «it» refer to (the theme of «fix»)?" A thing number, `0` (not in the text), or `none` (refers to nothing: "it rains"; a new thing: "something else"). Asked only when a thing is named before the word. |
| Pronoun the rules bound | The same question, blind. The answer is stored as a reference entry only; the circuit is not changed. |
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
| `written_by` | `goal-rules-<commit>+qwen-ask` |
| `accepted_by` | The judge of the touched wires and, when there are references, the reference questions. |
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
| The loop | `workflows/scripts/semantic-train-ask-loop.sh` (pworker priority 50, purpose `sop:semantic-train-ask`; commits each batch, no push; stops at the file `STOP` in `$SOP_NLU_LOCAL_DATA/semantic-goal/train-ask/`) |

The workflow is `workflows/pworker/sg-ask.md`. The code: `tests/benchmark/semantic-goal/ask-lib.mjs` (cut, questions, answers, filler), `flow/ask-engine.mjs` (the pworker engine and the fake model), `train-ask.mjs` (batches, storage). Unit tests: `tests/semantic-goal-ask.test.mjs`. Reports: `$SOP_NLU_RUNS/2026-12-08-train-ask/`.

## State (2026-12-08)

| Item | State |
| --- | --- |
| Candidates | 214,384 lines of 1,319,968: 159,212 of one sentence, 55,172 of several. 146,371 have a gap question; the rest have only bound pronouns to check. |
| Offline test | 30 lines with fake answers, end to end: 43 questions, 1.43 per line, 2.87 model requests per line (about 0.4 calls per line at 8 requests a call). Nothing written. |
| Real run | Not started. It waits for the local Qwen. |

---

Next: [Research and limits](research.md) · Up: [Semantic-goal layer](README.md)
