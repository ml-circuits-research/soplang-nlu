[Home](../../../README.md) › eval-results › 2026-12-06-rvss-segmenter

# rVSS with the syntacticSegmenter's hints (d21seg, 2026-12-06)

This page: how rVSS (the second trained vector-symbolic reader, `strategies/rvss`) now takes the per-word hints of
syntacticSegmenter, the parity test, and the training run prepared as one difference against rVSS d21ft. Kind: How-to and
record.

## In five lines

1. **Why.** brainVSS c20 -> c21 gained +2.0 points on normal text only by switching its word-role hints to
   syntacticSegmenter. The owner's decision of 2026-12-06: one small neural syntax model, shared by brainVSS, rVSS and the
   cutter. Its outputs are only scores; the VSS reader still builds the circuit.
2. **What.** rVSS gets exactly brainVSS's channel: per word, 15 numbers (the probabilities of the word's 14 roles in the
   circuit and the probability that it starts a value). They join rVSS's kind scores and its move scores. The new weights
   start at zero, and the segmenter is saved inside rVSS's `model.pt`, so one install is enough.
3. **Parity.** On 400 messages (200 dev, 200 training), what the trainer sees and what the reader computes are the same:
   the same words and marks, the same channel (difference 0.0), and the same move scores (largest difference 3e-5 over
   13,779 moves, the same best move every time).
4. **Training.** d21seg = d21ft + the channel: same data (d21r), same start (d20-e8), one epoch, same rates. The script is
   ready. It has **not run yet**, because the GPU lock was held all session by the local Qwen server, which is labelling.
5. **Next.** When the GPU is free: `train.sh` (~40 min), then `evaluate.sh` (read v3, one judge, score against d21ft:
   NLU 91.4%, normal text 73.9%).

## Short names

| Name | What it is |
| --- | --- |
| rVSS d20, d21ft | rVSS models. d20 (`vsa2k2hmm-d20-e8`) is installed. d21ft (`vsa2k2hmm-d21ft-e1`) is d20 plus one epoch on set d21r ([2026-12-05-rvss-new-data](../2026-12-05-rvss-new-data/README.md)). |
| d21r | rVSS's training set: brainVSS's labelled rows plus the judged real-segment and piece rows. Five parts: d21ra, d21rb, d21rc, d21rp, d21rr. |
| d21seg | This run, `vsa2k2hmm-d21seg-e1`: d21ft's recipe plus the segmenter channel. |
| channel | The segmenter's 15 numbers per word. It is the role and value-start head, the same one brainVSS c21 reads with `--ctx-role`. |
| f0, f1 | The two segmenter fold models (`$SOP_NLU_LOCAL_DATA/syntactic-segmenter/f0`, `f1`). Each one is trained on half of the texts, split by a hash of the text. |
| kind | rVSS's first-level word category: a soft choice among 64 learned kind stars, made from a window of word stars and station posteriors. |
| move scores | The scores of the pilot's next move (open, place, close, claim, ...). rVSS makes one decision per move. |
| v3 | The official benchmark v3 ([2026-12-04-official-3](../2026-12-04-official-3/)). |

## How the channel enters rVSS

The design copies brainVSS c21 as closely as rVSS's structure allows (`strategies/brainvss/e1/model.py`, `--ctx-role`):

| Where | brainVSS c21 | rVSS d21seg (`net.py`, `--seg-role`) |
| --- | --- | --- |
| Word categories | `crole @ TRC` is added to the first-level kind scores before their softmax | the same: `crole @ TRC` (15 x 64) is added to the kind scores before the softmax |
| Decisions | `cr0 @ TRK[0] + cr1 @ TRK[1]` (incoming word, next word) is added to the word-key logits | `cr0 @ TRA[0] + cr1 @ TRA[1]` (incoming word, next word; the word itself at the end; zero when no word comes in) is added to the move scores (15 x 48 labels each) |
| Start | zero, so step 0 reads like the init | zero, so step 0 reads like d20-e8 |
| Training channel | fold stacking: each text gets its channel from the fold model that never saw it | the same (f0 for fold-1 texts, f1 for fold-0 texts) |
| Reading channel | f0, saved in `model.pt` (`ck['ctx_role']`) | f0, saved in `model.pt` (`ck['seg_role']`), computed from the words and marks the worker already receives |

New parameters: 15 x 64 + 2 x 15 x 48 = 2,400 numbers. The model file grows from 9.1 MB to 28.4 MB, because it now holds
the 19.3 MB segmenter.

## The channel files

