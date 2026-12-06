[Home](../../README.md) › [brainVSS](../../docs/brainvss/README.md) › [Long texts](../../docs/brainvss/long-texts.md) › Small fixes stacked

# Small fixes stacked on the installed reader: reader unit `abbr`, short cuts `paren` and `line` (2026-12-06)

This page: three small reading changes, measured part by part on top of the installed brainVSS reader
`brainvss-c22-cut-ens` (c22 + selector + long-piece cut + ensemble chooser; normal text 87.2%). The rule (owner,
2026-12-06): keep each part whose fixed / broken is clearly positive and not contradicted on dev, even when the total
is inside judge noise. The parts were first measured on c21-cut ([short cuts and units](../2026-12-06-short-cuts-abbr/README.md)).
CPU only. Kind: Reference (measurement record).

**Result: `paren` and `line` kept and on by default (normal text 87.2% → 87.4%, 12 fixed / 2 broken; NLU unchanged).
`abbr` breaks 2 and fixes none on official v3 now: left off.**

| Part | What it does |
| --- | --- |
| `abbr` | reader unit: "i.e.", "e.g.", "p.s.", "U.S." given to the reader as one input word (`lib/reader-units.mjs`, `SOP_NLU_READER_UNITS=abbr`) |
| `paren` | a piece of 20 words or fewer is cut at a bracketed passage of 3+ words, read alone and tied to the word before it (`lib/long-piece-cut.mjs`) |
| `line` | a piece of 20 words or fewer is cut before a line wholly in square brackets (`Timeline` / `[put details here]`) |

## Results by part (official v3, one judge)

Fixed / broken are piece occurrences against `brainvss-c22-cut-ens` (`compare.md`); dev = pieces that are not official
v3 texts and that no reader was trained on (the dev sets of the earlier page), read the same way.

| Part | Texts holding it | Circuit changed | NLU | Normal text | Non-prose | Dev | Kept |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | --- |
| `abbr` | 55 | 22 | 0 / 0 | **0 / 2** | 0 / 0 | 5 / 1 (71 pieces) | no |
| `paren` | 46 | 27 | 0 / 0 | **8 / 2** | 1 / 2 | 18 / 14 (125 pieces) | yes |
| `line` | 8 | 7 | 0 / 0 | **4 / 0** | 1 / 0 | 0 / 0 (4 pieces, all accepted both ways) | yes |
| `paren` + `line` (installed) | 54 | 34 | 0 / 0 | **12 / 2** | 2 / 2 | | |
| all three | 106 | 56 | 0 / 0 | 12 / 4 | 2 / 2 | | |

No NLU message holds a part. Score-v3 totals (`results.md`):

| Measure | c22-cut-ens (was installed) | + `abbr` | + `paren` | + `line` | **+ `paren` + `line` (installed)** | all three | spaCy |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| NLU (1,600) | 97.0% | 97.0% | 97.0% | 97.0% | **97.0%** | 97.0% | 92.1% |
| Normal text (4,991) | 4,352 (87.2%) | 4,350 | 4,358 | 4,356 | **4,362 (87.4%)** | 4,360 | 4,338 (86.9%) |
| Non-prose (259) | 184 | 184 | 183 | 185 | **184** | 184 | 160 |
| 1-5 words (864) | 824 | 824 | 824 | 829 | **829 (95.9%)** | 829 | 792 |
| Real turns, every piece accepted (1,533) | 72.5% | 72.3% | 72.7% | 72.6% | **72.9%** | 72.7% | 71.4% |

**Reading the result.**

- **`line`** fixes all four `Heading` + `[put details here]` pieces (the heading was the complement of "put") and
  `[Movie 2]` / `[Description]`. Dev has only 4 such pieces, all accepted with and without the cut: no contradiction.
- **`paren`** fixed: "Write a SQL insert statement (ignore 'AuthorID' field) ...", "Events: Goku GT(After Baby Saga),
  ...", "ii Tooling records (including maintenance and ownership)", "(less than 100 words). An example:". Broken: "wrap
  your entire response (reasoning process and the final answer) ..." ("this" merged with "step") and the list in
  "(objects, colors, light, dark, textures, etc.)". Dev agrees in sign (+4 on 98 changed pieces).
