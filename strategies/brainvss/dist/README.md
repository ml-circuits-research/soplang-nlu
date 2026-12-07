# brainVSS dist: do word vectors learned from raw text help the reader?

This page: a cheap probe (CPU, no change to any reader) of one question. Kind: Reference (an experiment's method and
results).

**Question.** E1 (brainVSS's learned reader) sees a word through a fixed random star (seeded from the word's text and
its letter trigrams) and the posterior over the 25 stations of the unsupervised HMM (hidden Markov model). Two
similar words ("cat", "dog") share nothing in their stars. Do word vectors learned without labels from our own
messages carry information about a word's key and about wire boundaries that the stations lack, in particular for
words that are rare or unseen in the labelled training set?

**Answer, short.** Yes for both keys and boundaries, by a wide margin over the stations alone; the vectors match or
beat memorising the word's identity, also on frequent words. The help on rare and unseen words is real but small in
absolute numbers (few such words in dev), and most of it comes from the neighbours' vectors, not the word's own.

## Files

| File | What |
| --- | --- |
| `tokens.mjs` | the words of every message of `webmeet-dataset/syntax/train` (`text` column only), cut by `wordsOf` (lib/syntax.mjs); dev-split and fresh-f texts left out |
| `vectors.py` | the vectors: position-aware co-occurrence counts, PPMI, truncated SVD (randomized, torch on CPU), 64 and 128 dimensions |
| `backoff.py` | a vector for a word without one, from its letter trigrams (used by feature set `Vt`) |
| `probe_data.py` | per word of the labelled messages: gold key, wire type, first / last word of its wire, the oracle's opens and closes before it |
| `probe.py` | one probe (a one-hidden-layer MLP, multi-layer perceptron) for one feature set and one target |
| `tables.py` | the tables below from `probes/results.jsonl` |
| `run.sh` | everything, in order |
| `results/` | copies of the small outputs: `tables.md` (all tables), `results.jsonl` (every probe), `vectors.json`, `neighbours.txt`, `probe-data.json`, `tokens.count.json` |

Large files are in `$SOP_NLU_LOCAL_DATA/brainvss/dist/` (not in git): `tokens.txt`, `vocab.json`, `vec64.f16.npy`,
`vec128.f16.npy`, `probe-fit.npz`, `probe-dev.npz`, `probes/`.

## Commands

```sh
strategies/brainvss/dist/run.sh            # all: tokens (17 s), vectors (33 s), probe data (17 s), 165 probes (about 50 min, 4 processes of 1 thread)
strategies/brainvss/dist/run.sh probes     # only the probes and the tables
CUDA_VISIBLE_DEVICES= /home/salboaie/nlp-venv/bin/python strategies/brainvss/dist/backoff.py $SOP_NLU_LOCAL_DATA/brainvss/dist 64   # the trigram check
```

Every Python step runs with `CUDA_VISIBLE_DEVICES=` (CPU). Peak memory: 2.5 GB (vectors), 1.8 GB (probe data), 1 GB
per probe.

## Step 1: the vectors

**Corpus.** Every message of `webmeet-dataset/syntax/train/` (11,365 files, 1,125,892 messages), `text` column only;
`syntax/eval/nlu/` is never read. Left out: 5,056 messages whose text equals (up to case and spaces) a text of E1's dev split or of
fresh f (the held-out set), so no vector is learned from a test message. Kept: 1,120,836 messages, 12.13 M words, case
as typed. Messages without labels are used too (most of `general/`): only the text is read.

**Method.** Vocabulary: the 34,603 words seen at least 3 times (of 79,349 distinct; they cover 99.55% of the running
words). Contexts: the words at offsets -2, -1, +1, +2, each offset kept apart (left and right neighbours differ);
context words are the 18,466 words seen at least 10 times, the rest share one context `<rare>`; the message's start
and end are contexts too. PPMI (positive pointwise mutual information) with the context distribution smoothed by the
power 0.75. Truncated SVD (singular value decomposition) by the randomized method (neither scipy nor sklearn is
installed in nlp-venv; written with torch sparse products: rank 128 + 32 oversampling, 6 power steps). Vector of a
word: its row of U·S^0.5, scaled to length 1; the 64-dimension vectors are the first 64 components, scaled.

| Measure | Value |
| --- | --- |
| Time, 4 threads | 30.5 s (read 6.3 s, counts 2.4 s, PPMI 0.9 s, SVD 20.8 s) |
| PPMI matrix | 34,603 words × 73,876 contexts, 3.42 M nonzeros |
| File size, float16 | 4.4 MB (64 dims), 8.9 MB (128 dims) |

**Sanity check** (10 nearest neighbours by cosine, 64 dimensions; all 16 probes and both sizes in
`results/neighbours.txt`):

