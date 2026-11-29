# brainVSS E1: the book's reader, made recursive

This page: what E1 is (the reader of "Meaning as a Path" and of the original repository, made recursive on brainVSS's
constellations), what is learned, every simplification, the commands, and the measures on fresh sample f against the
held-out rVSS. Kind: Reference. Read with [../PLAN.md](../PLAN.md), [../DESIGN.md](../DESIGN.md), [../README.md](../README.md).

## Bottom line

On fresh f (texts held out of every brainVSS training), the reader **as the book describes it, made recursive,
works end to end but reads far worse than the held-out rVSS**: 47.7% exact on webmeet and 52.7% on general (`e1b`, the
setting chosen on the dev split), against 67.1% and 72.3% for the held-out rVSS on the same texts and the same labels.
Valid circuits 98.9%. Under teacher forcing its decisions are right 95.7% of the time against 98.0% for the held-out
rVSS (2.3 points per decision, which compound over a message). Its 1-3 readings from its own margins do not reach the
owner's operating point (single readings wrong ≤ ~2%): at the dev-chosen delta (mean 1.35 readings) the label is among
them in 51-57% of messages. With spaCy as the second reading (the two-reading rule), it holds the label in 82.0%
(webmeet) / 90.3% (general) of messages, against 86.8% / 92.3% with the held-out rVSS. Without the gate losses (DESIGN's
B4) the gates learn something from the cosine alone (close 88%) but the open gate learns to open far too often
(right on 69% of the words that open nothing): 6% of messages have every decision right, unusable as a reader.

## Results on fresh f

Fresh sample f: 2,592 texts (webmeet 1,892, general 700), every one with a label (labels read on 2026-11-29); 2,581
have labels the oracle can turn into moves (grouping and keys are counted on those). All E1 numbers are free running
(beam 8, n-best 8, branching within 4 nats), decoded on the CPU. The held-out rVSS (`../b3/`, a19b's recipe without
the fresh-f texts, epoch 8, `rvss-nf.jsonl`) is measured again here against the same labels (`results/rvss-nf-two-readings-same-labels.json`;
the README of B3 reported 67.4 / 72.3 with the labels of 2026-11-28).

**One reading** (`results/*-fresh-f-b8n-measure.json`):

| Reader | Area | Valid | Exact circuit | Grouping exact | Grouping with types | Word keys right | Word places right | Messages with every word place right |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| E1 `e1b` (chosen on dev) | webmeet | 98.9% | **47.7%** | 55.1% | 55.0% | 95.3% | 80.0% | 55.0% |
| | general | 98.9% | **52.7%** | 62.9% | 62.5% | 94.1% | 84.5% | 60.2% |
| E1 `e1-s1` (2 epochs, as first designed) | webmeet | 98.6% | 43.8% | 52.7% | 52.7% | 94.2% | 77.8% | 51.6% |
| | general | 98.1% | 44.6% | 54.6% | 54.4% | 92.2% | 80.3% | 50.7% |
| held-out rVSS (epoch 8) | webmeet | | **67.1%** | | | | | |
| | general | | **72.3%** | | | | | |
| spaCy | webmeet / general | | 77.7% / 87.6% | | | | | |

(Grouping exact: the multiset of the wires' word sets, each wire's set the words of its subtree, as B3c. Word places:
the same key in a wire with the same word set. The held-out rVSS's grouping and keys are not computed: its outputs are
circuits, not moves.)

**The two-reading rule** (one reading when spaCy's circuit and the reader's have the same normal-form core, else both;
`../b3/two-readings.mjs`):

| Reader with spaCy | Area | Label among the readings | Single readings wrong | Mean readings |
| --- | --- | ---: | ---: | ---: |
| E1 `e1b` | webmeet | 82.0% | 4.5% | 1.54 |
| | general | 90.3% | 4.3% | 1.47 |
| E1 `e1-s1` | webmeet | 81.2% | 4.9% | 1.57 |
| | general | 89.7% | 3.5% | 1.55 |
| held-out rVSS | webmeet | **86.8%** | 5.5% | 1.38 |
| | general | **92.3%** | 4.4% | 1.29 |