- **`abbr`** no longer fixes the IFEval pieces that end in "i.e.": the c22 ensemble already reads them. Its 22 changes
  break "highlight at least one section of your answer, i.e." ("i.e." held as a nominal head) and "(i.e. meters for
  distances and kilograms for weight)". Dev is +4 now (it was 2 / 7 on c21), but official is negative, so it stays off.
  The train/read mismatch of the earlier page (the model was trained on split "i" "e") still holds.
- The stack of all three loses 4 where the parts lose 4 (2 `abbr` + 2 `paren`): no interaction beyond the sum.

## Units, cuts and the ensemble chooser

Checked in `strategies/brainvss/index.mjs` and `lib/reader-units.mjs`; nothing conflicts, nothing was changed:

- The installed chooser has mode `all-noforce`: no forced-move request is sent, so the rule "forced moves pass unjoined"
  is not reached. With a forcing mode, the forced readings would be scored over the split words while the pool was
  decoded over the joined words; their scores would not be comparable. Not an issue while units are off.
- rVSS gets the reading request with its `units` field; its worker ignores unknown fields and reads the split words.
- The segmenter scores and the chooser's star cosines use the plain input; unaffected.
- Short cuts run in `lib/segmented-reader.mjs` before the engine; each part goes through the full chooser.
- The re-read with nothing on reproduced the installed reader on all 106 texts, so every change counted here comes from
  a part, not from run-to-run noise.

## How it was measured

| Step | Tool |
| --- | --- |
| Texts | `select.mjs`: official v3 texts holding a part (106) and dev pieces (188) → `scratch/official.jsonl`, `scratch/dev.jsonl` |
| Reads | `read.sh` (12 CPU shards) → `read.mjs`: each text read with nothing on, with each part it holds alone, and with all its parts when it holds two or more; live ensemble with rVSS d22seg, as `../2026-12-06-ensemble-chooser/read-ens.mjs` |
| Verdict base | `../2026-12-06-ensemble-c22/scratch/verdicts-scored.jsonl` plus, for pairs it lacks, the earlier page's official verdicts and dev packets `short-dev`, `abbr-dev` |
| Judging | `stack.mjs pairs` → 233 new circuits (official and dev), packet `packets/p1`; `stack.mjs flips` → 68 circuits in an acceptance change, judged twice more (`r2`, `r3`), majority kept (9 flipped back). DeepSeek `deepseek-v4-1-flash-1017` via Vibe, effort low, `< /dev/null` |
| Readers | `stack.mjs final`: `brainvss-c22-ens-{abbr,paren,line,paren-line,stack}` in `../2026-12-04-official-3/readers/` = `brainvss-c22-cut-ens` with a text replaced where the part changed its circuit; `dev.md` |
| Score | `score-v3.mjs ... --verdicts scratch/verdicts-scored.jsonl --out ../2026-12-06-small-fixes-stack/results`; `compare.mjs` |

Cost: DeepSeek $0.31 (369 circuit judgements). No GPU.

## Installed

`strategies/brainvss/index.mjs` declares `cutShortPieces: ['paren', 'line']`. `SOP_NLU_SHORT_CUTS=0` gives the previous
reader; `SOP_NLU_SHORT_CUTS=paren,colon,line` adds the colon cut. Reader units stay opt-in (`SOP_NLU_READER_UNITS`).

## Files

| File | What it holds |
| --- | --- |
| `select.mjs`, `read.mjs`, `read.sh`, `stack.mjs`, `compare.mjs` | the procedure above |
| `results.md`, `.json` | score-v3 tables |
| `compare.md`, `.json` | fixed / broken by part, every changed piece with the judge's note |
| `dev.md`, `.json` | the dev table |
| `verdicts-new.jsonl` | the 233 new verdicts (majority of three where re-judged) |
| `packets/` | p1, r2, r3 |
| `scratch/` | texts, reads, pairs, flips (in git); `verdicts-*.jsonl` rebuilt by `stack.mjs` (not in git) |

---

Up: [Long texts](../../docs/brainvss/long-texts.md) · Earlier: [short cuts and units on c21](../2026-12-06-short-cuts-abbr/README.md) ·
[ensemble chooser for c22](../2026-12-06-ensemble-c22/README.md)
