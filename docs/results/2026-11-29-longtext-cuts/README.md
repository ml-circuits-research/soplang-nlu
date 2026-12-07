# Streaming reading of long texts with safe cuts (2026-11-29)

Can rVSS read a long text left to right and cut it into parts only where no wire crosses, so that each part's circuit
can be written alone and the parts concatenated in text order? A wrapper around the rVSS pilot does it; rVSS's
model and code are not changed. Model: `vsa2k2hmm-a19b` (`current`), beam 4 from its `reading.json`. CPU only.

## Summary

| Question | Answer (test half of the file-consecutive texts unless said otherwise) |
| --- | --- |
| Are the cuts the reader picks safe? | 97.0% of its cuts are safe in the gold circuit (labels concatenated); 98.7% are safe in its own per-message circuits (the rest are cuts inside a message where rVSS reads the message wrongly anyway) |
| How many safe places does it find? | 53.9% of the gold safe positions; 51.1% of the junctions between messages |
| With a softer agreement rule (only hypotheses within 3 nats of the best must agree) | 97.1% safe (98.5% against its own reading), 68.0% of the safe positions, 65.9% of the junctions |
| Is the streamed circuit the per-message circuits concatenated? | Whole text: almost never (0-1 of 40 texts). Per message: 59.4% (63.3% with the softer rule); 80.9% for messages cut on both sides |
| Reading each part again alone, as one message (`alone=1`) | 65.2% per message (69.2% with the softer rule); 97.9% for messages cut on both sides |
| Cost | 8.5 s per 1,000 words streamed against 6.3 s for reading the same messages one by one (the lookahead words are read twice and the beam carries longer states), 15.1 s with parts read again alone; peak RSS 0.6 GB; longest part 98 words |
| Real long texts (122,716 words, no labels) | 31% of the paragraph ends cut, 44% crossed by a wire; flat 10 s per 1,000 words; parts median 24 words, longest 4,144 |
| Without cutting (whole text as one input) | time grows faster than the length: 10 ms per word at 102 words, 151 ms at 1,105 words, 181 ms at 2,599 words (8 minutes); one text of 1,408 words fails ("no legal move"); 47.7% of the junctions are crossed by a wire, 23% of the messages equal their per-message circuit |
| The atlas kept as context for the next part | possible without code changes only by keeping the previous part's constellations in the pilot's state, detached; it gives 4 cross-cut ties in 43 texts, lowers stability (69.0% of messages cut on both sides equal against 80.9%) and failed once; not useful |
| Long-text benchmark by concatenation on fresh f | 51 texts of 40-60 messages (27,462 words): cuts 98.3% safe, 50.3% of safe positions, junctions 49.9%, junction merges 17.6%; messages equal to the per-message circuits 55.8% (62.2% with parts read alone); see [sample-fresh-f.md](sample-fresh-f.md) |

