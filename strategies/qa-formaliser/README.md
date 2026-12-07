# qa-formaliser: formalising a text by asking a model small questions

Status (2026-12-05): **experimental**. A syntax reader that does not ask a language model to write a circuit. It asks
four short questions instead. Code reads the answers, fills in the keys and checks the circuit with `validateSyntax`.
Results: [docs/results/2026-12-05-qa-formaliser/README.md](../../docs/results/2026-12-05-qa-formaliser/README.md).

## Why

Small and cheap models (DeepSeek Flash, Gemini Hydrogen low, a local Qwen4) make mistakes when they write a whole
circuit at once: the format, the alignment of every word, the references between wires. One narrow question with
worked examples is a much easier job. The model only says which word is the verb or which noun phrase a preposition
starts at. The bookkeeping goes to code, which cannot get it wrong: word numbers, wire names, every word placed
exactly once, the order of the wires. If such answers are right often enough, the method makes training labels
cheaply, without the large models' subscriptions.

## The four questions

Each question is asked for a batch of texts in one call (up to 8 texts or 220 words). Its input is the text with
numbered words and the answers to the earlier questions. Each prompt gives a few rules, 10 worked examples with
their exact answers and some wrong answers with the reason, then the texts. The answer format is fixed: one line per
item.

| # | Question | Answer lines (per text) | What code makes of it |
| --- | --- | --- | --- |
| 1 | **Clauses**: which words are verbs, their helping verbs and negation, the form of each clause. Which parts have no verb. Which words are said to the listener. | `C1 verb=4 aux=1 neg=- form=interrogative`, `F1 words=1-1`, `D 3` | clause wires (`form`, `verb`, `auxiliary`, `negation`); fragments |
| 2 | **Noun phrases**: the words of each noun phrase and its head | `N words=6,7 head=7` | nominal wires (`head`, `dependent`) |
| 3 | **Coordination**: which conjunction joins which noun phrases or clauses | `K1 word=6 joins=C2,C3` | coordination wires |
| 4 | **Ties**: one answer for every item that is still open. Free words: `marker from=N3 to=C2`, `modifier of=C1`, `discourse of=C1`, `dependent of=N2`. Noun phrases and groups: `subject of=C1`, `complement of=C1`, `after marker`, `tie from=N1`, `member`, `none`. Clauses: `main`, `after marker`, `tie from=N2`, `member`, `shares=C1`. | `N1 subject of=C1` | subject and complement references, relations (with or without a marker), modifiers, discourse |

Question 4 shows the text with the wires marked, for example
`<C1-aux Could> [N1 you] w3:please <C1 send> [N2 me] [N3 the file] w8:that [N4 I] <C2 attached> w11:yesterday`.
It also lists the items to answer, so the model only fills in a list that code wrote.

Code settles what the answers leave open. A word with no usable answer becomes a modifier of the nearest clause. A
noun phrase with no usable answer becomes a complement of the nearest clause before it. If no clause was found, one
part with no verb is made for the whole text. A run of words written glued together inside a noun phrase ("3/5",
"P.T.O.") is held whole as the head. Every such step is written in `problems` of the result, so a later repair
question can be asked about exactly those items (`pipeline.mjs`).

## Several engines

The engine is a parameter: any route of `tests/benchmark/llm-call.mjs` (`vibe:<alias>`, `agy:<model>`,
`kiro:<model>`, `local:<name>`). With several engines (`--models=a,b,c`), every question is asked of every engine
on the same input, and the answers are combined before the next question:

- ties: a vote per item, with ties broken by the first engine;
- clauses, noun phrases, groups: per text, the engine whose answer shares the most identical items with the other
  engines' answers.

For each text and question, `agreement` gives the share of items on which all engines answered the same. This is a
measure of uncertainty. Measured with Gemini, DeepSeek and the local Qwen4 (eval-results): where all three agree, the
answer equals the label on 98-99% of items. A majority vote is barely better than the best engine alone. So use
unanimity to pick the circuits that can be trusted, and send the rest to a repair question or to a judge.

## How to run

