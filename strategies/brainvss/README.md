# brainVSS: what is built, how to run it, results

This page: the state of brainVSS ([DESIGN.md](DESIGN.md)) milestone by milestone: what was built, the commands, the
results, and every part of the design that is simplified or missing. Kind: Reference. rVSS (`../rvss/`) is not
changed: code from it is imported (`core.State`, `oracle2.mjs`) or copied into this folder.

**The default strategy.** brainVSS is the default, recommended syntax strategy of the package (owner decision
2026-12-07, after official v4 seed 53835861: normal text 87.9% against combVSS's 87.1%, NLU 97.4% against 97.9%, 41+
word pieces 63.6% against 36.4%). Status, error causes and open ideas: [docs/brainvss/status-and-ideas.md](../../docs/brainvss/status-and-ideas.md).

## Use from the library

The E1 reader (`e1/`) runs behind the library API like rVSS. `index.mjs` keeps one Python worker (`worker.py`) that
loads the model once and decodes each message with `e1/decode.py`; the moves become circuits with the same code as
`e1/write.mjs`, and `readings.mjs` selects the best valid circuit.

```js
import {createReader} from 'soplang-nlu'
import {brainvss} from 'soplang-nlu/strategies/brainvss'

const reader = await createReader({strategy: brainvss})          // readings: 3 enables alternatives
try {
  const {candidates, error} = await reader.propose('I deposited a check but my balance is still the same.')
  for (const {sop} of candidates) console.log(sop)
} finally { await reader.close() }
```

How a message is read:

| Step | What |
| --- | --- |
| Words and gaps | `readerInput` of `lib/syntax.mjs` (also `strategies/rvss/model/io.mjs` `input` and the training export `strategies/rvss/model/export.mjs`): the words of `wordsOf` and the marks between them; a "." of an abbreviation ("c. n. n.", "Oma Y. Ayoub", "High St. Kensington") and the ":" of a spaced clock time ("10: 30 am") are left out of their gaps (since 2026-12-02; the records of distill21s still have them, see `docs/reference/library.md`) |
| Station posteriors | `lib/stations.mjs`, default station model `webmeet-2026-11-27`, computed per message: the same numbers as the precomputed `stations-fresh.jsonl` files (checked, below) |
| Greedy decode | `decode.py --beam 1 --end-open --valid-rules 1` (branch 3) supplies the greedy candidate |
| Beam decode | `decode.py --beam 8 --nbest 8 --branch 4 --end-open --valid-rules 1` supplies all valid candidates for selection |
| Readings | Highest selector score first. Extra slots take greedy and then beam candidates within `delta` of the best valid beam score, skipping duplicate cores. Models without a selector prefer greedy and use beam to recover an invalid greedy reading. |

Options (or environment variables):

| Option | Meaning |
| --- | --- |
| `modelPath` (`SOP_NLU_BRAINVSS_MODEL`) | a folder with `model.pt`; default `$SOP_NLU_LOCAL_DATA/brainvss/model/current` |
| `python` (`SOP_NLU_BRAINVSS_PYTHON`) | Python with PyTorch and numpy; default `python3` when it can import torch, else `~/nlp-venv/bin/python` (on this machine `python3` has no torch) |
| `device` (`SOP_NLU_BRAINVSS_DEVICE`) | `cpu`, the only one supported; the worker runs with `CUDA_VISIBLE_DEVICES` empty and one thread |
| `readings` (`SOP_NLU_BRAINVSS_READINGS`) | 1 (default), 2 or 3 valid circuits, best first |
| `delta` (`SOP_NLU_BRAINVSS_DELTA`) | the margin in nats for the extra readings; default 1 |
| `beam` (`SOP_NLU_BRAINVSS_BEAM`) | beam width and n-best size, default 8. Set to 1 for the faster raw greedy decode. |
| `timeoutMs` | per message; default 600000 |
| `ensemble` (`SOP_NLU_BRAINVSS_ENSEMBLE`) | `1`: rVSS reads too and `first-reading-ens.json` chooses among both readers' candidates; default `0` since 2026-12-06 (use [`combvss`](../combvss/README.md) instead) |

`createReader` passes up to 3 valid circuits for this strategy (the engine declares `maxReadings`), and
`tests/benchmark/syntax/run.mjs` writes them as `readings` beside `sop`, so `run-official.mjs --readers brainvss` runs it
directly and explicitly requests three readings.

**The first-reading selector of c19 (2026-12-06).** `v16ns-ka-c19-slim/first-reading.json` holds a selector fitted on
non-evaluation dev texts: 14 weights over the beam margin, circuit shape (wire counts, fragments, untied parts) and the
agreement of each candidate with the syntacticSegmenter (`segmenter/tagger.pt` in the model folder, scored by
`seg_scores.py` in the worker); only greedy and candidates within 3 nats of the best compete. Official v3, one judge:
NLU 95.1% -> 96.2%, real pieces 76.9% -> 80.3%, normal text 78.6% -> 82.0%; reading is about 5 times slower (the beam
always runs; `beam: 1` keeps the fast greedy reading). The same fitting script serves later models:
[docs/results/2026-12-06-reranker](../../docs/results/2026-12-06-reranker/README.md).