**1-3 readings from the reader's own scores** (owner's addition; `readings.mjs`): every distinct valid circuit of the
final beam whose total log-score is within delta of the best, at most 3. Delta chosen on the dev split (2,443 training
messages never trained on): the largest delta with mean readings ≤ 1.4 is **0.5** (dev: label among 44.2%, single
readings wrong 47.4%, mean 1.35); no delta reaches single readings wrong ≤ 2% on dev (8.2% at delta 4, with 2.72
readings). On fresh f (`results/e1b-s1-fresh-f-b8n-readings.json`):

| E1 `e1b`, delta | Area | Label among the readings | Single readings wrong | Mean readings |
| --- | --- | ---: | ---: | ---: |
| 0 (one reading) | webmeet / general | 47.7% / 52.7% | 52.2% / 47.2% | 1.00 / 1.00 |
| **0.5 (chosen on dev)** | webmeet | **51.3%** | 39.4% | 1.36 |
| | general | **56.9%** | 36.1% | 1.34 |
| 2 | webmeet / general | 57.3% / 62.1% | 11.6% / 16.7% | 2.14 / 2.04 |
| 4 | webmeet / general | 58.5% / 64.4% | 2.8% / 10.0% | 2.64 / 2.65 |
| 0.5, with spaCy's circuit added (not chosen on dev: spaCy has no dev circuits) | webmeet | 82.9% | 3.0% | 1.79 |
| | general | 90.6% | 2.8% | 1.74 |

The reader's margins are informative (the label enters the readings as delta grows, and single readings get more
reliable) but they are not sharp enough: where the reader is sure it is still often wrong, so the margins alone cannot
give few readings with almost no wrong single ones. Not re-ranked by B2 (not built).

**Decisions under teacher forcing** on the 66,844 gold moves of fresh f, counted as rVSS counts them (a move is right
when every E1 record it needs is right: e.g. a gold place needs the close gate's "stay", the open gate's "nothing" and
the key; a gold open needs the type and, when that constellation closes, its place in the holder; a gold close its gate
and its atoms). Full table: `results/teacher-forcing.md`.

| Decision | n | rVSS control (2 epochs) | held-out rVSS (8 epochs) | E1 `e1-s1` / `e1-s2` (2 epochs, two seeds) | E1 `e1b` (4 epochs) | E1 no gate losses |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| all | 66,844 | 0.9771 | 0.9800 | 0.9479 / 0.9457 | **0.9571** | 0.8194 |
| place | 27,232 | 0.9878 | 0.9901 | 0.9665 / 0.9639 | 0.9739 | 0.7334 |
| close, all | 18,822 | 0.9723 | 0.9752 | 0.9376 / 0.9380 | 0.9473 | 0.8374 |
| close at 2-3 words | 4,222 | 0.9522 | 0.9555 | 0.9083 / 0.9109 | 0.9216 | 0.6852 |
| open, all | 18,164 | 0.9683 | 0.9713 | 0.9387 / 0.9349 | 0.9503 | 0.9219 |
| open at 8+ words | 566 | 0.8763 | 0.8887 | 0.8057 / 0.7650 | 0.8375 | 0.8516 |
| claim | 1,932 | 0.9902 | 0.9943 | 0.9783 / 0.9777 | 0.9845 | 0.9731 |
| coordination | 562 | 0.9235 | 0.9235 | 0.8114 / 0.7883 | 0.8149 | 0.7349 |
| reopen, point | 132 | 0.73 | 0.79 | 0 (not built) | 0 | 0 |

The gate decisions alone (E1's own records, `e1b`): close gate right on 97.2% of the 34,636 tests (95.8% where the
gold closes, 97.8% where it stays), open gate on 98.8% of 48,539 (99.6% where nothing opens, 97.5% where something
opens, type included), a closed constellation's place or aside 99.4%, claims 97.9%, close atoms 94.0%. Messages with
every move right under teacher forcing: 48.6% (`e1-s1` 43.8%). Mean per-wire cosine 0.77 (`e1-s1` 0.55; B1 0.63).

