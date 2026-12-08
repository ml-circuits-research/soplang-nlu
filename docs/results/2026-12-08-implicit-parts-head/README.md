[Home](../../README.md) › [Results](../README.md) › Implicit-parts head

# Implicit-parts head: doers, objects and elided verbs (2026-12-08)

This page: a small head on the syntacticSegmenter trunk that says, for a verb, who does it and what it is done to (a
word of the text, the speaker, the one addressed, "not in this text", or "none"), and whether a piece has no verb.
The goal rules use it to fill a doer or object that is still missing, marked `inferred`. The owner asked whether this
helps with the "missing" cause of the [judged baseline](../2026-12-08-semantic-goal-baseline-judge/README.md) (200
goals). Kind: Reference (measurement record).

**No measurable gain yet; keep it off.** The head does what it was built for: on the goals it changes, the judge's
"missing" complaints fall by 40-60%. But the part it fills is often the wrong thing (a role, reference or form
complaint takes the place of "missing"), and most goals it touches have other wrong wires, so few goals flip: on two
fresh draws, goals accepted 4 → 8 (scope `needed`) and 25 → 31 (scope `any`), rows better/worse 5/1 and 8/3,
p ≈ 0.22 each, not significant. Invented parts stay rare (2-7 wires in 21-169 goals); the real risk is a wrong
value, not a value nobody meant. The rules alone already leave a needed doer or object out only rarely (1.4% and 3.6%
of the labelled verbs of 700 held-out training rows). The elided-verb flag is learned well (96% / 99.6%) but only
repeats what the syntax reading already says; the rules do not use it.

## What the head predicts

| Output | Where | Values |
| --- | --- | --- |
| doer | at the word of an action's verb | a word of the piece (a pointer), `user` (the speaker), `assistant` (the one addressed), `outside` (meant but not in this piece), `absent` (no doer) |
| object | same | same values (`theme`, else `topic`) |
| elided | at the first word of a piece | the piece states or asks something with no verb ("On Tuesday", "How about Portuguese food?") |

Same recipe as the other hint heads (`hints.py`, `rolehint.py`): the frozen segmenter trunk that brainVSS carries, one
own transformer layer, pointer heads with learned keys for the special values. 0.8 MB, about 20 s of GPU training.

## Training labels, made by code

No LLM call per example (owner, 2026-12-08). Builder: `strategies/syntactic-segmenter/implicit-data.mjs`.

| Source | What it gives | Labels |
| --- | --- | --- |
| Accepted goal circuits of `semantic-goal/train` (DeepSeek-accepted goals only, as the other heads) | doer and object of every action wire whose verb word is in a piece | 10,700 verbs in 6,908 pieces of 6,531 rows. Doer: word 3,739, assistant 2,600, user 2,438, absent 1,773, outside 150. Object: word 7,715, absent 2,029, outside 731 |
| Repairs (column `replaced_goals`: the rejected goal and its accepted rewrite) | a doer or object the rewrite has and the rejected goal lacked | 187 rows, 352 goals: 34 doers and 58 objects added |
| `corpus-annotations/train` turns + their syntax reading (`syntax/train/general/<source>`), 4,000 turns each of TreeDST, SMCalFlow, MultiWOZ, SGD, Taskmaster, TOPv2, SNIPS | an imperative with no subject: doer `assistant`; a labelled turn whose reading has no clause verb: elided; TreeDST: a value the state update adds that only the context says: object `outside` | 9,637 imperatives, 2,143 elided pieces (25,781 with a verb), 12 carried-over values |
| Verdicts with cause "missing" | not used as labels: the judge's note names what is missing in words, not a part we can point at reliably | 5,524 wire verdicts on training inputs (largest groups by the note: doer 1,129, quantity 583, coordination 392, object 375, verb 284) |