```sh
# the dev and measurement sets (judged training rows of webmeet-dataset real-segments; never evaluation texts)
node strategies/qa-formaliser/dev-set.mjs $SOP_NLU_RUNS/2026-12-05-qa-formaliser 10 25
# formalise and score by exact core, by length bucket (answers cached in <out>/cache, a ledger of tokens and seconds)
node strategies/qa-formaliser/run.mjs <rows.jsonl> <out> --model=agy:gemini-4-hydrogen-low
node strategies/qa-formaliser/run.mjs <rows.jsonl> <out> --models=vibe:deepseek-v4-1-flash-1017,agy:gemini-4-hydrogen-low,local:qwen4-35b-a3b
# the label pipeline: keep only circuits the engines agree on, or that a repair question settles
node strategies/qa-formaliser/run-pipeline.mjs <rows.jsonl> <out> --models=agy:gemini-4-hydrogen-low,vibe:deepseek-v4-1-flash-1017,local:qwen4-35b-a3b --name=pilot
# each question alone, given the label's answers to the earlier questions; accuracy per item kind
node strategies/qa-formaliser/probe.mjs <rows.jsonl> <out> --model=... [--errors]
node strategies/qa-formaliser/agree.mjs <probe-a.json> <probe-b.json> ...   # agreement between engines
# judged acceptance: exact core, or accepted by the project judge (DeepSeek verdict mode)
node strategies/qa-formaliser/judge.mjs <rows.jsonl> <work> <readings.jsonl>...
node strategies/qa-formaliser/show.mjs <rows.jsonl> <readings.jsonl> [--bucket=11-20]   # differences from the label
node strategies/qa-formaliser/self-test.mjs [--prompts]   # the worked examples assemble to valid circuits; print the prompts
node strategies/qa-formaliser/roundtrip.mjs <rows.jsonl>  # what share of labels the four answers can express
```

From the library (four calls per text, slow): `createReader({strategy: qaFormaliser, models: [...]})` with
`import {qaFormaliser} from 'soplang-nlu/strategies/qa-formaliser'`.

## Files

| File | Contents |
| --- | --- |
| `examples.mjs` | The 10 worked examples, as full answers to all four questions (invented sentences). |
| `core.mjs` | How a text is shown at each question, the prompts, reading the answers, assembling the circuit; `fromCircuit` reads a label back into answers. |
| `formalise.mjs` | The driver: batches, one or several engines, the vote. |
| `lib.mjs` | The cached model call with a ledger (`call-worker.mjs` runs the synchronous routes in a child process), buckets, matching by core. |
| `run.mjs`, `probe.mjs`, `agree.mjs`, `judge.mjs`, `score-readers.mjs`, `show.mjs`, `self-test.mjs`, `roundtrip.mjs`, `dev-set.mjs` | The tools above. |
| `index.mjs` | The reader strategy for `createReader`. |
| `pipeline.mjs`, `run-pipeline.mjs` | The label pipeline: every question to every engine, unanimous units kept, disputed regions sent to a repair question with closed choices (two engines must agree), code checks; results in [docs/results/2026-12-05-qa-pipeline](../../docs/results/2026-12-05-qa-pipeline/README.md). |

## Design notes

- **What the questions can express.** Of 140 accepted labels, 134 come back to the same core when they are read into
  the four answers and assembled again (`roundtrip.mjs`). The others need a noun phrase shared by two clauses,
  negation on a part with no verb, or a relation between relations.
- **Rules name only function words.** The rules list helping verbs, prepositions, conjunctions and words said to
  the listener. Example sentences are free.
- **Answers are cached by the hash of the prompt.** A change to one question asks again only that question and the
  ones after it, for the batches whose input changed.

## The semantic-goal layer: the same idea (sketch, not implemented)

The rules baseline `strategies/goal-rules` makes every open choice in one function, `decide()` of `decisions.mjs`,
with the candidates listed by its tables. The kinds of choice are `linking-role`, `reference`, `definite`,
`one-anaphora`, `attachment-target`, `fragment`, `bearing` and `expressive-topic`. Each kind becomes one closed
question, asked for many texts at once. The question shows the session's texts, the syntax circuit marked as above,
and the candidates as letters:

```
T1 text: Keep it until Friday.   earlier: "Book the room for the review."
item R1: what does "it" refer to?   A "the room"   B "the review"   X none of them (an undecided reference)
answer: R1 A
```

Code applies the letter through `decide(…, {chosen})`. The rest of goal-rules stays as it is. Values that the tables
do not decide get their own short questions with a fixed list of answers:

- the type of a request (`query` or `task`, both accepted);
- tense and aspect;
- the nuance keys `focus`, `certainty`, `emphasis` and `attitude`, with their standard values;
- the role of a linking word (case 23 of the form, a closed list of roles).

Each answer is checked by `validateGoals`. The same probe (correct inputs from an accepted goal label, accuracy per
question) and the same vote between engines apply. This is not implemented: the syntax results below come first.
