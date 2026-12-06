[Home](../../README.md) › [brainVSS](../../docs/brainvss/README.md) › [Long texts](../../docs/brainvss/long-texts.md) › Short-piece cuts and reader units

# Short-piece cuts and reader units, measured apart (official v3, one judge), 2026-12-06

This page: two changes to how brainVSS reads a piece, each measured alone against the installed reader
`brainvss-c21-cut` (83.4% of normal text). They are levers 3 and 5 of the
[c21 diagnosis](../2026-12-06-c21-diagnosis/README.md). Kind: Reference (measurement record).

**Result in one line.** Neither change raises normal text beyond judge noise: +3 occurrences each (83.4% → 83.5%).
NLU does not move: no NLU message is changed by either. **Both are left off by default** and stay available as opt-in
switches.

Short names:

| Name | Meaning |
| --- | --- |
| normal text | a real piece that `tests/benchmark/syntax/official/prose-filter.mjs` keeps (4,991 occurrences) |
| occurrence | the benchmark counts piece occurrences; one text can occur several times |
| dev | pieces that are not official v3 texts and that no reader was trained on (section "Dev text") |
| fixed / broken | changed pieces that the judge rejected before and accepts after, and the reverse |
| one judge | DeepSeek `deepseek-v4-1-flash-1017` through Vibe, thinking low, `tests/benchmark/syntax/rules.md`; 3 votes where the first verdict changes a text's acceptance ([protocol](../2026-12-05-one-judge/README.md)) |

## A. Short-piece cuts (lever 3)

### The change

A piece of 20 words or fewer is cut the way `lib/long-piece-cut.mjs` already cuts a longer piece, but only at three
marks. Only punctuation decides a cut.

| Cut | What happens |
| --- | --- |
| `paren`: a passage of 3+ words in round brackets | read alone and tied to the word before the bracket by a relation without a marker |
| `colon`: a colon followed by a space, with 3+ words before it on its line | the parts before and after stand side by side |
| `line`: a line break before a line that is wholly in square brackets | the heading and the bracketed line (`Timeline` / `[put details here]`) stand side by side |

Quotes and other line breaks are not cut in a short piece. The joins are those of the long-piece cut.

Switches: an engine that declares `cutShortPieces` (true or a list of cuts) gets the cut from
`lib/segmented-reader.mjs`. `SOP_NLU_SHORT_CUTS=paren,colon,line` turns it on for an engine with `cutLongPieces`
(brainVSS), `SOP_NLU_SHORT_CUTS=0` turns it off. brainVSS does **not** declare it: the default reading is unchanged.

### Choosing the cuts on dev text

Each dev piece was read whole and once per cut it has, and both circuits were judged once
(`read-dev.mjs`, `dev-score.mjs`, packet `../2026-12-05-one-judge/packets/short-dev`, 668 circuits). Single votes.

| Cut | Dev pieces | Changed circuit | Accepted whole → cut | Fixed / broken |
| --- | ---: | ---: | --- | --- |
| paren (3+ words) | 121 | 104 | 51 → 59 | 27 / 19 |
| colon (3+ words before) | 122 | 116 | 79 → 82 | 15 / 12 |
| colon (only 2 words before) | 120 | 112 | 51 → 51 | 15 / 15 |
| line | 5 | 4 | 3 → 4 | 1 / 0 |

Chosen: `paren`, `colon` with 3+ words before, and `line` (net not negative on dev). A colon after only 2 words
(`Your task: ...`) gains nothing on dev, so the 3-word guard stays. That leaves the Midjourney text that occurs 20
times uncut.

### Result on official v3

Reader `brainvss-c21-cut-short`: `brainvss-c21-cut` with the 106 texts the cut read part by part replaced (111 texts
change, 5 fell back to a whole reading and keep their reading). 73 new circuits, 24 judged three times, 3 flipped back.
Tables: `results-short.md`.

| Measure | c21-cut → **c21-cut-short** |
| --- | --- |
| NLU messages (1,600) | 1,538 (96.1%) → 1,538 (96.1%): no NLU message changes |
| Normal text (4,991) | 4,162 (83.4%) → **4,165 (83.5%)**, +3 |
| Real pieces (5,250) | 4,357 → 4,359 |
| 1-5 / 6-10 / 11-20 words | 812 → 816 / 1,411 → 1,413 / 1,644 → 1,640 |
| Real turns, every piece accepted | 1,022 → 1,020 |

The changed normal-text pieces (`compare-short.md`):

| Cut in the piece | Occurrences | Accepted before → after | Fixed / broken |
| --- | ---: | --- | --- |
| all | 99 | 63 → 66 | 15 / 12 |
| colon | 56 | 43 → 37 | 2 / 8 |
| paren | 35 | 18 → 22 | 8 / 4 |
| line | 5 | 0 → 5 | 5 / 0 |