**What the corpora do not carry.** The dialogue state of SGD and MultiWOZ is not in the columns (SGD `state` keeps only
`active_intent` and `requested_slots`; MultiWOZ keeps the turn's dialogue acts). TreeDST's `added` paths do carry
values carried over from the context, but almost always the turn says them with a pronoun ("Book it for one night"):
that is a reference, not a missing part. Only 12 labels came from carry-over.

Held out: the 700 labelled training rows of the goal-rules-roles dev set (for measure a) and 1 source id in 10 (the
head's own held-out). Never read: any `eval/` folder, `legacy/`, the official benchmark texts.

### Spot check of the labels (pworker `judge`, 105 labels, 11 requests)

| Source | Judged right |
| --- | --- |
| circuits, doer | 20 of 30 |
| circuits, object | 17 of 25 |
| repairs (added part) | 10 of 15 |
| corpus, imperative → addressee | 14 of 15 |
| corpus, elided verb | 15 of 15 |
| corpus, carried-over (TreeDST) | 1 of 5 |
| **all** | **77 of 105 (73%)** |

The carried-over labels are wrong by construction: they sit on the first verb ("would *like* to reserve it"), not on
the verb that takes the thing. They are 12 of 35,000 pieces; the builder should drop them. Some "wrong" verdicts on
circuit labels are a pronoun against its antecedent ("He" against "God"), which the rules treat alike.

## Measure a: the head alone, and against the rules (training-side held-out rows)

Head on its held-out pieces (3,512 pieces, `implicit.py measure`):

| Output | Accuracy | Notes |
| --- | --- | --- |
| doer, all | 91.2% (2,081) | assistant 97.6%, user 91.9%, word 75.2%, absent 86.1%, outside 0% (15) |
| object, all | 69.5% (1,101) | word 73.0%, absent 74.5%, outside 32.0% |
| doer when p ≥ 0.7 | 95.5% on 90.6% of verbs | |
| object when p ≥ 0.7 | 80.8% on 73.5% of verbs | |
| elided | 96.2% of elided pieces, 99.6% of pieces with a verb | learned from the syntax reading; adds little beyond it |
| parts a repair added | doer 4 of 7, object 2 of 7 | the cases the judge wanted; too few to say more |

Against the rules, verb by verb, on the 700 held-out dev rows (`tests/benchmark/semantic-goal/implicit-vs-rules.mjs`;
1,385 verbs where the labels and the rules both have the action on the same word):

| | Doer | Object |
| --- | --- | --- |
| Rules alone right | 1,267 (91.5%) | 1,151 (83.1%) |
| Missing in the rules, present in the label | 20 (1.4%) | 50 (3.6%) |
| With the head (scope `needed`, no guards) right | 1,266 | 1,151 |
| With the head (scope `any`) right | 1,262 | 1,144 |
| With the head (scope `needed`, guards) right | 1,266 | 1,151 |

The rules seldom leave a needed doer or object out (the checker's own count: 4.6% of wires). Most labelled gaps are
verbs the valency table does not mark as needing the part ("come up with", "look for", a relative clause's doer), so
the `needed` scope never asks the head about them; the `any` scope asks, and then fills more wrong values than right
ones (doer 1 right, 7 wrong or invented; object 2 right, 15 wrong or invented).

## Measure b: judged, rules with and without the head (fresh draw)

How: a fresh 10% draw of the fresh pool (seed 897963032, 300 rows, `run-official.mjs prepare` + `read`), the same
brainVSS readings read by the current rules twice: without the head (base) and with it; only the goals that differ are
judged, through pworker's `judge` (`judge-differing.mjs`, about 10 goals a request, judge rules `ce7ef15a1c83`, complete
wires required, a store of its own). The rules give the same goals on a second base run (0 rows differ), so every
difference is the head's. Rules: commit 7f853b3 (goal rules of d7239f6); the later rule commits 4402df8 and dae9823 came after these readings.

Variants (all `SOP_GOAL_IMPLICIT=on`, `MIN` 0.7):

| Variant | Scope | Guard | Rows that differ | Goals accepted base → head | Rows better / worse | p (sign test) |
| --- | --- | --- | --- | --- | --- | --- |
| needed | doer/object the verb needs | none | 22 | 3 → 5 (of 43) | 3 / 1 | 0.63 |
| needed + both guards | same | same value; speaker/addressee only when the piece names them | 6 | 1 → 2 (of 15) | 1 / 0 | 1 |
| needed + same-value guard | same | same value | 19 | 2 → 4 (of 38) | 3 / 1 | 0.63 |
| any | every doer/object the head is sure of | none | 62 | 47 → 42 (of 168/169) | 6 / 8 | 0.79 |
| any + same-value guard | same | same value | 46 | 17 → 22 (of 109/110; 2 open) | 6 / 1 | 0.13 |

**Where the head moves the judge's causes** (wrong wires named by the judge in the goals that differ, base → head):

| Variant | missing | role | reference | form | invented |
| --- | --- | --- | --- | --- | --- |
| needed | 32 → 14 | 16 → 23 | 12 → 18 | 2 → 6 | 1 → 4 |
| any | 83 → 40 | 57 → 77 | 41 → 59 | 6 → 17 | 5 → 6 |
| any + same-value guard | 67 → 28 | 40 → 48 | 37 → 50 | 2 → 13 | 4 → 4 |

So the head does what it was built for: the judge's "missing" complaints on these goals fall by half or more. But a
filled part is often the wrong thing (a role, reference or form complaint instead), and a goal is accepted only when
every wire is right: most of these goals have other wrong wires too (about one goal in three is accepted at all), so
very few goals flip. "Invented" stays rare (4-6 wires in 40-170 goals).

Read by hand (5 differing goals):

| Text | With the head | Judge |
| --- | --- | --- |
| "Is there a good way to compare credit cards?" | `compare agent=user … inferred=agent` | accepted (base rejected: "compare" has no doer) |
| "Why is it hard to comply with EUDR for ressources sourced from China?" | `comply agent=user … inferred=agent` | accepted (base rejected) |
| "I want to become a pro-level Prompt Engineer specialized in creating master prompt templates …" | `create agent=user inferred=agent` | the goal accepted (base rejected) |
| "—BEGIN RESPONSE— … because the chocolate has a very smooth …" (spoken answers) | `provide agent=$q1 theme=$q1` | rejected: the same thing as doer and object; the same-value guard stops this |
| "Was it always expensive to live there?" | `live agent=user` | a general question: "user" is a guess the judge sometimes accepts and sometimes not; the person guard stops it, and also stops the two accepted gains above |

The same-value guard is the default (`SOP_GOAL_IMPLICIT_GUARD=same`); the person guard (`person`) cost the gains above.
Both guards were chosen on this draw, so the variant was checked again on a second fresh draw:

Second draw, seed 954891574 (300 rows; nothing chosen on it):

| Variant | Rows that differ | Goals accepted base → head | Rows better / worse | p | missing | role | reference | form | invented |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| needed + same-value guard | 12 | 2 → 4 (of 21) | 2 / 0 | 0.5 | 24 → 11 | 8 → 26 | 12 → 18 | 0 → 8 | 0 → 2 |
| any + same-value guard | 36 | 8 → 9 (of 63; 1 open) | 2 / 2 | 1 | 57 → 34 | 28 → 43 | 22 → 38 | 4 → 18 | 5 → 7 |

Both draws together: `needed` + guard 4 → 8 goals, rows 5 better / 1 worse (p 0.22); `any` + guard 25 → 31 goals,
rows 8 / 3 (p 0.23). The first draw's 6 / 1 for `any` did not hold on the second (2 / 2).

Wrong values the second draw shows: "Back pain, lower abdomen pain, feeling heavy on throat": `feel agent=assistant`
(the user feels it); "How do you think either feels about the other?" (about Max and Slazac): `love agent=user`; a
filled object `theme=$i1` that is the wrong thing of the sentence. A right one: "Do you can recommend me 2 books on
lending physical objects": `lend agent=user`, accepted.

## Next step

| Step | Why |
| --- | --- |
| Choose the filled value better before filling more | the loss is wrong values: `user` against `assistant` for states and feelings, and object pointers (73% on held-out pieces). A higher bar (p ≥ 0.9 keeps 53% of objects at 87%) or the noun kind head's person sign at the pointed word |
| Labels for the doer of relative and nested clauses | the largest labelled gap the `needed` scope never asks about ("a fox named Louis who finds a movie": find's doer); add them from the circuits with the relative word's antecedent |
| Drop the TreeDST carry-over labels | wrong by construction (1 of 5 right), 12 labels |
| Judge on a larger set before turning it on | each draw changes only 12-46 rows; a gain of a few goals needs several draws to show |

Judges: pworker `judge` (SWE-2 first; DeepSeek through vibe answered 16 of the 31 calls of the `any` run when SWE-2 was
rate-limited). Both sides of a row are in the same call, so the comparison stays paired.

## Reproduce

```sh
node strategies/syntactic-segmenter/implicit-data.mjs $L/syntactic-segmenter/implicit/data.jsonl --dev <goal-rules-roles dev.csv>
$L/syntactic-segmenter/implicit/run-train.sh                     # train + measure on the GPU through tools/gpu-run.sh
R=$SOP_NLU_RUNS/2026-12-08-implicit-semantic-goal-official-fresh-s897963032
node tests/benchmark/semantic-goal/run-official.mjs prepare --run $R && node tests/benchmark/semantic-goal/run-official.mjs read --run $R
SOP_GOAL_IMPLICIT=on SOP_GOAL_IMPLICIT_SCOPE=any node tests/benchmark/semantic-goal/run-baseline.mjs goals $R/draw.jsonl <syntax cache> --reader brainvss --tag <tag>
node tests/benchmark/semantic-goal/judge-differing.mjs prepare|store|compare …   # with SEMANTIC_GOAL_JUDGED=<own store>
```

## Files

| File | Content |
| --- | --- |
| `strategies/syntactic-segmenter/implicit-data.mjs` | the label builder (all sources) |
| `strategies/syntactic-segmenter/implicit.py` | the head: train, measure, serve |
| `strategies/goal-rules/implicit.mjs` | the rules' use of the head (`SOP_GOAL_IMPLICIT`, `_SCOPE`, `_MIN`, `_GUARD`, `_PARTS`, `_HEAD`) |
| `tests/benchmark/semantic-goal/implicit-vs-rules.mjs` | measure a against the rules |
| `local-data/soplang-nlu/syntactic-segmenter/implicit/` | `data.jsonl`, `data.stats.json`, `i1/implicit.pt`, `i1/measure.json`, logs |
| `local-data/soplang-nlu/semantic-goal/implicit/` | `dev/` (measure a readings), `spot/` (label spot check), `judge-*` (requests, answers), `verdicts-store/` |
| `$SOP_NLU_RUNS/2026-12-08-implicit-semantic-goal-official-fresh-s897963032`, `…-implicit2-…-s954891574` | the draws, base reading `baseline.jsonl`, the variants `baseline.imp-*.jsonl` |

Up: [Results](../README.md).