**What decides the result:** where the reader does not cut, it often does not see the message end as the end of
a wire: with the next words in view it keeps going and joins the next message into its structure (a junction merge,
15-18% of junctions; most of them clauses of two messages gathered into one coordination, as "... Thanks. Could you
create a heading ..."). Reading the same message alone, it closes everything at the end. So streaming costs exact
accuracy: messages equal to their label 41.0% streamed against 58.6% read one by one (test half; fresh f: 48.3%
against 79.6%). Cutting itself is rarely wrong; finding enough cuts is the weak part, and the strictest condition
(every hypothesis of the beam agrees) rejects most junctions that are rejected.

## Definitions

A **cut** is a position between two words (cut c lies between word c-1 and word c). A wire is cut when its own words
lie on both sides, or when a reference spans the position: a relation's from / to, a clause's subject or complement
pointing to another wire, a coordination's conjuncts, an ellipsis, a second holder of a wire already held (a pointer).
A position is **safe** when nothing is cut. `gold-cuts.mjs` lists every position with the kinds that cross it (own
words / relation / coordination / pointer / other); the unit tests are in `tests/longtext.test.mjs` ("Move the box to
the left. Then make it red." safe only after "left."; "Move the box, the circle and the star to the left." unsafe
after "circle", by the coordination and the relation). The wire order of the whole circuit is the text order: parts
are concatenated in order with ids renamed (`concatCircuits`); the alignment of quoted values then stays right even
with repeated words.

## Test material

| Set | What | Texts | Words |
| --- | --- | ---: | ---: |
| file-consecutive (`make-texts.mjs files`) | 10 to 60 consecutive messages of one dataset file, every one with a valid label; 15 files each of calendar, diagram, document, drawing, 22 of general (the general files with a run of 10 labelled messages: clinc150, generated-glm, odd-sentences, real-word-variants, sgd); dev / test half by a hash of the file | 82 (39 dev, 43 test) | 33,098 |
| fresh f (`make-texts.mjs sample`) | the 2,592 messages of the run `2026-11-28-syntax-benchmark-fresh-f` in a random order, 40 to 60 per text; labels found by text (all 2,592 have one) | 51 | 27,462 |
| long texts (`make-texts.mjs long`) | `webmeet-dataset/syntax/train/general/long-texts/` as imported by 19:00 (65 files, no labels yet), rows joined; every third file read | 22 | 122,716 |

The gold circuit of a joined text is the messages' labels concatenated, so every junction is safe by construction.
A message with no final mark gets "." before it is joined (a line break would be invisible to the pilot: its gaps
keep punctuation only); a mark is not a word, so the label stays valid. The labels of the joined messages carry no
ties across sentences (pronouns, ellipsis over sentences, lists over lines): real long texts are still needed for that.

## The streaming reader (`stream.py`)

The wrapper drives the pilot's own pieces (`decode.Pilot`: kinds, `expand`, read-back; `core.State`: `apply`,
`clone`) in its own loop, over a window of 128 words from the last cut (doubled when no cut comes; never needed).

- **Candidate**: a hypothesis has just closed a wire and its state is back to the message level: the stack holds only
  the message, nothing is held aside. Then no constellation is open, so no key waits for a value (the pilot has no
  beacons of its own: the route book with beacons exists only in the M2a test; an empty stack implies none waits).
- **Accepted** when every hypothesis of the beam had the candidate (agreement), no hypothesis reopened, pointed to,
  gathered or claimed a wire made before it during the next k words (lookahead), and the close had a margin of at
  least m (log probability over the next best move) in every hypothesis.
- **At a cut** the part is written from the best hypothesis' moves up to the cut, replayed on a state of the part's
  words alone and read back by the pilot's read-back (as `Pilot.read` does); the reader restarts at the cut and reads
  the lookahead words again (2,560 words re-read in 16,589). With `alone=1` each part is read again alone by
  `Pilot.read`, as one message (the cut comes from the stream, the circuit from this reading).
- **Atlas as context** (`ctx=atlas`): the restarted pilot's state holds the previous part's closed constellations,
  detached from the message (not reopenable, gatherable or claimable); the pilot may point to them (a cross-cut tie,
  kept apart, not written into the part) and its view's "last closed" term sees the last of them. This is the only
  way the pilot can consult them without a code change: its view and candidates read only the stars of its own state.
  With view 2 (the current model) the pilot does not read condensed stars at all (view 3 did; not kept).

### Choosing k and m on the dev half

Dev half (39 texts, 16,509 words). Rule fixed before reading the test half: the highest safe-cut recall among the
settings whose cuts are at least 97.5% safe. Chosen: **k = 2, m = 0**. The agreement window (`agree=3`) was added
after reading this table and was then measured once on the test half.