- **Line works.** All five `Heading` + `[put details here]` lines are fixed: the heading is no longer the complement
  of "put".
- **Brackets help a little** on dev (+8) and here (+4). Fixed: "genocides (including the Holocaust), starvation"
  no longer one nominal; "(Round your answer ...)" read as a command. Broken: "(accurate to hundredths)" and
  "(Shaft film series)" read as clauses.
- **Colons hurt here** (2 / 8) though dev was slightly positive. The part after the colon loses its host: a list of
  numbers or keywords after "the following ...:" becomes one nominal or a discourse word, and "Which ... is not a fish:
  salmon or avocado?" loses its question form.

**Decision: off by default.** +3 is within noise (about ±1 point on a total, 8.5% verdict flips). A cut set of `paren`
and `line` alone would give +9 on these pieces, but that choice would be made on the evaluation texts. It needs a
fresh dev check first (the dev evidence for `line` is 5 pieces).

## B. Reader units (lever 5)

### The change

`lib/reader-units.mjs` gives the reader two kinds of word runs as one input word. The rules name only punctuation and
the function words "such as".

| Kind | Rule |
| --- | --- |
| `abbr` | two or more single letters, each followed by "." with no space ("i.e.", "e.g.", "p.s.", "U.S.") |
| `such` | the words "such as" with only space between them |

The circuit keeps the words of `wordsOf`. The reader's one "place" move for a unit is written back as one move per
word, so the replay's join rule makes "i.e." or "such as" one value when the key joins (marker, head, verb).
`unitWorker` wraps the brainVSS worker. Reading requests with `units` are sent joined and their answers expanded.
Stations: the unit takes those of its last word. Forced-move requests (the ensemble chooser) pass unjoined.

Switches: `SOP_NLU_READER_UNITS=1` (both kinds), `=abbr` / `=such` (one kind), or `options.units` of
`brainvss.open`. Default off. The only change to `strategies/brainvss/index.mjs` is the opt-in: the worker wrapper and
`units` on the reading input.

### Train/read parity

The training records use the split words: `strategies/rvss/model/export.mjs` writes `readerInput(text)`, where "i.e."
is the two words `i` and `e` and "such as" is two words. In the labels, "such as" is already `marker="such as"` 916
times, and "i.e." / "e.g." appear in about 420 rows with mixed keys (`marker="i.e."`, `discourse="i.e."`,
`dependent="e"`, ...). A joined unit is a word the model never saw: it has no row in the word table, and its letter
trigrams are new. **Joining at read time is a train/read mismatch.** The measurements below show its cost.

### Result on official v3

Reader `brainvss-c21-cut-abbr`: `brainvss-c21-cut` with the 119 texts that hold a unit read again with both kinds on
(66 "such as", 39 "i.e.", 10 "p.s.", 4 others; no NLU message). 70 new circuits, 20 judged three times, 2 flipped back.
Tables: `results-abbr.md`.

| Measure | c21-cut → **c21-cut-abbr** |
| --- | --- |
| NLU messages (1,600) | 1,538 (96.1%) → 1,538 (96.1%): no NLU message changes |
| Normal text (4,991) | 4,162 (83.4%) → **4,165 (83.5%)**, +3 |
| 11-20 words | 1,644 → 1,652 |
| 21-40 words | 465 → 458 |
| Real turns, every piece accepted | 1,022 → 1,031 |

| Unit in the piece (normal text) | Occurrences | Accepted before → after | Fixed / broken |
| --- | ---: | --- | --- |
| all | 124 | 86 → 89 | 19 / 16 |
| abbreviation | 58 | 39 → 49 | 13 / 3 |
| such as | 66 | 47 → 40 | 6 / 13 |

The fixed abbreviations are almost all one IFEval form: a piece that **ends** in "i.e." because the sentence cutter
split after it ("Highlight at least 2 sections with markdown, i.e."). The fixed "such as" pieces also end in it
("... bullet points such as:").

### Check on dev text

The official gain for abbreviations was checked on dev pieces with units (`select-dev-abbr.mjs`, `read-dev-abbr.mjs`,
`dev-abbr-score.mjs`, packet `abbr-dev`, 174 circuits, single votes):

| Units in the piece | Dev pieces | Changed circuit | Accepted without → with units | Fixed / broken |
| --- | ---: | ---: | --- | --- |
| abbr | 60 | 35 | 19 → 14 | 2 / 7 |
| such | 60 | 52 | 32 → 3 | 1 / 30 |

