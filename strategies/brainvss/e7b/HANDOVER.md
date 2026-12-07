# brainVSS E7b handover: re-run the soft star on the repaired E1 reader

For the agent who re-runs the text star (chooser, verifier, reader readings) once the repaired E1 reader lands. The
repaired reader is the live-state records v4, reopen/point, the message level as a wire, and the matched training.
E7b's finding is that coverage is not enough by itself: branching the decoder raised coverage by 7–10 points, but the
choice did not move. The reader's weights put little mass on the histories it found. The repaired reader targets
exactly those weights. Kind: How-to. Read [README.md](README.md) first.

## What to keep fixed, so the numbers compare

| Part | Keep |
| --- | --- |
| Beam | 8 histories, n-best 8, branching within 4 nats, **`--branch-atoms`** (close atoms, the most uncertain gather and claim also branch) |
| Locked pools | `$SOP_NLU_LOCAL_DATA/brainvss/e7/pool-fresh-f.jsonl`, `pool-nlu.jsonl` and their `*-targets.npz` (S* of every candidate); nlu = the 3,000 texts of `inputs-nlu3k.jsonl` |
| Dev | `$SOP_NLU_LOCAL_DATA/brainvss/e7/inputs-r1-dev.jsonl` (1,296 messages E1 never trained on) and `targets-r1.npz`; the 400 traced messages `$SOP_NLU_LOCAL_DATA/brainvss/e7b/inputs-dev400.jsonl` for quick own-beam checks |
| Verdicts | `$SOP_NLU_LOCAL_DATA/brainvss/e7b/judged-all-fresh-f.jsonl`, `judged-all-nlu3k.jsonl` (E7's + E7b's Sol verdicts); label cores `$SOP_NLU_LOCAL_DATA/brainvss/e7/labels-*.jsonl` |
| Never | train or tune on fresh f or nlu |

## Steps

1. **Records format.** `../e7/prep_inst.py` writes every history as E1 records with `e1/prep.py`'s `final_tree` and
   `walk_records`. If the repaired reader's records are v4 (live state), make `prep_inst.py` call the same record writer
   the repaired training uses, and check that the unit test still reproduces S* (`../e7/unit.py`: cos 1.000 on circuits
   without pointers). With reopen/point, pointer terms enter the star, so circuits with pointers should now also reach
   about 1.
2. **Dev first.** Decode dev with the repaired model:
   `run.sh decode <model> $SOP_NLU_LOCAL_DATA/brainvss/e7/inputs-r1-dev.jsonl dev-<tag> --branch-atoms`. Then
   `run.sh inst ... inst-dev-<tag>` and `run.sh eval dev-<tag> <model> $SOP_NLU_LOCAL_DATA/brainvss/e7b/inst-dev-<tag>`.
   Read `beam coverage` in the result:
   - coverage (any accepted);
   - mass on accepted histories;
   - the reader's top circuit accepted;
   - challenge top-1 where covered / not.

   Compare with `results/dev/devba-e7a.json`: 50.4%, 0.197, 27.0%, 83.5 / 24.8%. Without star training the repaired
   E1 model is the soft reader as is (E7's step0). Then fine-tune it on the star as e7a was: `run.sh train <run>
   --train $SOP_NLU_LOCAL_DATA/brainvss/e7/inst-r1-train --train-targets $SOP_NLU_LOCAL_DATA/brainvss/e7/targets-r1.npz --dev <dev
   inst> --init <repaired model> --epochs 1 --w-gate 1 --w-gate-end 1` (re-write `inst-r1-train` with the new
   records if the format changed). Keep whichever ties or wins on dev. In E7b, star training changed little.
3. **Held out.** Decode `inputs-fresh-f.jsonl` and `inputs-nlu3k.jsonl` with the chosen model and `--branch-atoms`.
   Run `prep_inst.py ... --no-gold`, then `heldout.sh <fresh-f|nlu3k> <beam tag> <model tag> <model dir>`
   (`SCORE_CPU=1` if the GPU is taken). It writes `cmp-<set>-<run>.json` (chooser and verifier) and
   `readings-<set>-<run>.json` (reader).
4. **Judge the new unknowns.** `judge-sample.py <unknown picks> <pool circuits> <unknown readings> <out.csv>`, then
   `node tests/benchmark/syntax/codex/judge-batch.mjs <csv> --model gpt-6.2-sol --rows 150`, then `judge-sample.py
   --back`. Save as `$SOP_NLU_LOCAL_DATA/brainvss/e7b/judge/judged-<set>-<tag>-<k>.jsonl` (heldout.sh picks them up), and re-run
   step 3's compare and readings.

## Which readouts to report

| Readout | Where | E7b's number to beat (fresh f / nlu) |
| --- | --- | --- |
| Label among the beam's circuits | `readings.mjs --max 8 --taus 1.01` | 68.3% / 52.4% |
| S2 accepted (between spaCy and the held-out rVSS) | `cmp`: `S2` → `E7` → `pick accepted` | 90.4% / 78.1% (always spaCy 92.8% / 85.9%) |
| Pool exact, pool accepted estimated | `cmp`: `pool` → `E7` | 54.0%, 77.7% / 35.1%, 71.3% |
| AUC (S2) | `cmp`: `verifier AUC (known verdicts)` | 0.766 / 0.725 |
| Margin quartiles | `cmp`: `E7 margin ... quartiles` | 38.9 / 72.2 / 87.4 / 94.8% |
| Reader top-1 exact; acceptable (estimated) | `readings`: `summary` | 45.0%, ≈70% / 29.4%, ≈57% |
| Reader 1–3 readings at τ = 0.9: label among, mean readings, singles wrong | `readings`: `tau 0.9` | 60.6%, 2.59, 7 of 377 / 44.1%, 2.73, 9 of 268 |

The first number to look at is **mass on accepted histories** on dev (0.20 now). If the repaired reader raises it, the
chooser and the reader's top-1 should follow; coverage alone did not move them.

## Pitfalls met in E7b

- E7's `train.py` dropped the beam's own accepted history from dev mixtures. It is fixed: a dev history is used when
  `igold == 0 or rank >= 0`. Keep that rule.
- `tests/benchmark/syntax/lib.mjs` `readLabels()` and `readRegistry()` no longer fit in a 10 GB node heap.
  `readings.mjs` reads saved label cores and only the registry lines of its texts.
- The GPU is shared and `flock` does not keep its queue in order. Short evals can run on the CPU (`train.py --eval-only
  --cpu --threads 2`), but take 4–6 GB.
- `decode.py` is being changed by other agents. E7b's held-out decodes used the snapshot at commit 6c71f84
  (`$SOP_NLU_LOCAL_DATA/brainvss/e7b/snap-6c71f84/`). Decode dev and held-out with the same code version.