| Word | Nearest neighbours |
| --- | --- |
| delete | remove, create, erase, Make, cancel, Change, rename, change, edit, decline |
| under | above, beside, toward, underneath, beneath, along, over, onto, alongside, behind |
| meeting | lunch, event, appointment, date, Meeting, meet, dinner, reminder, party, meetings |
| blue | yellow, red, orange, purple, green, grey, pink, gold, black, white |
| and | because, as, since, instead, without, but, while, so, if, before |
| which | that, what, when, Which, They, Are, It, how, if, What |
| tomorrow | today, Friday, Saturday, friday, Monday, saturday, Tuesday, Thursday, tuesday, monday |
| can | could, you, shall, i, I, will, also, we, 'll, 'd |
| it | that, everyone, we, she, he, i, mine, they, someone, them |
| please | instead, and, if, tonight, but, today, Also, at, Do |
| arrow | connector, box, node, n3, arrows, label, object, n2, e1, n4 |
| bigger | smaller, larger, wider, thinner, thicker, teal, magenta, narrower, treatment, horizontal |

The neighbours are words of the same role (verbs with verbs, prepositions with prepositions, colours, days, modals,
pronouns). Words seen rarely are noisier ("quickly", 468 times: tiny, hazel, blond, ...). Case forms are separate
words but come out close ("Delete" next to "Cancel", "Change", "Move", ...).

## Step 2: the probe data

**Labels.** As E1's records (`e1/rootcause/v6.sh`): the oracle's moves in `$SOP_NLU_LOCAL_DATA/rvss/model/distill19s.jsonl`
(rVSS's export, `strategies/rvss/model/export.mjs`), without the fresh-f texts; E1's dev split is the messages with
sha1(text) mod 100 = 0, i.e. `$SOP_NLU_LOCAL_DATA/brainvss/e1/dev.jsonl`. The moves are replayed with rVSS's `State`
(`strategies/rvss/model/core.py`, imported unchanged).

**Sets.** Fitting: the E1 training messages with sha1(text) mod 100 in 1..25: 60,527 messages, 735,423 words (3
candidates equal to a dev text up to case and spaces were dropped; no dev text is in the fitting set, exact or up to
case and spaces). Test: the 2,443 dev messages, 29,379 words.

**Targets per word.** `key`: the key of its place move (head, dependent, marker, negation, conjunction, verb,
auxiliary, modifier, discourse). `first` / `last`: it is the first / last of the words placed directly in its wire
(derived from the final circuit's word positions; a wire's child wires are not counted). `opens` / `closes`: the
oracle's move sequence opens (open or coord) / closes at least one wire between the previous word and this one (taken
from the moves, so this is the oracle's boundary). `opens` is almost the same as `first` (18,186 vs 18,180 positives in
dev). Every word also carries its wire's type, for the split tables.

## Step 3: the probes

**Model.** The same for every feature set: one hidden layer of 256 ReLU units, softmax output, Adam with a one-cycle
schedule (peak 0.002), 6 epochs, batch 1024; 3 seeds per cell, the tables give the mean of the seeds (and the range for
the total). Identities enter as a learned embedding added to the hidden layer (the same as a one-hot input).

**Feature sets** (word at position p):

