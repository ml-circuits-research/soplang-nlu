# brainVSS: what is built, how to run it, results

This page: the state of brainVSS ([DESIGN.md](DESIGN.md)) milestone by milestone: what was built, the commands, the
results, and every part of the design that is simplified or missing. Kind: Reference. rVSS (`../rvss/`) is not
changed: code from it is imported (`core.State`, `oracle2.mjs`) or copied into this folder.

## Files

| File | What |
| --- | --- |
| `stars.py` | the fixed stars (word stars, named key stars, type stars, exact and smooth positions, condensing), copied from rVSS `m1star.py` and `core.py` |
| `b0/export-trees.mjs` | every labelled message as its holding tree, in file and row order |
| `b0/b0.py` | B0: compile S* with blocks for long texts, read back, compare |
| `b1/eval-set.mjs` | B1 measurement set: fresh-f texts with their current labels, as moves |
| `b1/prep.py` | B1: every star of every message with the grouping given (rows), wires, kinds' inputs |
| `b1/train.py` | B1: the route book (five drawings, vote, cleanup, per-wire cosine) and the M2a logistic control; training and measurement |

Large files are in `.local-data/brainvss/` (git-ignored): `b0/` (trees, results), `b1/` (sets), `b1/runs/<run>/`
(`model.pt`, `result.json`, log).

## B0: the representation of long texts (nothing learned)

**Data.** Every labelled message of `webmeet-dataset/syntactic` (labels by `readLabels`): 103,878 labels, 103,868
exported (10 have a holding cycle and cannot be a tree). **No long-text circuits exist yet** (the long-texts plan in
`improvements-ideas.md` has not started; `syntactic/general/` has no long-texts folder), so long texts are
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
node --max-old-space-size=12000 strategies/brainvss/b0/export-trees.mjs            # .local-data/brainvss/b0/trees.json, 30 s
/home/salboaie/nlp-venv/bin/python strategies/brainvss/b0/b0.py .local-data/brainvss/b0/trees.json \
  .local-data/brainvss/b0/b0-D1024.json --workers 4                                # 206 s on 4 processes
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

## Design parts: built, simplified, missing

| Design part | State |
| --- | --- |
| word track, one constellation per wire, condensing, atlas (DESIGN 2, 4) | built (B0), as rVSS M1 |
| blocks of k_b consecutive top-wire stars, levels, text star (DESIGN 4) | built (B0); boundaries by count (open question 2 not decided; the count is the design's "storage structure") |
| atlas items carry their origin; candidates restricted to the span (DESIGN 4) | built (B0): a wire reads within its message, a block within its span, by level |
| the long texts' circuits (long-texts plan step 4) | **missing** (none exist): B0 uses concatenations of consecutive messages of one file |
| kind-track stars of long texts, structure-only stars | **missing** in B0 (not needed for read-back; B5/B7) |
| D = 2048 | not run (the owner decided D = 1024 with blocks) |