| Setting | Cuts | Safe (gold) | Safe (own reading) | Safe-cut recall | Junctions found | = separate (messages) | ms / 1,000 words | Longest part |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| k=0 m=0 | 198 | 91.9% | 93.4% | 10.0% | 9.9% | 40.6% | 43,091 | 772 |
| k=0 m=1 | 185 | 95.1% | 96.2% | 9.6% | 9.4% | 39.5% | 55,657 | 1,336 |
| k=0 m=2 | 171 | 94.7% | 95.9% | 8.9% | 8.4% | 38.1% | 51,176 | 1,336 |
| k=0 m=4 | 125 | 91.2% | 93.6% | 6.2% | 6.8% | 37.6% | 63,846 | 1,336 |
| **k=2 m=0** | 857 | 97.5% | 98.6% | 45.8% | 41.6% | 58.3% | 9,801 | 176 |
| k=2 m=1 | 828 | 97.6% | 98.7% | 44.2% | 39.8% | 57.1% | 10,081 | 176 |
| k=2 m=2 | 784 | 97.3% | 98.5% | 41.8% | 37.2% | 57.5% | 10,801 | 292 |
| k=2 m=4 | 648 | 97.8% | 98.6% | 34.7% | 28.4% | 54.6% | 11,983 | 292 |
| k=4 m=0 | 907 | 96.7% | 98.3% | 48.0% | 45.8% | 58.3% | 10,497 | 176 |
| k=4 m=1 | 876 | 96.8% | 98.4% | 46.4% | 43.8% | 57.5% | 10,642 | 176 |
| k=4 m=2 | 810 | 96.9% | 98.5% | 43.0% | 39.7% | 56.5% | 11,845 | 292 |
| k=4 m=4 | 652 | 98.0% | 98.8% | 35.0% | 29.8% | 54.3% | 13,999 | 292 |
| k=8 m=0 | 930 | 96.7% | 98.7% | 49.2% | 46.9% | 55.7% | 13,864 | 215 |
| k=8 m=1 | 902 | 96.7% | 98.8% | 47.8% | 45.1% | 55.4% | 13,458 | 215 |
| k=8 m=2 | 841 | 97.3% | 98.8% | 44.8% | 41.6% | 54.1% | 14,174 | 292 |
| k=8 m=4 | 688 | 97.7% | 99.0% | 36.8% | 32.2% | 53.3% | 14,561 | 292 |
| k=2 m=0, agree=0 (best hypothesis only) | 1,740 | 93.9% | 96.6% | 89.4% | 87.6% | 67.2% | 7,677 | 114 |
| k=2 m=0, agree=3 | 1,267 | 96.9% | 98.7% | 67.3% | 65.6% | 64.4% | 8,295 | 176 |

- The margin buys almost no safety (97.5% to 97.8% at k = 2) and costs recall: unsafe cuts come with confident closes.
- k = 0 is not a usable setting as built: the candidate is judged at once, before the other hypotheses of the beam
  have closed at the same word, so almost every candidate fails agreement; parts grow to hundreds of words and the
  reading slows down. One word of lookahead is the least that makes sense.
- Beyond k = 2 the lookahead adds a few cuts and no safety.
- Agreement is the lever: requiring only the hypotheses within 3 nats of the best adds 21 points of recall at the
  same safety against the reader's own reading; the best hypothesis alone finds 88% of the junctions at 96.6%.

### Test half (43 texts, 16,589 words): [files-test.md](files-test.md)

