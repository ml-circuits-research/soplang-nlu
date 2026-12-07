[Home](../README.md) › [brainVSS](README.md) › How the reader reads

# How the brainVSS reader reads (state of 2026-12-05)

This page: what the library's brainVSS reader does with a text, step by step, and every input and decoding rule
added since 2026-12-01, with the reason and the measured effect of each. Kind: Explanation.

Exact options and commands: [strategies/brainvss/README.md](../../strategies/brainvss/README.md#use-from-the-library).
The reader itself is E1, the book's reader made recursive ([E1 and E1c](e1.md)).

## Short names used on this page

| Name | Meaning |
| --- | --- |
| part | A sentence, list item or similar piece the library cuts a turn into before reading. |
| gap | The punctuation and line breaks between two words, given to the reader beside the words. |
| station model | A hidden Markov model with 25 states learned without labels from raw text; it gives each word probabilities over the states ([Station model](../project/station-model.md)). |
| word kind | One of 64 learned category stars; every decision reads a word through its kind. |
| route book | The five drawings that vote on the key of a word inside its wire ([What works](experiments-working.md#b1-the-route-book-with-the-grouping-given)). |
| gate | A learned decision whether to close the open wire or open a new one. |
| greedy / beam | One best path, one decision at a time / the 8 best partial paths kept side by side. |

## The steps, in order

| Step | What happens |
| --- | --- |
| 1. Cut into parts | `lib/segmented-reader.mjs` cuts a turn into sentences, list items and literal blocks (code) by shape rules. Each part is read alone, then the circuits are joined in order. |
| 2. Words and gaps | `readerInput` of `lib/syntax.mjs` gives the words and the gaps; the same function made the training records. |
| 3. Stations | The station model's probabilities for every word (`lib/stations.mjs`). |
| 4. Word kinds | Each word's kind from its 7-word window, its stations, its own learned row (`--kind-lex`) and attention over the whole message (`--kind-attn`). |
| 5. The walk | Left to right: close gate, open gate, then the route book places the word; the per-word key table (`--lex`) joins the route book's vote. |
| 6. Legal moves only | `--valid-rules 1`: the reader cannot build a state that ends in an invalid circuit ([Changes against the book](book-changes.md)). |
| 7. Readings | Greedy first. The beam runs when more readings are asked for, or when greedy gives no valid circuit. |
| 8. Join | The part circuits are concatenated; a list label is tied to its item. A piece of 21+ words is first cut at quoted and bracketed passages, colons and line breaks, and those parts are joined by code ([long-piece cuts](../../eval-results/2026-12-06-long-piece-cuts/README.md)). |

## Inputs of every decision

What the model reads, and when each input came in. All of them are in the installed model c19 (model 19, with the
contextual word-role channel).

| Input | Since, and its effect |
| --- | --- |
| Word window and stations | From the start (2026-11-28). In a trained model the stations weigh more than the word stars. |
| Holder, ancestor and two words ahead (`--holder --stack`) | E1c, 2026-11-29: the gates see the wire above and the next two words. +2.4 exact on fresh f. |
| Reopen and point moves (`--rp`), message level as a wire (`--mwire`) | 2026-11-30: the moves rVSS has for a wire reopened later and for a reference; the end of the message described like a wire, so a wire can open over the closed top wires. |
| Word's own row of kind scores (`--kind-lex 5`) | 2026-11-30: each word seen 5+ times gets a learned row added to its kind scores, so a frequent word's kind is sharp. Dev messages with every move right +67 of 2,443. |
| Per-word key table (`--lex 5`) | 2026-11-30: a learned table per word over the 9 word keys, for the word and the next word. With `--kind-lex`: +86 messages, key errors -25%. |
| Attention over the message (`--kind-attn 4`) | 2026-12-02: 4 learned attention heads let each word's kind hear every other word of the message. A tie at first; its continuations became the best line (every `ka` model). |
| Contextual word role (`--ctx-role`) | c19, 2026-12-05: see [below](#the-contextual-word-role-channel-c19). Normal text 71.2% → 74.7%. |

Training also changed: `--loss-share` (2026-12-01) weighs each loss term by its share of the batch's records instead
of giving every term weight 1. Dev every move right 55.81% → 58.91%; every model since uses it.

## Reader input fixes (library, shared with rVSS)

| Change | Effect |
| --- | --- |
| Abbreviation dots ("c. n. n.", "High St.") and the colon of a spaced clock time ("10: 30 am") are not gaps (2026-12-02) | 13 of 1,600 official inputs change, 9 readings change, none lost. |
| Consecutive lettered or numbered lines keep their item boundaries (2026-12-03) | 7 of 36 public prompts with no greedy reading get one. |
| A list that fails with marked boundaries is read again with its original punctuation (2026-12-03) | A retry only; used when the first try gives no valid circuit. |
| Markdown rules, underlined headings, block quotations, inline code, enumerators against initials (2026-12-03) | Fewer wrong cuts in documents; unit tests in `tests/document-input.test.mjs`. |
| Sentence cut by shape: "Jr.", "Inc.", "p. 12", "J. K. Rowling", brackets (2026-12-04) | On 1,600 held-out real turns 50 cuts change, all by joining two parts. |
| A piece of 21+ words cut at quoted (3+ words, placeholder `X` in the host) and bracketed passages, colons and line breaks; brainVSS only (2026-12-06) | Official v3 c21 + selector: 21-40 words 60.4% → 66.0%, 41+ 18.3% → 26.9%, normal text +26 occurrences, NLU unchanged. |

## Part-by-part reading and list labels

A real turn often has several sentences and list items. Since 2026-12-03 the library reads each part alone and
concatenates the circuits (wire names renamed `w1`, `w2`, ...). If a part gets no valid circuit, the whole turn is
read at once instead. On the 807 public prompts (MT-Bench, ARC, IFEval) part-by-part reading raised brainVSS from
33.7% to 39.3% ([public prompts](../../eval-results/2026-12-03-public-prompts/README.md)). Whole real turns are still
hard: 30.0% on official v2, so official v3 judges each piece alone.

**List labels (2026-12-04).** The cutter left a label such as "1.", "A." or "b)" as a part of its own, and the
reader wrote it as a lone fragment; the judge rejected about 430 such pieces as "tied to nothing". Now a label part
joins the next part on its line, and code ties it to the item by a relation. On official v3 real pieces: c9 52.9% →
59.9%, c11 59.5% → 65.9%. The tie is written by code, not read by the model.

## Choosing the first reading: the ranker

When several readings exist, five weights fitted on the dev split pick the first one: the log-probability margin,
whether it is the greedy reading, the number of wires, the number of clauses, and the cosine of its circuit star with
the beam's mixed star ([method](../../eval-results/2026-12-03-first-reading/README.md)).

| Model | Effect |
| --- | --- |
| c7 | Official v1 first reading 1,446 against 1,444 for greedy first (16 fixed, 14 broken). Installed 2026-12-03. |
| c9 | Dev exact first reading 1,673 against 1,657 ([c9 fit](../../eval-results/2026-12-04-first-reading-c9/README.md)). Adding agreement with rVSS made it worse. |
| c11 and later | No ranker fitted: the reader takes greedy first, the beam only as a fallback. The installed c19 has none. |
| c19, c21 | A selector over greedy and the beam with the syntacticSegmenter's agreement ([reranker](../../eval-results/2026-12-06-reranker/README.md)). |
| c21 + ensemble (installed 2026-12-06) | rVSS reads the text too; its beam readings join the pool and one chooser ranks all, with agreement features across the two readers. Official v3 one judge: normal text 83.4% → 84.6%, NLU 96.1% → 96.6%, about 0.8 s more per text ([ensemble chooser](../../eval-results/2026-12-06-ensemble-chooser/README.md)). `SOP_NLU_BRAINVSS_ENSEMBLE=0` turns it off. |

The gain is small (0.1-0.7 points), while the best candidate in the beam would be right far more often (dev 83.0%
against 67.8% greedy for c9). A better ranker is in the [plan](plan.md).

## Decoding rules added since 2026-12-01

| Rule | What it does, and its effect |
| --- | --- |
| `decode.py --fast` (2026-12-02, default) | The same readings, faster: 1,600 of 1,600 greedy and 300 of 300 beam lists identical; greedy 34.8 ms per word (was 57.5), beam 229 ms per word (was 984). |
| End-gather retry (2026-12-02) | When a reading ends with no finished path, it is read again with `--end-gather`: after the last word, a coordination gathers the stars waiting at a single-valued key. 6 of 25 long texts without a reading recovered. |
| `--end-open`, `--valid-rules 1` | From 2026-11-30, as before. |

Speed on the CPU (2026-12-03, c7, one worker): median 160.6 ms per message greedy, 524.1 ms with the beam for 1-3
readings ([speed](../../eval-results/2026-12-03-speed-and-combination/README.md)).

## The slim model file

About 95% of `model.pt` was the word-star table W and the gap-star table G. Both are fixed (made from each word's
text), never learned, and the reader rebuilds them per message. `export-slim.py` writes the model without them: c9
610 MB → 24 MB, c17ns 27.8 MB, c19 45.5 MB (with its tagger). The readings are identical. Training cannot start from a slim file.

## The contextual word-role channel (c19)

**Why.** Hand-reading 150 rejected c17ns pieces found that 83% of the errors can be decided from the 3 words around
the error, and that about 37% are a word read in the wrong category for its place: a verb read as a noun ("Susan
orders 3 magazines"), a finite verb read as nonfinite, a copula read as an auxiliary
([diagnosis](../../eval-results/2026-12-05-c17ns-diagnosis/README.md)). The model's per-word row (`--kind-lex`) is
the same in every sentence, so it cannot tell "orders" the verb from "orders" the noun.

**What.** A small transformer encoder (`strategies/brainvss/ctxrole/tagger.py`; 8.7 M parameters, 17.7 MB) reads
the same words and gaps as the reader and gives each word:

- its likely role in the circuit, one of 14 (for example `nominal.head`, `clause.auxiliary`, `relation.marker`, and
  for a clause's verb its form: `clause.verb.declarative`, `clause.verb.nonfinite`, ...);
- the probability that the word starts a value.

A word is represented by its lower-case form, its letter-case shape and hashed letter groups (3-5 letters, prefixes,
suffixes), so rare and misspelt words still get a representation. It is trained only on this project's circuits:
1,123,154 messages of `webmeet-dataset/syntax/train/` with every evaluation text left out.

**How it joins.** The 15 numbers per word are added, through learned maps that start at zero, to the word's kind
scores and to the word-key scores of the word and the next word. The per-word tables stay. The tagger is saved inside
`model.pt` and runs on the words being read.

**No leak in training.** The training texts are split in two halves by a hash of the text; each half's channel comes
from the tagger trained on the other half, so brainVSS learns how far to trust the tags on unseen text. The reader
uses the first half's tagger.

| Check | Result |
| --- | --- |
| Tag accuracy on held-out text | 97.9% (training pool), 94.8% (real segments) |
| Training and reading compute the same (parity test, 200 dev messages) | 0 differences |
| Tagger's role matches the accepted spaCy reading where c17ns was wrong (286 words of the diagnosis sample) | 137 (47.9%); most named noun/verb flips right ("orders", "evaporates", "spans"), some still wrong ("works" in "seminal works") |
| c19 on official v3 | NLU 91.0% → 91.6%, real pieces 70.6% → 73.1%, normal text 71.2% → 74.7%; wrong clause (L1) 467 → 326; non-prose 58.3% → 43.6%; left untied (L6) 18 → 45 ([c19](../../eval-results/2026-12-05-c19-ctx-role/README.md)) |

---

Next: [Real-text data](real-text-data.md) · Up: [brainVSS](README.md)