**The installed model.** Since 2026-12-07 14:10 `$SOP_NLU_LOCAL_DATA/brainvss/model/current` points to `v24-ka-c24-slim` for brainVSS alone (c23 recipe plus 28,627 targeted training rows; `docs/results/2026-12-07-c24/README.md`): official v3 against c23, NLU 96.6% → 96.5% (16 fixed / 17 broken), normal text 86.8% → 87.9% (204 / 149), 21-40 words 75.2% → 80.7%, 41+ words 48.4% → 59.1%. combVSS keeps c23 through its own link `combvss-current` (with c24 it tied on normal text, 89.1% both, and lost 10 NLU messages; see [combVSS](../combvss/README.md)). Rollback: `ln -sfn v20-ka-c23-slim current`. From 2026-12-07 03:20 it pointed to `v20-ka-c23-slim` for both (the c22 recipe plus the revived positive-sign training flags, with its own `first-reading.json` selector and `first-reading-ens.json` chooser refitted on rVSS d22seg; `docs/results/2026-12-06-noise-revisit/README.md`). Official v3, one judge, against c22: brainVSS alone NLU 96.1% → 96.6%, normal text 84.8% → 86.8%, 21-40 words 63.3% → 75.2% (normal text 233 fixed / 130 broken); combVSS NLU 97.0% → 97.2%, normal text 87.4% → 89.1%, 21-40 words 69.5% → 78.9% (168 fixed / 83 broken). rVSS stays d22seg. Rollback: `ln -sfn v20-ka-c22-slim current` (same rVSS). From 2026-12-06 17:10 it pointed to `v20-ka-c22-slim` (46 MB: the c21 recipe with the pretrained syntacticSegmenter p0/p1 as the word-role channel, `docs/results/2026-12-06-c22-pretrained-seg/README.md`; its own `first-reading.json` selector, and `first-reading-ens.json`, the ensemble chooser over brainVSS's pool and the readings of rVSS's beam of 4, refitted for rVSS d22seg, `docs/results/2026-12-06-ensemble-c22/README.md`). **Since 2026-12-06 (owner decision) the chooser is off here: `strategies/brainvss` is brainVSS alone; brainVSS + rVSS with the chooser is the strategy [`combvss`](../combvss/README.md)** (`SOP_NLU_BRAINVSS_ENSEMBLE=1` still turns it on here). Official v3, one judge: NLU 97.0%, normal text 87.2%, real pieces 86.4%, 21-40 words 69.5%, whole real turns 72.5% (c22 + selector + cut without the chooser: 96.1 / 84.8 / 84.0 / 63.3 / 67.8). Since 2026-12-06 17:50 short pieces (20 words or fewer) are also cut at a bracketed passage and before a line wholly in square brackets (`cutShortPieces: ['paren', 'line']`, `SOP_NLU_SHORT_CUTS=0` turns it off; colon cut and reader units stay off): official v3 normal text 87.2% → 87.4% (12 fixed / 2 broken), NLU unchanged 97.0%, whole real turns 72.9% (`docs/results/2026-12-06-small-fixes-stack/README.md`). Rollback: `ln -sfn v20-ka-c21-slim current`, together with rVSS back to d21seg (c21's chooser was fitted on d21seg). From 12:30 to 17:10 it was c21 with its own ensemble chooser (`docs/results/2026-12-06-ensemble-chooser/README.md`: NLU 96.6%, normal text 84.6%). Since 2026-12-06 09:00 `$SOP_NLU_LOCAL_DATA/brainvss/model/current` pointed to `v20-ka-c21-slim` (46 MB in all: the c20 recipe with the syntacticSegmenter as the word-role channel, carried inside `model.pt`, plus its own first-reading selector that reuses that copy; official v3, one judge: NLU 96.1%, real pieces 82.1%, normal text 82.9%, 21-40 words 60.4%, whole real turns 65.4%; c19 + selector: 96.4 / 80.1 / 81.8 / 55.2 / 62.6; `docs/results/2026-12-06-c20-c21/README.md`). It was installed although NLU is 4 messages lower (inside judge noise), because it is better on the target (normal text) and smaller (46 MB against 64.8 MB). From 2026-12-05 23:58 it pointed to `v16ns-ka-c19-slim` (45.5 MB: the c17ns recipe plus the contextual word-role tagger channel `--ctx-role`, tagger carried inside the model; v3: NLU 91.6%, real pieces 73.1%, normal text 74.7%; `docs/results/2026-12-05-c19-ctx-role/README.md`). From 2026-12-05 17:36 it pointed to `v16ns-ka-c17ns-slim`
(c14 plus one epoch on the v15 records and 27,804 clause pieces cut by the tiny cutter, circuits derived from the judged
real-segment labels; v3: NLU 91.0%, real pieces 70.6%). From 2026-12-05 00:29 it pointed to `v14-ka-c14-slim`
(c13 plus a second epoch on the v14 records; v3: NLU 90.5%, real pieces 69.0%). From 2026-12-04 21:30 it pointed to `v14-ka-c13-slim`
(c9 plus one epoch with 33,443 real-segment labels; v3: NLU 90.8%, real pieces 67.1%). From 18:24 to 21:30 it pointed to `v12-ka-c11-slim`
(25.9 MB, run `e1/runs/v12-ka-c11`: c9 plus one epoch with the real-segment labels; greedy first reading, no
`first-reading.json` yet). On official benchmark v3 (`docs/results/2026-12-04-official-3/README.md`) it keeps NLU at 90.2%
and raises the real pieces from 59.9% (c9) to 65.9%. Before it, `current` pointed to `v11-ka-c9-slim`, the
24.0 MB export of `e1/runs/v11-ka-c9`. On the official v1 sample of 1,600 messages, c9 scored
**93.88% GOAL with 1–3 readings** (1,502 accepted, 97 rejected, one with no reading).
It gained three acceptances over c7. With greedy-first ordering, c9 scored 89.94% on the
first published reading, down from 90.25% for c7. Raw greedy scored 89.75% for c9.

c9 uses greedy-first ordering with beam fallback. The previous c7 installation also had a
dev-fitted selector that scored 90.38% on the first reading. Its five coefficients belong to
the c7 checkpoint. [c7 selector evaluation](../../docs/results/2026-12-03-first-reading/README.md)

To switch models, run

```sh
cd $SOP_NLU_LOCAL_DATA/brainvss/model
python ../../../strategies/brainvss/export-slim.py ../e1/runs/<run> <run>-slim    # optional for c9: 610 MB -> 24 MB
ln -sfn <run>-slim current                                                         # or ln -sfn ../e1/runs/<run> current
```

or give `modelPath` / `SOP_NLU_BRAINVSS_MODEL` for one reader. A full `model.pt` from training works as it is.

**The slim model file.** For c9, 584 MB of the 610 MB of `model.pt` is `W`, the word stars of the training vocabulary, and
2.6 MB is `G`, the gap stars: both fixed (made from each word's text by `stars.py` `seeded`), never learned. The reader
makes them again for every message from the message's own words (`decode.py` `prepare`), so the saved tables are never
read. `export-slim.py` writes the model without them (24 MB; their shapes stay in the file), and `decode.py` `Reader`
puts zero views without memory in their place. Training cannot start from a slim file.

**Checked against the official run** (`verify-official.mjs`; `$SOP_NLU_LOCAL_DATA/official/2026-11-30-official-1`, whose
brainVSS outputs were decoded from precomputed files): on the first 240 messages of the sample, with
the earlier `v8a-ls-slim` model, every message gives the same words and gaps, the same station posteriors, the same greedy circuit as
`v8a-ls-outputs.jsonl` and the same 1-3 readings as `v8alsg-d1-outputs.jsonl` (56 of the 240 have more than one
reading; the 2 messages with no greedy circuit match too). The full 602 MB model gives the same on the first 100. The
words, gaps and station posteriors match on all 1,600 messages. Results: `$SOP_NLU_LOCAL_DATA/brainvss/model/verify-*.jsonl`.

With the installed `v11-ka-c9-slim`, all 240 station posteriors, greedy circuits and lists of 1-3 readings matched
the official c9 references. The verifier flagged one gap in its older `inputs.jsonl` for `syntax/eval/nlu/banking77/0002.csv#53`
(“High St. Kensington”). Decode snapshot `f634bbd` treats “St.” as an abbreviation, and the library matched all 1,600 inputs in
`v11-ka-c9-inputs.jsonl` from that snapshot.
Median CPU time was 286 ms per message for 1–3 readings with four workers.
On the full sample the library default reproduced 1,599 of the 1,600 first published
readings. For `syntax/eval/nlu/mtop/0011.csv#68`, the library's end-gather retry recovered a greedy
circuit and the historical decoder used the first valid beam reading.

```sh
node strategies/brainvss/verify-official.mjs --count 240 --jobs 4 \
  --greedy-ref v11-ka-c9-n-outputs.jsonl --readings-ref v11kac9nb-outputs.jsonl
```

**Speed** (CPU, one thread per worker, 4 workers side by side while training ran on the machine; before decode.py
`--fast`): greedy decode median 0.76 s per message (mean 0.95 s); the beam for 3 readings adds median 3.5 s (mean
6.0 s); 3 readings in all median 4.2 s, mean 7.0 s, the longest 70 s. Start-up about 2 s. A worker takes about 0.6 GB of
memory with the slim model.

Since 2026-12-02 the worker reads with `decode.py --fast` (`worker.py --fast 0` for the old path): the same readings
up to float rounding (1,600/1,600 greedy and 300/300 n-best lists identical on the official sample), on long texts
34.8 ms/word greedy (was 57.5) and 229 ms/word for the beam (was 984), one process alone; the official long-text part
(263 rows, 17,684 words) takes about 10 min with 1 reading and 1.3 h with 3 (was 17 min and 5.1 h). A message whose
reading reaches a dead end after the last word ("no finished reading") is read again with `--end-gather`; 25 of the 263
long rows have no greedy reading (6 read with the retry), and with 3 readings 4 end with none. Details, profile and
checks: [e1/SPEED.md](e1/SPEED.md#reading-decodepy---fast-2026-12-02).

## Files

| File | What |
| --- | --- |
| `index.mjs`, `worker.py` | the library strategy (`soplang-nlu/strategies/brainvss`) and its Python worker: [Use from the library](#use-from-the-library) |
| `export-slim.py` | a model file without the fixed star tables W and G (610 MB -> 24 MB for c9), for reading only |
| `verify-official.mjs` | the strategy against the official run's brainVSS outputs: inputs, station posteriors, greedy circuit, readings |
| `stars.py` | the fixed stars (word stars, named key stars, type stars, exact and smooth positions, condensing), copied from rVSS `m1star.py` and `core.py` |
| `b0/export-trees.mjs` | every labelled message as its holding tree, in file and row order |
| `b0/b0.py` | B0: compile S* with blocks for long texts, read back, compare |
| `b1/eval-set.mjs` | B1 measurement set: fresh-f texts with their current labels, as moves |
| `b1/prep.py` | B1: every star of every message with the grouping given (rows), wires, kinds' inputs |
| `b1/train.py` | B1: the route book (five drawings, vote, cleanup, per-wire cosine) and the M2a logistic control; training and measurement |
| `b1/run-all.sh`, `b1/summarize.py` | every B1 run, one GPU job at a time; the tables |
| `b1/inspect_beacon.py` | what trained runs read for the stars of one key, the vote's weights, each drawing alone |
| `b1/r0.py`, `b1/r0-write.mjs` | r0, the quick reader: a19b's grouping, the route book's keys; circuits and measures |
| `b1/results/<run>.json`, `b1/r0-fresh-f.json` | every B1 run's measures (copies of `$SOP_NLU_LOCAL_DATA/brainvss/b1/runs/<run>/result.json`), the beacon inspection, r0's measures |
| `b2/export.mjs`, `b2/fresh-judged.mjs`, `b2/to-moves.mjs` | B2 data: registry circuits with one-edit corruptions and sets A / A-dev / B; fresh f's judged circuits with the baseline flag; every circuit's moves |
| `b2/features.py`, `b2/calibrate.py`, `b2/run.sh` | B2: the guided score's features (CPU), the calibration and the measures; the whole pipeline |
| `b2/results/` | B2's measures (`calibrate.json`), feature timing, the B2 route book's own result |
| `b3/train.py`, `b3/prep_vote.py`, `b3/run-all.sh`, `b3/summarize.py` | B3: rVSS's pilot trainer copied, with the vote at every decision; the receiver candidates per decision; the runs; decisions by kind and distance with the stop rule |
| `b3/heldout.sh`, `b3/heldout_curve.py`, `b3/two-readings.mjs` | the honest a19b (rVSS without the fresh-f texts, epoch by epoch), decoded on fresh f; the two-reading rule |
| `b3/results/` | decisions by kind and distance per run, the two-reading measures per decoded model |

Large files are in `$SOP_NLU_LOCAL_DATA/brainvss/` (git-ignored): `b0/` (trees, results), `b1/` (sets), `b1/runs/<run>/`
(`model.pt`, `result.json`, log).

## B0: the representation of long texts (nothing learned)

**Data.** Every labelled message of `webmeet-dataset/syntax/train` (labels by `readLabels`): 103,878 labels, 103,868
exported (10 have a holding cycle and cannot be a tree). **No long-text circuits exist yet** (the long-texts plan in
`improvements-ideas.md` has not started; `syntax/train/general/` has no long-texts folder), so long texts are
concatenations of consecutive labelled messages of one file (unlabelled rows skipped), positions running on: windows
of 4, 16 and 64 messages (not overlapping) and each whole file of more than 64 labelled messages (574 files, median
687 words and 90 top wires, at most 180 top wires).

**Representation.** As rVSS M1 (`m1star.py`): one constellation per wire, `c(X) = ρ(phase(C_X))`, atlas items
`T_type(Y) ⊗ Z^(a_Y) ⊗ c(Y)`. Above the top wires, blocks of at most k_b consecutive top-wire stars, each at
`R_top ⊗ T_type(Y) ⊗ Z^(a_Y − a_B) ⊗ c(Y)`; blocks condensed, put in the atlas as `T_block:l ⊗ Z^(a_B) ⊗ c(B)`,
gathered again into blocks of the next level while more than k_b remain; the rest makes the text star. Control: no
blocks, one text star over every top wire. Read-back: one 5σ threshold (σ = 1/√(2D)), D = 1024; candidates restricted
by the origin the atlas items carry (a wire: the words and wires of its message; a level-1 block: the wires in its
span; a higher block: the blocks of the level below in its span; the text star: the top level, or every wire of the
text with no blocks). Exact = every wire, type, ambiguity mark, top link, reference and word placement as labelled.

```sh
node --max-old-space-size=12000 strategies/brainvss/b0/export-trees.mjs            # $SOP_NLU_LOCAL_DATA/brainvss/b0/trees.json, 30 s
/home/salboaie/nlp-venv/bin/python strategies/brainvss/b0/b0.py $SOP_NLU_LOCAL_DATA/brainvss/b0/trees.json \
  $SOP_NLU_LOCAL_DATA/brainvss/b0/b0-D1024.json --workers 4                                # 206 s on 4 processes
```

**Results** (texts read back exactly, D = 1024):

| Texts | Number | Median words / top wires | No blocks | k_b = 8 | k_b = 16 | k_b = 32 |
| --- | ---: | --- | ---: | ---: | ---: | ---: |
| messages | 103,827 | 9 / 1 (max 6) | 99.995% | same | same | same |
| windows of 4 messages | 25,245 | 36 / 4 | 99.980% | 99.980% | 99.980% | 99.980% |
| windows of 16 | 5,597 | 148 / 16 | 98.80% | **99.93%** | 99.82% | 98.80% |
| windows of 64 | 596 | 533 / 64 | **0%** | **99.50%** | 99.16% | 20.5% |
| whole files (> 64 messages) | 574 | 687 / 90 | **0%** | **99.48%** | 98.95% | 17.4% |

All units pooled, by the number of top wires in the text:

| Top wires | Texts | No blocks | k_b = 8 | k_b = 16 | k_b = 32 |
| --- | ---: | ---: | ---: | ---: | ---: |
| ≤ 8 | 129,029 | 99.99% | 99.99% | 99.99% | 99.99% |
| 9–16 | 3,678 | 99.84% | 99.97% | 99.84% | 99.84% |
| 17–32 | 1,961 | 96.94% | 99.85% | 99.80% | 96.94% |
| 33–64 | 337 | 0% | 99.70% | 99.11% | 23.8% |
| 65–128 | 732 | 0% | 99.32% | 99.04% | 18.9% |
| 129–256 | 102 | 0% | 100% | 99.02% | 3.9% |

What it says:

- **Messages read back as in rVSS M1** (99.995%; the 5 failures are extra edges, as M1's 3 of 88,105). No message has
  more than 6 top wires, so blocks never change a message.
- **Without blocks, a text star fails from about 17 top wires on and always past 32** (DESIGN expected "past about
  48"; the 5σ rule over a bundle of k terms starts losing terms earlier than the mean similarity suggests, because
  the crosstalk spreads each term's similarity).
- **k_b = 8 reads long texts back almost exactly**: every failure of the 64-message windows and of whole files is an
  extra edge inherited from one of the 5 messages that fail alone (3 texts per unit); no block term is lost.
- **k_b = 16 (the design's default) loses a few block terms** (missing edges in 6 of 5,597 windows of 16, 2 of 596
  windows of 64, 3 of 574 files): 99.0–99.8% instead of the ≥ 99.9% the design expected. **k_b = 32 fails** (a block
  of 32 terms sits at about 7σ, too close to the 5σ threshold). For exact read-back at D = 1024, k_b = 8 is the
  setting; k_b = 16 is usable where an embedding, not exact decoding, is wanted.
- Decoding stays fast: median 42 ms for a whole file (k_b = 8, one CPU process).

## B1: the route book, grouping given (rVSS M2a again, at full scale)

**Data.** Training: rVSS's set d19s (`$SOP_NLU_LOCAL_DATA/rvss/model/distill19s.jsonl`, the moves of
`$SOP_NLU_LOCAL_DATA/rvss/at-labels19s/`: judged circuits, then spaCy's, webmeet and general), with the texts of fresh sample f
left out (2,578 by text, 12 more equal up to case and spaces): 241,898 messages, 4,634,579 stars (words and closed
child wires placed in a wire), 1,965,344 wires; judged circuits (15,767 messages) weigh 3. Measurement: the 2,592
texts of fresh f (`$SOP_NLU_RUNS/2026-11-28-syntax-benchmark-fresh-f/sample.json.gz`, all of them in rVSS's training
sets, none in B1's) with their **current labels** (the circuits the judges accepted, `webmeet-dataset/syntax/train`,
`readLabels`), turned into moves by the same oracle: 2,581 texts (2 have no label, 9 labels cannot be derived), 42,852
stars (webmeet 1,883 texts, general 698). The 11 texts left out: 2 have no label in `webmeet-dataset/syntax/train`, and
9 labels have no derivation by the oracle (re-entry into a held or unplaced wire 6, a wire not placed 1, a holding
cycle 1, a pointer to a later wire 1), so they cannot be turned into moves and stars. Pointers (point moves) are not stars of a wire and are left out, as in M2a.

**Model** (`b1/train.py`). Every star s placed in its wire X gets its key from five drawings inside X, each with its
own memory and its distance term:

| Drawing | Address it proposes |
| --- | --- |
| opener | `A(T_X ⊗ κ_o ⊗ ρ(κ_s) ⊗ Z_s^(p − a_X))` |
| pair (previous member of X) | `B(T_X ⊗ κ_prev ⊗ ρ(κ_s) ⊗ Z_s^(p − p_prev)) ⊗ R_key(prev)` |
| path | `exp(i (θ_T[X] + Σ_{members j of X up to s} π_j · θ_P))`: X's own members only; a closed child is one step with its constellation kind |
| backward at a claim | `L(T_X ⊗ κ_o ⊗ ρ(κ_s) ⊗ Z_s^(a_Y − a_X))`, only for a child held aside and claimed by X (the oracle's claim moves: 186,033 training stars, 1,932 on fresh f) |
| beacon | `phase(Σ_{keys of X's type still empty} w_key(T_X, Z_s^(p − a_X)) R_key)`; erased when the key is filled (`--beacon-raw`: the sum without `phase`) |

A, B, L are key-value memories with M = 256 slots (attention over learned key stars, values phase-normalised).
The distance enters each query by the smooth position code (`sim ≈ exp(−(d−e)²/8)`), so near and far differ and
nearby distances share what they learn; the address's own position factor cancels at the cleanup, as in M2a. Vote:
`addr = phase(Σ_d g_d d_d)`, g a softmax over the five drawings from the star's kind, X's type and the star's type.
Cleanup against the named key stars of X's domain (the schema's keys per wire type), margin = best − second.
Kinds as rVSS a19b (`--k2 64 --hmm`): window ±3 of word stars and station-HMM posteriors
(`$SOP_NLU_LOCAL_DATA/rvss/model/stations.jsonl`), 64 learned kind stars, a second level of 64 over the window of kinds;
trained from scratch (not from a19b, which had seen the fresh-f texts). A closed child's kind: its kind-track
constellation `ρ(phase(Σ R_key ⊗ Z_s^(p − a_Y) ⊗ κ_member))` cleaned up softly against 64 learned
constellation-kind stars. Loss: key cross-entropy plus per-wire `1 − cos(C̃_X, C*_X)`, with
`C̃_X = Σ_s addr_s ⊗ T(s) ⊗ Z^(p − a_X) ⊗ star*(s)` and `C*_X` the circuit compiled bottom-up (the label's key in place of
addr; `star*` of a child = its compiled `c*(Y)`). Adam, lr 0.01 (one-cycle), 256 messages per batch, 2 epochs.

**Control**: rVSS M2a's logistic regression (`LogRegA`, copied): hashed features of the same rows (wire type and
star type, lowercased word, opener's word, previous member's word and key, distance from the origin, index in the
wire), trained in the same process on the same batches and weights.

**Two readings.** *In order* (the honest one): keys are read deepest wires first, then each wire's members left to
right; the pair drawing, the beacon and the kind track of closed children use the keys already read. *Previous keys
given* is how M2a measured (the label's earlier keys are fed in); it is shown for comparison only. A message whose
keys are all right reads the same way in both, so "messages all keys right" is the same in both readings.

**Roll-in variant** (`--rollin 0.5`, added because the route book loses more than the control between the two
readings): in half of the batches the keys the pair drawing, the beacon and the kind track read are the model's own
(one pass without gradient), for both models; the cosine target stays the label.

```sh
B=$SOP_NLU_LOCAL_DATA/brainvss/b1; PY=/home/salboaie/nlp-venv/bin/python; R=$SOP_NLU_LOCAL_DATA/rvss/model
node strategies/brainvss/b1/eval-set.mjs                                              # $B/fresh-f.jsonl, 10 s
$PY strategies/brainvss/b1/prep.py eval $B/fresh-f.jsonl $R/stations.jsonl,$R/stations-fresh-f.jsonl $B/fresh-f
$PY strategies/brainvss/b1/prep.py train $R/distill19s.jsonl $R/stations.jsonl,$R/stations-fresh-f.jsonl $B/train \
  --exclude $B/fresh-f.jsonl                                                          # 4 min, one process
strategies/brainvss/b1/run-all.sh          # every run below, one GPU job at a time through tools/gpu-run.sh
$PY strategies/brainvss/b1/summarize.py    # the tables
```

A full run takes 8 min of training (1,890 steps, 0.25 s each) and 4 min of measurement (13 ms per message for the
in-order reading on the GPU, batch of all 2,581 texts).

### B1 results

**Main result: three seeds, full data, the design as written** (`full-s1..s3`; keys right on the 42,852 stars of
the 2,581 fresh-f texts):

| Model | Reading | Keys right (mean ± sd) | Messages with every key right | Route book − control |
| --- | --- | ---: | ---: | ---: |
| route book | in order | 97.09% ± 0.12 (97.26, 97.05, 96.97) | 73.94% | **+1.29 points** (1.46, 1.27, 1.14) |
| logistic control | in order | 95.80% ± 0.02 | 57.11% | |
| route book | previous keys given | 97.88% ± 0.02 | 73.94% | **+1.64 points** (1.66, 1.68, 1.59) |
| logistic control | previous keys given | 96.24% ± 0.04 | 57.11% | |

**With the beacon's pull kept at its learned size** (`--beacon-raw`, see "The beacon" below):

| Model | Reading | Keys right (mean ± sd) | Messages with every key right | Route book − control |
| --- | --- | ---: | ---: | ---: |
| route book, `--beacon-raw` | in order | 97.31% ± 0.18 (97.54, 97.09, 97.30) | 75.44% | **+1.51 points** (1.74, 1.31, 1.47) |
| route book, `--beacon-raw` | previous keys given | 98.07% ± 0.13 (98.24, 97.92, 98.04) | 75.44% | **+1.83 points** (1.99, 1.73, 1.76) |
| route book, beacon removed (one seed) | in order / previous keys given | 97.59% / 98.14% | 77.06% | +1.79 / +1.89 |

Mean per-wire cosine on fresh f: 0.63 with `--beacon-raw` (0.53 as designed, 0.57 without the beacon).

**Honest reading against the expected +1.5 to +2 points.** With the design as written, measured the way M2a measured
(previous keys given), the route book is +1.64 points over the control, inside the expected range (M2a: +1.67 on
dev-B, 60,000 messages). Read in order, which is what a reader can do, the margin is +1.29: below the range, because
the route book leans on the previous key (pair drawing, beacon) more than the control does, so one wrong key costs it
more. With the beacon fixed (`--beacon-raw`, three seeds) the margin is **+1.51 in order and +1.83 with previous keys
given**: just inside the range in order, by a margin about the size of one seed's spread (0.18). Roll-in
(`full-rollin-s1`, one seed) brings both up (route book 97.62%, control 96.17%) and leaves the margin at +1.45 (its seeds 2 and 3 were not run: the GPU time went to the beacon-raw seeds). The
gap in whole messages is large and stable: 74% of messages with every key right against 57%.

**By area** (keys right; the area of a text is `general` when its fresh-f id starts with `general/`: 1,883
webmeet texts, 698 general):

| Run | Model | Reading | webmeet | general |
| --- | --- | --- | ---: | ---: |
| full-s1 | route book | in order | 97.59% | 96.17% |
| full-s1 | control | in order | 95.84% | 95.67% |
| full-s1 | route book | previous keys given | 98.08% | 97.36% |
| full-s1 | control | previous keys given | 96.27% | 96.16% |
| full-s1..s3 (mean) | route book | in order | 97.46% | 95.90% |
| full-s1..s3 (mean) | control | in order | 95.81% | 95.77% |
| full-s1..s3 (mean) | route book | previous keys given | 98.07% | 97.27% |
| full-s1..s3 (mean) | control | previous keys given | 96.24% | 96.22% |
| full-beacon-raw-s1..s3 (mean) | route book | in order | 97.57% | 96.43% |
| full-beacon-raw-s1..s3 (mean) | route book | previous keys given | 98.22% | 97.54% |

Messages with every key right (measured from the later runs on; `full-beacon-raw-s2`, `-s3`): webmeet route book
73.8 / 77.0% against the control's 56.0 / 56.7%; general 71.8 / 70.3% against 58.5 / 60.0%.

The route book's gain is mostly on webmeet (+1.65 in order, three seeds; +1.76 with `--beacon-raw`); on the general
corpora it is +0.13 in order and +1.05 with previous keys given (+0.66 and +1.32 with `--beacon-raw`): the general
corpora's messages are where reading in order costs the route book most.

**Depth read beyond the trained depth.** `depth2-s1`: the losses count only stars in wires of depth ≤ 2 (top wire =
1); everything else is read but not trained. Selecting whole messages of depth ≤ 2 would keep 16.6% of the training
messages (most messages have a relation under a clause, depth 3), so the selection is by star (45.5% of the training
stars). Keys right in order, by the depth of the wire:

| Run | Model | 1 | 2 | 3 | 4 | 5+ |
| --- | --- | ---: | ---: | ---: | ---: | ---: |
| trained on all depths (full-s1) | route book | 97.53% | 96.88% | 97.65% | 96.68% | 97.52% |
| | control | 98.05% | 95.80% | 95.94% | 93.38% | 94.53% |
| trained on depth ≤ 2 (depth2-s1) | route book | 97.67% | 96.62% | **96.79%** | **94.92%** | **95.42%** |
| | control | 98.28% | 96.22% | 94.49% | 92.19% | 90.51% |
| stars | | 10,031 | 11,627 | 7,964 | 5,967 | 7,263 |

Trained on depth ≤ 2, the route book loses 0.9 to 2.1 points at depths it never trained on; the control loses 1.2 to
4.0 and falls to 90.5% at depth 5+, where the route book keeps 95.4%. The relative drawings carry to deeper levels
better than the control's features do (the repository's "trained on two levels, reads three", here read to 5+).

**Ablations** (60,000 training messages, 2 epochs; the logistic control of the same run beside; seed noise at this
size: three seeds of the base give 95.29, 94.82, 95.29 in order and 96.50, 96.13, 96.48 with previous keys given):

| Run | Route book, in order | Route book, previous keys given | Messages all right | mean per-wire cos |
| --- | ---: | ---: | ---: | ---: |
| base (seeds 1, 2, 3) | 95.29 / 94.82 / 95.29% | 96.50 / 96.13 / 96.48% | 61.4 / 58.1 / 60.0% | 0.24 |
| opener removed | 94.60% | 96.01% | 56.6% | 0.20 |
| pair removed | 95.42% | 96.28% | 59.6% | 0.21 |
| path removed | 94.46% | 96.01% | 57.4% | 0.22 |
| backward removed | 95.25% | 96.37% | 60.0% | 0.23 |
| beacon removed (seeds 1, 2) | 96.07 / 95.43% | 96.94 / 96.37% | 65.1 / 59.6% | 0.24 |
| no distance terms (Z_s = 1 in every query) | 95.35% | 96.56% | 60.4% | 0.25 |
| M = 64 slots | 94.75% | 96.26% | 58.4% | 0.21 |
| no per-wire cosine (key cross-entropy only) | 95.44% | 96.61% | 62.2% | 0.08 |
| beacon with expected kind (`--beacon-kind`) | 94.57% | 95.90% | 55.6% | 0.30 |
| beacon with learned weight when filled (`--beacon-filled`) | 95.12% | 96.53% | 61.3% | 0.27 |
| both | 95.06% | 96.10% | 57.4% | 0.32 |
| beacon pull kept at its learned size (`--beacon-raw`) | 95.82% | 96.99% | 64.5% | 0.40 |
| logistic control (seeds 1, 2, 3) | 95.30 / 95.09 / 95.23% | | | |

What the ablations say, honestly:

- **Retrained without one drawing, the others make up for most of it.** Removing the opener or the path costs about
  0.5–0.8 points; removing the pair or the backward drawing is within the seed noise. M2a's large drops (without the
  beacon 61.5%, without the opener 83.9%, ...) were drawings removed **at reading** from a model trained with them;
  the same here gives the same picture (full-s1, in order: without the opener 56.4%, pair 56.3%, path 75.8%, backward
  94.4%, beacon 63.6%). A drawing removed at reading shows what the trained vote relies on, not what the drawing adds.
- **The distance terms add nothing measurable at this size** (95.35 against 95.29). The smooth position code in the
  queries is the change from the `--rb` trial; it is not what makes the route book work here.
- **M = 64 is worse than 256** (−0.5).
- **The per-wire cosine does not raise keys right** (95.44 without it, within noise), but it is what makes the
  built constellations close to the compiled ones (mean per-wire cos 0.24 against 0.08; 0.53 at full scale), which
  the verifier (B2) needs.
- Each drawing alone (full-s1, previous keys given): pair 66.5%, path 51.6%, opener 50.5%, beacon 22.6%; the backward
  drawing alone is right on 78.4% of the claimed stars it acts on. Margins are calibrated: 99.4% right where the
  log-probability margin is ≥ 5 (36,187 stars), 55.6% where it is < 0.5 (441 stars).

**The beacon** (removing it raised keys right at 60,000 messages; the owner asked to keep it and find out why).
Per key, the difference is in negation: 19.7% right with the beacon, 89.4% without (142 stars), and 101 of the 104
negations that open a relation ("not in the box") were read as marker. `inspect_beacon.py` shows why:

1. The beacon depends only on the wire's type and the distance from its origin, not on the star. The first star of
   a relation is a marker almost always (3,441 markers against 104 negations on fresh f), so the beacon votes
   "marker" for every relation-initial star, and with 60,000 messages the drawings that see the star's kind do not yet
   outvote it. At full scale they do: negation 94.4% with the beacon (full-s1).
2. As built (as in M2a), the beacon's sum is phase-normalised like the other drawings: its learned weights stayed
   at about ±0.01, but `phase()` turns even that small sum into a full-strength vote, so its strength cannot be
   learned. Keeping the pull at its learned size (`--beacon-raw`) raises keys right at 60,000 messages to 95.82% /
   96.99% (from 95.29 / 96.50) and at full scale (below), though the relation-initial negations stay wrong at 60,000
   (21%): that part is point 1, which only more data fixed.
3. Not the cause: the erasure when a key is filled (the schema's dependent, modifier, discourse take several stars;
   a learned weight for a filled key, `--beacon-filled`, gives 95.12%) and the missing expected kind (the book's
   beacon is "a star *of this kind* will come"; matching the star against a learned expected kind per type and key,
   `--beacon-kind`, gives 94.57%).

The beacon is kept; `--beacon-raw` is the fix that keeps it in the vote at the strength it learns. 

**Beacon removed against `--beacon-raw`, three seeds each at full scale** (the owner's request; the decision is the
owner's):

| Route book | Keys right, in order | Keys right, previous keys given | Messages with every key right | Mean per-wire cos |
| --- | ---: | ---: | ---: | ---: |
| beacon as designed (phase-normalised), s1–s3 | 97.09% ± 0.12 | 97.88% | 73.9% | 0.54 |
| `--beacon-raw`, s1–s3 | 97.31% ± 0.18 (97.54, 97.09, 97.30) | 98.07% (98.24, 97.92, 98.04) | 75.4% | 0.63 |
| beacon removed, s1–s3 | 97.41% ± 0.12 (97.59, 97.32, 97.33) | 98.02% (98.14, 98.00, 97.91) | 75.5% | 0.55 |

On keys the beacon at its learned strength neither helps nor harms measurably (in order −0.10, with previous keys
given +0.05, messages −0.02: all inside the seed spread); the phase-normalised beacon of the design harms (−0.3). What
the beacon adds is a closer match of the built constellations to the compiled ones (per-wire cosine 0.63 against 0.55),
which the verifier's features use; the beacon-as-confidence features add nothing to B2's AUC (above).

At full scale the beacon removed gives 97.59% / 98.14% (one seed), and `--beacon-raw` 97.31% / 98.07% (three
seeds; 97.54% / 98.24% on seed 1): with its pull at the learned size the beacon no longer costs anything, and it does
not add anything measurable either. The phase-normalised beacon of the design (and of M2a) costs about 0.2 points (three seeds against three).

### r0: the quick reader (decoding only, nothing retrained)

The owner asked for a quick reader built from what exists: the grouping (open, close, claim, coord, reopen, point,
and the clause forms and attachment marks) from the rVSS a19b pilot's own decoding of fresh f
(`$SOP_NLU_LOCAL_DATA/rvss/runs/vsa2k2hmm-a19b-fresh-f/decoded.jsonl`, beam 4), and every star's key (each word's place key,
each child wire's key in its holder) from the B1 route book (`full-rollin-s1`, read in order). `b1/r0.py` maps every
star to the move that holds its key (checked: writing the pilot's own keys back gives the pilot's moves for 2,581 of
2,581 texts), re-keys, and `b1/r0-write.mjs` writes the circuits with oracle2's replay and measures them against the
labels. 575 conjuncts gathered by a coord move are conjuncts by the move and are not re-keyed.

```sh
tools/gpu-run.sh $PY strategies/brainvss/b1/r0.py $B/runs/full-rollin-s1 $SOP_NLU_LOCAL_DATA/rvss/runs/vsa2k2hmm-a19b-fresh-f/decoded.jsonl \
  $B/fresh-f.jsonl $R/stations.jsonl,$R/stations-fresh-f.jsonl $B/r0-fresh-f.jsonl
node strategies/brainvss/b1/r0-write.mjs $B/r0-fresh-f.jsonl $SOP_NLU_LOCAL_DATA/rvss/runs/vsa2k2hmm-a19b-fresh-f/outputs.jsonl $B/r0-fresh-f
```

| Reader | Area | Valid | Exact (= label, normal-form core) | Word keys right |
| --- | --- | ---: | ---: | ---: |
| a19b alone (its moves written by replay = its published outputs) | all | 99.57% | **81.33%** | 98.45% |
| r0 (a19b grouping, route-book keys) | all | 87.52% | 64.24% | 84.28% (invalid counted wrong) |
| r0, a19b's circuit where r0's is invalid | all | 99.77% | 72.41% | 97.27% |
| a19b alone | webmeet / general | 99.63 / 99.43% | 81.78 / 80.09% | 98.66 / 97.79% |
| r0 | webmeet / general | 86.62 / 89.97% | 65.43 / 61.03% | 83.93 / 85.39% |
| r0, invalid → a19b | webmeet / general | 99.79 / 99.71% | 74.40 / 67.05% | 97.75 / 95.71% |

**r0 is worse than a19b, so no strategy entry was written.** The route book changed 946 of 42,727 keys and 630 of
2,581 circuits. Two reasons:

- **The comparison favours a19b**: every fresh-f text was in a19b's training set (its keys on them are seen-data
  keys), while B1 held them out. A fair comparison needs a19b retrained without fresh f, which this decoding-only
  reader does not do.
- **r0 reads each star alone**, so the schema's wire-level rules are not applied: 324 invalid circuits break them
  (a key that must be present is missing 162, a one-value key repeated 123, a fragment with a verb or a clause
  without one 58, and a few others). A reader needs the keys of a wire chosen together under the schema's
  constraints, and the grouping chosen with the keys (B3/B6); r0 is not that reader.

r0 is the quick reader; the full reader (B3: the vote decides the receiver; B6: free running as a strategy) needs
training.

## B2: the verifier (guided score, learned calibration)

**What it does.** For a candidate circuit of a message: its grouping is replayed (its moves derived by the same oracle,
`b2/to-moves.mjs`; 2,715 of the 2,723 fresh-f circuits derive), the B1 route book (`--beacon-raw`) places every star
with its drawings, keys read as the candidate has them, and what it builds is compared with the candidate's compiled
S* (`b2/features.py`). Twelve features per circuit:

| Feature | What |
| --- | --- |
| derivable | the oracle derives the circuit's moves (else the others are 0) |
| cos_min, cos_mean | per-wire cosine between C̃_X (the route book's voted addresses) and C*_X (the candidate's keys) |
| lp_min, lp_mean | log-probability the route book gives each key of the candidate |
| n_diff, sh_diff | stars whose key the route book would choose differently (number, share) |
| gap_max | largest log-probability gap between the route book's choice and the candidate's key |
| agree_min | lowest agreement of the drawings on the candidate's key (mean of each drawing's own log-probability) |
| resid_max | largest residual, 1 − cos(C̃_X, Ĉ_X), Ĉ_X compiled from the keys the route book reads itself |
| n_wires, log_words | size |

One logistic regression over them (`b2/calibrate.py`, L2, standardised inputs) gives P(a judge accepts).

**Data, and what is kept apart.** The registry's judged circuits (the line that counts per message and circuit:
accepted 34,411, rejected 14,813) plus one-edit corrupted copies of a quarter of the accepted ones (8,535; the
ModernBERT verifier's corruption code, copied into `b2/export.mjs`), the fresh-f texts left out (2,184 messages).
The B1 route book had trained on almost every text of the dataset, the registry's included, so its features on
circuits of those texts would be seen-data features. Therefore the texts are split by sha1 into **set A** (half: the
calibration's data, 26,156 circuits, and A-dev, 2,863, where thresholds are chosen) and **set B**; a new route book
(`b2/runs/rb-noA`, `--beacon-raw`, seed 1) is trained on d19s without set A and without fresh f (227,692 messages;
on fresh f it keys 97.42% in order, 98.16% with previous keys given, as B1). Nothing is chosen on fresh f.

**Measured** on the 2,723 judged circuits of fresh f (`judging/packet-k` + `verdicts-k`; bad = a grade other than L8:
340; 2,011 messages; every circuit is spaCy's and/or rVSS's). Baseline "spaCy and rVSS disagree" (different
normal-form cores) flags 56.2% of these circuits and catches 94.4% of the bad ones: higher than fresh e's 42.9% / 83.8%,
because only circuits that went to a judge are in the set (circuits equal to the earlier label were not judged). The
ModernBERT holdout model (`$SOP_NLU_LOCAL_DATA/verifier/models/holdout-e5`, trained without the fresh-e texts; its data was
exported at 19:30, before the fresh-f verdicts were published at 19:35) was scored on the same circuits on the CPU.
Its training data holds older judgements of 60 fresh-f texts; without those texts (2,646 circuits) every number below
moves by at most 0.6 points.

| Scorer | AUC | webmeet / general | spaCy's / rVSS's circuits | where spaCy and rVSS agree | caught at the baseline's flag share (56.2%) |
| --- | ---: | --- | --- | ---: | ---: |
| disagree (baseline) | | | | | 321 of 340 (94.4%) |
| brainVSS guided score, calibrated | **0.778** | 0.785 / 0.754 | 0.837 / 0.761 | 0.826 | 295 (86.8%) |
| symbolic features only (derivable, wires, length) | 0.657 | 0.648 / 0.651 | 0.683 / 0.686 | 0.699 | 255 (75.0%) |
| ModernBERT holdout-e5 | **0.829** | 0.832 / 0.824 | 0.887 / 0.811 | 0.915 | 305 (89.7%) |
| ModernBERT + brainVSS (mean of the two probabilities) | **0.856** | 0.857 / 0.852 | 0.907 / 0.846 | 0.937 | 316 (92.9%) |
| ModernBERT + brainVSS (mean of ranks) | 0.845 | 0.847 / 0.837 | 0.906 / 0.834 | 0.938 | 317 (93.2%) |

Next to disagreement (19 bad circuits are written alike by spaCy and rVSS; disagreement cannot see them):

| Rule | Flagged | Caught |
| --- | ---: | ---: |
| disagree | 56.2% | 321 (94.4%) |
| disagree OR brainVSS below the A-dev 5% quantile (0.220) | 56.4% | 323 (95.0%) |
| disagree OR brainVSS below the A-dev 20% quantile (0.455) | 57.3% | 326 (95.9%) |
| disagree OR the lowest 15% of brainVSS | 59.6% | 328 (96.5%) |
| disagree OR ModernBERT below 0.5 (its threshold) | 58.9% | 332 (97.6%) |
| disagree OR the lowest 15% of ModernBERT | 58.4% | 332 (97.6%) |
| disagree OR ModernBERT < 0.5 OR brainVSS below the A-dev 5% quantile | 58.9% | 332 (97.6%) |
| brainVSS below the A-dev 20% quantile alone | 7.4% | 107 (31.5%) |
| ModernBERT below 0.5 alone | 17.3% | 203 (59.7%) |

**Speed (CPU).** brainVSS guided score: 17 ms per circuit one at a time (median, 300 circuits, 2 threads; p90 25 ms),
9 ms per circuit in batches; the oracle's derivation of the moves (Node) adds about 0.7 ms. ModernBERT holdout-e5 on
the same CPU: 5.9 circuits per second (170 ms per circuit, batched, 2 threads). The guided score is about 10 to 20
times faster.

What it says, honestly:

- **The route book carries real signal about a circuit's correctness**: AUC 0.778 against 0.657 for the same
  calibration on size alone. The strongest single features are the lowest key log-probability (AUC 0.761 alone) and
  its mean (0.732); the per-wire cosine alone is weak (min 0.631, mean 0.487): it measures how close the voted
  addresses come to the named key stars, which depends on the message as much as on the circuit.
- **ModernBERT is better alone** (0.829 against 0.778, and 89.7% against 86.8% caught at the baseline's share), and
  neither beats disagreement at its own flag share on this set (94.4%).
- **The two are complementary**: their plain mean gives AUC 0.856, above either, without any tuning; on the
  circuits where spaCy and rVSS agree it reaches 0.937. Beside disagreement, brainVSS adds little at a small extra
  flag share (2 more of the 19 at +0.2%); ModernBERT below 0.5 adds 11 at +2.7%, and brainVSS adds nothing on top of
  that rule.
- With the B1 route book (which had seen the set A texts) the calibration gives AUC 0.787 on fresh f: the seen-data
  bias the split avoids is small here.

```sh
strategies/brainvss/b2/run.sh      # every step above; the route book's training through tools/gpu-run.sh
```

**The owner's hypothesis: the beacon signals confidence** (`features.py --beacon`, `beacon_test.py`). Seven more
features from the beacon drawing's own reading of each star: stars where its own key differs from the voted key
(number, share, any), where it differs from the candidate's key (number), its own margin (min, mean) and its own
log-probability of the candidate's key (min). The same calibration, trained on set A, measured on fresh f:

| Features | A-dev AUC | Fresh-f AUC | where spaCy and rVSS agree | caught at 56.2% flagged | with ModernBERT (mean) |
| --- | ---: | ---: | ---: | ---: | ---: |
| 12 guided features | 0.713 | 0.778 | 0.826 | 86.8% | 0.856 |
| 12 guided + 7 beacon features | 0.714 | 0.781 | 0.803 | 86.8% | 0.857 |
| 7 beacon features alone | 0.577 | 0.682 | 0.724 | 81.8% | 0.840 |

Each beacon feature alone (fresh f, AUC; below 0.5 means a higher value goes with a bad circuit): disagreements with
the vote, number 0.338 (that is 0.662 the other way), share 0.541, any 0.503; disagreements with the candidate's key
0.336; its own margin, min 0.607, mean 0.476; its log-probability of the candidate's key 0.502. The beacon features add
0.003 AUC to the guided score; alone they give about what the circuit's size gives (0.657), and the count of
disagreements behaves like a size feature. No measurable confidence signal beyond the guided score.

## B3: the vote decides the receiver (teacher forcing)

**What is built** (`b3/train.py`, a copy of rVSS's pilot trainer `strategies/rvss/model/train.py`, rVSS unchanged).
The pilot is rVSS's VSA pilot as a19b reads (`--k2 64 --hmm`, view 2): its prototype scores are the gates. With
`--vote`, at every decision the incoming word is placed by B1's route book (`--beacon-raw`: five drawings, vote,
cleanup) in each candidate receiver:

| Candidate receiver | Move it stands for | Its members so far |
| --- | --- | --- |
| the open wire the pilot fills | place (the key from the vote) | its members before the word, in the gold tree |
| the open wire below it | close, then place there | the same |
| a fresh wire of each of the four types, the word as its opener | open | none |

For each candidate, three numbers are the receiver evidence: the vote's margin (best − second key
log-probability), the agreement of the drawings (log of the product of experts over the opener, pair, path and
beacon drawings' own key distributions) and the best key log-probability. The decision's score is the pilot's own
score plus a learned linear map of the 6 × 4 evidence numbers per move label (η), plus γ × the vote's log-probability
of the key for every place move. η and γ start at 0, so the vote starts with no say and earns it in training. Losses:
the pilot's move and group cross-entropy (the gate cross-entropy) and the route book's key cross-entropy and per-wire
`1 − cos` on the gold grouping (B1's losses), summed.

**Data.** rVSS's own preparation (`strategies/rvss/model/prep.py`, view 2, run unchanged) of d19s without the
fresh-f texts (241,896 messages, 7,111,014 decisions) and of the fresh-f texts with their current labels (2,581
messages, 66,844 decisions); `b3/prep_vote.py` gives each decision its receiver candidates, aligned with rVSS's
decisions message by message (checked: same number of decisions in every message).

**Controls.** (1) rVSS a19b itself, its teacher-forced decisions on the same fresh-f decisions (`--eval-from`): it
**saw the fresh-f texts in training**, so this comparison favours it. (2) The a19b-like control: the same pilot trained
the same way from scratch without the fresh-f texts and without the vote (`control-s<seed>`), the fair comparison.
Each model trains 2 epochs from scratch (lr 0.02 / 0.005, batch 96, rVSS's defaults); a19b was fine-tuned over many
more epochs in its chain (a12 → a17 → a19b).

**Measure and stop rule** (stated in DESIGN before B3 was built): decisions right under teacher forcing, by kind and
by the distance from the incoming word to the opener of the wire the decision acts on (rVSS's measure). The vote
carries the grouping only if open at 8+ words rises by at least 2 points over a19b and close at 2–3 words by at least
1 point, in three seeds.

```sh
B3=$SOP_NLU_LOCAL_DATA/brainvss/b3; R=$SOP_NLU_LOCAL_DATA/rvss/model; PY=/home/salboaie/nlp-venv/bin/python
A=$PWD/$B3; (cd strategies/rvss/model && $PY prep.py $A/d19nf.jsonl $A/d19nf --workers 1 --view 2)   # 4 min
$PY strategies/brainvss/b3/prep_vote.py $B3/d19nf.jsonl $B3/d19nf $R/stations.jsonl,$R/stations-fresh-f.jsonl $B3/vote-train --split train
$PY strategies/brainvss/b3/prep_vote.py $B3/d19nf.jsonl $B3/d19nf $R/stations.jsonl,$R/stations-fresh-f.jsonl $B3/vote-fresh-f --split fresh-f
strategies/brainvss/b3/run-all.sh; $PY strategies/brainvss/b3/summarize.py
```
(`d19nf.jsonl` is `distill19s.jsonl` without the fresh-f texts, with split `train`, followed by `b1/fresh-f.jsonl` with
split `fresh-f`.)

### B3 results

**A leak found and fixed first.** The first vote run (`vote-s1-leaky`) beat the control by 5.5 points on open at 8+
words and 2.8 on close at 2–3. Its receiver candidates were summarised from the final gold tree: in 46% of the
decisions the wire below the top already counted the still-open top wire as one of its members (with its final key),
and openers, origins and member counts could show items attached later. `prep_vote.py` now takes every candidate as it
stands at the decision (State.opener, the origin of its current members, the longest prefix of its rows that are
already members). All runs below use the corrected sets; the leaky run is kept apart (`runs/vote-s1-leaky`) and not
counted.

Decisions right under teacher forcing on the 66,844 fresh-f decisions (seeds 1–3; a19b saw the texts):

| Decision | n | a19b | control s1 / s2 / s3 | vote s1 / s2 / s3 | vote − control (mean) |
| --- | ---: | ---: | --- | --- | ---: |
| all | 66,844 | 0.9869 | 0.9771 / 0.9762 / 0.9761 | 0.9777 / 0.9769 / 0.9773 | +0.08 |
| open, 1 word | 7,103 | 0.9863 | 0.9790 / 0.9773 / 0.9754 | 0.9763 / 0.9771 / 0.9766 | −0.06 |
| open, 2–3 | 3,598 | 0.9800 | 0.9589 / 0.9569 / 0.9575 | 0.9580 / 0.9603 / 0.9575 | +0.08 |
| open, 4–7 | 1,234 | 0.9425 | 0.9011 / 0.9019 / 0.8914 | 0.9052 / 0.9052 / 0.9117 | +0.92 |
| **open, 8+** | 566 | 0.9523 | 0.8763 / 0.8940 / 0.8710 | 0.8905 / 0.8905 / 0.8958 | **+1.18** |
| close, 1 | 3,108 | 0.9920 | 0.9871 / 0.9887 / 0.9878 | 0.9875 / 0.9855 / 0.9875 | −0.10 |
| **close, 2–3** | 4,222 | 0.9709 | 0.9522 / 0.9510 / 0.9484 | 0.9517 / 0.9541 / 0.9479 | **+0.07** |
| close, 4–7 | 2,370 | 0.9734 | 0.9582 / 0.9498 / 0.9498 | 0.9641 / 0.9485 / 0.9570 | +0.39 |
| close, 8+ | 710 | 0.9732 | 0.9324 / 0.9437 / 0.9254 | 0.9437 / 0.9493 / 0.9296 | +0.70 |
| place | 27,232 | 0.9927 | 0.9878 / 0.9857 / 0.9873 | 0.9871 / 0.9866 / 0.9876 | +0.02 |
| coordination | 562 | 0.9626 | 0.9235 / 0.9288 / 0.9359 | 0.9662 / 0.9573 / 0.9573 | +3.09 |
| reopen | 77 | 0.8182 | 0.64 / 0.64 / 0.75 | 0.65 / 0.64 / 0.75 | +0.4 |

**Stop rule: B3 fails in all three seeds.** Against a19b: open at 8+ −6.2, −6.2, −5.7 points (needs +2), close at 2–3
−1.9, −1.7, −2.3 (needs +1). Against the fair control (same pilot, same data, no vote): open at 8+ +1.4, −0.4, +2.5
(mean +1.2, inside the seed spread; 566 decisions), close at 2–3 −0.05, +0.31, −0.05. The vote adds nothing measurable
to the grouping decisions the rule names; the one clear gain is in coordination (+3.1 points, 562 decisions), outside
the rule. By DESIGN's rule, stated before B3, **the drawings do not carry the grouping: brainVSS stays a verifier and an
embedder and does not become a writer** (B4 and B6 are not built). Note what this run does and does not test: the vote
enters as receiver evidence beside the pilot's own scores (η starts at 0 and is learned, γ ends near 0.2), both trained
2 epochs from scratch; a vote alone deciding the receiver, or soft receivers in the cosine, were not tried.

### The honest a19b: rVSS trained without the fresh-f texts (coordinator's request)

a19b saw every fresh-f text in training, so its fresh-f numbers are seen-data numbers. To measure what an rVSS reads on
texts it never saw, the a19b recipe was followed on d19nf (d19s without the fresh-f texts): 2 epochs from scratch
(`control-s1`), then one epoch per stage, each fine-tuned from the previous at lr 0.005 / 0.002, as a19b's chain was (d9f,
then dag12 +1, g15 +1, a17 +2, a19b +2: about 8 epochs; the roll-in data of the dag12 stage is left out). After each
epoch, fresh f is decoded in free running (`decode.py`, beam 4 as a19b reads, CPU) and measured against the current
labels (`b3/two-readings.mjs`): this rVSS alone (exact = the label's normal-form core), and the two-reading rule (one
reading when spaCy's circuit and this rVSS's have the same core, else both).

Per epoch (each cell: rVSS-alone exact / label among the readings / single readings wrong / mean readings; 2,591
labelled messages: webmeet 1,891, general 700):

| Model | TF decisions right | webmeet | general |
| --- | ---: | --- | --- |
| a19b (saw the fresh-f texts) | 0.9869 | 81.4 / 96.2 / 1.6 / 1.35 | 79.9 / 96.6 / 2.7 / 1.27 |
| epoch 2 (`control-s1`) | 0.9771 | 63.9 / 86.6 / 4.1 / 1.42 | 70.4 / 92.6 / 3.4 / 1.32 |
| epoch 3 | 0.9790 | 66.3 / 87.1 / 4.1 / 1.40 | 70.6 / 92.6 / 4.0 / 1.31 |
| epoch 4 | 0.9795 | 67.4 / 87.4 / 4.3 / 1.39 | 71.4 / 92.3 / 4.1 / 1.30 |
| epoch 5 | 0.9795 | 67.5 / 87.3 / 4.6 / 1.39 | 71.7 / 92.6 / 4.1 / 1.30 |
| epoch 6 | 0.9799 | 67.6 / 87.5 / 5.1 / 1.38 | 72.1 / 92.3 / 4.6 / 1.29 |
| epoch 7 | 0.9799 | 67.9 / 87.4 / 5.0 / 1.38 | 70.7 / 92.0 / 4.5 / 1.30 |
| epoch 8 | 0.9800 | 67.4 / 87.1 / 5.0 / 1.38 | 72.3 / 92.3 / 4.4 / 1.29 |

(`control-s2`, the second seed of epoch 2: 63.4 / 86.5 / 4.8 / 1.42 and 68.6 / 92.7 / 3.4 / 1.34.) spaCy alone is exact on
78.1% (webmeet) and 87.6% (general). The curve flattens from epoch 4: on texts it never saw, this rVSS is exact on about
67–68% of webmeet and 71–72% of general messages, and the two-reading rule holds the label in about **87% (webmeet)
and 92% (general)** of messages, against a19b's 96.2% / 96.6% on texts it trained on. About 9 points (webmeet) and 4
(general) of a19b's figure come from having seen the texts; more epochs of the same recipe do not close that gap. The
single readings get a little worse with training (4.1% to 5.0% wrong): the rVSS agrees with spaCy more often, part of
it on spaCy's errors. `$SOP_NLU_LOCAL_DATA/brainvss/b3/rvss-nf.jsonl` holds epoch 8's circuits (the recipe's end, fixed in
advance, not chosen on fresh f), in the format of the run's `rvss.jsonl` (2,581 valid of 2,592).

```sh
strategies/brainvss/b3/heldout.sh 8                     # epochs 3..8 through tools/gpu-run.sh, each decoded on the CPU
/home/salboaie/nlp-venv/bin/python strategies/brainvss/b3/heldout_curve.py
node strategies/brainvss/b3/two-readings.mjs $SOP_NLU_RUNS/2026-11-28-syntax-benchmark-fresh-f/rvss.jsonl   # a19b, for reference
```


## Design parts: built, simplified, missing

| Design part | State |
| --- | --- |
| word track, one constellation per wire, condensing, atlas (DESIGN 2, 4) | built (B0), as rVSS M1 |
| blocks of k_b consecutive top-wire stars, levels, text star (DESIGN 4) | built (B0); boundaries by count (open question 2 not decided; the count is the design's "storage structure") |
| atlas items carry their origin; candidates restricted to the span (DESIGN 4) | built (B0): a wire reads within its message, a block within its span, by level |
| the long texts' circuits (long-texts plan step 4) | **missing** (none exist): B0 uses concatenations of consecutive messages of one file |
| kind-track stars of long texts, structure-only stars | **missing** in B0 (not needed for read-back; B5/B7) |
| D = 2048 | not run (the owner decided D = 1024 with blocks) |
| five drawings with distance terms (DESIGN 2, 3.1-3.2) | built (B1). Simplified: the distance enters the memory's query (the address's own position factor cancels at the cleanup, as in M2a); the path's distance is its own integration over X's members (no Z_s term); the type of X is bound into every query and the path has a learned phase per type (added) |
| pair drawing `⊗ addr(prev | X)` | simplified: `⊗ R_key(prev)`, the cleaned-up key of the previous member (the label's in training, the key already read at reading), not its soft voted address |
| backward drawing at a claim | built: active only for children the oracle's moves claim (M2a used it for every held wire) |
| beacon, erased when filled | built as designed (and as M2a: phase-normalised); `--beacon-raw` (the pull at its learned size), `--beacon-kind` (expected kind), `--beacon-filled` (learned weight when filled) added to find why it lowered keys right (see "The beacon") |
| weighted vote `g_d(κ_s, t_X)` | built (the star's type added to the gate's input) |
| each drawing votes alone; agreement `A(s|X)` | each drawing alone: measured (accuracy); the agreement score: **missing** (it serves the receiver choice, B3) |
| cleanup against the named key stars of X's domain, margin | built; margins reported (calibration). `R_aside` in the cleanup: **missing** (grouping given: no star is held aside when it is placed) |
| kinds as a19b (window, station HMM, second level) | built, trained from scratch (a19b had seen fresh f) |
| constellation kind of a closed child from its condensed kind star | built: kind-track constellation with the members' keys, soft cleanup against 64 learned constellation-kind stars |
| per-wire `1 − cos(C̃_X, C*_X)` + key cross-entropy | built; S* compiled bottom-up in the batch. The message-star cosine: **missing** (top wires all sit at `R_top`, nothing to learn there with grouping given). Word stars keep their case in B1 (B0 lowercases, as M1) |
| margin against negatives, gate cross-entropy, soft receivers | not part of B1 (B2, B3) |
| judged circuits weigh 3; three seeds | built; three seeds for the main configuration and for `--beacon-raw`; ablations one seed (base and no-beacon with more) at 60,000 messages |
| depth: train on ≤ 2, read deeper | built, by star (whole messages of depth ≤ 2 are 16.6% of the data) |
| ablations: each drawing removed, Z_s, M | built, retrained at 60,000 messages; Z_s tested as on/off (σ not varied); M = 64 against 256 |
| pointers (point moves) | left out of B1, as in M2a (they are references, not stars of a wire) |
| r0 quick reader (owner's request): a19b grouping, route-book keys | built (decoding only); worse than a19b on fresh f, no strategy entry; wire-level constraints and grouping from the vote need B3/B6 |
| B2 guided score: replayed grouping, per-wire cosine, margins, drawing agreement, residual | built (`b2/features.py`); 12 features; on the CPU |
| B2 move log-probability under the gates | **missing**: B1 has no gates (they come with B3) |
| B2 free score (the pilot reads alone; message-star cosine, soft and exact subtree match) | **missing**: there is no brainVSS pilot yet (B3/B6); r0 is not a pilot |
| B2 learned calibration over about 12 features, trained on every judged circuit of the registry | built, trained on set A only (half the registry's texts), so that its features come from a route book that never saw them; negatives: the judges' rejections plus one-edit corruptions (the ModernBERT verifier's) |
| B2 margin against negatives in the route book's own training (DESIGN 5) | **missing**: the route book is B1's; negatives enter only the calibration |
| B2 per-wire localisation (the lowest-scoring wire against the judge's note) | **missing** (notes are free text; not measured) |
| B2 measures: AUC, caught at the baseline's flag share, combined rules, ModernBERT and symbolic references | built; the verifier/evaluate.py population (circuits equal to the earlier label) is not used: the measure is the 2,723 judged circuits of fresh f, as asked |
| B3 the vote decides the receiver: drawings in every candidate receiver (top, below top, a fresh wire of each type), margin and agreement as receiver evidence beside the gates, learned η | built (`b3/train.py`), teacher forcing; candidates taken as they stand at the decision (a first version leaked the final tree, found and fixed; its run is not counted) |
| B3 receiver score `log p_gates + η1 margin + η2 log A` | built as the pilot's score plus a learned linear map of the evidence per move label (η per label, not two scalars), plus γ × the vote's key log-probability for the place moves |
| B3 soft receivers in the per-wire cosine | **missing**: the cosine uses the gold receivers (the route book's B1 losses on the gold grouping) |
| B3 "a star that fits no open constellation is held aside" | **missing**: the held-aside moves stay the pilot's own decisions |
| B3 controls: a19b's decisions; the logistic control | a19b built (it saw fresh f); the logistic control replaced by the fairer a19b-like control trained without fresh f (same pilot, no vote) |
| B3 stop rule, three seeds | measured: fails in all three seeds against both a19b and the control; B4 and B6 not built |
| held-out rVSS (coordinator's request) | built: a19b's recipe on d19nf, 8 epochs (the dag12 roll-in data left out), each epoch decoded on fresh f with the two-reading rule |
