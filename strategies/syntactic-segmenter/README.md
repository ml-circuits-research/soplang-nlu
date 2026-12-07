# syntacticSegmenter

One small neural model for syntax hints (owner decision 2026-12-06). A shared transformer encoder reads a whole message,
and several output heads give per-word scores. It replaces two earlier small models: the contextual word-role tagger of
brainVSS ([ctxrole](../brainvss/ctxrole/), c19) and the tiny clause cutter ([cutter](../cutter/README.md), iteration 3).
It also gives deeper hints than either: noun-phrase boundaries, how each wire is pointed to, and the tie of each linking word.

**Its outputs are only scores for the readers.** brainVSS builds and validates the circuit, and agreement with rVSS can
raise confidence. The segmenter never decides a circuit alone.

Results: [docs/results/2026-12-06-syntactic-segmenter](../../docs/results/2026-12-06-syntactic-segmenter/README.md).
Docs page: [docs/brainvss/syntactic-segmenter.md](../../docs/brainvss/syntactic-segmenter.md).

## Heads

Every label is computed by code from the gold circuits of webmeet-dataset `syntax/train/` (`labels.mjs`). No model and no
writing style is involved.

| Head | Per word | Replaces |
| --- | --- | --- |
| role, start | The wire type and key of the value that holds the word (14 roles; a verb carries its clause form: `clause.verb.nonfinite`), and whether the word starts a value | the ctxrole tagger (same labels, same 15-number channel for brainVSS) |
| cut | Joint word or piece word, a pointer to the first word of its piece, the piece kind (at that first word), and the word the piece attaches to, or none. Pieces are the clause wires of `cut-from-circuit.mjs` | the tiny cutter (same labels, decoded by its own `decode`) |
| np | Noun-phrase boundaries: outside a nominal, begins a nominal, inside the nominal of the word before (O/B/I) | new |
| slot | At the word that stands for a nominal, clause or coordination (head, verb, conjunction): how another wire points to it: none, subject, complement, relation end (`to`), conjunct, other | new |
| tie | At a linking word: a pointer to the word that stands for the relation's `from` wire and one to the word for its `to` wire (a marker); the first conjunct and the conjunct after it (a conjunction). For a relation with no marker, at its `to` word, a pointer to its `from` word | new |

## Files

| File | What it does |
| --- | --- |
| `labels.mjs` | The labels from a gold circuit (`wordLabels`); the exclusion set shared with ctxrole (`loadExcluded`); the reverse, a circuit rebuilt from per-word labels (`pieceCircuit`, `rebuild`) |
| `build-data.mjs` | The training data (all of `syntax/train/` with a valid circuit, evaluation texts excluded): `$SOP_NLU_LOCAL_DATA/syntactic-segmenter/data.jsonl` (not in git, recomputed by code) |
| `segmenter.py` | The model: `train` (`--fold 0/1` by text hash, or `--split train` for the comparison model; `--pretrain <corpus>` first pretrains the encoder by masked-word prediction on plain prose, `--init-pretrained` starts from such an encoder), `measure`, `predict-cut`, `size` |
| `pretrain-extract.py`, `pretrain-corpus.mjs` | The plain-prose pretraining corpus (plan step 9): documents of WildChat-1M, oasst2 and GSM8K with every evaluation and real-text source id left out, cut and tokenised as the reader reads them, evaluation texts excluded ([results](../../docs/results/2026-12-06-segmenter-pretrain/README.md)) |
| `train.sh` | The memory-capped launcher for training beside a running GPU job (cgroup cap 60 GB, watchdog, stop below 10 GB available) |
| `cut.mjs` | The cut head in the tiny cutter's answer format; used by `strategies/cutter/e2e.mjs --segmenter=<dir>` and `cut-rows.mjs --segmenter=<dir>` |
| `cut-compare.mjs` | The cut head against the tiny cutter on the same reference rows (`strategies/cutter/score.mjs` measures) |
| `hints-data.mjs`, `hints.py`, `train-hints.sh` | The semantic-goal hint heads (act type, reference, person or group): labels by code from the judged goal circuits of `semantic-goal/train/`, held out by source id; trained on the CPU on the frozen trunk (pworker job kind `workflows/jobs/segmenter-hints-train.md`); `channel_and_hints` gives the brainVSS channel and the hints from one encoder pass; `measure`, `parity` ([results](../../docs/results/2026-12-07-segmenter-hints/README.md)) |
| `encodability.mjs` | How much of a circuit the per-word labels encode: the circuit rebuilt from the gold labels, compared with the gold circuit |

## Using it in brainVSS

A fold checkpoint is saved as `<dir>/tagger.pt` with the fields of a ctxrole checkpoint plus `arch: 'syntactic-segmenter'`.
`strategies/brainvss/ctxrole/tagger.py` `from_ck` builds the segmenter for it, and the segmenter's `forward` returns the
role and start logits as the tagger does. So brainVSS switches with one flag: `--ctx-role $SOP_NLU_LOCAL_DATA/syntactic-segmenter/f0`
(training), and `tagger.py annotate --ckpt0 .../f0 --ckpt1 .../f1 --reader .../f0` for the records. The checkpoint is
saved inside brainVSS's `model.pt` as before.

## Rebuild

```sh
node strategies/syntactic-segmenter/build-data.mjs $SOP_NLU_LOCAL_DATA/syntactic-segmenter/data.jsonl --shards=10     # about 2 min
D=$SOP_NLU_LOCAL_DATA/syntactic-segmenter
strategies/syntactic-segmenter/train.sh $D/data.jsonl $D/f0 --fold 0 --epochs 5
strategies/syntactic-segmenter/train.sh $D/data.jsonl $D/f1 --fold 1 --epochs 5
strategies/syntactic-segmenter/train.sh $D/data.jsonl $D/cmp --split train --epochs 5     # comparison with the tiny cutter only
```
