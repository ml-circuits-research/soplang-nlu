# brainVSS c18: pieces cut by code from the gold circuits (2026-12-05)

The question: c17ns was trained on pieces from the tiny cutter's coarse cut. Does brainVSS read better if its training
pieces are cut by code from the gold circuit (`strategies/cutter/cut-from-circuit.mjs`: one piece = one clause,
round trip 97.6%) and merged back up to 20 words? c18 differs from c17ns only in where the pieces come from. The
recipe is the same: v15 records plus pieces, K = 2, one epoch from c14 with c9's command.

**Result.**

- **Official benchmark v3 (DeepSeek judge).** c18 is about the same as c17ns, within a few texts, and above c14 on
  everything but 1-5 words. NLU is 90.6% (c17ns 91.0%, c14 90.5%). Real pieces are 70.3% (c17ns 70.6%, c14 69.0%).
  Normal-text pieces are 71.4% (c17ns 71.2%, c14 69.8%). Turns with every piece accepted are 46.4% (c17ns 46.1%).
- **End to end on the 50 long rows (strict blind Claude judge, circuit-cut tiny cutter).** c18 at max 20 is accepted
  on 16/50 (32%), c17ns at max 20 on 17/50 (34%). At max 0, c18 is 13/50 (26%), against 14/50 for c17ns and 10/50 for
  c14. Merging back to 20 words helps both models (+3 texts each).
- **Verdict.** The crisp circuit-derived pieces are as good as the tiny cutter's pieces, not better. They are fewer
  (21.5k rows kept against 27.8k), and they come with no cutter model. c18 does not beat the installed c17ns, so it is
  not installed (the coordinator decides).

## Short names used below

| Name | What it is |
| --- | --- |
| c14 | brainVSS `v14-ka-c14-slim`, the starting point of every model here. |
| c17ns | brainVSS `v16ns-ka-c17ns-slim` (installed): c14 plus one epoch on v15 + 27,804 pieces from the tiny cutter's coarse cut (no style token). |
| c18 | brainVSS `v17-ka-c18-slim` (this run, 27.9 MB): c14 plus one epoch on v15 + the circuit-derived pieces below. |
| circuit cut | The cut that `cut-from-circuit.mjs` computes from a text's gold circuit (one clause per piece). |
| tiny-circ | The tiny cutter trained on circuit cuts (`$SOP_NLU_LOCAL_DATA/cutter/from-circuits/ckpt`, 5.6 MB). |
| max 0 / max 20 | The cut as made / with pieces merged into the piece they attach to while the result has at most 20 words (cut-then-read `mergePieces`). |
| K | Copies of the real-segment rows in the training records (2, as for v15/v16). |
| L8, L1, L3, L6 | Judge grades (`tests/benchmark/syntax/rules.md`): L8 accepted; L1 a clause written wrongly (wrong form, a noun read as a verb); L3 a word in the wrong wire or a wrong tie; L6 left untied. |

## 1. Piece rows (computed at build time, not stored)