**Without the gate losses** (`e1-nogate-s1`, DESIGN's B4): the cosine alone teaches the close gate to 88.0% (76.5%
where the gold closes) and the open gate to open: right on 98.5% of the words that open something but on only 69.0% of
the words that open nothing. Why: in the soft receivers a word wrongly opening a new constellation only lowers the
weight of its gold term; it adds no wrong term anywhere (a constellation that does not exist in the label has no
`C*` to be compared with), so opening is cheap for the cosine. The book's gates emerged in its repository where every
word lands in one chart; with one constellation per wire, "open" needs a cost the per-wire cosine does not give.

## Why the book's reader falls short here, with evidence

Where `e1b` goes wrong first in free running on the dev split (greedy, 2,443 messages, 1,016 exact; never fresh f):

| First wrong decision | Messages |
| --- | ---: |
| close gate closes where the label stays and opens a new constellation (mostly: a relation that should hang on the nominal before it) | 321 |
| a word's key | 270 |
| close gate stays (and opens inside) where the label closes (the converse attachment) | 191 |
| relation ambiguity (`attachment=ambiguous`) | 185 |
| type of a new constellation | 122 |
| where a closed constellation goes (key or aside) | 89 |
| open gate opens where the label places, or the converse | 88 |
| the label needs reopen or point (not built) | 59 |
| clause form | 31 |
| claim | 24 |
| other | 75 |

1. **Attachment is the main loss, and the book's gate cannot see what decides it.** Half of the first errors are the
   choice between closing a nominal before a relation or keeping it open (whether "on Monday" hangs on "meeting" or on
   "book"), plus its ambiguity mark. The book's gate is a number per word kind; DESIGN made it a gate on the pair
   (opener, incoming star). E1 gives it the pairs (opener, incoming) and (previous member, incoming) and the beacon
   state of the tested constellation, but not the holder (the verb of the clause around the nominal) nor the words
   after the incoming one beyond the kind window. rVSS's pilot sees the parent, the stack, the last closed constellation
   and the stars held aside as parts of its view, and is 3.4 to 3.8 points better on closes at 2-7 words (held-out rVSS against `e1b`).
2. **Not exposure bias.** On the dev split 42.0% of messages have every decision right under teacher forcing and 40.9%
   are exact in free running (fresh f: 48.6% and 49.0%): the reader loses little to its own earlier errors; it loses
   on the single decisions (2.3 points per decision below rVSS), which compound over the ~26 decisions of a message.
3. **Without gate losses the cosine does not price "open"** (above): DESIGN's soft receivers reach the gates, but the
   per-wire cosine has no term for a constellation the label does not have.
4. **Reopen and point are outside the book's mechanism** (4.4% of the fresh-f labels need them).
5. **The keys themselves are fine**: word keys 95% right in free running, 97.4-98.0% under teacher forcing (B1 97.3%).

## Smoke test (CPU, `run.sh smoke`)

2,000 training messages, 320 steps of 64 messages, 3 threads, 433 s; teacher forcing on 512 fresh-f messages: 86.6% of
the moves right; 40 dev messages decoded with beam 4: 90% valid, 2.5% exact, word keys 79.5% (`results/smoke-*.json`).
The smoke test only checks that every part runs; the numbers above are from the GPU runs.

## Runs

| Run | What | Training |
| --- | --- | --- |
| `e1-s1` | the design, 2 epochs, seed 1 | 1,872 steps of 256 messages, 21 min on the GPU |
| `e1-s2` | the same, seed 2 (teacher forcing only) | 21 min |
| `e1-nogate-s1` | without gate losses (B4) | 22 min |
| `e1b-s1` | `e1-s1` fine-tuned 2 more epochs at lr 0.005 with the holder in the close-atom readout (records `v2`) | 22 min |

Choices made on the dev split only: `e1b` over `e1-s1` (dev exact greedy 40.2% vs 36.0%; beam 8 40.9% vs 36.8%), beam
8 over greedy (+0.7 to +0.8 on dev), delta 0.5. Decoding: 44 ms per message greedy, 343 ms median (687 mean) with beam 8
and n-best, one CPU thread per process. Data: 241,893 training messages (rVSS d19s without the 2,592 fresh-f texts,
exact and up to case and spaces), of which the dev split 2,443; 24.6 M decision records.

