# syntacticSegmenter: one small model for syntax hints (2026-12-06)

Owner decision of 2026-12-06: build one small neural model for syntax, named syntacticSegmenter. It replaces two earlier
small models, the brainVSS word-role tagger of c19 (`strategies/brainvss/ctxrole`) and the tiny clause cutter of
iteration 3 (`strategies/cutter`), and gives deeper hints. **Its outputs are only scores for the readers.** brainVSS
builds and validates the circuit, and agreement with rVSS can raise confidence. The segmenter never decides a circuit
alone.

Code: [strategies/syntactic-segmenter](../../../strategies/syntactic-segmenter/README.md). Docs page:
[docs/brainvss/syntactic-segmenter.md](../../brainvss/syntactic-segmenter.md).

## Result in short

- **Size**: 9.5 M parameters, **19.3 MB** (float16), against 17.7 MB (tagger) + 5.6 MB (cutter) = 23.3 MB for the two
  models it replaces. A brainVSS model that carries it (c21) would be about 47 MB (c19: 45.5 MB).
- **Role head** (the tagger's task), held out, on the same messages as the c19 tagger: real segments **95.5%** against
  94.7-94.8% (+0.8 points); the training pool and real-segment pieces are equal (97.9-98.0%, 94.6-94.8%).
- **Cut head** (the cutter's task), on the cutter's own held-out test split, by a comparison model trained only on the
  cutter's training split: exact cut **85.1%** against 81.8%, real segments **78.2%** against 72.9%, real segments of 21+
  words **42.0%** against 34.2%, attach (all) 80.0% against 74.8%.
- **New heads**: noun-phrase spans F1 97.0% (pool), 91.4-92.1% (real segments), against 94.4% and 82.5-83.7% when the
  phrases are read off the c19 tagger's roles; how a wire is pointed to (slot) 95.3-95.6% / 90.5-91.0%; the tie of a
  linking word (both ends right) 88-90% (pool) / 75-83% (real segments).
- **Encodability**: a circuit rebuilt by code from the gold per-word labels alone is identical to the gold circuit for
  **93.8%** of a 30,738-message sample (real segments 85.8%, real-segment pieces 96.3%). The join step alone allows at
  most 98.0%.
- **brainVSS c21** (the c20 recipe with the segmenter in place of the tagger, one difference) is prepared, not run. The
  parity check of the new channel gives 0 differences on 200 dev messages.
- **Long-text chain**: `strategies/cutter/e2e.mjs --segmenter=<dir>` and `cut-rows.mjs --segmenter=<dir>` use the cut
  head. On the 50 long rows of the qa-formaliser measure set, with brainVSS c19 reading the pieces: 50 of 50 joined
  circuits valid, 222 pieces (the tiny cutter gave 237). Not judged yet.

## Short names used below

| Name | What it is |
| --- | --- |
| role | The wire type and key of the value that holds a word (`nominal.head`, `relation.marker`, `clause.auxiliary`, ...); a verb's role carries its clause form (`clause.verb.nonfinite`). 14 roles. The c19 tagger's task. |
| start | Whether a word is the first word of a value. |
| cut, piece, joint, attach | The tiny cutter's task ([definition](../../../strategies/cutter/README.md)): a piece is one clause wire of the circuit; a joint is the linking word of its tie (marker or conjunction); attach is the word of the other piece that the tie starts from. |
| np | Noun-phrase boundaries: outside a nominal (O), begins a nominal (B), inside the nominal of the word before (I). |
| slot | At the word that stands for a nominal, clause or coordination (its head, verb or conjunction): how another wire points to it: none, subject, complement, relation end (`to`), conjunct, other. |
| tie | At a linking word: the word that stands for the wire the relation starts from and the one it ends at (a marker); the first conjunct and the conjunct after the conjunction (a conjunction). For a relation with no marker, at its end word: the word it starts from. |
| f0, f1 | The two fold models: the fold of a text is sha1(normalised text) mod 2, as for the c19 tagger. f0 trains on fold 0 and is measured on fold 1, and f1 the other way round. |
| cmp | A comparison model trained only on texts of the tiny cutter's training split (by source turn and file, as `build-from-circuits.mjs`; real-segment pieces left out), to measure on the cutter's own test split. Used only for this comparison. |
| tiny cutter it3 | The tiny cutter of iteration 3 (`$SOP_NLU_LOCAL_DATA/cutter/from-circuits/ckpt`; 81.8% exact on its test split). |
| ctxrole f0/f1 | The c19 word-role tagger folds (`$SOP_NLU_LOCAL_DATA/brainvss/ctxrole/f0`, `f1`). |

## The model

| Part | What |
| --- | --- |
| Input | The reader's own input: words and gap atoms (the first 3 characters of the punctuation around each word), represented as in the c19 tagger: lower-cased form (words seen 5+ times), letter-case shape, hashed character n-grams, gap atoms before and after. |
| Encoder | One shared transformer encoder: 6 layers, width 192, 4 attention heads (the tagger had 4 layers). |
| Heads | role (14), start (2), np (3), slot (6), cut role (joint or piece word), piece kind (6), and four pointer heads: the first word of the word's piece, the attach word (or none), the two ends of a tie. |
| Loss | Cross-entropy per head, weights role 1, start 0.5, np 0.5, slot 0.5, cut role 0.5, kind 0.5, first word 1, attach 1, tie ends 0.5 each. |
| Training | 5 epochs, batches of 4,096 words, AdamW (learning rate 0.001, cosine), a message joined with a random other one with probability 0.25 (as the cutter's training joined two texts, so long texts with several sentences are seen). About 30 minutes per fold on the GPU beside the local Qwen server (the owner's exception for tiny jobs: `train.sh`, cgroup cap 60 GB, watchdog, stop below 10 GB available); the comparison model 46 minutes. |
| Interface | A fold checkpoint is `<dir>/tagger.pt`: the fields of a ctxrole checkpoint plus `arch: 'syntactic-segmenter'`. `tagger.py from_ck` builds the segmenter for it; its `forward` returns the role and start logits, so `tagger.py channel`, `annotate`, brainVSS `train.py` and `decode.py` work unchanged. The cut head is decoded by the tiny cutter's own `decode` and `repair`. |

## The data (not stored in the dataset)

`build-data.mjs`, from soplang-nlu 3973499e and webmeet-dataset 87f54b28d (`data-stats.json`). The same messages as the c19
tagger's data: every message of webmeet-dataset `syntactic/` with a valid circuit (long-texts and real-turns-pending left
out; judged real segments and real-segment pieces in), the first row of a text wins. **Evaluation texts are excluded** by
normalised text with the same code as the tagger's and the cutter's data (`labels.mjs loadExcluded`: nlu/, the official
benchmarks, the qa-formaliser measure/dev rows; `cutter/eval-texts.mjs`: public prompts, benchmark folders, near
duplicates): 102,789 rows. 1,123,712 messages; all have a cut. On 22,464 texts shared with the tagger's data, the role
and start labels are identical.

## 1. Role head against the c19 tagger

Held out (the other fold), 5,000 messages per group, the same messages for both models (`heads-f0-heldout.json`,
`heads-f1-heldout.json`).

| Held-out group | segmenter f0 / f1 role | ctxrole f0 / f1 role | segmenter start | ctxrole start |
| --- | ---: | ---: | ---: | ---: |
| syntactic pool | 97.95% / 97.89% | 97.92% / 97.87% | 99.5% / 99.5% | 99.5% / 99.5% |
| judged real segments | **95.47% / 95.57%** | 94.72% / 94.82% | 97.6% / 97.7% | 97.6% / 97.7% |
| real-segment pieces | 94.78% / 94.57% | 94.82% / 94.52% | 97.9% / 98.0% | 98.0% / 98.0% |

Verbs with their clause form: pool 97.7/98.0% against 97.5/97.7%; real segments 93.9/94.1% against 91.9/92.3%; pieces
90.5/89.8% against 90.9/90.1%. Whole messages with every role right: pool 85.4/85.5%, real segments 72.5/73.2%, pieces
74.4/73.6%. The most frequent confusion is still head against dependent inside a nominal.

The ctxrole numbers here (94.7-94.8% on real segments) match the c19 page (94.8/94.6%) although the sample differs (the
dataset has grown since).

## 2. Cut head against the tiny cutter

### On the cutter's own test split (the clean comparison)

The tiny cutter's test split (24,349 texts, by source turn and file; `cut-cutter-test-split.md`). Reference: the circuit
cut of those texts as the cutter's data holds it. The comparison model cmp never saw a text of that split or of the
same turn or file. The tiny cutter row is its stored prediction (`predict/circ-test.jsonl`), which reproduces the
published numbers exactly.

| Subset | texts | Model | exact cut | boundary F1 | piece F1 | attach (all) | attach (found) |
| --- | ---: | --- | ---: | ---: | ---: | ---: | ---: |
| all | 24,349 | **segmenter cmp** | **85.1%** | **94.5%** | **88.5%** | **80.0%** | **92.4%** |
| all | 24,349 | tiny cutter it3 | 81.8% | 92.8% | 85.8% | 74.8% | 90.7% |
| real segments | 3,726 | **segmenter cmp** | **78.2%** | **87.9%** | **78.1%** | **65.9%** | **87.4%** |
| real segments | 3,726 | tiny cutter it3 | 72.9% | 84.4% | 72.8% | 56.3% | 83.1% |
| real segments, 21+ words | 930 | **segmenter cmp** | **42.0%** | **84.7%** | **64.1%** | **55.8%** | **82.7%** |
| real segments, 21+ words | 930 | tiny cutter it3 | 34.2% | 81.4% | 57.7% | 46.2% | 77.7% |
| messages, 1-10 words | 6,100 | **segmenter cmp** | **94.6%** | 95.3% | 94.2% | 86.7% | 95.8% |
| messages, 1-10 words | 6,100 | tiny cutter it3 | 92.6% | 92.8% | 92.1% | 81.3% | 95.0% |
| messages, 11+ words | 14,523 | **segmenter cmp** | **82.9%** | 95.8% | 89.5% | 82.5% | 93.0% |
| messages, 11+ words | 14,523 | tiny cutter it3 | 79.6% | 94.5% | 87.1% | 78.2% | 91.5% |

Part of the gain is data: cmp learned from all 859,002 training-split texts, the tiny cutter from a 189,331-text sample of
them. The comparison says what the replacement gives, not which architecture is better at equal data.

### On the fold held-out rows (the models brainVSS and the long-text chain use)

The 15,000 held-out messages of section 1 that have a cut (`cut-f0-heldout.md`, `cut-f1-heldout.md`); the tiny cutter
run on the same texts. The tiny cutter trained on some of them; the rows "not in the cutter's training rows" leave those
out. Fold splits by text hash let near-duplicate siblings of a held-out text (same template, same turn) into training,
so these numbers favour the segmenter a little; the test-split table above has no such leak.

| Subset | texts | segmenter f0 exact / attach (all) | tiny cutter exact / attach (all) |
| --- | ---: | --- | --- |
| all | 15,000 | 86.2% / 71.2% | 84.1% / 68.8% |
| all, not in the cutter's training rows | 10,185 | 89.0% / 75.3% | 85.9% / 69.0% |
| real segments | 5,000 | 79.1% / 64.8% | 78.5% / 64.5% |
| real segments, not in the cutter's training rows | 964 | 78.9% / 65.9% | 75.0% / 58.2% |
| real segments, 21+ words, not in the cutter's training rows | 259 | 47.1% / 55.9% | 39.4% / 49.1% |
| real-segment pieces | 5,000 | 89.4% / 69.8% | 85.6% / 61.0% |
| syntactic pool | 5,000 | 89.9% / 82.5% | 88.2% / 79.9% |

f1: all 85.5% against 84.0%, real segments 77.4% against 77.4%, pieces 89.2% against 86.0%, pool 89.8% against 88.7%.

## 3. The new heads

Held out, 5,000 messages per group, f0 / f1 (no earlier model has these heads; for noun phrases the baseline reads the
phrases off the c19 tagger's roles: runs of nominal words, a new phrase after each head).

| Measure | syntactic pool | real segments | real-segment pieces |
| --- | ---: | ---: | ---: |
| np word (O/B/I) | 98.8 / 98.7% | 96.3 / 96.5% | 96.8 / 96.7% |
| np spans F1 | **97.0 / 97.1%** | **91.4 / 92.1%** | **92.8 / 92.6%** |
| np spans F1 from the c19 tagger's roles | 94.4 / 95.1% | 82.5 / 83.7% | 89.5 / 89.7% |
| slot (how a wire is pointed to) | 95.3 / 95.6% | 90.5 / 91.0% | 92.1 / 92.0% |
| tie of a marker: from / to / both | 91.0 / 98.1 / 89.3% (f0) | 85.7 / 93.2 / 81.0% (f0) | 87.6 / 95.2 / 83.5% (f0) |
| tie of a conjunction: from / to / both | 90.8 / 99.2 / 90.4% (f0) | 76.5 / 96.2 / 74.9% (f0) | 84.7 / 97.4 / 83.1% (f0) |

The weak part is the start of a tie: which wire a "with ..." phrase or a conjunction's first conjunct belongs to, the
attachment errors the c17ns diagnosis named.

## 4. Side check: how much of a circuit the labels encode

`encodability.mjs` (every 40th message of `syntactic/`, 30,738 messages; `encodability.json`): the circuit is rebuilt by
code from the gold per-word labels alone (`labels.mjs rebuild`): each piece of the cut from its words' roles, starts,
noun phrases, slots and ties; the pieces joined along the cut's attachments by cut-then-read's join. Compared with the
gold circuit by `coreOf` (the same words on the same keys of the same wires, the same ties). "Join alone" is the round trip
with the gold piece circuits: the ceiling the join allows.

| Messages | sample | rebuilt identical | join alone | pieces identical |
| --- | ---: | ---: | ---: | ---: |
| all | 30,738 | **93.8%** | 98.0% | 96.8% |
| syntactic pool, 1-10 / 11-20 / 21+ words | 17,595 / 9,178 / 1,812 | 96.7 / 92.1 / 76.6% | 98.3 / 97.7 / 95.1% | 97.5 / 97.1 / 94.9% |
| real segments, 1-10 / 11-20 / 21+ words | 389 / 329 / 227 | 96.7 / 88.8 / 63.0% | 98.5 / 98.8 / 92.1% | 97.1 / 94.5 / 89.8% |
| real segments, all | 945 | 85.8% | 97.0% | 93.1% |
| real-segment pieces, all | 1,208 | 96.3% | 99.6% | 97.3% |

What the labels do not hold (the misses): coordinations with no conjunction ("department 1, department 2"), which
conjuncts a long list holds, a relation that starts at a fragment clause with no words, and ellipsis. Two labels were
added because this check showed they were missing: the slot (subject or complement; without it 86.2%) and the tie of a
relation with no marker.

## 5. brainVSS c21 (prepared, not run)

c21 = the c20 recipe (`$SOP_NLU_LOCAL_DATA/brainvss/e1/v20/train.sh`: one epoch of the v20 records from v14-ka-c14, the c19
flags) with `--ctx-role $SOP_NLU_LOCAL_DATA/syntactic-segmenter/f0` in place of the ctxrole tagger, and the records' channel made
by the segmenter folds (each training message by the fold that never saw its text, the dev records by f0). One
difference against c20. The v20 records are not built yet (`v20/build.sh` was prepared by another agent), so c21 waits
for them. Scripts: `$SOP_NLU_LOCAL_DATA/brainvss/e1/c21/prepare.sh` and `train.sh` (copies: `c21-prepare.sh`, `c21-train.sh`).

```sh
# after $SOP_NLU_LOCAL_DATA/brainvss/e1/v20/build.sh has built the v20 records (CPU, about 1-2 h):
SNAPC=fcf47577 bash $SOP_NLU_LOCAL_DATA/brainvss/e1/c21/prepare.sh
# with the GPU free (local LLM server stopped: tools/local-llm.sh stop):
SNAPC=fcf47577 bash $SOP_NLU_LOCAL_DATA/brainvss/e1/c21/train.sh
```

Snapshot fcf47577 (`$SOP_NLU_LOCAL_DATA/brainvss/e1/snap-fcf47577`, made) differs from c20's 56ba9b6 in brainVSS code only by
`tagger.py from_ck` (which builds the segmenter for a segmenter checkpoint and is unchanged for a tagger checkpoint);
`strategies/rvss/model` differs only by an rVSS origin code that brainVSS does not read.

**Parity** (`parity-run.sh`, as c19's `parity/ctx/run.sh`): dev200 with the v16 record flags, c17ns with the segmenter
saved in its model as `ck['ctx_role']` and the channel maps drawn non-zero, so every kind and key score moves. Channel
annotated by the reader fold (`--reader f0`) and, second case, by the copy saved in the model (`--model`): 0 field, 0
score, 0 legality and 0 loop differences in both, the forced replay matches 200 of 200, and the two channels are
byte-identical (`parity-result.out`). After c21 is trained, the standing test runs on it with
`E1_PARITY_CTX_RUN=$SOP_NLU_LOCAL_DATA/brainvss/e1/runs/v20-ka-c21 node --test tests/brainvss-e1-parity.test.mjs`.

## Files

| Path | Contents |
| --- | --- |
| `heads-f0-heldout.json`, `heads-f1-heldout.json` | Every head held out, with the c19 tagger on the same messages |
| `cut-cutter-test-split.md` | Cut head (cmp) against the tiny cutter on its test split |
| `cut-f0-heldout.md`, `cut-f1-heldout.md` | Cut head (f0, f1) against the tiny cutter on the fold held-out rows, by subset |
| `encodability.json` | The side check |
| `data-stats.json`, `train-*.log` | Data build counts; training logs |
| `parity-run.sh`, `parity-result.out`, `c21-prepare.sh`, `c21-train.sh` | Copies of the scripts under `$SOP_NLU_LOCAL_DATA/brainvss/e1/` |
| `$SOP_NLU_LOCAL_DATA/syntactic-segmenter/` (not in git) | `data.jsonl`, `f0/`, `f1/`, `cmp/` (checkpoints `tagger.pt`), held-out cut rows and predictions, `e2e-c19/` (the 50 long rows cut by the segmenter and read by c19) |