`strategies/cutter/circuit-pieces.mjs` reads every judged real-segment row of webmeet-dataset `8c5045a4d` (37,819 rows,
the same commit c17ns's pieces were cut from). For each row it computes the circuit cut and merges pieces up to 20
words. Then `derivePiece` cuts each piece's circuit out of the gold circuit, and only pieces that pass `validateSyntax`
are kept. The checks by text of `write-pieces.mjs` follow: evaluation texts, existing real-segment rows, repeats. The
build is `$SOP_NLU_LOCAL_DATA/brainvss/e1/v17/make-labels.sh`. No model writes or judges anything.

| Step | Count |
| --- | ---: |
| Judged rows | 37,819 |
| Rows that stay one piece at max 20 | 28,546 |
| Rows cut into 2+ pieces | 9,273 |
| Pieces in those rows | 24,500 |
| Derived cleanly | 23,762 (97.0%) |
| Dropped: a relation with a word in the piece ties outside it | 590 |
| Dropped: the cut splits a wire | 129 |
| Dropped: a coordination's conjuncts outside the piece | 19 |
| "to" nonfinite pieces made imperative (read alone) | 1,160 |
| Dropped by the text checks: repeats / source is an evaluation text / evaluation text / already a row | 1,290 / 243 / 150 / 41 |
| **Piece rows** | **22,038** |
| Kept by the v12 selection and join (real-segment rows 58,289 against v15's 36,786) | about 21,500 |

The pieces are mostly long: 1-5 words 3,633; 6-10 words 6,700; 11-20 words 10,827; 21-40 words 808; 41+ words 70. By
kind: main 15,214; nonfinite 2,919; sub 2,391; rel 1,454; paren 60. Far more pieces derive cleanly than from the tiny
cutter (97% against 73-84%), since the cut follows the circuit by construction. But there are fewer rows: 72% of rows
stay whole at max 20.

## 2. Training

Records v17 (`$SOP_NLU_LOCAL_DATA/brainvss/e1/v17/`): v15's labels (webmeet-dataset `5faedf5aa`) plus the piece rows as
folder `x-pieces`, the v12 build stages with K = 2. That gives 915,955 training messages (c17ns 928,191) and a 12.7%
share of the fitted messages (c17ns 13.9%). Training was one epoch from c14 with c9's command (`train.sh`, run
`runs/v17-ka-c18`) through `tools/gpu-run.sh`, and took 1 h 52. The local Qwen server stayed stopped.

## 3. Official benchmark v3

The measure ran as in `v15/run.sh`: read v3, pack the new circuits (packet r12, 583 circuits), judge them with DeepSeek
Flash (`judge-batch.mjs --engine vibe`), merge, score. DeepSeek cost about $0.45 (r10: 703 circuits for $0.53).

| Measure | c14 | c17ns (installed) | c18 |
| --- | ---: | ---: | ---: |
| NLU messages | 90.5% (1,448) | **91.0% (1,456)** | 90.6% (1,450) |
| Real pieces | 69.0% (3,621) | **70.6% (3,707)** | 70.3% (3,692) |
| Normal-text pieces (prose filter) | 69.8% (3,484) | 71.2% (3,556) | **71.4% (3,563)** |
| 1-5 / 6-10 / 11-20 words | 86.5 / 80.2 / 65.8% | 84.8 / 82.6 / 67.7% | 86.5 / 79.2 / 69.6% |
| 21-40 words | 38.7% | **42.0%** | 40.3% |
| 41+ words | 14.0% | 14.0% | 12.9% |
| Real turns, every piece accepted | 43.8% | 46.1% | **46.4%** |
| Rejected pieces L1 / L3 / L5 | 484 / 904 / 167 | 467 / 849 / 157 | 447 / 876 / 156 |

c18's pieces are longer than c17ns's: 11-20 words is 69.6% against 67.7% (+38 occurrences). It does worse on 6-10 words (-54
occurrences) and 21-40 words (-12). It has the fewest clause errors (L1 447) but more tie errors (L3) than c17ns. The
c14 and c17ns normal-text lines come from re-scoring their unchanged verdicts with the current `score-v3.mjs`.

## 4. End to end on the 50 long rows

`strategies/cutter/e2e.mjs` ran on the 50 rows of 21+ words of `../2026-12-05-qa-formaliser/measure.jsonl`. Each run
used tiny-circ with every attach answer (`--attach-all=1`), brainVSS on CPU with one reading (model pinned by path),
and the join. Every variant gave 50/50 valid circuits. Pieces: 237 at max 0, 170 at max 20.

**Strict judge** (`strict-judge/`): two fresh Claude Opus agents judged blind, with the method of
`../2026-12-05-tiny-cutter/strict-judge`. Circuits were normalised and shuffled per row, and the key was kept apart. A
circuit identical to one judged before takes the earlier verdict. 59 circuits were judged and 71 reused. The max 0 rows
for c14 and c17ns are earlier verdicts (`../2026-12-05-cut-from-circuits/strict-judge`).

| Cut + reader | 21-40 | 41+ | all 50 |
| --- | ---: | ---: | ---: |
| tiny-circ max 0 + c14 (earlier) | 8/25 (32%) | 2/25 (8%) | 10/50 (20%) |
| tiny-circ max 0 + c17ns (earlier) | 12/25 (48%) | 2/25 (8%) | 14/50 (28%) |
| tiny-circ max 0 + c18 | 10/25 (40%) | 3/25 (12%) | 13/50 (26%) |
| tiny-circ max 20 + c17ns | **15/25 (60%)** | 2/25 (8%) | **17/50 (34%)** |
| tiny-circ max 20 + c18 | 13/25 (52%) | 3/25 (12%) | 16/50 (32%) |
| (tiny-it2 max 20 + c17ns, `../2026-12-05-pieces-c17`) | 60% | 12% | 36% |

Per text, c18 max 20 against c17ns max 20: only c18 accepts m87 and m93, and only c17ns accepts m65, m69 and m81. The
differences are 1-3 texts, within the noise of 50 texts. The judges' notes (`strict-judge/score.txt`) show the same
errors as before:

- **A word read as the wrong part of speech** (L1): 'like' as a verb, 'means', 'familiarity', 'Verse', 'western' and
  'slash' as verbs, 'wet' as a modifier, 'is swarming' with 'swarming' as a noun.
- **A verb inside a "to" clause written as a command** (L1): 'present them' in "to develop ideas and present them",
  'tell' in "need to ask ... and tell", and 'rank' in "help rank". Read alone, a "to" piece is a command in the training
  pieces too (1,160 such rows). The join sets the top clause back to nonfinite, but not a second coordinated verb, and
  not a bare infinitive after "help". This is a join gap to fix.
- **Noun phrases split or merged** (L3): 'well-being', "researchers' understanding", 'your wit'.
- **Code and tables shredded** (41+): SQL, CSS and table numbers.

## Next

1. Join: after a "to" joint, set every coordinated imperative clause of the piece back to nonfinite. This fixes three
   of the rejections above without touching brainVSS.
2. Data: the circuit pieces and the tiny-cutter pieces are not the same set (different cuts of the same rows). A union
   of both (c17ns's 27.8k plus these 21.5k, repeats removed) would be one more one-epoch run. Otherwise, a second
   epoch of c17ns.
3. The 6-10 word loss against c17ns suggests that short pieces matter. The circuit pieces at max 0 (finer, more short
   pieces) could be added rather than replacing max 20.

## Files

| Path | Contents |
| --- | --- |
| `../../strategies/cutter/circuit-pieces.mjs` | The piece rows cut by code from the gold circuits (max 20) |
| `../../strategies/cutter/write-pieces.mjs` | The checks by text (`SEGMENTS` env: the real-segments folder checked against) |
| `e2e-circ-c18-max0/`, `e2e-circ-c18-max20/`, `e2e-circ-c17ns-max20/` | End-to-end cuts and joined readings (+ `.log`) |
| `strict-judge/` | `build-packet.mjs`, packets, `key.jsonl`, `reused.jsonl`, `verdicts-1..2.jsonl`, `score.mjs`, `score.txt` (`--notes`) |
| `../2026-12-04-official-3/` | readers `brainvss-c18.*`, packet r12, `results-brainvss-c18-rvss-lab-spacy-lab.*` |
| `$SOP_NLU_LOCAL_DATA/brainvss/e1/v17/` (not in git) | Build (`make-labels.sh`, `run.sh`, `train.sh`, README, piece stats); run `runs/v17-ka-c18`; slim `model/v17-ka-c18-slim` |
