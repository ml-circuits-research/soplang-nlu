# c24: c23's recipe plus targeted rows, measured against c23 (2026-12-07)

**Short names used on this page.**

| Name | Meaning |
| --- | --- |
| brainVSS | the neural SOP Lang reader of this package (`strategies/brainvss`) |
| rVSS | the second, smaller reader (`strategies/rvss`); model `d22seg`, unchanged here |
| combVSS | brainVSS + rVSS: an ensemble chooser picks one reading from both readers' candidates (`strategies/combvss`) |
| c23, c24 | brainVSS training runs 23 and 24; c23 is installed (`v20-ka-c23-slim`) |
| selector | the small fitted model that picks brainVSS's first reading from its own candidates (`first-reading.json`) |
| chooser | the fitted model that picks combVSS's reading (`first-reading-ens.json`) |
| official v3 | the frozen benchmark: 1,600 NLU messages and 5,250 pieces of real chat turns (`../2026-12-04-official-3`) |
| NLU | short request messages from public intent datasets (banking77, massive, …), the 1,600 above |
| normal text | the real pieces that are prose (`prose-filter.mjs`): 4,991 of the 5,250; code and tables left out |
| fixed / broken | pieces accepted with c24 and not with c23 / accepted with c23 and not with c24 |
| Qwen, DeepSeek | the judges: the local Qwen model first; only its rejections go once to DeepSeek Flash |

## What c24 is

c24 = exactly the c23 recipe (`train-c23.sh` in `../2026-12-06-noise-revisit`) trained on the c22 records plus 28,627
targeted rows: real-text rows chosen by pattern for the constructions c23 got wrong most often (brackets, colons,
coordinated lists and clauses, chains of prepositions, subordinate clauses, quotes, bare sentence starts, fixed phrases,
odd layout). Records: `build-records.sh`; training: `train-c24.sh` (commit 57561330). No evaluation text is in the records
(`records/eval-filter.json`, `overlap-check.mjs`).

## How it was measured

`evaluate-c24.sh`, the same steps as c23: slim export (49 MB), its own selector and chooser (same fitting texts as c23,
v24 training texts removed), official v3 read live twice on CPU (brainVSS alone; combVSS with short cuts at brackets
and bracketed lines). New (text, circuit) pairs were judged by the owner's scheme (`../2026-12-06-noise-revisit/hybrid-judge.sh`):
of 563 new pairs, 60 had an earlier verdict or matched a label; Qwen accepted 391 of the other 503, DeepSeek accepted 13 of
Qwen's 112 rejections and rejected 99. Every pair in the table has a verdict (0 not judged). Full table: `results-c24.md`;
piece by piece: `compare-c24-alone.txt`, `compare-c24-ens.txt`; per category: `compare-cats-alone.md`, `compare-cats-ens.md`.

## Results (official v3, one judge)

| Measure | c23 alone | c24 alone | c23 combVSS | c24 combVSS | spaCy |
| --- | ---: | ---: | ---: | ---: | ---: |
| NLU (1,600) | 96.6% | 96.5% | 97.2% | 96.6% | 92.1% |
| normal text (4,991 pieces) | 86.8% | 87.9% | 89.1% | 89.1% | 86.9% |
| all real pieces (5,250) | 86.4% | 88.0% | 88.6% | 89.0% | 85.7% |
| 21-40 words (705) | 75.2% | 80.7% | 78.9% | 79.1% | 71.3% |
| 41+ words (93) | 48.4% | 59.1% | 45.2% | 52.7% | 36.6% |
| whole real turns, every piece accepted (1,533) | 71.0% | 71.8% | 75.2% | 74.6% | 71.4% |

Fixed / broken against c23:

| Part | alone | combVSS |
| --- | ---: | ---: |
| NLU | 16 / 17 | 2 / 12 |
| normal text | 204 / 149 (+55) | 112 / 112 (0) |
| all real pieces | 237 / 154 | 140 / 117 |

Per targeted category (normal text; a piece can be in several; `compare-cats.mjs`, its word bands count words slightly
differently from `results-c24.md`):

