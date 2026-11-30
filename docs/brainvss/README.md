[Home](../README.md) › brainVSS

# brainVSS: the book's whole route book, made recursive

This page: the index of the brainVSS section: what brainVSS is, its design in brief, the state of every part
(works, failed as tried, not tried yet) and the pages in reading order. Kind: Explanation.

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
5. Today brainVSS **places words well and verifies**, but does not yet **group** words into wires as well as rVSS;
   the owner decided it must become a reader (E1 is that path).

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

## State of every part (2026-11-29)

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
| B2c, learned cleanup | **Not tried yet.** |
| Typed span critic | **Not tried yet.** |

## The pages

Read them in this order; each ends with a link to the next.

1. [What works: B0, B1, B2](experiments-working.md): long-text blocks, placement, the verifier, and the beacon.
   *Reference.*
2. [What failed as tried, and why](experiments-failed.md): r0, r0b, B3, B3c v1-v2, B3r, each with its cause.
   *Reference.*
3. [E1 and E1c: the book's reader](e1.md): the gates, held-aside stars and beacons made recursive; Astra's advice
   step by step. *Reference.*
4. [Astra's review and the plan E1-E6](plan.md): what to retry, what to accept, and the order of the next
   experiments. *Explanation.*
5. [Changes against the book](book-changes.md): every departure from the book, with the counts that justified
   it, for revising the book; and the root-cause findings of 2026-11-30. *Reference.*
6. [Review pack](../../strategies/brainvss/REVIEW-PACK.md): everything tried, the results and possible execution
   errors, for an independent review. *Reference.*

## Where the code and numbers are

| Folder | What |
| --- | --- |
| `strategies/brainvss/` | `DESIGN.md`, `PLAN.md`, `README.md` (B0, B1, r0, B2, B3), `stars.py` |
| sub-folders | `b3c/`, `b3r/`, `r0b/`, `e1/`: one README each, with every number and command |
| local data | `.local-data/brainvss/`: large files, not in git |

What two days of brainVSS taught, in one table: [Insights of 2026-11-28/29](../project/insights-2026-11-29.md#brainvss).

## Standard, new here, particular

| Label | For brainVSS |
| --- | --- |
| Standard | FHRR vectors (Plate 1995); products of experts (Hinton 2002); span-based parsing; parse reranking. |
| New here | The book's drawings and vote applied per constellation; the compiled circuit star as a verifier. |
| Particular | Keys of this project's syntax schema; labels of this project's judges and readers. |

---

Next: [What works: B0, B1, B2](experiments-working.md) · Up: [Home](../README.md)
