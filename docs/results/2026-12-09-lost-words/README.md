[Home](../../README.md) › [Semantic-goal layer](../../semantic-goal/README.md) › Lost words (2026-12-09)

# Lost words: which words the rules reader drops, and four fixes (2026-12-09)

This page: why goals fall below the normal level because a word the user said is missing, which kinds of words are
lost, the four rule fixes tried, and how they were measured. Kind: Reference (measurement record).

**Short answer.** The words are rarely dropped one at a time. Most of the time the rules drop a **whole clause** or a
**whole thing** that the syntax reading holds. One fix (`relcoord`) keeps far more words: on the training check set
(dev-b) lost content words fall from 319 to 206, and with all four fixes to 168. The gold set also improves. But the
clauses that are now kept bring their own pronouns, and the reference resolver often binds them wrongly. So the judged
normal level does not rise: rows better / worse 9 / 8 on the paired draw and 2 / 3 on a fresh draw. Only `copulamod`
goes on by default (4 better / 0 worse rows over two draws). The other three stay off until references in kept
clauses are fixed.

## Which words are lost (counting only)

Counted with `lost-words.mjs judged` on the paired run of 2026-12-08's draw (seed 126595970, today's rules; 174 goals
held below normal by missing words). These are evaluation data: the classes were counted, no rule was built from them.

| What is lost around the word | Words |
| --- | ---: |
| The whole clause that holds it | 96 |
| The whole thing (noun phrase); its clause is kept | 32 |
| Not in the syntax reading at all (17 of them in parentheses or quotes) | 32 |
| A number | 24 |
| Only the word; the rest of its thing or clause is kept | 15 |

| Kind of word (place in the syntax reading) | Words |
| --- | ---: |
| Not in the syntax reading | 32 |
| Number ("one", "27") | 24 |
| Noun after a linking word | 19 |
| Describing word before a head (adjective or noun modifier) | 14 |
| Finite verb | 14 |
| Noun: object of a clause | 12 |
| Clause modifier (adverb) | 11 |
| Non-finite verb (to-infinitive, -ing, participle) | 10 |
| Verb of a second or later coordinated clause | 6 |
| Other (linking words, subjects, coordinated nouns, auxiliaries) | 18 |

About 40% of these words are held by another goal of the same turn: the judge wanted them in this goal (an attachment
or segmentation matter, not a dropped word). A lost clause is most often a piece root (20), a clause after "of" (12),
a second coordinated clause (12) or a clause after "to" (11).

The same classes on the training rows (dev-a, program check, below) show the same picture: a whole clause 104, a whole
thing 90, a word inside a kept thing 13. The second coordinated noun ("articles and tenses") is rare (1 on the eval
draw, 12 on dev-a).

## The program check (no LLM)

