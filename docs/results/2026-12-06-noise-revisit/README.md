[Home](../../../README.md) › [brainVSS](../../brainvss/README.md) › [What failed as tried](../../brainvss/experiments-failed.md) › Changes dropped as noise, revisited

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
  channel through the copy in the model: 0 differences in context fields, scores (largest 0.0018 on ALTOPEN, tolerance 0.05) and legality; 200 of 200 labels replayed by the reader's loop, 14,807 records matched, loop score difference 0 (`$SOP_NLU_LOCAL_DATA/brainvss/e1/parity/c23/dev200-parity.json`).

### c23 result (official v3, 2026-12-07; installed 03:20)

`evaluate-c23.sh`: c23 exported slim, its own selector and ensemble chooser (rVSS d22seg), official v3 read live twice;
new (text, circuit) pairs judged by the owner's scheme (`hybrid-judge.sh`). Full table: `results-c23.md`; piece by
piece: `compare-c23-alone.txt`, `compare-c23-ens.txt`.

| Measure (official v3) | c22 alone | c23 alone | c22 combVSS | c23 combVSS | spaCy |
| --- | ---: | ---: | ---: | ---: | ---: |
| NLU (1,600) | 96.1% | 96.6% | 97.0% | 97.2% | 92.1% |
| normal text (4,991 pieces) | 84.8% | 86.8% | 87.4% | 89.1% | 86.9% |
| all real pieces (5,250) | 84.0% | 86.4% | 86.6% | 88.6% | 85.7% |
| 21-40 words (705) | 63.3% | 75.2% | 69.5% | 78.9% | 71.3% |

Fixed / broken against c22: alone NLU 21 / 14, normal text 233 / 130; combVSS NLU 9 / 6, normal text 168 / 83.
Clearly better on every part and NLU not lower, so `current` now points to `v20-ka-c23-slim` (rollback:
`v20-ka-c22-slim`, rVSS unchanged).

## 2. Read-time items, part by part (CPU)

Both measured on top of the installed combVSS reading (`brainvss-c22-ens-paren-line`: NLU 97.0%, normal text 87.4%),
each reader = that reading with only the texts the item changed replaced (`make-r.mjs`). Verdicts: the installed reading's
verdict set (`../2026-12-06-small-fixes-stack/scratch/verdicts-scored.jsonl`); of the 275 new (text, circuit) pairs, 119
had an earlier verdict or were a label variant (`todo.mjs`), 156 went to the scheme (`hybrid-judge.sh`): Qwen accepted
90, DeepSeek accepted 25 of Qwen's 66 rejections and rejected 41. No re-votes (the owner's scheme has none).

| Item | Texts changed (official) | NLU fixed / broken | Normal text fixed / broken | Non-prose | Dev | Totals NLU / normal text |
| --- | ---: | ---: | ---: | ---: | --- | --- |
| R1 `--branch-atoms` (decoder; all 6,352 texts read live) | 70 (69 kept; 1 where paren/line already changed the reading) | 2 / 1 | 12 / 11 | +1 | not measured | 1,553 (97.1%) / 4,363 (87.4%), +1 / +1 |
| R2 short cut `colon` (62 official texts hold one; the installed paren/line reading reproduced on 62 of 62) | 57 | 0 / 0 | 5 / 6 | +1 | 121 dev pieces: accepted 97 → 102 (13 / 8) | 1,552 / 4,361, 0 / −1 |

**Reading.** Both are ties again. R1 is positive in sign on both parts (+1, +1) but changes only 70 texts of 6,352:
branching the close atoms puts more readings in the pool (as E7b found), yet the selector and the chooser, fitted on
pools without it, rarely pick them; it costs about 1.65× decoding. A chooser refitted on branched pools would be its
fair test. R2 keeps its earlier pattern: dev positive (+5), official level (−1); on c21 it was 2 / 8 official. Neither
is installed (the owner decides); by the stacking rule R1 qualifies (positive sign, no part negative), R2 does not
(official negative in both measurements).

Caveat for every fixed / broken count on this page: the new circuits are judged by the owner's hybrid scheme, the
base circuits by DeepSeek alone (majority of three where re-judged). The local Qwen judge accepts more than DeepSeek
(`../2026-12-06-local-judge`: 84 misses against 17 over-rejections on its calibration sample), so a changed circuit
has a slightly better chance to be accepted than the one it replaces. Small positive counts are therefore not evidence
of a gain.

