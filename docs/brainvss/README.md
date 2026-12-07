[Home](../README.md) › brainVSS

# brainVSS: the book's whole route book, made recursive

This page: the index of the brainVSS section: what brainVSS is, its design in brief, the installed model, the state
of every part (works, failed as tried, not tried yet) and the pages in reading order. Kind: Explanation.

## brainVSS in five lines

1. brainVSS is a second vector-symbolic reader beside [rVSS](../rvss/README.md), in `strategies/brainvss/`, begun
   on 2026-11-28. rVSS is not changed by it.
2. It keeps the whole machinery of the book ["Meaning as a Path"](https://scriptahub.com/books/meaning/as/a/path/bk-85adcf86fc264f11/en/full_content.html)
   and its repository, adapted to one constellation per wire: five **drawings** propose a key for each word, they
   **vote**, and the vote is cleaned up against the named key stars.
3. The drawings come from Hawkins' Thousand Brains theory: several reference frames each propose where the input
   sits, then vote ([Hawkins, Ahmad and Cui 2017](https://doi.org/10.3389/fncir.2017.00081)). rVSS kept the book's
   representation but places words with a move classifier; the drawings are not part of it.
4. Three aims: keep the book's machinery; give every text, also a long one, a star (an embedding) built as a
   hierarchy of constellations; serve as a **fast verifier** that compares the star built from the text with the
   star compiled from a candidate circuit, wire by wire.
5. Since 2026-12-01 its reader E1 is the library's brainVSS reader and the project's favourite: on official
   benchmark v3 it is ahead of spaCy on short NLU messages (91.6% against 89.1%) and behind it on real text (73.1%
   against 82.3% of real pieces). The goal is above 95% on normal text ([The plan](plan.md)).

Design: [strategies/brainvss/DESIGN.md](../../strategies/brainvss/DESIGN.md). State and plan:
[strategies/brainvss/PLAN.md](../../strategies/brainvss/PLAN.md). Before you read: [The story](../rvss/story.md)
explains star, key, constellation, drawing, pilot and atlas.

## How it differs from rVSS

| Aspect | rVSS / brainVSS |
| --- | --- |
| Places a word by | a move classifier / the drawings' vote, cleaned up against named key stars |
| Groups words by | gates trained on the oracle's moves / gates plus the drawings (tried several ways) |
| Training signal | cross-entropy on moves / per-wire `1 − cos(C̃, C*)` plus key and gate cross-entropy |
| Circuit side | read back from the pilot's stars / compiled star S*, fixed and decodable |
| Negatives | none / judges' rejections and one-edit corruptions |
| Long texts | one message at a time / blocks of top wires up to one text star |

Owner's decisions on the design (2026-11-28): kinds keep the station-HMM posteriors (a clean comparison with a19b);
negatives are the judges' rejections plus one-edit corruptions; D = 1024 with blocks for long texts; start with B0
and B1. Similarity of meaning between words and normalising structure variants are deferred.

## The installed model (2026-12-07)

brainVSS is **the default, recommended syntax strategy** of the package (owner decision 2026-12-07). Where it stands,
why it fails on long pieces, and what is still open: **[Status and open ideas](status-and-ideas.md)**.

| Item | Value |
| --- | --- |
| Model | c24 (training run 24: c23's recipe plus 28,627 targeted real-text rows), file `v24-ka-c24-slim`, 49 MB, installed 2026-12-07 |
| Official v4, seed 53835861 | NLU 97.4%, normal text 87.9%, 21-40 words 78.6%, 41+ words 63.6% (combVSS 97.9%, 87.1%, 77.1%, 36.4%; spaCy 90.9%, 85.9%, 64.3%, 54.5%) |
| Official v3 (frozen sample) | NLU 96.5%, normal text 87.9%, 21-40 words 80.7%, 41+ words 59.1% |
| Reading | One reading by default (beam 8 + first-reading selector), up to three on request; long pieces cut at quotes, brackets, colons and line breaks; CPU only, median 654 ms per text |

What changed to get there, with numbers: [The models](models.md). How it reads: [How the reader reads](reader.md).

## State of every part (2026-11-29, with later rows)

Measured on fresh sample f, whose texts every brainVSS model held out of training. The fair rVSS reference is the
held-out rVSS (67.5% exact on webmeet, 72% on general), not a19b. Pairs of numbers are webmeet / general.

| Part | State |
| --- | --- |
| B0 blocks | **Works.** Long texts: 99.5% exact read-back of whole files of up to 180 top wires. |
| B1 placement | **Works**, with the grouping given. Keys right 97.31% against 95.80% for the control. |
| B2 verifier | **Works.** AUC 0.778; with ModernBERT 0.856; 10-20x faster than ModernBERT. |
| Beacon | **Kept** in its repaired form (`--beacon-raw`); neither helps nor harms keys. |
| r0, r0b | **Failed as tried**: B1's keys on rVSS's grouping. Keys must be read with the grouping. |
| B3 | **Failed** its stop rule (the vote picks the receiving wire); level with its control. |
| B3c | **Failed as tried** (span critic plus chart): 36.5% exact grouping. |
| B3r | **Failed** with about 10 candidates for the verifiers to choose from; works between spaCy and a19b. |
| E1 | **Runs**, the book's reader, far below rVSS: 47.7% / 52.7% exact. |
| E1c | **Small gain** from Astra's changes: best 53.1% / 55.7% exact. |
| E1 as the library reader | **Works** (2026-12-01 on): after the root-cause repairs, the per-word tables, attention over the message and real-text data. Official v3: NLU 91.6%, real pieces 73.1% (c19). |
| Word-role tagger channel | **Works** (c19, 2026-12-05): normal text 71.2% → 74.7%; installed, owner's decision open. |
| Cut long texts, read pieces, join | **Experiment**: 36-42% of 50 long texts against 22% whole. |
| B2c, learned cleanup | **Not tried yet.** |
| Typed span critic | **Not tried yet.** |

## The pages

Read them in this order; each ends with a link to the next. Pages 1-6 describe the state since 2026-12-01; pages
7-9 the experiments of 2026-11-28 to 2026-11-30.

1. [The models c2 to c19](models.md): every model since 2026-12-01, its data, its scores, and why c19 is
   installed. *Reference.*
2. [How the reader reads](reader.md): the steps, every input and decoding rule added since 2026-12-01, part-by-part
   reading, the first-reading ranker, the word-role channel. *Explanation.*
3. [Real-text data](real-text-data.md): real segments, long labels, clause pieces, the style token mistake, label
   quality. *Reference.*
4. [Long texts: cut, read, join](long-texts.md): the tiny cutter and cut-then-read, measured on 50 long texts.
   *Explanation.* With it: [syntacticSegmenter](syntactic-segmenter.md), one small model for syntax hints (word role,
   clause cut, noun phrases, slots, ties) in place of the c19 tagger and the tiny cutter (owner decision 2026-12-06).
5. [Status and open ideas](status-and-ideas.md): where syntax stands now (models, numbers by length, speed, size), the
   error causes on long pieces and the open ideas with cost and expected gain. *Reference and Explanation.*
   [The plan](plan.md): toward 95% on normal text, the failure causes and the next steps; the earlier plan E1-E6.
   *Explanation.*
6. [Changes against the book](book-changes.md): every departure from the book, with why and the evidence; the
   root-cause findings of 2026-11-30. *Reference.*
7. [What works](experiments-working.md): B0 long-text blocks, B1 placement, B2 the verifier, the beacon, E7's
   chooser, and what was kept since 2026-12-01. *Reference.*
8. [What failed as tried, and why](experiments-failed.md): r0, r0b, B3, B3c, B3r, E1S, and the trials since
   2026-12-01. *Reference.*
9. [E1 and E1c: the book's reader](e1.md): the gates, held-aside stars and beacons made recursive; Astra's advice
   step by step. *Reference.*
10. [Review pack](../../strategies/brainvss/REVIEW-PACK.md): everything tried up to 2026-11-30, for an independent
    review. *Reference.*

## Where the code and numbers are

| Folder | What |
| --- | --- |
| `strategies/brainvss/` | `DESIGN.md`, `PLAN.md`, `README.md` (library use, installed model, B0-B3), `index.mjs` and `worker.py` (the library reader), `export-slim.py` |
| `strategies/brainvss/e1/` | the reader: `train.py`, `model.py`, `decode.py`, `prep.py`; `RUNS.md` (runs up to c10) |
| `strategies/brainvss/ctxrole/` | the contextual word-role tagger (c19) |
| `strategies/brainvss/selectors/` | first-reading ranker weights |
| other sub-folders | `b3c/`, `b3r/`, `r0b/`, `e7/`, `e7b/`: one README each, with every number and command |
| `strategies/cutter/`, `strategies/cut-then-read/` | the tiny cutter, pieces derived from labels, the join |
| `$SOP_NLU_RUNS/2026-12-0[3-6]-*` | measurements since 2026-12-03; official v3 in `2026-12-04-official-3/`; latest error analysis: [c21 diagnosis](../results/2026-12-06-c21-diagnosis/README.md) |
| local data | `$SOP_NLU_LOCAL_DATA/brainvss/`: records (`e1/v*`), runs (`e1/runs/`), models (`model/`); large, not in git |

What two days of brainVSS taught, in one table: [Insights of 2026-11-28/29](../project/insights-2026-11-29.md#brainvss).

## Standard, new here, particular

| Label | For brainVSS |
| --- | --- |
| Standard | FHRR vectors (Plate 1995); products of experts (Hinton 2002); span-based parsing; parse reranking; attention heads and a transformer encoder (the c19 tagger); stacking (out-of-fold predictions as inputs). |
| New here | The book's drawings and vote applied per constellation; the compiled circuit star as a verifier. |
| Particular | Keys of this project's syntax schema; labels of this project's judges and readers. |

---

Next: [The models c2 to c19](models.md) · Up: [Home](../README.md)