`lost-words.mjs dev <dev.csv> <baseline.jsonl>`: a content word of the input that no circuit of the reading holds
(the checker's `content-word-missing`) while the accepted goals of the row do hold it. It runs in seconds on the
judged training rows (dev-a for building, dev-b for checking) and on the gold set.

## The fixes (switch group `lost`, `SOP_GOAL_LOST=on/off`)

| Switch | What it does | Built on (dev-a) |
| --- | --- | --- |
| `relcoord` | A relative or linked clause on a thing that is made of coordinated clauses ("a program **that takes** points **and returns** the path"): each clause hangs on the thing. Before, the coordination was read as a thing and both clauses were lost. | lost clauses held by "that"/"who" + a coordination |
| `thanksfor` | "Thanks for the answer", "Thank you for helping me": the thing or action after "for" is the expression's topic (form.md). Before, it was lost and the topic was the reply to be found. | expressive with a "for" relation |
| `coordrel` | A clause hanging on things joined by "and"/"or" ("courses **or** books **which can help me**") holds for each thing; with "or", a linking word + a thing too. | relations from a coordination |
| `copulamod` | "Which statement about Agile **is true**?": a describing word said of the asked thing is its property. Before, it became a manner of the clause and was dropped. | copula with a question word on the subject |

## Results

### Training rows and gold set (program measures)

| Measure | Off | relcoord | thanksfor | coordrel | copulamod | All four |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| dev-a lost content words (built on) | 245 | | | | | 172 |
| **dev-b lost content words** (check) | 319 | 206 | 314 | 286 | 319 | **168** |
| dev-b frame roles F1 | 58.0 | 58.6 | 58.0 | 58.0 | 58.0 | 58.6 |
| Gold lost content words | 319 | | | | | 290 |
| Gold frame roles F1 | 58.9 | 59.2 | 58.9 | 58.9 | 58.9 | 59.2 |
| Gold references | 53.3% | 54.2% | 53.3% | 53.7% | 53.3% | 54.6% |
| Gold linking roles | 52.0% | 52.2% | 52.0% | 52.2% | 52.0% | 52.4% |
| Gold exact goals | 6.7% | 6.7% | 6.7% | 6.6% | 6.7% | 6.6% |

Segmentation does not move (gold F1 49.3, dev-b 64.0).

### Judged (Devin SWE-2, pworker `judge-devin`)

**Paired draw** (the 2026-12-08 draw, seed 126595970, read twice at HEAD with `SOP_GOAL_LOST` off and on, judge rules
`ce7ef15a1c83`, a copy of `store-v1`: 989 + 954 goals reused, 99 judged in 78 requests):

| Level | Off | On |
| --- | ---: | ---: |
| Flexible | 89.8% | 89.4% |
| Normal | 54.6% | 54.6% |
| Perfect | 36.4% | 36.8% |
| Below normal: missing words | 173 | 167 |
| Below normal: wrong reference | 142 | 147 |

Rows better / worse: normal 9 / 8, perfect 9 / 6, flexible 2 / 2. 67 goals changed in 24 rows.

**Fresh draw** (seed 369404992, judge rules v2 `a759f96b313b`, only the 70 differing goals judged in 11 requests):
among the 35 + 35 changed goals, normal or better 20 → 16 (rows 2 / 3), perfect 12 → 11, flexible 29 → 31.
Wrong references among the changed goals 3 → 9.

**By switch** (changed goals of both draws, rows better / worse at the normal level, verdicts reused):

| Switch | Paired draw | Fresh draw | Together |
| --- | --- | --- | --- |
| relcoord | 3 / 5 | 0 / 1 | 3 / 6 |
| thanksfor | 0 / 2 | 0 / 1 | 0 / 3 |
| coordrel | 4 / 1 | 0 / 1 | 4 / 2 |
| copulamod | 2 / 0 | 2 / 0 | 4 / 0 |

### Why the kept words do not lift the normal level

The goals that gain their clauses now hold pronouns and relative words of those clauses ("it", "they", "their"), and
the reference resolver binds many of them wrongly; the judge then rejects them for a wrong reference instead of a
missing word (verified on the rejected goals: "it is the treatment, not the brain", "they is Mahindra, not features").
Most changed goals come from long texts with several goals, where one changed clause also re-judges the whole goal.

## Decision

- `copulamod` on: judged 4 / 0 rows over two draws; gold and dev-b unchanged (few such sentences).
- `relcoord`, `coordrel`, `thanksfor` off. `relcoord` is the largest program gain and should be retried after the
  references inside nested clauses improve (the next step, references, is the second cause below normal).
- `thanksfor` changes very few rows; its losses are quoted material ("Please restate: Thanks for …") where "your" is
  not the assistant.

## Weak points

- Few changed goals (67 and 35 per side): the judged results are within noise in both directions.
- The paired draw used judge rules `ce7ef15a1c83`, the fresh draw v2; they are not mixed in one comparison.
- The program check counts a word lost when the accepted goals hold it; training labels often omit small goals, so it
  under-counts words of greetings and thanks.
- Per-switch judged numbers reuse verdicts of the group run; a few goals differ in combination only.

## Measured again on the new defaults (2026-12-11)

After the four reference rule fixes (strandedask, pronounword, rootgap, afterstatement) the three switches that were
off were measured again, each alone and all three together. Paired 2026-12-08 draw (seed 126595970), only the goals
that differ from the current defaults judged (Devin, rules ce7ef15a1c83, one pworker job `lost-retry-paired`).
Accepted goals out of the differing ones, off to on; rows better / worse at the normal level.

| Switch | Flexible | Normal | Rows (normal) | dev-b lost words | Gold references | Controls |
| --- | --- | --- | --- | ---: | ---: | ---: |
| `relcoord` | 31 to 21 of 37 | 17 to 11 of 37 | 3 / 5 | 314 to 201 | 53.3 to 54.2% | 14 / 14 |
| `coordrel` | 22 to 21 of 24 | 12 to 15 of 24 | 4 / 1 | 314 to 281 | 53.3 to 53.7% | 14 / 14 |
| `thanksfor` | 2 to 2 of 2 | 2 to 0 of 2 | 0 / 2 | 314 to 309 | unchanged | 14 / 14 |
| all three | 55 to 44 of 63 | 31 to 26 of 63 | 7 / 8 | 314 to 163 | 53.3 to 54.6% | 14 / 14 |

Gold frame F1 stays 58.9 to 59.2, gold linking roles 52.0 to 52.4%. Segmentation and the external suite (60 of 99
reported, 74 of 78 contrast sets) do not move.

What the changed goals look like (5 per switch read):
- `coordrel`: better in the long texts with "X and Y that ..." (the trade-expert text and two Flux prompts, where a
  goal that was rejected becomes accepted); worse in one messy pasted text. Flexible level is flat once rejected goals
  are counted (accepted minus rejected 20 and 20); normal level 0 to 8.
- `relcoord`: mixed. It fixes "words that start with a vowel and end with ..." but a long multi-request text turned into
  10 goals the judge could not check, and two rows lost an accepted goal to a wrong reference.
- `thanksfor`: worse. "Thanks for your help with the transition" gets a topic that the judge rejects; the old bare
  "thanks" was accepted.

Decision: `coordrel` goes on by default (normal level does not drop and rises on 4 of 5 changed rows, flexible flat,
gold and controls do not drop; the sample is small, p 0.38). `relcoord` and `thanksfor` stay off.
Data: `local-data/soplang-nlu/goal-rules/lost-retry/` (store, answers, gold and suite outputs), runs in `$SOP_NLU_RUNS/lr/`.

## Reproduce

```sh
cd soplang-nlu
G=$SOP_NLU_LOCAL_DATA/semantic-goal/goal-seg     # dev-a/dev-b; readings in lw-a, lw-b (syntax symlinked from syn-a, syn-b)
SOP_GOAL_LOST=on node tests/benchmark/semantic-goal/run-baseline.mjs goals $G/dev-b.rows.jsonl $G/lw-b --reader brainvss --tag on1
node tests/benchmark/semantic-goal/lost-words.mjs dev $G/dev-b.csv $G/lw-b/baseline.on1.jsonl --show 3
SOP_GOAL_LOST=on node tests/benchmark/semantic-goal/gold-metrics.mjs
# classes on a judged run (counting only)
L=<workspace>/local-data/soplang-nlu-paired-2026-12-09
SEMANTIC_GOAL_JUDGED=$L/store-v1 node tests/benchmark/semantic-goal/lost-words.mjs judged $SOP_NLU_RUNS/2026-12-09-paired-semantic-goal-official-fresh-s126595970 --rules 'judge-rules ce7ef15a1c83'
# paired judged test: $L/judge-lost.sh (pworker job job-ed1286fdee79), then
node $L/paired.mjs <off run> $L/store-lost <on run> $L/store-lost 'judge-rules ce7ef15a1c83'
# fresh draw: $L/fresh-lost.sh (seed 369404992), judge-differing.mjs prepare/store/compare, pworker job job-639eabf444c0
# per switch: $L/switch-levels.mjs <off baseline> <run>/perswitch/baseline.<switch>.jsonl <store> <rules>
```

| Data | Where |
| --- | --- |
| Paired runs (off, on) | `$SOP_NLU_RUNS/2026-12-09-lostwords-{off,on}-semantic-goal-official-fresh-s126595970`; `paired-lost.json` in the on run |
| Fresh runs (off, on) | `$SOP_NLU_RUNS/2026-12-09-lostwords-fresh-{off,on}-semantic-goal-official-fresh-s369404992`; verdicts in `…-on-…/differing/store` |
| Verdicts (paired) | `local-data/soplang-nlu-paired-2026-12-09/store-lost` (a copy of store-v1 + 99 goals) |
| Classes (eval, counting) | `local-data/soplang-nlu-paired-2026-12-09/lost-words-classes.json` |
| Dev and gold outputs | `local-data/soplang-nlu/semantic-goal/goal-seg/lw-{a,b}`, `lw-gold.*.txt` |

Up: [Results](../README.md).