`prepare.sh` (CPU only, about 6 minutes) runs `strategies/rvss/model/segrole.py annotate` on each d21r part and on the
dev set d20f. It writes `<set>.<split>.segrole.npy` (float16, one row per word) and `.segrole.json` (the reader
segmenter's sha1 and the fold counts) beside the existing arrays. The arrays themselves are not changed. The words and
marks come from the source rows that `prep.py` read, matched in order.

| Set | Fold-0 texts (by f1) | Fold-1 texts (by f0) | Words |
| --- | ---: | ---: | ---: |
| d21ra | 114,460 | 115,003 | 2,647,845 |
| d21rb | 114,562 | 114,470 | 2,652,330 |
| d21rc | 115,309 | 114,641 | 2,657,543 |
| d21rp | 54,300 | 55,194 | 1,040,957 |
| d21rr | 32,239 | 31,986 | 811,843 |
| d20f (dev, all by f0) | | 2,595 | 27,345 |

`train.py` refuses to start if a channel was made with a different reader segmenter, or if its size does not match the
set's words.

## Parity test

`parity-run.sh` runs `strategies/rvss/model/segrole_parity.py` (CPU). The test model is d21ft-e1 with f0 saved in
`model.pt` and `TRC` / `TRA` filled with seeded random values (scale 2), so that the channel changes every kind and move
score. It checks three things:

1. **Input:** the words and marks stored for training equal `readerInput(text)` as the strategy computes it today.
2. **Channel:** the stored channel equals the one the reader computes from the copy in `model.pt`. Training messages are
   compared only when f0 annotated them, i.e. fold-1 texts.
3. **Scores:** with every earlier move set to the gold one, each move's scores over all 48 labels from `train.py`'s
   torch model (prepared arrays, stored channel) equal those from `decode.py`'s numpy reader (state replayed from the gold
   moves, read-time channel).

| Set | Messages | Input same | Channel max difference | Moves | Score max difference | Same best move | Mean size of the channel term |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| d20f (dev) | 200 | 200 | 0.0 | 8,054 | 3e-5 | 8,054 | 2.16 |
| d21rr (real segments, fold 1) | 200 | 200 | 0.0 | 5,725 | 3e-5 | 5,725 | 2.05 |

Result: `PARITY OK` on both sets (`parity-result.out`, `parity-result.json`). The strategy module (`index.mjs` ->
`worker.py`) also loads and reads with the test model. A CPU smoke run of `train.py --seg-role` (4 steps on d21rr) moved
`TRC` and `TRA` away from zero, and the dev scores at step 0 were d20-e8's.

## The training run (prepared, not run)

`train.sh` is d21ft's command (`../2026-12-05-rvss-new-data/train-d21.sh ft`) plus `--seg-role
$SOP_NLU_LOCAL_DATA/syntactic-segmenter/f0`, with nothing else changed:

```sh
cd /home/salboaie/work/sopworlds/soplang-nlu
$SOP_NLU_RUNS/2026-12-06-rvss-segmenter/train.sh
# = tools/gpu-run.sh python strategies/rvss/model/train.py --data d21ra,d21rb,d21rc,d21rp,d21rr --dev d20f --dev-split fresh-f \
#     --k2 64 --hmm $SOP_NLU_LOCAL_DATA/rvss/model/stations-d21r.jsonl --origin-weight real-segment=2 \
#     --seg-role $SOP_NLU_LOCAL_DATA/syntactic-segmenter/f0 --init $SOP_NLU_LOCAL_DATA/rvss/model/vsa2k2hmm-d20-e8 --epochs 1 \
#     --lr 0.005 --lr-scalar 0.002 --out $SOP_NLU_LOCAL_DATA/rvss/model/vsa2k2hmm-d21seg-e1
#   then reading.json (beam 4) and the --eval-only --by-decision run; at the end vsa2k2hmm-d21seg-e1.done (or .failed)
```

`tools/gpu-run.sh` waits for the machine-wide GPU lock by itself; it has no `--wait` flag. The lock was held for the whole
session by the local Qwen server (llama-server, PID 651176), so the run was not started. d21ft took about 40 minutes with
loading. The channel adds about 0.3 GB on the device.

After it finishes, `evaluate.sh` reads v3 as reader `rvss-d21seg` (webmeet-dataset `tools/real-turns/read-segments.mjs`,
3 CPU shards). It then judges the new circuits under the one-judge protocol (the next free packet `p<N>`, plus `r2-d21seg`
and `r3-d21seg` where the first verdict disagrees with an old one), builds `verdicts-scored.jsonl` (the c20-c21 set plus
the new verdicts), and scores d20, d21ft, d21seg and brainVSS c21+selector into `results.md`.

## Files

| File | What |
| --- | --- |
| `prepare.sh` | Channel files for d21r and d20f (CPU) |
| `parity-run.sh`, `parity-result.out`, `parity-result.json` | Parity test and its result |
| `train.sh` | The d21seg training through `tools/gpu-run.sh` |
| `evaluate.sh` | Read v3, judge with one judge, score |
| `strategies/rvss/model/segrole.py` | Channel: `annotate`, read-time `Channel`, `load_channel` for `train.py` |
| `strategies/rvss/model/segrole_parity.py` | The parity test |
| `strategies/rvss/model/net.py`, `train.py`, `decode.py` | `seg` / `--seg-role` in the model, the trainer and the reader |

Up: [Home](../../../README.md) · related: [syntacticSegmenter](../../brainvss/syntactic-segmenter.md), [c20-c21 one judge](../2026-12-06-c20-c21/README.md)