## 3. The `links` head (B1, plan step 10)

**What.** Plan step 10: the syntacticSegmenter gets three heads at each linking word (the first word of a relation's
marker or a coordination's conjunction): its semantic role (29 values: the 25 roles, `addition`, `either`, `contrast`,
`unclear`), the order/position relation (20 values or none) and polarity. Labels: the `links` answers of DeepSeek and
Qwen (`$SOP_NLU_LOCAL_DATA/links-column/answers.jsonl`, keyed by text and circuit, not judged), turned into per-word labels by
`strategies/syntactic-segmenter/links-data.mjs`: 74,389 rows, 187,120 linking words (real-segments 30,142 rows,
real-segment pieces 28,624, real-text-qa 15,312, other folders 311). Excluded: long-texts and real-turns-pending (as
the segmenter's data), every evaluation text (webmeet-dataset nlu/, official benchmarks, public prompts with ARC, the
qa-formaliser measure/dev rows, near duplicates: 995 rows) and the real-segment dev set.

**Training.** From p0 (the pretrained segmenter inside c22), on the fold-0 links rows (37,286) — p0's own fold.
Held out: the fold-1 links rows (37,103 rows, 93,390 linking words), which neither p0 nor this training saw.

| Variant | How | Time |
| --- | --- | --- |
| fine-tuned (`p0-links`) | 2 epochs, every head trained, the links rows mixed with as many ordinary fold-0 rows, lr 3e-4 | 48 s on the GPU (446 steps) |
| frozen (`p0-links-frozen`) | 3 epochs, only the three new heads learn; encoder and syntax heads exactly p0 | 11 min on the CPU |

**Held-out accuracy (fold 1, 93,390 linking words).** Baseline = the most frequent value of the same word in the training fold.

| Measure | fine-tuned | frozen | word baseline |
| --- | ---: | ---: | ---: |
| role, all | **70.6%** | 68.1% | 56.9% |
| whole value (role, relation, polarity) | **67.4%** | 64.9% | 56.0% |
| role at markers (78,113) | 65.8% | 62.8% | 49.1% |
| role at conjunctions (15,277) | 95.3% | 95.7% | 96.8% |
| relation | 95.7% | 95.2% | |
| polarity | 99.8% | 99.8% | |
| role, real segments (46,541) | 70.2% | 68.3% | 58.7% |

Largest confusions (fine-tuned): purpose ↔ theme (1,463 / 1,448, mostly "to"), theme → possessor 1,091 ("of"),
manner → location 812, theme → location 804. Much of this is the labels' own uncertainty: they are bulk answers of two
engines, never judged, and "to" + verb (theme or purpose) or "of" (theme, possessor, whole) are often both defensible.

**Syntax heads (held out, fold 1, 5,000 messages per group; `segmenter.py measure`).** The fine-tuned variant loses a
little: real segments role 96.32 → 96.17%, start 97.78 → 97.21%, noun-phrase F1 93.3 → 92.5%, role whole-message
right 76.4 → 75.4%; pool role 98.15 → 98.03%; pieces level (role 95.70 → 95.77%). The frozen variant keeps every syntax
head exactly (same encoder and heads as p0).

**Reading.** The head learns the roles well beyond the word itself (+11 to +14 points over the word baseline; at
markers +14 to +17), so the context carries the role. Kept as the plan says only if the syntax heads do not lose: the
**frozen variant qualifies** (68.1% role, no syntax change) and could ship as three linear heads (29 + 21 + 2 outputs,
about 10 k numbers) on the segmenter inside c22 without retraining anything; the fine-tuned variant gains 2.5 points
but costs about 0.1-0.8 points on the syntax heads, so a joint version belongs in the next full segmenter training
(links as one more head from the start), not in this short test. **For c23:** nothing to change: c23 reads the
segmenter's role/start channel only, and the links heads are not part of it.

## 4. c23 against c22 (official v3)

RESULT_C23

## Files

| File | What |
| --- | --- |
| `train-c23.sh`, `parity-c23.sh` | c23 training (GPU) and its parity check (CPU) |
| `train-links.sh` | the links head (GPU), `strategies/syntactic-segmenter/links-data.mjs` and `segmenter.py train-links / measure-links` |
| `gpu-phase.sh`, `gpu-phase.log` | the wait for the judge to be idle, the Qwen pause, B1 and B2, the restart |
| `read-branch.sh` | R1 reads; `select-colon.mjs`, `read-colon.sh` R2 reads |
