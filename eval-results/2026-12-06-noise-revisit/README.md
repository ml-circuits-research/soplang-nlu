[Home](../../README.md) › [brainVSS](../../docs/brainvss/README.md) › [What failed as tried](../../docs/brainvss/experiments-failed.md) › Changes dropped as noise, revisited

# Changes dropped as ties or noise, revisited for c23 (2026-12-06)

This page: every brainVSS (and rVSS) change that was dropped earlier because its gain was a tie, "within noise" or
small, with its measured sign, whether it still fits the c22 recipe, and its cost; the stack picked for one model, c23;
the read-time items tested on the CPU part by part; the `links` head of the syntacticSegmenter (plan step 10).
Owner rule (2026-12-06): progress is many small fixes stacked; a change dropped only because its gain was within noise
is revisited and, when positive in sign, stacked. Kind: Reference (measurement record).

Short names:

| Name | Meaning |
| --- | --- |
| c22 recipe | one epoch of the c22 records (v20 + the pretrained segmenter p0/p1 as the word-role channel) from c14, snapshot fcf47577 ([c22](../2026-12-06-c22-pretrained-seg/README.md)) |
| zero-start | the new tables start at zero, so a model continued from c14 reads exactly as c14 at step 0 (checked below) |
| every move right | messages of the dev split whose every decision is right under teacher forcing (train.py's count) |
| combVSS | brainVSS c22 + selector + long-piece cut + short cuts paren/line + ensemble chooser with rVSS d22seg (the installed reading) |

## 1. The revisit table

Sign: + gain, 0 tie, − loss, as measured; "applies" = can be added to the c22 recipe (continued from c14, same records).

| Change | Measured (where) | Sign | Applies to c22 recipe | Cost | Decision |
| --- | --- | --- | --- | --- | --- |
| `--look-lex`: the word's and the next word's own stars as a sixth key drawing | every move right 1,198 → 1,213, key errors 488 → 476, dev loss 0.5938 → 0.5854; later close errors 310 → 321 (470-step screen, e3; `e1/RUNS.md`) | + (small) | yes: zero-start (`UL`), flag in snapshot fcf47577 | 0.08 MB; no measurable step time | **stack in c23** |
| `--starread-lin`: gates read wire stars, zero-start linear map | v8a-srl: dev every move right 55.81% → 56.63%, equal labels 731 → 740, known accepted 550 → 569 (but known rejected 188 → 207) (`e1/RUNS.md`); e3-starlin at 470 steps: 1,198 = 1,198 | + / 0 | yes: zero-start (`SW`) | 14 × 4 × 1024 complex = 0.46 MB; star views computed per record (no measurable CPU step time on 32-message batches) | **stack in c23** |
| `--coord`: the coordination drawing (gate memory G6) | e1cc against e1c (one epoch, no epoch control): fresh-f all decisions 0.963 → 0.9662, premature nominal closes 356 → 296, missed 247 → 227; coordinations found 41.2 vs 40.4% (dev), 35.8 vs 35.9% (fresh f) (`e1/README.md` step 3) | + (confounded with an epoch) | yes: G6 values start at zero; needs `--stack` (in the recipe) | 1.0 MB (256 × 1024 keys + values); one more gate memory lookup | **stack in c23** |
| `--msg-star`: fixed whole-message stars | v8b-ms vs v8b-ls: dev every move right 59.89 vs 59.87%, dev loss 0.511 vs 0.466 (worse), equal 769 vs 778, known accepted 553 vs 570 (`e1/RUNS.md`) | 0 on dev, − on free reading and loss | yes (zero-start) | 3.1 MB; kinds 0.35 → 1.35 s per 128 messages on CPU | not stacked: negative on the reading measure; its learned successor `--kind-attn` is in |
| `--kind-attn-passes 2` | from scratch, 5-6 epochs: official v1 88.69 / 88.06% vs c6 90.12% (not matched) | − | no: the attention tables change shape, so c14's trained pass would be dropped (needs code to carry pass 1) | small | not stacked |
| `--C 512` (more word kinds) | e6-k2 from scratch: 961 vs 981 every move right (seed noise about ±100); keys 650 vs 665 | 0 / − | no: from scratch only | +0.5-1 MB | not stacked (needs a from-scratch pair, outside this recipe) |
| `--dist-stars` (distributional word stars) | e8-dist from scratch: 929 vs 981 (inside seed noise) | 0 / − | no: not zero-start (its offset weights start non-zero), needs a vector table | vectors table | not stacked |
| General stations (e9-g) | 950 vs 981 from scratch, inside noise | 0 | no: a new station map changes the records | records rebuild | not stacked |
| Larger pair memories `--gm 1024` | dev exact 44.0 vs 44.29%, grouping 52.89 vs 53.01% (`OPUS-ROOT-CAUSE.md`) | − (tiny) | yes (slots repeated) | +3 MB | not stacked: negative sign |
| Lower peak learning rate (e3-lr1) | 1,209 vs 1,198 at 470 steps, old single-rate optimiser | + (tiny) | no: the optimiser has since moved to per-group rates (0.005/0.002); higher late rates were worse (v7c-k15lr) | none | not stacked (does not transfer) |
| `--one-softmax` | dev every move right 58.91 → 57.25% | − | yes | none | not stacked |
| `--relax-head --rekey-head` (read time) | dev500 grouping 3 fixed / 10 broken | − | yes | none | not tested again |
| Agreement with rVSS in the first-reading ranker | held-out half: 24 fixed / 31 broken (c9) | − | superseded: the ensemble chooser now uses rVSS's readings (installed) | none | closed |
| Reader unit `abbr` (read time) | c21: +3 official, dev 2 / 7; c22-ens: 0 / 2 official, dev 5 / 1 | − on c22 | yes | none | left off (measured on c22 already) |
| Reader unit `such` (read time) | dev 1 / 30 | − | yes | none | left off |
| Short cut `colon` (read time) | c21-cut: official 2 / 8, dev 15 / 12 | − official, + dev | yes | none | **re-measured on combVSS below (R2)** |
| `--branch-atoms` (read time, E7b) | the accepted reading inside the beam 42.2 → 49.8% of dev (113 rescued, 16 lost); never measured end to end with a selector | + (pool) | yes: read-time only | decoding about 1.65× | **measured on combVSS below (R1)** |
| `--end-open` (read time) | no change on e1c-s1 | 0 | already on in the library worker | none | already in |
| rVSS `--rb 256` (route book in the pilot) | free running +0.1 / +0.5 points (within noise); 55.5 vs 45.6 ms per message | + (tiny) | rVSS only, not c23 | +22% read time | candidate for the next rVSS run, not this page |
| rVSS `--sit` (situation memory) | no gain at step 2,000 (first builder) | 0 (short screen) | rVSS only | unknown | candidate for a full-budget rVSS second chance, not this page |
| rVSS B3 vote | +0.08 points all decisions, open at 8+ +1.18 (inside seed spread) | + (tiny) | rVSS only | slower pilot | not this page |

### The pick: c23

**c23 = the c22 recipe + `--look-lex --starread-lin --coord`.** All three are positive in sign where measured, zero-start
(c23 starts from c14 as c22 did and reads exactly as c14 at step 0), and cost together about 1.6 MB and no measurable
step time. Script: `train-c23.sh`.

Checks before training (CPU):

- **Step 0**: one step at learning rate 0 from c14 on the c22 dev records, with and without the three flags: every loss
  term identical (key 0.0201, close 0.0639, open 0.0415, ...); 76 of 87 tensors from c14, 3.80 M learned numbers (c22
  recipe: 3.40 M).
- **Parity** (`parity-c23.sh`): c22's model with the three flags on and their tables drawn non-zero, dev200 records,
  channel through the copy in the model: 0 differences in context fields, scores (largest 0.0018 on ALTOPEN, tolerance 0.05) and legality; 200 of 200 labels replayed by the reader's loop, 14,807 records matched, loop score difference 0 (`.local-data/brainvss/e1/parity/c23/dev200-parity.json`).

## 2. Read-time items, part by part (CPU)

RESULT_READTIME

## 3. The `links` head (B1, plan step 10)

RESULT_LINKS

## 4. c23 against c22 (official v3)

RESULT_C23

## Files

| File | What |
| --- | --- |
| `train-c23.sh`, `parity-c23.sh` | c23 training (GPU) and its parity check (CPU) |
| `train-links.sh` | the links head (GPU), `strategies/syntactic-segmenter/links-data.mjs` and `segmenter.py train-links / measure-links` |
| `gpu-phase.sh`, `gpu-phase.log` | the wait for the judge to be idle, the Qwen pause, B1 and B2, the restart |
| `read-branch.sh` | R1 reads; `select-colon.mjs`, `read-colon.sh` R2 reads |