| Category | Pieces | alone c23 → c24 (fixed / broken) | combVSS c23 → c24 (fixed / broken) |
| --- | ---: | --- | --- |
| bracket | 335 | 69.9 → 81.5% (57 / 18) | 77.9 → 78.8% (20 / 17) |
| colon or semicolon | 539 | 74.6 → 80.9% (52 / 18) | 80.9 → 80.1% (17 / 21) |
| coordinated list | 254 | 66.9 → 78.7% (45 / 15) | 78.0 → 80.3% (17 / 11) |
| prepositional chain | 982 | 77.8 → 81.9% (83 / 43) | 80.1 → 81.2% (52 / 42) |
| clause link | 513 | 76.4 → 80.1% (46 / 27) | 78.6 → 80.5% (33 / 23) |
| coordinated clause | 337 | 78.3 → 81.3% (23 / 13) | 82.2 → 81.6% (12 / 14) |
| bare start | 1,772 | 86.7 → 87.9% (76 / 55) | 89.4 → 89.6% (40 / 38) |
| quote | 486 | 76.1 → 77.2% (32 / 27) | 80.5 → 80.2% (18 / 19) |
| fixed phrase | 114 | 77.2 → 78.1% (10 / 9) | 73.7 → 78.1% (7 / 2) |
| odd layout | 692 | 88.7 → 89.5% (16 / 11) | 90.0 → 90.9% (13 / 7) |
| no category | 1,570 | 93.1 → 92.8% (26 / 30) | 94.1 → 93.2% (14 / 29) |

**Reading.** The targeted rows worked for brainVSS alone: every targeted category gains, most of all brackets (+11.6
points), coordinated lists (+11.8), colons (+6.3) and long pieces (21-40 words +5.5, 41+ +10.7), with NLU flat (−1
message). In combVSS the gain disappears: rVSS and the chooser already fixed most of those pieces for c23, normal text
is a tie (112 / 112), the pieces with no targeted pattern lose 15, and NLU drops 10 messages (2 fixed / 12 broken).

## Install decision: not installed

The bar was "normal text clearly better and NLU not lower". combVSS, the best reading the package offers, has normal
text equal (89.1% = 89.1%) and NLU 10 messages lower (97.2% → 96.6%), so `current` stays at `v20-ka-c23-slim`. brainVSS
alone would gain (+1.1 points on normal text, NLU −1), but both strategies read the same `current` model, so c24 cannot
be installed for one without the other. The c24 model with its selector and chooser stays ready in
`$SOP_NLU_LOCAL_DATA/brainvss/model/v24-ka-c24-slim` (install: `cd $SOP_NLU_LOCAL_DATA/brainvss/model && ln -sfn v24-ka-c24-slim current`;
rollback: `ln -sfn v20-ka-c23-slim current`, rVSS unchanged).

Possible next steps (not done): refit the chooser with the c24 pool judged (its fit-set step found no pairs to judge, as
for c23, so it was fitted on earlier verdicts only); or look at the 12 NLU messages that combVSS with c24 broke.

## Official v4

Not run for c24. `tests/benchmark/syntax/official/read-v4.mjs` deletes `SOP_NLU_BRAINVSS_MODEL` from its environment
(it reads only the installed models), so c24 could not be read there without installing it.

## Files

| File | Content |
| --- | --- |
| `build-records.sh`, `to-csv.mjs`, `overlap-check.mjs`, `records/` | c24 records: c22 records + targeted rows; no evaluation text |
| `train-c24.sh`, `gpu-phase.sh`, `gpu-phase.log` | c24 training (GPU) |
| `evaluate-c24.sh`, `logs/` | export, selector, chooser, official v3 reads, judging, scoring |
| `fit-selector-c24.json`, `fit-ens-c24.json`, `chooser-c24.json` | selector and chooser fits |
| `judge/` | the scheme's inputs and raw answers (`seg-sel`: selector fitting pairs; `off`: official v3 new pairs) |
| `results-c24.md`, `results-c24.json` | official v3 table: c23 and c24, alone and combVSS, spaCy |
| `compare-c24-alone.txt`, `compare-c24-ens.txt` | fixed and broken counts, c23 → c24 |
| `compare-cats.mjs`, `compare-cats-alone.md`, `compare-cats-ens.md` | per targeted category |


## Coordinator's install decision (2026-12-07 14:10)

The strategies are measured and installed separately (owner decision 2026-12-06), so the bar is applied per strategy:
brainVSS alone with c24 is clearly better on normal text (+1.1 points, 204 fixed / 149 broken; 21-40 words +5.5,
41+ words +10.7) with NLU equal within noise (16 / 17), so `current` → `v24-ka-c24-slim`. combVSS with c24 ties on
normal text and loses 10 NLU messages, so combVSS keeps c23 through its own link `combvss-current`
(`strategies/combvss/index.mjs`). Why the chooser loses NLU with c24 is an open question for the next round.
