# Circuit verifier

A small local classifier that reads a message and one syntax circuit written for it and gives the probability that a
judge accepts the circuit. It is meant as a first, cheap check: circuits with a high score are taken, the doubtful ones
go to the LLM judges.

| Question | Answer |
| --- | --- |
| Model | `answerdotai/ModernBERT-base` (Apache-2.0, 149 M parameters) with one output; 299 MB in bf16 |
| Input | the message, then the circuit in its normal form (`represent.mjs`), at most 1,024 tokens (the longest pair seen: 920) |
| Output | `score` from 0 to 1; higher means more likely acceptable; a circuit that fails `validateSyntax` gets 0 |
| Speed | GPU (bf16): about 540 circuits per second; CPU (4 threads, float32): about 15 circuits per second |
| Final model | `.local-data/verifier/models/final/` (not in git) |

## Use it

```sh
# CPU (the default)
/home/salboaie/nlp-venv/bin/python tests/benchmark/syntax/verifier/score.py --in circuits.jsonl --out scored.jsonl
# GPU: only through the launcher (one GPU job at a time, see tools/README.md)
tools/gpu-run.sh /home/salboaie/nlp-venv/bin/python tests/benchmark/syntax/verifier/score.py --in circuits.jsonl --out scored.jsonl --device cuda
```

Each input line is `{text, sop, ...}`; it is written back with `score` and `valid`. The script prints how many circuits
fall below the threshold of the model (`threshold.json`, 0.5), or below `--threshold`.

The rule measured best (below): **send a circuit to a judge when spaCy and rVSS write different circuits for the
message, or when the verifier scores it below 0.5.**

## How it was trained

| Step | What |
| --- | --- |
| Data | `export-data.mjs` reads the registry of judged circuits (`webmeet-dataset/annotations/syntax/v1/judged/`), the line that counts per message and circuit: accepted = 1 (judge corrections included), rejected = 0 |
| Synthetic negatives | about one accepted circuit in four also gets one corrupted copy, made by a program, no model: a dependent moved to another nominal, a dependent made a clause modifier or the reverse, subject and complement swapped, head and dependent swapped, a nominal split or two merged, a relation started at another wire, a relation dropped (marker to modifier, end to complement), the form of a clause changed. A copy is kept only when it passes `validateSyntax` and is not a circuit a judge already saw for that message |
| Share | all judged data: 23,075 accepted, 9,156 rejected, 5,777 synthetic (15% of the rows, 39% of the negatives) |
| Training | `train.py`: binary cross-entropy, AdamW, learning rate 3e-5 with 6% warm-up and linear decay, 5 epochs, batches of at most 16,384 padded tokens, bf16 autocast; about 24 minutes on the GPU through `tools/gpu-run.sh` (12.7 GB of GPU memory) |

## Measured on fresh e

The measuring model was trained the same way with every message of `eval-results/2026-11-28-syntax-benchmark-fresh-e/`
left out (by text, 2,114 messages; 19,974 accepted, 8,584 rejected, 5,043 synthetic). It was scored on the spaCy and the
rVSS circuit of all 2,542 messages of the run. Bad = rejected by a judge; the 8 rVSS circuits that fail
`validateSyntax` count as bad and are always flagged. "Disagree" = spaCy and rVSS wrote circuits with different cores.

Verifier alone, all circuits of the run:

| Circuits | spaCy (235 bad) | rVSS (244 bad) |
| --- | --- | --- |
| AUC | 0.880 | 0.866 |
| Lowest 20% flagged | 180 caught (76.6%) | 176 (72.1%) |
| Lowest 30% flagged | 195 (83.0%) | 196 (80.3%) |
| Lowest 43% flagged | 209 (88.9%) | 213 (87.3%) |

Against the baseline, on the circuits that went to a judge (the ones equal to the label the message had before the run
left out; this is the population of the baseline figure of 42.9%):

| Rule | spaCy (1,948 circuits, 235 bad) | rVSS (1,992 circuits, 244 bad) |
| --- | --- | --- |
| Disagree | 43.2% flagged, 197 caught (83.8%) | 44.5% flagged, 206 caught (84.4%) |
| Verifier, same flag rate | 205 caught (87.2%) | 210 (86.1%) |
| Disagree or the lowest 5% more | 48.2% flagged, 223 caught (94.9%) | 49.5%, 232 (95.1%) |
| Disagree or the lowest 15% more | 58.2% flagged, 227 caught (96.6%) | 59.5%, 236 (96.7%) |

With the fixed threshold, over all circuits of the run:

| Rule | spaCy | rVSS |
| --- | --- | --- |
| Disagree | 35.6% flagged, 197 of 235 caught (83.8%) | 35.6%, 206 of 244 (84.4%) |
| Score below 0.5 | 13.3% flagged, 156 caught (66.4%) | 11.6%, 141 (57.8%) |
| Disagree or score below 0.5 | 39.1% flagged, 221 caught (94.0%) | 39.1%, 230 (94.3%) |

The verifier alone is a little better than disagreement at the same flag rate. Its main use is next to disagreement:
38 bad circuits were written alike by both strategies, which disagreement cannot see; flagging the lowest 5% of the
scores finds half of them. On a 5% split of the training messages the AUC rose from 0.76 after one epoch to 0.919
after four and stayed at 0.918 after five; three epochs gave 0.874 / 0.854 on fresh e.

## Files

| File | What |
| --- | --- |
| `represent.mjs` | the text the model reads for a circuit (normal form, wire types without `syntax.`) |
| `export-data.mjs` | training rows and synthetic negatives; `--holdout <run>` leaves a run out and writes its circuits for measuring |
| `train.py` | training; writes the model, `train-log.jsonl` and the scores of the held-out run |
| `evaluate.py` | the tables above, from `scores-spacy.jsonl` and `scores-rvss.jsonl` |
| `prepare.mjs`, `score.py`, `model.py` | scoring any jsonl of circuits |

Reproduce:

```sh
node tests/benchmark/syntax/verifier/export-data.mjs --holdout eval-results/2026-11-28-syntax-benchmark-fresh-e
cd tests/benchmark/syntax/verifier
../../../../tools/gpu-run.sh /home/salboaie/nlp-venv/bin/python train.py --data ../../../../.local-data/verifier/holdout \
    --out ../../../../.local-data/verifier/models/holdout-e5 --epochs 5 --dev-share 0.05
/home/salboaie/nlp-venv/bin/python evaluate.py --scores ../../../../.local-data/verifier/models/holdout-e5
# final model: export without --holdout (writes .local-data/verifier/all), then train.py --data .../all --out .../final --epochs 5
```

Notes: `model.py` turns off the Triton kernels that torch 2.14 uses for some operations, and the models are loaded with
`reference_compile=False`; both need the Python headers to compile, which this machine lacks.
