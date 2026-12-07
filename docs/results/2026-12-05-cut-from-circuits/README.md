# Tiny cutter, iteration 3: cuts computed from the gold circuits (2026-12-05)

The problem (owner's): the tiny cutter of iterations 1-2 learned from cuts that Qwen4 and DeepSeek wrote from vague
prompt rules. The two writers agree on only about 30% of whole cuts, so no model can score far above that against
either. The fault was the missing criterion, not the models.

The fix: a crisp definition. **A piece is one clause of the SOP Lang syntax circuit**, and the cut is computed by code
from the circuit (`strategies/cutter/cut-from-circuit.mjs`; the definition is in
[strategies/cutter/README.md](../../../strategies/cutter/README.md)). No model, no style.

**Result in short.**

- **The definition is consistent.** Joining the pieces back gives the original circuit exactly for 97.6% of the
  237,216 texts (96.7% of the real segments).
- **The model learns it far better than the style-mixed cuts.** On the held-out split the new tiny cutter matches
  the circuit-derived cut exactly on 81.8% of texts (boundary F1 92.8%, attach right on 90.7% of found pieces). The
  iteration-2 model reached 38% exact against DeepSeek's cuts. On long real texts (21+ words) it is still weak:
  34% exact, boundary F1 81%.
- **End to end it does not beat iteration 2 yet.** In the strict judge on the 50 long texts, the new cutter with
  brainVSS c14 is accepted on 10 of 50 (20%), against 13 of 50 (26%) for tiny-it2 + c14. With brainVSS c17ns it is
  14 of 50 (28%). The differences are 1-3 texts, within the noise of 50 texts. Most rejections are brainVSS reading
  a piece wrongly (a noun read as a verb, code broken into words); the new cut is finer (237 pieces against 205), so
  brainVSS gets more short fragments.

## Short names used below

| Name | What it is |
| --- | --- |
| circuit cut | The cut computed by `cut-from-circuit.mjs` from a text's gold circuit. |
| round trip | Each piece's circuit is taken from the whole circuit (`derivePiece`), and cut-then-read's `join` puts them back with the cut's attachments. The round trip is exact when the result has the same core (`coreOf` of `lib/syntax.mjs`: same words on the same keys, same ties) as the whole circuit. |
| tiny-circ | The tiny cutter trained on the circuit cuts (this iteration). Same model as tiny-it2: 4 layers, width 192, 2.8M parameters, 5.6 MB. No style token. |
| tiny-it2 | The tiny cutter of iteration 2, trained on Qwen4 and DeepSeek cuts, run here with the DeepSeek style token. |
| c14, c17ns | brainVSS models: `v14-ka-c14-slim` and `v16ns-ka-c17ns-slim` (pinned by path), on CPU. |
| exact cut | The same pieces (kind, joint words, piece words) and no other. |
| boundary F1 | F1 over the places between two neighbouring words where the unit changes (a unit is a piece's words or its joint). |
| piece F1 | F1 over whole pieces (kind, joint, words). |
| attach (all), attach (found) | Reference attachments whose piece is found with the same words and whose attach word is the same: over all reference attachments, or over those whose piece was found. |
| joint | The linking words of the tie that are in no piece: the `marker` of the relation or the `conjunction` of the coordination. |
| L8, L1, L3 | Strict judge grades (`tests/benchmark/syntax/rules.md`): L8 accepted; L1 a clause written wrongly (wrong form or verb); L3 words in the wrong wire or a wrong tie. |

## The definition, briefly

| Part | From the circuit |
| --- | --- |
| piece | One `syntax.clause` wire (a clause with a verb, a nonfinite clause or a fragment with no verb) with its nominals and inner relations, down to the next clause. A clause interrupted by a nested clause has a gap. |
| joint | The `marker` of the relation that ends at the clause, or the `conjunction` right before a conjunct of a coordination of clauses. A relative word that the circuit holds as a nominal ("who" as subject) stays in the piece. |
| attachment | The verb of the clause the tie starts from (or its first own word), the head of the nominal it starts from, the conjunction of a coordination; for a coordination of clauses, the verb of the conjunct before. |
| kind | `main` (tied to nothing, or a later conjunct), `sub` (tied from a clause), `rel` (tied from a nominal), `nonfinite` (a tied clause of form `nonfinite`), `paren` (a tied piece in brackets). |
| discourse words | Where the circuit puts them. |
| kept together | Two clauses that share a wire (one subject), a fragment with `ellipsis` and its clause. |
| fallbacks | The child piece merges into its parent when the joint is not one run right before the piece ("want **you to** act"), a piece crosses another's gap, a piece has two ties, or ties form a cycle. |

Unit tests (`strategies/cutter/cut-from-circuit.test.mjs`, invented sentences): 18 of 18 give the expected cut and
attachments and an exact round trip. They cover "and" between main clauses, a shared subject, "although" and
"because" clauses, relative clauses (one interrupting its main clause, one with "who" as subject), a to-infinitive,
a participle after a noun ("compared to other options"), "by designing", a part with no verb, a heading, an ellipsis
fragment, a list, three coordinated commands, brackets, a discourse word around a nested clause, coordinated
subordinate clauses, and a question-word clause.

Changes to cut-then-read's `join` that the round trip needed (they apply to every cutter): a `main` piece without a
joint is coordinated with the clause its attachment names (a coordination with no conjunction); "A, B and C" makes
one coordination, not two; and when the earlier clause is the end of a relation made by the join, the relation now
ends at the new coordination ("if A and B, ..."). The 19 worked examples of cut-then-read still pass.

## The data (not stored in the dataset)

Owner decision: the circuit cut is computed from the `sop` column, so it is not stored in webmeet-dataset. It is
built under `$SOP_NLU_LOCAL_DATA/cutter/from-circuits/` (git-ignored); the exact commands are in the README there:

```sh
node --max-old-space-size=20000 strategies/cutter/build-from-circuits.mjs
```

Built from soplang-nlu 7af4182 and webmeet-dataset 6f59ebfe2.

- **Sources** (webmeet-dataset `syntactic/`): every judged row of `general/real-segments/` (WildChat, oasst2, GSM8K,
  qa-pipeline); not `real-segments-pieces` (derived from these). Plus a random sample of the other training messages:
  140,000 of 11+ words and 60,000 of 1-10 words.
- **Excluded by text** (`strategies/cutter/eval-texts.mjs`): every string of webmeet-dataset `nlu/`, the official
  benchmarks (`$SOP_NLU_RUNS/*official*`), the public prompts (MT-Bench, ARC-Challenge, IFEval), every
  `$SOP_NLU_RUNS/*benchmark*` folder, and the 140 rows of the qa-formaliser measure/dev sets. A text is excluded when
  its normalised form equals an evaluation string, holds or is held by one of the 140 rows, or shares half of its
  6-word runs with evaluation strings. Excluded: 11,677 same text, 9,076 near duplicates, 178 qa-formaliser rows.
- **Split** by source turn, with the same hash as `rephrasing/` (real segments by turn id, other messages by file):
  train 189,331, dev 23,536, test 24,349 texts; no turn in two splits.

| Texts | Rows | Round trip exact | One piece | Pieces per text |
| --- | ---: | ---: | ---: | ---: |
| Real segments, 1-10 words | 15,574 | 98.7% | 81% | 1.21 |
| Real segments, 11-20 | 12,453 | 98.2% | 28% | 2.08 |
| Real segments, 21-40 | 7,635 | 92.9% | 9% | 3.48 |
| Real segments, 41+ | 1,554 | 81.8% | 10% | 6.26 |
| Real segments, all | 37,216 | 96.7% | | |
| Messages, 11+ words | 140,000 | 97.4% | 16% | 2.64 |
| Messages, 1-10 words | 60,000 | 98.7% | 62% | 1.44 |
| **All** | **237,216** | **97.6%** | | |

Pieces by kind: main 362,862; nonfinite 104,514; sub 47,541; rel 22,355; paren 228. Joints: 147,473.

Fallback merges used: the joint is not one run right before the piece 6,927 (mostly "want you to act": a subject
before "to"); two ties into one piece 707; a cycle of ties 144; a piece crossing another's gap 168; a group with no
clause joining its neighbour 29.

Where the round trip fails (real segments, 1,262 texts): the join cannot rebuild a relation that starts at a
coordination of clauses ("On Sunday, he goes to church and comes back": `On` starts at the coordination) or at a
fragment clause with no words of its own (an empty fragment before "If ..."); the join starts such a tie at a word's
wire instead. Grammar allows those starts too (rules.md: the start of a relation may be the clause or a nominal of
it), so most of these cuts are still usable.

### Agreement of the Qwen4 and DeepSeek cuts with the circuit cut

The texts of `webmeet-dataset/legacy/rephrasing/` that are in this data (`strategies/cutter/compare-rephrasing.mjs`; the
circuit cut is the reference):

| Writer | texts | exact cut | exact, kinds ignored | boundary F1 | piece F1 | attach (found) | pieces per text, writer / circuit | exact 1-10 / 11-20 / 21-40 / 41+ |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | --- | --- |
| Qwen4 | 5,684 | 44.0% | 47.2% | 67.6% | 49.8% | 74.4% | 2.29 / 2.58 | 77.2% / 47.3% / 19.3% / 3.8% |
| DeepSeek | 7,746 | 35.0% | 41.7% | 80.5% | 58.8% | 80.3% | 3.35 / 3.72 | - / 65.3% / 35.1% / 10.5% |

On long texts the writers agree with the circuit about as rarely as with each other: 19-35% exact on 21-40 words.
Both cut coarser than the circuit (fewer pieces per text).

## Training

Same recipe as tiny-it2, with no style token: the encoder pretrained for 3 epochs on syntax labels of 200,000
`syntactic/` messages (the dev and test texts and every evaluation text left out; label accuracy 95.5%), then 8 epochs
on the circuit cuts (batch 64, dropout 0.2, AdamW, two texts joined into one with probability 0.5). Best dev exact cut
81.6% (epoch 7). Trained on the GPU beside the running brainVSS c17 job, under the owner's exception for this tiny job
(`train.sh`: cgroup cap 60 GB, watchdog, stop below 10 GB available): pretraining 6 minutes, training 21 minutes.
Prediction on CPU: 0.6 ms per text.

## Results on the held-out test split

Reference: the circuit cut of the test texts.

| Subset | texts | Cutter | exact cut | boundary F1 | piece F1 | attach (all) | attach (found) |
| --- | ---: | --- | ---: | ---: | ---: | ---: | ---: |
| all test | 24,349 | tiny-it2 | 59.9% | 79.3% | 66.0% | 40.3% | 78.9% |
| all test | 24,349 | **tiny-circ** | **81.8%** | **92.8%** | **85.8%** | **74.8%** | **90.7%** |
| real segments | 3,726 | tiny-it2 | 58.9% | 71.6% | 56.9% | 32.1% | 75.7% |
| real segments | 3,726 | **tiny-circ** | **72.9%** | **84.4%** | **72.8%** | **56.3%** | **83.1%** |
| real segments, 21+ words | 930 | tiny-it2 | 17.4% | 68.9% | 39.6% | 23.3% | 67.7% |
| real segments, 21+ words | 930 | **tiny-circ** | **34.2%** | **81.4%** | **57.7%** | **46.2%** | **77.7%** |
| messages, 1-10 words | 6,100 | tiny-it2 | 80.9% | 78.4% | 79.3% | 46.9% | 84.8% |
| messages, 1-10 words | 6,100 | **tiny-circ** | **92.6%** | **92.8%** | **92.1%** | **81.3%** | **95.0%** |
| messages, 11+ words | 14,523 | tiny-it2 | 51.3% | 80.9% | 64.9% | 41.4% | 78.8% |
| messages, 11+ words | 14,523 | **tiny-circ** | **79.6%** | **94.5%** | **87.1%** | **78.2%** | **91.5%** |

tiny-circ exact cut by length: 93.1% (1-10 words), 82.0% (11-20), 56.1% (21-40), 36.3% (41+). For comparison,
iteration 2 reached 37.8% exact against DeepSeek's cuts and the two writers agreed on about 30%. tiny-it2's low
"attach (all)" here is partly by definition: it gives no attachment to a jointless main piece, which the circuit cut
ties as a coordination.

## End to end: the 50 long rows of the qa-formaliser measure set

The 25 rows of 21-40 words and 25 of 41+ words of `../2026-12-05-qa-formaliser/measure.jsonl`: cut by tiny-circ
(`e2e.mjs --attach-all=1`, so every piece's attach answer is used), pieces read by brainVSS on CPU, joined by
cut-then-read's join (no merging back). All 50 circuits are valid with both readers. tiny-circ cuts the 50 texts into
237 pieces (main 139, nonfinite 48, sub 32, rel 18); tiny-it2 cut them into 205.

**Strict judge.** Two fresh Claude Opus agents judged blind (`strict-judge/`), with the method of
`../2026-12-05-tiny-cutter/strict-judge`: circuits normalised, shuffled per row and labelled, the key kept apart
(`key.jsonl`). A circuit identical to one graded by the earlier strict judges (same text, same normalised circuit)
takes that verdict (`reused.jsonl`: 26 reader circuits). 66 circuits were judged. tiny-it2 + c14 is the earlier
verdict (round 4 there).

| Cut + reader | 21-40 | 41+ | all 50 |
| --- | ---: | ---: | ---: |
| tiny-circ + c14 | 8/25 (32%) | 2/25 (8%) | **10/50 (20%)** |
| tiny-circ + c17ns | 12/25 (48%) | 2/25 (8%) | **14/50 (28%)** |
| tiny-it2 + c14 (earlier) | 11/25 (44%) | 2/25 (8%) | **13/50 (26%)** |

Grades: tiny-circ + c14 L1 22, L3 18; tiny-circ + c17ns L1 23, L3 13; tiny-it2 + c14 L1 11, L3 24, L5 2. Per text,
against tiny-it2 + c14: tiny-circ + c14 is accepted only on m68, m81 and loses m51, m53, m59, m74, m84; tiny-circ +
c17ns wins m65, m68, m69, m72, m81 and loses m51, m53, m59, m84.

What the rejections say:

- **Most are brainVSS's own piece readings**, the same kinds as in iteration 2: a noun or preposition read as a verb
  ("like", "means", "moves", "SYNC", "will"), the auxiliary held as the verb with the main verb as a modifier ("is
  swarming", "are writtten"), a command heading that loses its verb ("Teach appropriate scratching behavior"), code,
  SQL and CSS broken into words, nominals split or merged ("airport duty free shop", "your wit").
- **Some are the cut, on long odd texts**: m79 cut "is a very old and ancient one" apart; m80 joined two sentences into
  one sub piece and left "to" as a one-word piece; m56 made "how child narrator in a portrait of the artist" a
  relative piece. This matches the test split: 34-36% exact cut on real texts of 21+ words.
- **The finer cut costs brainVSS some texts** (m51 "about to play", m53 "present them" read as a command): shorter
  pieces give brainVSS less context.

## What to do next

1. Long real texts are where the cut still fails (34% exact on 21+ words, 36% on 41+). There are only 9,189 real
   segments of 21+ words in the training data; more judged long real segments, or the circuits of the long official
   training texts, would help most.
2. Merge pieces back for brainVSS (cut-then-read's max20, `e2e.mjs --max=20`): the circuit cut is fine-grained, and
   brainVSS read merged pieces better in iteration 2 (c17ns max20: 36% there).
3. brainVSS on pieces: train it on the piece circuits derived from the circuit cut (`derivePiece`): with an exact
   round trip for 97.6% of texts, those piece labels are consistent with the join by construction.
4. Teach the join to start a relation at a coordination or at an empty fragment, which would lift the round trip from
   97.6% toward 99%.

## Files

| Path | Contents |
| --- | --- |
| `../../strategies/cutter/cut-from-circuit.mjs`, `cut-from-circuit.test.mjs` | The circuit cut, derived piece circuits, round trip, tests |
| `../../strategies/cutter/build-from-circuits.mjs`, `eval-texts.mjs`, `compare-rephrasing.mjs` | The data build, the evaluation-text exclusion, the writer comparison |
| `e2e-c14/`, `e2e-c17ns/` | End-to-end cuts (`cuts.jsonl`, `tiny.jsonl`) and joined readings |
| `strict-judge/` | Packets, key, verdicts, reused verdicts, `build-packet.mjs`, `score.mjs` |
| `$SOP_NLU_LOCAL_DATA/cutter/from-circuits/` (not in git) | Data, checkpoint (`ckpt/model.pt`), logs, test predictions |