| Setting | Cuts | Safe (gold) | Safe (own reading) | Safe-cut recall | Junctions found | Junction merges | = separate (msg) | = separate (msg cut on both sides) | = label, streamed / one by one | ms / 1,000 words |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| k=2 m=0 | 913 | 97.0% | 98.7% | 53.9% | 51.1% | 15.1% | 59.4% | 80.9% (382) | 41.0% / 58.6% | 8,474 |
| k=2 m=0, atlas as context | 853 (1 text failed) | 97.9% | 98.8% | 52.3% | 49.2% | 14.6% | 56.7% | 69.0% (323) | 41.3% / 59.3% | 10,019 |
| k=2 m=0, parts read alone | 913 | 97.0% | 98.7% | 53.9% | 51.1% | 15.3% | 65.2% | 97.9% (382) | 41.9% / 58.6% | 15,082 |
| k=2 m=0 agree=3 | 1,151 | 97.1% | 98.5% | 68.0% | 65.9% | 12.6% | 63.3% | 85.0% (632) | 43.1% / 58.6% | 9,747 |
| k=2 m=0 agree=3, parts read alone | 1,151 | 97.1% | 98.5% | 68.0% | 65.9% | 13.0% | 69.2% | 96.7% (632) | 44.0% / 58.6% | 17,379 |