In ordinary text the reader already reads split "such as" as one marker. Given the unseen joined word, it holds it as
a dependent (`dependent="such" dependent="as" head="rods"`) and leaves the relation without a marker. Abbreviations
inside a sentence also get worse.

**Decision: off by default, both kinds.** The official +3 is noise, and dev text says the read-time join hurts. The
end-of-piece "i.e." gain on IFEval is real, but it comes from where the sentence cutter cuts, not from the
tokenisation.

### What would make lever 5 work

- **A retrain with the same tokenisation.** `export.mjs` would write the joined input, and `derive` moves would be
  compressed by the same groups. Labels whose unit words have different keys or wires (`dependent="i"`, `head="e"`)
  cannot be written over one word: they would need relabelling to one value (`marker="i.e."`) or dropping. Until
  then, units stay off.
- **No cut after "i.e." / "e.g."** `readerInput`'s `abbreviationDot` keeps the "." after a run of lower-case letters
  only before a lower-case word, a number or "&". Before `*`, `<<` or `[` it ends the sentence, so the piece ends in
  "i.e." and the example becomes a piece of its own. Fixing that changes the pieces, so it needs a new benchmark build
  (official v3 pieces are frozen) and it touches the training export.

## How it was measured

| Step | Tool |
| --- | --- |
| Dev texts | `select-dev.mjs` → `dev.csv` (361 pieces), `select-dev-abbr.mjs` → `dev-abbr.csv` (120 pieces) |
| Dev reads and judging | `read-dev.mjs`, `read-dev-abbr.mjs` (4 and 2 CPU shards); `dev-score.mjs` / `dev-abbr-score.mjs pairs`; packets `short-dev`, `abbr-dev` |
| Changed official texts | `changed-short.mjs paren,colon,line` → `changed-short.csv` (111), `changed-abbr.mjs` → `changed-abbr.csv` (119) |
| Official reads | `SOP_NLU_SHORT_CUTS=paren,colon,line node read-v3.mjs changed-short.csv i/3 ...`; `SOP_NLU_READER_UNITS=1 SOP_NLU_SHORT_CUTS=0 node read-v3.mjs changed-abbr.csv i/2 ...` |
| Reader, judging, score | `bash judge.sh short scratch/short-read.*.jsonl` and `bash judge.sh abbr scratch/abbr-read.*.jsonl`: `make-reader.mjs`, score-v3 `--pairs`, packets `p-<name>` (and `-b`), `merge-verdicts.mjs <name> flips`, `r2-` / `r3-<name>`, `merge-verdicts.mjs <name>`, score-v3 over the [c21-diagnosis union verdicts](../2026-12-06-c21-diagnosis/union.mjs) plus the new verdicts |
| Changed pieces | `node compare.mjs short`, `node compare.mjs abbr` |

The `abbr` packet was first judged on a partial reader (I started the judge while the reads were still running). Its
35 verdicts are valid circuits of those texts and were kept. The remaining 35 new circuits went to `p-abbr-b`, and
the 7 missing re-votes to `r2-abbr-b` / `r3-abbr-b`.

Cost: DeepSeek $0.84 (short-dev $0.44, abbr-dev $0.16, official short $0.10, official abbr $0.10; `node
../2026-12-05-one-judge/cost.mjs`). No GPU. The CPU was shared with other jobs.

Unit tests: `tests/long-piece-cut.test.mjs` (3 new: the short option and its cuts, the bracket line, the engine flag
and `SOP_NLU_SHORT_CUTS`) and `tests/reader-units.test.mjs` (6: units, non-units, joined gaps and stations, moves
expanded back to the same circuit core, the worker wrapper, kinds).

## Files

| File | What it holds |
| --- | --- |
| `results-short.md`, `results-abbr.md` (+ `.json`) | score-v3 tables: c21-cut, the changed reader, spaCy |
| `compare-short.md`, `compare-abbr.md` (+ `.json`) | changed normal-text pieces by group, with every fixed and broken piece and the judge's note |
| `dev.md`, `dev-abbr.md` (+ `.json`) | the dev tables |
| `verdicts-short.jsonl`, `verdicts-abbr.jsonl` | the new official verdicts (with the c21-diagnosis union they are the verdicts the tables use) |
| `dev.csv`, `dev-abbr.csv`, `changed-short.csv`, `changed-abbr.csv` | the texts read |
| `scratch/*read*.jsonl` | the readings (in git); the rest of `scratch/` (pairs, flips, combined verdict files) is rebuilt and not in git |
| `logs/` | read and judge logs |

---

Up: [Long texts](../../docs/brainvss/long-texts.md) · [c21 diagnosis](../2026-12-06-c21-diagnosis/README.md) · [Long-piece cuts](../2026-12-06-long-piece-cuts/README.md)