| Set | What |
| --- | --- |
| S | station posteriors of p-2..p+2 (25 each) + punctuation before and after p (one-hot, marks seen at least 5 times) |
| S+V | S + vectors of p-1, p, p+1 (zero vector for a word with none; a word without its own form's vector takes its lower-cased form's) |
| S+Vt | S+V, and a word with no vector takes one made from its letter trigrams (`backoff.py`) |
| S+I | S + identity of p (one-hot over the 5,402 words seen at least 5 times in the fitting set, the rest share one unit) |
| S+V+I | both |
| S+I3 | added: S + identities of p-1, p, p+1 (the fair "memorise" reference for S+V, which also sees the neighbours) |
| S+Vw | added: S + the vector of p only (the fair vector counterpart of S+I) |
| V | added: the vectors of p-1, p, p+1 alone, no stations |
| S+R | added: as S+V with a fixed random unit vector per word (control: is it the vectors' content or only that words get told apart?) |

**Buckets.** How often the dev word occurs in the fitting set. Note the fitting set is a quarter of E1's training set:
of the 301 dev words unseen in the fitting set, 135 are unseen in all of E1's training set.

| Occurrences in the fitting set | Dev words | With a vector (own or lower-cased form) |
| --- | ---: | ---: |
| 0 | 301 | 176 (58.5%) |
| 1-4 | 527 | 522 (99.1%) |
| 5-49 | 2,458 | 2,458 (100%) |
| 50+ | 26,093 | 26,093 (100%) |

### Key of the word (9 keys)

Dev errors (error rate), mean of 3 seeds. The majority answer alone makes 19,758 errors.

| Features | All (29,379) | Seeds | 0 (301) | 1-4 (527) | 5-49 (2,458) | 50+ (26,093) |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| S | 1570 (5.34%) | 1565-1579 | 50 (16.7%) | 56 (10.6%) | 268 (10.9%) | 1196 (4.58%) |
| S+V (64) | 624 (2.12%) | 621-627 | 33 (11.0%) | 35 (6.6%) | 92 (3.7%) | 464 (1.78%) |
| S+V (128) | 574 (1.95%) | 565-589 | 35 (11.5%) | 32 (6.0%) | 80 (3.3%) | 428 (1.64%) |
| S+Vt (64) | 624 (2.12%) | 614-639 | 32 (10.7%) | 38 (7.2%) | 91 (3.7%) | 463 (1.77%) |
| S+I | 832 (2.83%) | 828-838 | 46 (15.2%) | 54 (10.3%) | 118 (4.8%) | 614 (2.35%) |
| S+V+I (64) | 599 (2.04%) | 594-608 | 32 (10.5%) | 39 (7.3%) | 82 (3.3%) | 447 (1.71%) |
| S+V+I (128) | 566 (1.93%) | 555-571 | 33 (11.1%) | 28 (5.4%) | 82 (3.3%) | 422 (1.62%) |
| S+I3 | 637 (2.17%) | 635-642 | 35 (11.5%) | 43 (8.1%) | 101 (4.1%) | 459 (1.76%) |
| S+Vw (64) | 839 (2.86%) | 837-841 | 40 (13.3%) | 31 (6.0%) | 121 (4.9%) | 646 (2.48%) |
| V (64) | 873 (2.97%) | 854-884 | 49 (16.3%) | 51 (9.6%) | 137 (5.6%) | 636 (2.44%) |
| S+R (64) | 817 (2.78%) | 809-828 | 46 (15.3%) | 55 (10.5%) | 170 (6.9%) | 545 (2.09%) |

By gold key (errors, mean of the seeds; the other sets in `results/tables.md`):

| Features | head | dependent | marker | negation | conjunction | verb | auxiliary | modifier | discourse |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| dev words | 9621 | 8021 | 3868 | 35 | 726 | 4217 | 692 | 1599 | 600 |
| S | 448 | 343 | 75 | 2 | 26 | 225 | 50 | 345 | 55 |
| S+V (64) | 167 | 163 | 25 | 2 | 17 | 73 | 15 | 125 | 36 |
| S+I | 228 | 233 | 29 | 1 | 27 | 98 | 21 | 155 | 40 |
| S+I3 | 172 | 179 | 27 | 1 | 22 | 70 | 16 | 115 | 36 |

### Wire boundaries

Dev errors, mean of 3 seeds (all four boundary targets, with the splits by wire type, in `results/tables.md`).

| Features | first | last | opens | closes |
| --- | ---: | ---: | ---: | ---: |
| majority answer | 11199 | 11199 | 11193 | 6051 |
| S | 1005 | 1533 | 997 | 1441 |
| S+V (64) | 640 | 987 | 638 | 754 |
| S+V (128) | 602 | 976 | 600 | 731 |
| S+Vt (64) | 644 | 993 | 639 | 764 |
| S+I | 767 | 1110 | 763 | 1013 |
| S+V+I (64) | 602 | 967 | 605 | 741 |
| S+V+I (128) | 589 | 954 | 599 | 714 |
| S+I3 | 600 | 955 | 604 | 737 |
| S+Vw (64) | 788 | 1192 | 793 | 1059 |
| V (64) | 901 | 1262 | 909 | 975 |
| S+R (64) | 742 | 1128 | 731 | 903 |

By bucket (errors, mean of the seeds):

| Target, features | 0 (301) | 1-4 (527) | 5-49 (2,458) | 50+ (26,093) |
| --- | ---: | ---: | ---: | ---: |
| first, S | 21 | 24 | 138 | 821 |
| first, S+V (64) | 14 | 19 | 87 | 520 |
| first, S+I | 22 | 26 | 103 | 617 |
| first, S+I3 | 18 | 27 | 84 | 471 |
| last, S | 30 | 31 | 154 | 1319 |
| last, S+V (64) | 17 | 29 | 90 | 851 |
| last, S+I | 27 | 31 | 102 | 950 |
| last, S+I3 | 22 | 28 | 88 | 817 |
| closes, S | 8 | 21 | 120 | 1292 |
| closes, S+V (64) | 10 | 8 | 65 | 671 |
| closes, S+I | 10 | 19 | 78 | 906 |
| closes, S+I3 | 9 | 19 | 70 | 639 |

`closes` by the type of the wire the word sits in (errors, mean of the seeds): the stations' largest weakness is the
close before a word in a relation (a new relation after a closed one, "on X at Y"):

| Features | nominal (17,642) | relation (3,872) | coordination (726) | clause (7,139) |
| --- | ---: | ---: | ---: | ---: |
| S | 300 | 761 (19.7%) | 15 | 365 |
| S+V (64) | 185 | 401 (10.4%) | 12 | 157 |
| S+I | 215 | 556 (14.4%) | 13 | 229 |

## Step 4: reading

**Does V add over S?** Yes, a lot. Key errors fall from 1,570 to 624 (64 dims, -60%) or 574 (128 dims); boundary errors
fall by 35-48% (first 1,005 → 640, last 1,533 → 987, closes 1,441 → 754). The vectors alone, without stations (V), are
already better than the stations alone on every target. The random-vector control (S+R: same words told apart, no
distributional content) gets only part of the way (key 817, closes 903), so the gain is the vectors' content, not just
word identity.

**V against I.** Word for word (S+Vw vs S+I, only the word p): equal overall on keys (839 vs 832); the vector is a bit
worse on frequent words (646 vs 614 at 50+) and better on rare ones (31 vs 54 at 1-4, 40 vs 46 at 0). With the
neighbours (S+V vs S+I3): equal overall (624 vs 637 keys, 640 vs 600 first, 987 vs 955 last, 754 vs 737 closes), equal
on frequent words, better on rare ones for keys (35 vs 43 at 1-4, 92 vs 101 at 5-49). So 64 float16 numbers per word
carry about what a free one-hot identity carries for words with enough labelled examples, and generalise where it has
few. Adding I to V helps little (key 624 → 599); 128 dims help a little more (624 → 574).

**Rare and unseen words.** The gain is real but small in counts, because dev has few such words (828 of 29,379 seen
fewer than 5 times in the fitting set). Keys at 0 occurrences: 50 → 33 errors (16.7% → 11.0%); at 1-4: 56 → 35. Most
of the gain on unseen words also comes with S+I3 (35), i.e. from the neighbours' vectors / identities, not the word's
own vector: 125 of the 301 unseen dev words have no vector at all (names, typos, numbers), and the letter-trigram
back-off (S+Vt) does not help (624, the same as S+V; its vectors for typos point to unrelated words: `backoff.py`
check, cosine 0.30 to the true vector for words seen 3-4 times, 0.07 for random pairs).

**Keys or boundaries?** Both. The largest relative gains are on keys (-60%; head 448 → 167, verb 225 → 73, modifier
345 → 125) and on the close gate (-48%; closes before a relation word 761 → 401). The first/last of a clause stays the
hardest (last word of a clause: 920 → 667), and coordination boundaries barely move (71 → 64 first, 76 → 72 last).

**What it suggests for word stars.** The probe says a word star should carry the word's distributional vector, and
that the window's neighbours' vectors matter as much as the word's own. A cheap form: a fixed random projection
P (64 × 1024, regenerated from a seed, so 0 bytes stored) from the 64-dim vector to 1024 phases, star(w) =
phase(exp(i·Pv_w) + identity-and-trigram star), so that similar words get correlated stars and a word with no vector
keeps today's star; or replacing the identity part for words that have a vector. A learned projection (64 → kind
scores) is the other option, since the probe's gain came through a learned layer, not a fixed one. Model-size cost of
the table, float16 at 64 dims: 30k words = 3.84 MB, 100k words = 12.8 MB (this run: 34,603 words, 4.4 MB; 128 dims
double it); within the ~50 MB budget. The probe is per word and teacher-free; it does not show what E1 would gain as a
whole reader, only that the information is there and that the stations lack it.

## Next (coordinator)

Word stars made from these vectors in E1 (`--dist-stars`): a fixed random phase projection of the vector (a
fractional power encoding, Frady, Kleyko and Sommer), so similar words get similar stars, added to the kind window
beside the identity stars and the stations; paired against the same run without it.

## Limits

- The fitting set is a quarter of E1's training set (60k of 239k messages); with the full set the identity reference
  (I) would improve on rarer words and the gap to V there would shrink.
- `first`/`last` come from the final circuit's word positions (words placed directly in a wire); `opens`/`closes`
  come from the oracle's moves. A word after which several wires close is one positive for `closes`, not counted per
  wire. Reopen moves (164 dev words) are kept apart and not probed.
- The probe sees the true neighbouring words (no decoding errors), and a word's own vector was learned also from
  unlabelled sentences that may be near-duplicates of dev sentences (templates); the same holds for the fitting set,
  and no dev text itself is in the corpus.
- SVD by the randomized method (6 power steps), not an exact SVD; neither scipy nor sklearn is installed.