Unsafe cuts by kind (k=2 m=0): coordination 12, relation 8, own words 7. What became of the 1,311 junctions:
cut 670, rejected because the hypotheses did not agree 368, by the lookahead 144, by the margin 45, never a
candidate 84. Junction merges on the dev half (k=2 m=0, the part's circuit crossing a junction): a coordination's
conjuncts in 120 of 259, alone or with other kinds; clause keys (complement, subject) across the junction, relations
from one message into the next and ellipses make the rest. The whole streamed circuit is schema-valid in 36 of 43
texts (a part's own circuit can be invalid, as a message's can: a repeated `to`, for example).

Messages cut on both sides and read alone differ from their per-message circuit in 2.1% only because the station
posteriors come from the whole text and the window of kinds at the part's edges differs slightly.

### Whole text as one input, no cut: [whole.md](whole.md)

| Text | Words | Time | ms per word | Messages = per-message circuit | Read-back |
| --- | ---: | ---: | ---: | ---: | --- |
| clinc150 | 102 | 1.0 s | 9.9 | 1 / 10 | same |
| odd-sentences | 199 | 3.4 s | 17 | 1 / 35 | same |
| drawing scenes | 301 | 6.8 s | 22 | 7 / 33 | same |
| diagram charts | 449 | 12.4 s | 28 | 3 / 27 | same |
| document text | 600 | 17.3 s | 29 | 0 / 47 | differs (explicit tree kept) |
| document text | 795 | 39.4 s | 50 | 44 / 53 | differs |
| calendar meetings | 1,105 | 166.8 s | 151 | 2 / 45 | differs |
| long text, simple-wikipedia | 1,408 | failed after 9 s | | | "no legal move" |
| long text, gutenberg | 2,599 | 471 s | 181 | (no labels) | differs; the circuit is not schema-valid |

The state grows with the text (1,644 constellations at 2,599 words): every step clones it for each hypothesis, the
pointer and reopen candidates range over all of it, and the read-back's single superposition no longer reads back
past about 600 words. 47.7% of the junctions are crossed by a wire; messages equal to their label 20.8% against 62.0%
read one by one. Streaming keeps the state to one part (at most 98-406 words here) and the cost per word flat.

### Long-text benchmark by concatenation, fresh f: [sample-fresh-f.md](sample-fresh-f.md)

The owner's benchmark mode (one command, `bench-run.sh <run folder>`): the run's fresh random sample, joined in a
random order into 51 texts of 40-60 messages (27,462 words, 2,541 junctions), read streaming; (a) stability against
the same reader's per-message circuits, (b) the labels, junction merges apart. Settings from the dev half; nothing
was tuned on fresh f.

| Setting | Cuts | Safe (gold) | Safe (own reading) | Safe-cut recall | Junctions found | Junction merges | = separate (msg) | = separate (msg cut on both sides) | = label, streamed / one by one | ms / 1,000 words |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| k=2 m=0 | 1,566 | 98.3% | 99.2% | 50.3% | 49.9% | 17.6% (446) | 55.8% | 78.5% (615) | 48.3% / 79.6% | 8,858 |
| k=2 m=0, parts read alone | 1,566 | 98.3% | 99.2% | 50.3% | 49.9% | 18.4% (468) | 62.2% | 99.2% (615) | 51.8% / 79.6% | 16,523 |
| k=2 m=0 agree=3 | 1,990 | 97.7% | 99.0% | 63.5% | 62.9% | 14.4% (365) | 59.9% | 82.0% (1,060) | 52.1% / 79.6% | 8,685 |
| k=2 m=0 agree=3, parts read alone | 1,990 | 97.7% | 99.0% | 63.5% | 62.9% | 15.1% (383) | 67.4% | 98.7% (1,060) | 56.4% / 79.6% | 15,845 |

The whole streamed text never equals the per-message circuits concatenated (0 of 42 texts whose per-message circuits
are all valid), nor the labels concatenated (0 of 51): with 40-60 messages one difference is enough. Junctions: cut
1,267, rejected for disagreement 667, by the lookahead 296, by the margin 133, never a candidate 178 (k=2 m=0).
Messages read one by one equal their label in 79.6% here (fresh f was judged and labelled after the run; the labels
are the primary ones, variants not counted).

### Real long texts (no labels yet)

Every third file of `webmeet-dataset/syntax/train/general/long-texts/` as imported by 19:00 (22 texts, 1,408 to 12,127
words, 122,716 words: AMI meeting transcripts, DOCCI image descriptions, Dolly and OASST2 answers, Gutenberg, Simple
Wikipedia, Wikipedia, Wikinews), rows joined; no labels yet, so only the paragraph junctions (each row will get its own
circuit, so they are safe by construction) and the reader's own structure can be measured: [long-texts.md](long-texts.md).

| Setting | Cuts | Paragraph junctions found | Junctions crossed by a wire | ms / 1,000 words | Peak RSS | Parts: median / 90th percentile / longest (words) |
| --- | ---: | ---: | ---: | ---: | ---: | --- |
| k=2 m=0 | 2,541 | 31.1% | 44.2% (905 of 2,047) | 10,409 | 1.3 GB | 24 / 76 / 4,144 |
| k=2 m=0 agree=3 | 2,687 | 33.1% | 43.4% | 10,005 | 1.3 GB | |

- Every text is read at a flat 7-20 ms per word, including the 1,408-word text that fails when read whole.
- The pilot got stuck ("no legal move": rVSS's beam drops every hypothesis that moves stars for more than 12 moves
  without placing a word) in 9 of the 22 texts on the first pass; the wrapper now cuts at the best hypothesis' latest
  candidate (7 forced cuts) or, with none yet, reads that part greedily (12 parts), and all 22 texts are read.
- Real prose is much harder than joined commands: 933 of the 2,047 paragraph ends are never a candidate (the pilot is
  still inside a wire there), a wire crosses 44% of them, parts reach 4,144 words (a Wikipedia article read as one
  part), 155 parts have a schema-invalid circuit, and no whole text is schema-valid. rVSS was trained on short
  messages; these numbers are the case for training it on joined messages and long texts.

## What is missing

In rVSS (not changed here; each is a code change):
- **The atlas as read-only context.** The pilot reads only its own state: its view, its pointer, reopen and gather
  candidates. A previous part can be consulted only by putting its constellations into the state (done here,
  detached); a read-only memory of condensed stars that the view reads, without being candidates for structural
  moves, does not exist. With view 2 the condensed stars are not read at all.
- **Beacons in the pilot.** "No key waits" is implied by the empty stack; a pilot that knows which keys a closed
  clause still expects (an ellipsis or a pointer coming later) would let the candidate test say so directly.
- **An end-of-part signal.** The pilot learned that the end of the input closes everything; it never learned to close
  at a sentence end with more text in view. Training on joined messages (the junctions are safe by construction)
  would teach it, and would lower junction merges.
- **Agreement across a non-synchronous beam.** Hypotheses of the beam stand at different words; agreement is judged
  when all have passed the candidate. A word-synchronous beam (`sync`) would make the test cleaner.
- **Robustness:** "no legal move" (the beam drops every hypothesis that moves stars for more than 12 moves without
  placing a word) on one 1,408-word text read whole, in 9 of 22 real long texts streamed (handled by the wrapper with a
  forced cut or a greedy part), and once with the atlas in the state.

## brainVSS: what is missing and how to reuse the wrapper

E1 (`strategies/brainvss/e1/decode.py`) reads with rVSS's `core.State` and a word-synchronous beam (`Reader.step_word`),
so the same wrapper applies with three changes of the wrapper only:
1. **Candidate**: after the close gates at word s, the stack holds only the message and nothing is aside (E1 keeps
   held-aside stars as R_aside; none may wait).
2. **Lookahead**: E1 never reopens or points, so only a gather (a coordination opened later that takes a closed
   top-level star) or a claim can reach back across a cut; the test is the same set of moves, smaller. Agreement is
   simpler: E1's beam is word-synchronous.
3. **Part output**: E1 writes moves that `oracle2.mjs replay` turns into a circuit (`write.mjs`); a part's moves are
   replayed on the part's words, as here.
Missing in E1: reopen and point (4.4% of fresh-f labels need them; without them cross-cut references cannot even be
proposed), an atlas (the condensed kind stars of closed constellations are built but not kept as a memory the reader
consults), and an exposed per-hypothesis step API (`step_word` mutates hypotheses in place; the wrapper needs the
hypotheses after each word and the margin of each close). Plan: (a) a `step(H, s)` entry that returns the
hypotheses after word s with each close's margin; (b) `stream.py` gains a `--reader e1` backend with the candidate
and lookahead above; (c) the same measures on the same three sets, compared with rVSS.

## Files

| File | What |
| --- | --- |
| `tests/benchmark/syntax/longtext/gold-cuts.mjs` | safe and unsafe positions of a circuit, crossing kinds, concatenation, sub-circuits |
| `tests/longtext.test.mjs` | unit tests (hand-written circuits) |
| `tests/benchmark/syntax/longtext/make-texts.mjs` | the three sets (`files`, `sample`, `long`), with words, gaps and station posteriors |
| `tests/benchmark/syntax/longtext/stream.py` | the streaming wrapper (`--mode stream`), per-message reading (`separate`), whole text (`whole`) |
| `tests/benchmark/syntax/longtext/measure.mjs` | measures and tables |
| `tests/benchmark/syntax/longtext/run-grid.sh` | the dev grid in 3 processes |
| `tests/benchmark/syntax/longtext/bench-run.sh` | the long-text benchmark by concatenation on a run folder, one command |
| `files-dev-grid.*`, `files-test.*`, `whole.*`, `sample-fresh-f.*`, `long-texts.*` | the tables and per-text measures |
| `$SOP_NLU_LOCAL_DATA/longtext/` | texts, readings, logs |

Commands:

```sh
node --max-old-space-size=24000 tests/benchmark/syntax/longtext/make-texts.mjs files $SOP_NLU_LOCAL_DATA/longtext/files/texts.jsonl
bash tests/benchmark/syntax/longtext/run-grid.sh
python tests/benchmark/syntax/longtext/stream.py <texts> <out> --half test --configs "k=2,m=0;k=2,m=0,agree=3,alone=1"
python tests/benchmark/syntax/longtext/stream.py <texts> <out> --mode separate
node --max-old-space-size=24000 tests/benchmark/syntax/longtext/measure.mjs --texts <texts> --separate <sep> --runs <a,b> --out <prefix> --half test
bash tests/benchmark/syntax/longtext/bench-run.sh $SOP_NLU_RUNS/2026-11-28-syntax-benchmark-fresh-f $SOP_NLU_RUNS/2026-11-29-longtext-cuts/sample-fresh-f
```