## What to try next

- **Give the gates the holder** (the parent constellation's opener and its condensed kind star, the last closed
  constellation): the dev errors say attachment decides most messages, and a gate per kind or per (opener, incoming)
  pair cannot see the verb a relation could hang on. That is a step away from the book (it becomes rVSS's view with B1's
  placement), so it should be stated as such.
- **Price "open" in the cosine** for B4: add the term of a word that wrongly opens to a pseudo-constellation compared
  with an empty target, or a margin against the gold wire's star, then measure whether openers emerge.
- Roll-in (as rVSS's M2c) is not a priority: teacher-forced and free-running results are within about a point.
- **Readings**: the margins rank alternatives but are not calibrated; a verifier re-rank (B2, ModernBERT) of the n-best,
  or E1's readings joined with spaCy's and rVSS's, is more promising than E1's margins alone.
- Reopen and point as two more moves, if the reader is kept.


## What the reader does

A probe walks the words left to right with an explicit stack of open constellations (rVSS's `core.State` and the
oracle's moves, imported, not changed). At every word s, and once after the last word:

| Step | Decision | How it is scored |
| --- | --- | --- |
| 1 | close gate of the constellation X on top (innermost first): close, or stay | the gate (below), on the context (X, s) |
| 1a | a closing X: its close atoms (clause form, relation ambiguity) | `form()`: X's condensed kind star, the next word's kind, the opener's kind, X's beacon state |
| 1b | a closing X: its place in the constellation below, or held aside | B1's route book: the condensed star of X placed in the one below (five drawings, vote, cleanup against the named key stars of its domain **and `R_aside`**) |
| 2 | open gate of s in the constellation on top: nothing, or a nominal, relation, clause or coordination | the gate (below) |
| 2a | a new constellation is offered every star held aside below it: claim (at a key) or leave aside | the route book with the backward drawing (the book's "placed when a beacon for its kind appears") |
| 2b | a new coordination: which closed stars it gathers | the gather gate |
| 3 | s placed in the constellation on top | the route book (B1): opener, pair, path, backward, beacon drawings, vote, cleanup |

After 2 the walk goes back to 1 (a constellation that only claimed may close at once, as the oracle's fragment clauses
do). After the last word closing is forced; the message level may still open a clause for stars held aside, or a
coordination. The key of a constellation in its holder is chosen when it closes (the placement of its condensed star)
and written back into its open move, so the oracle's `replay` writes the circuit (`write.mjs`), checked by
`validateSyntax`.

**The gates.** One output vector per context, read three ways (close; open as five options; gather):
`gates = W_kind · π_s` (one learned number per word kind and output: the book's gate per category, π_s the incoming
word's kind posterior) `+ G1(T_X ⊗ κ_o ⊗ ρ(κ_s) ⊗ Z_s^(p−a_X)) + G2(T_X ⊗ κ_prev ⊗ ρ(κ_s) ⊗ Z_s^(p−p_prev))`
(key-value memories over the pair codes (opener, incoming) and (previous member, incoming), 256 slots, values are gate
numbers: DESIGN's "gate on the pair (opener, incoming star)") `+ U · [X's empty keys, held-aside count, type of X, type of
s, the current word's kind, rank, clipped distances]` (the beacon state: which keys of X's domain are still empty).

**Training** (`train.py`, teacher forcing on the oracle's moves of the label): key cross-entropy of every placement
(words, closed constellations, claims, gathered conjuncts); per-wire `1 − cos(C̃_X, C*_X)` with `C*_X` B1's compile of
the label and `C̃_X` built from the voted addresses with **soft receivers** (each word's term in its gold constellation is
weighted by the probability of the gold gate decisions before it; terms in the constellations where other gate
decisions would have dropped it are added with the probability of that path, so the cosine reaches the gates); gate
losses from the oracle's opens and closes; form cross-entropy. `--no-gate-loss` (DESIGN's B4): the close gate and the
open-or-not part of the open gate learn only through the cosine.

## What is learned

All learned parts, 2,504,117 parameters in `e1-s1` (2,504,327 in `e1b`, whose close-atom readout also sees the holder);
nothing else is learned (word stars, gap stars, named key stars, type stars, positions, permutations are fixed):

| Part | Parameters | What |
| --- | ---: | --- |
| kinds | 131,098 | 64 kind stars, 64 second-level kind stars, window weights (words, station posteriors, punctuation), β |
| constellation kinds | 65,537 | 64 constellation-kind stars (the kind of a closed constellation, from its condensed kind-track star), β |
| route book | 1,776,465 | memories A (opener), B (pair), L (backward), 256 slots of key and value stars each; path keys θ_P (64 kinds), θ_PC (64 constellation kinds), θ_T (5 types); beacon (per type and key, 64 distance slots); the vote's weights (a linear map of kind, constellation kind, types); β |
| gates | 529,512 | two gate memories G1 (opener, incoming), G2 (previous member, incoming), 256 key stars each with 7 gate values; the linear part (per word kind, beacon state, held-aside count, types, current word's kind, rank, distances) |
| close atoms | 1,505 (1,715 in `e1b`) | a linear readout over 7 atoms (none, ambiguous, five clause forms) |

## Simplifications (none silent)

| Part of the book / DESIGN | In E1 |
| --- | --- |
| the moves of stars | rVSS's moves (open, place, close, claim, coord) through `core.State` and the oracle; **reopen and point are not built**: 114 of the 2,581 derivable fresh-f labels (4.4%) need one, so E1 cannot be exact on them (rVSS reads them at 64-87% under teacher forcing) |
| held aside: "a word with no beacon yet" | only constellations are held aside (the oracle's convention: a lone word before its holder is a one-word nominal); the decision is the route book's cleanup of the closed constellation over the holder's domain **plus `R_aside`**; it is claimed when a later constellation opens. All stars held below are offered to a new constellation at once, right after it opens; in decoding the claims are greedy (no branching) and a single-valued key (subject, to, ellipsis) takes at most one |
| backward drawing at a claim | as B1: active only in claim records; the claim is decided by the whole vote (all drawings with the backward one), not by the backward drawing alone |
| gate per category (one number per kind) | kept as a linear map of the word's kind posterior; **added**: two key-value memories over the pair codes (opener, incoming) and (previous member, incoming) with the distance bound in, the beacon state (empty keys of X), the number of stars held aside, the types of X and s, the current word's kind, clipped distances. The vote's margin and the drawings' agreement are **not** gate inputs (B3 measured them as receiver evidence: no gain) |
| one kind of frame | the open gate also chooses the type (nominal, relation, clause, coordination); the schema has four wire types |
| where a constellation goes | chosen when it closes (placement of its condensed star), written back into its open move; the oracle declares it at the open |
| closing after the last word | forced (not a gate decision). In 1,062 training messages (0.44%) the oracle opens a constellation after the last word while another could still close: the reader cannot follow those orders |
| coordination | the gather gate sees the closed stars of the constellation on top and the stars held in its entry; 198 training gathers (of 112,508 conjuncts) take a star held deeper and cannot be followed |
| close atoms | a linear readout (`form()`), not a VSA cleanup: clause form from the clause's condensed kind star, the next word's kind (which carries the punctuation after the clause), the opener's kind and the beacon state; relation ambiguity the same way (and, in `e1b`, with the holder's type and its last member's type, added after the dev split showed ambiguity as the main form error). The book reads "mood from a final '?'" as a rule; here punctuation is only evidence in the kinds |
| punctuation | the marks before and after each word are stars in the kind window (`e1:gap:<first 3 marks>`), and a pseudo-word `</s>` after the last word carries the final marks; added to B1's kinds |
| soft receivers (DESIGN 3.5) | only words; the alternatives of a word are the constellations the gold reading closed at that word (stay in it), the one where the gold reading opened a new one (place there), and one level below the gold stop (close one more); the state of that lower constellation is taken without the closed one placed in it (an approximation). Closed constellations keep their gold receiver (their key and aside choice is soft through the key cross-entropy, not through the cosine) |
| contexts | as they stand at each decision: members are the longest prefix of the constellation's final rows already members (B3's leak fix), origins and openers from the state at that moment |
| training | teacher forcing only (no roll-in): free running meets states it never trained on; all loss weights 1, not tuned |
| `--no-gate-loss` (B4) | the close gate and the open-or-not part of the open gate learn only through the cosine; the type of what opens keeps its cross-entropy, as do the gather gate and the forms |
| beacon | B1's `--beacon-raw` (the pull at its learned size), taken from B1 as fixed; B1 chose it partly on fresh-f numbers (stated as a mild reuse of fresh f in a design choice) |
| message-star cosine, negatives margin | not used (as B1) |
| decoding | word-synchronous beam; a decision branches only where its second option is within `--branch` nats of the best (top 2 per decision: close / stay, the open options, the key of a word, the key or aside of a closing constellation); forms, claims and gathers greedy; the schema's declared constraints (REFT, single-valued keys, a nominal closes with a head, a relation with a to, a coordination with two conjuncts of one type, a clause without a verb is a fragment and one with a verb is not) mask the options; at most 3 opens per word |
| 1-3 readings (owner's addition) | the distinct valid circuits of the final beam whose total log-score is within delta of the best, at most 3; delta chosen on the dev split. Not re-ranked by B2 (not built) |

## Commands

```sh
strategies/brainvss/e1/run.sh prep                 # records: train (241,893 messages; dev split 2,443), fresh f (2,581); dev inputs
strategies/brainvss/e1/run.sh smoke                # CPU smoke test (2,000 messages, 320 steps; 40 dev messages decoded)
strategies/brainvss/e1/run.sh train e1-s1 --epochs 2 --seed 1                  # GPU, through tools/gpu-run.sh
strategies/brainvss/e1/run.sh train e1-s2 --epochs 2 --seed 2
strategies/brainvss/e1/run.sh train e1-nogate-s1 --epochs 2 --seed 1 --no-gate-loss
E1_DATA=.local-data/brainvss/e1/v2 strategies/brainvss/e1/run.sh train e1b-s1 --epochs 2 --seed 1 --holder \
  --init .local-data/brainvss/e1/runs/e1-s1 --lr 0.005
strategies/brainvss/e1/run.sh decode e1b-s1 dev b1 --beam 1                    # CPU, 3 processes
strategies/brainvss/e1/run.sh decode e1b-s1 dev b8n --beam 8 --nbest 8 --branch 4
strategies/brainvss/e1/run.sh decode e1b-s1 fresh-f b8n --beam 8 --nbest 8 --branch 4      # (the same for e1-s1)
node strategies/brainvss/e1/readings.mjs .local-data/brainvss/e1/decode/e1b-s1-fresh-f-b8n-decoded.jsonl out.json \
  --spacy eval-results/2026-11-28-syntax-benchmark-fresh-f/spacy.jsonl --deltas 0,0.5        # readings with spaCy added
/home/salboaie/nlp-venv/bin/python strategies/brainvss/e1/summarize.py .local-data/brainvss/e1/runs/e1-s1   # TF decisions vs rVSS
```

`.local-data/brainvss/e1/` holds the records written before the holder code was added to the close-atom records (used
by `e1-s1`, `e1-s2`, `e1-nogate-s1`, which ignore it) and `v2/` the records written after (used by `e1b`); `run.sh prep`
now writes the `v2` form, usable by every run. The runs above were queued through a frozen copy of `run.sh`
(`.local-data/brainvss/e1/run-frozen.sh`), so that editing the script could not change a queued run.

| File | What |
| --- | --- |
| `prep.py` | the decision records (teacher forcing), soft-receiver terms, per-move requirements; the dev split |
| `model.py` | the model: kinds, route book, gates, forms; the training batch |
| `train.py` | losses, training, decisions under teacher forcing (dev split and fresh f) |
| `decode.py` | free running with a beam; n-best for the 1-3 readings |
| `write.mjs` | moves → circuits (oracle2 replay), validity, exact against the labels |
| `measure.py` | grouping, keys, places; with the two-reading rule of `../b3/two-readings.mjs` |
| `readings.mjs` | 1-3 readings from the reader's scores, per delta |
| `devset.py`, `summarize.py`, `run.sh` | dev inputs; the teacher-forcing table against rVSS; every command |
