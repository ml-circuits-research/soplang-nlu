# brainVSS E1: the book's reader, made recursive

This page: what E1 is (the reader of "Meaning as a Path" and of the original repository, made recursive on brainVSS's
constellations), what is learned, every simplification, the commands, and the measures on fresh sample f against the
held-out rVSS. Kind: Reference. Read with [../PLAN.md](../PLAN.md), [../DESIGN.md](../DESIGN.md), [../README.md](../README.md).

## Root cause of the grouping errors, and the first repair (2026-11-30)

[ROOT-CAUSE.md](ROOT-CAUSE.md) has the diagnosis: where E1c loses against the held-out rVSS (348 messages of fresh f)
and why. In short: (1) the gates were trained on the label's final tree, in which a conjunct waiting in its holder is
not shown, while the reader shows it, so a coordination inside a clause or relation was read right at 3 of 111 words;
(2) the walk cannot make some moves (reopen, point, an open after the last word: 184 labels); (3) the remaining 236
messages are weaker single decisions at nominal boundaries. The repair of (1) is `prep.py --live` (records `v4`:
every context from the wire's members as they stand, through `context.py`, the function `decode.py` reads with). Run
`e1l-s1` (E1c plus one epoch on `v4`) against the control `e1c-cont-s1` (E1c plus one epoch on the old records), fresh
f, greedy: those coordination words 90 of 120 against 4 of 118, grouping 64.8% against 61.7%, exact circuits 55.8%
against 53.2% (rVSS 73.5% and 67.1 / 72.3%). Commands: `rootcause/night.sh`. The handover (what to run next) is section
9 of ROOT-CAUSE.md. Sections below describe E1 and E1c as they were before this repair.

## Parity check: training records against reading (standing test, 2026-11-30)

Run it after every change to `prep.py`, `decode.py`, `model.py`, `train.py` or `context.py`:
`node --test tests/brainvss-e1-parity.test.mjs` (200 dev messages, about 5 minutes, CPU). It writes records v6 for them
with the current code and runs `rootcause/parity_check.py`. Every record's state is handed to the reader's own code:
its context builder, and its real loop (`step_word`) forced to the label. The test fails on any difference in a context
field (above 0.005), a decision score (above 0.05), the legal options, or the kind and rank of the loop's decision.
The full check on a set: `parity_check.py <run> <records prefix> <labels.jsonl> <out.json> --rp --mwire --parity2
--forced --reach [--free N]`; `--reach` adds the share of labels the reader's rules can replay, `--free N` the silent
cuts of free reading. Results and what v6 fixed: [E1L.md](E1L.md) section 4; the run log: [RUNS.md](RUNS.md).

## E1c in one paragraph (2026-11-29, evening)

Following Codex gpt-6.2-astra's advice (section "E1c" below): giving the gates the holder, the next ancestor, the route
book's votes in top and holder and two words of lookahead (rank 1) **meets its success criterion but gains little**:
against a control with the same extra epoch, premature nominal closes −12% and missed −7% on dev, grouping +1.2 points on
dev and +2.7 on fresh f, exact +0.5 on dev and +2.4 on fresh f. The local softmax over structural alternatives (rank 2)
**makes the reader worse** in both forms tried (raw logits 22.3%, normalised 35.3% exact on dev, against 42.5%). The
coordination drawing (rank 3) does not change coordination. Best on dev, `e1cc`, reads fresh f at **53.1% (webmeet) /
55.7% (general) exact**, against 67.1% / 72.3% for the held-out rVSS.

## Bottom line (E1, first runs)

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

Where `e1b` goes wrong first in free running on the dev split (greedy, 2,443 messages; never fresh f). Correction (E1d,
`../e1d/README.md`): this decode has 983 exact messages, not 1,016; the rows below count its 1,460 failures less 5:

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


## E1c: the advice of Codex gpt-6.2-astra ([ASTRA-ADVICE.md](ASTRA-ADVICE.md)), step by step

Every step is measured on the dev split first (2,443 training messages never trained on; greedy decoding, `b1`), then on
fresh f; nothing was chosen on fresh f. Each step is fine-tuned for one epoch from the previous model, so each has a
control with the same extra epoch and no new part (`e1b-cont`: `e1b` plus one epoch). Records `v3` (prep.py with the
holder and ancestor columns). "Premature" = the close gate closes where the label stays; "missed" = it stays where the
label closes (teacher forcing; counts of wrong decisions / decisions).

**Step 1 (Astra's rank 1, `--stack`, run `e1c`): the gates see the stack.** For the constellation on top, its holder
and the next ancestor, a wire summary star `norm(R_type ⊗ T + R_opener ⊗ κ_o + R_last ⊗ κ_last + R_child ⊗ (κ_lastchild ⊗
R_key) + R_beacon ⊗ phase(Σ_empty R_key))` bound to a depth star; their sum, bound with the incoming word, is read by a
third gate memory (G3). Two more gate memories read the incoming word with the next one and the next two words' kinds
(G4, G5). The route book is run eight more times per gate decision: the incoming word placed in the top and in the
holder, as a word and as the opener of a nominal, relation or clause (its type star bound to its kind); each run's best
key log-probability, margin and each drawing's own best key are gate inputs (56 numbers, a linear map). New parameters
start at zero, so `e1c` starts as `e1b`. Moves, beam and B1's parts unchanged. 3,296,537 learned parameters (+792,210).
Batch 128 (256 ran out of the 0.4 GPU-memory cap). Decoder and training contexts were checked equal on gold moves
(`consistency.py`: open-gate logits differ by at most 0.0012).

**Step 2 (Astra's rank 2, `--joint`): a local softmax over the structural alternatives.** At every word, the gold path
competes with: staying in a constellation the gold path closed, placing directly where the gold path opened, closing one
more level, and opening a constellation of another type (or opening at all where the gold path places); an
alternative's score is its gate scores plus the word's key log-probability where it lands; B1's key cross-entropy and the
per-wire cosine stay as auxiliary losses; the gate decisions after the last word keep their cross-entropy.
- `e1cj` (raw gate logits as scores, as first written): **fails in free running** (dev 22.3% exact). Why: a softmax's
  logits are free up to a shift per decision, so a path with more open decisions collects arbitrary offsets; the local
  softmax constrains only the alternatives it sees (the virtual "open another type" alternatives stop at the open), while
  the decoder continues an opened path with more decisions. The trained model learned large offsets that make the
  decoder open far too often (premature closes under teacher forcing doubled: 1,003 against 490 on dev).
- `e1cjn` (`--joint-norm`: each gate decision scored by its local log-probability, bounded): decodes, but **worse than `e1c`**: dev exact 35.3%
  vs 42.5%, grouping 43.7% vs 51.7%; under teacher forcing premature nominal closes 629 vs 384 (dev). With the per-gate
  cross-entropy removed, decisions are supervised only through the alternatives the local softmax lists, and that set is
  incomplete (one extra level of closing, one level of staying, opens that stop at the open; none of the deeper or
  later competitors); the gates drift where no competitor is listed. Rank 2 as built does not pay; a version that keeps the
  per-gate cross-entropy beside the local softmax, or lists every legal continuation of the boundary, would be the next
  test. Whether it fixes the no-gate-loss variant (wrong opens get a cost) was not tested separately.

**Step 3 (Astra's rank 3, `--coord`, run `e1cc`, from `e1c`): a coordination drawing.** A gate memory (G6) reads the
latest closed child of the top (for a gather decision: the candidate) bound with the incoming (coordinating) word and the
next word. It does not help coordination: teacher-forced coordination decisions on dev 0.7955 both with and without it,
coordinations found exactly (conjuncts and holder) in free running 41.2% vs 40.4% on dev and 35.8% vs 35.9% on fresh f.
Its overall gains (below) match one more epoch (there is no `e1c` + one epoch control; `e1b-cont` shows what an epoch
gives). Rank 4 (the depth-addressed receiver score s(a, j)) was not built.

**Results** (teacher forcing on fresh f `ff` and dev; free running greedy `b1`; `results/compare-e1c.md`):

| measure | e1b-s1 | e1b-cont-s1 | e1c-s1 | e1cc-s1 | e1cj-s1 | e1cjn-s1 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| ff all | 0.9571 | 0.9599 | 0.963 | 0.9662 | 0.9541 | 0.9505 |
| ff close 2-3 | 0.9216 | 0.9259 | 0.9408 | 0.945 | 0.9453 | 0.9372 |
| ff open 8+ | 0.8375 | 0.8657 | 0.9081 | 0.9046 | 0.8057 | 0.8375 |
| ff coord | 0.8149 | 0.8185 | 0.8238 | 0.8274 | 0.8132 | 0.8132 |
| ff premature close nominal | 412/9212 | 387/9212 | 356/9212 | 296/9212 | 584/9212 | 633/9212 |
| ff missed close nominal | 288/6324 | 316/6324 | 247/6324 | 227/6324 | 250/6324 | 274/6324 |
| ff premature / missed (all types) | 538 / 433 | 513 / 450 | 461 / 368 | 396 / 322 | 994 / 321 | 1144 / 344 |
| dev all | 0.9554 | 0.958 | 0.9597 | 0.9629 | 0.9527 | 0.9491 |
| dev close 2-3 | 0.9237 | 0.9294 | 0.9311 | 0.9372 | 0.9315 | 0.9227 |
| dev open 8+ | 0.9041 | 0.9124 | 0.9207 | 0.9339 | 0.9008 | 0.8992 |
| dev coord | 0.7868 | 0.7905 | 0.7955 | 0.7955 | 0.7918 | 0.7818 |
| dev premature close nominal | 464/10701 | 435/10701 | 384/10701 | 354/10701 | 637/10701 | 629/10701 |
| dev missed close nominal | 305/6953 | 290/6953 | 269/6953 | 251/6953 | 269/6953 | 294/6953 |
| dev premature / missed (all types) | 584 / 488 | 545 / 460 | 490 / 412 | 449 / 380 | 1003 / 383 | 1119 / 399 |
| dev-b1 all exact / grouping | 40.2 / 49.3 | 42.0 / 50.5 | 42.5 / 51.7 | 43.8 / 53.1 | 22.3 / 25.9 | 35.3 / 43.7 |
| dev-b1 webmeet exact / grouping | 39.2 / 49.6 | 41.2 / 50.8 | 41.7 / 51.6 | 42.6 / 53.0 | 20.8 / 25.2 | 35.0 / 44.0 |
| dev-b1 general exact / grouping | 43.0 / 48.5 | 44.1 / 50.0 | 44.5 / 52.0 | 47.3 / 53.3 | 26.4 / 27.7 | 35.9 / 42.9 |
| dev-b1 coordinations exact | 38.28 | 39.03 | 40.4 | 41.15 | 20.95 | 34.91 |
| fresh-f-b1 all exact / grouping | 47.8 / 56.8 | 49.7 / 58.1 | 52.1 / 60.8 | 53.8 / 62.6 |  | 41.8 / 49.6 |
| fresh-f-b1 webmeet exact / grouping | 46.7 / 55.1 | 48.8 / 56.6 | 51.6 / 59.4 | 53.1 / 61.5 |  | 42.9 / 51.2 |
| fresh-f-b1 general exact / grouping | 50.7 / 61.2 | 52.1 / 62.3 | 53.4 / 64.6 | 55.7 / 65.5 |  | 38.9 / 45.1 |
| fresh-f-b1 coordinations exact | 35.41 | 34.52 | 35.94 | 35.77 |  | 31.32 |

On fresh f (greedy), valid circuits: `e1b-cont` 98.7% / 98.4%, `e1c` 97.6% / 99.1%, `e1cc` 95.5% / 98.4%, `e1cjn` 96.8% / 97.6%
(webmeet / general); two-reading rule with spaCy, label among the readings: `e1c` 82.8% / 91.0%, `e1cc` 82.8% / 90.6%
(single readings wrong 7.6% / 4.1%), held-out rVSS 86.8% / 92.3%. Chosen on dev: `e1cc` (43.8% exact) over `e1c`
(42.5%); its gain over `e1c` is within what one more epoch gave `e1b` (+1.8 exact on dev), and it writes more invalid
circuits on fresh-f webmeet (95.5%).

**Step 1 against its success criterion** (fewer premature nominal closes and better held-out grouping without more
missed closes), against the control `e1b-cont`: on dev, premature nominal closes 384 vs 435 (−12%) and missed 269 vs 290
(−7%); grouping exact 51.7% vs 50.5%, exact 42.5% vs 42.0%. On fresh f (measured after the choice): premature 356 vs 387,
missed 247 vs 316, grouping 60.8% vs 58.1%, exact 52.1% vs 49.7% (webmeet 51.6% vs 48.8%, general 53.4% vs 52.1%);
teacher-forced close at 2-3 words 0.941 vs 0.926, open at 8+ words 0.908 vs 0.866. **The criterion is met, but the gain
is small**: about +1 point of grouping on dev and +2.5 on fresh f, so E1c stays far below the held-out rVSS (67.1% /
72.3% exact). Beam 8 with n-best on `e1c` (fresh f): exact 51.5% / 54.9%, grouping 59.0% / 64.8%, valid 98.2% / 99.0%;
two-reading rule with spaCy 82.9% / 91.1% (rVSS 86.8% / 92.3%), single readings wrong 4.8% / 4.0%, mean 1.50 / 1.46; 1-3
readings at delta 0.5: label among 56.8% / 59.3%, single readings wrong 34.2% / 34.9%, mean 1.39 / 1.29.


**E1c simplifications (none silent).**
- Holder-only and holder + lookahead were not trained apart (Astra asked for both): `e1c` has both, so their shares of the
  gain are unknown.
- Each step is a one-epoch fine-tune from the previous model, not a run from scratch. `e1c`, `e1cc` and `e1cjn` use
  batch 128 (256 ran out of memory under the GPU cap); the control `e1b-cont` uses 256.
- The route-book votes for a not-yet-built constellation use its type star bound to the opening word's kind
  (`T_τ ⊗ κ_s`) in place of a condensed constellation kind, which does not exist yet.
- The wire summaries use fixed role and depth stars; the drawings' weights are a learned linear map. There is no
  learned cleanup of the summaries.
- Rank 2's alternatives are the ones prep.py already lists for the soft receivers, plus the other open options at each
  open. They are not every legal continuation, and an open alternative stops at the open.
- Rank 3 has no "`e1c` + one epoch" control. Rank 4 (depth-addressed receiver scores, new moves) was not built.
- Not done: judged acceptability (Astra's section 4); oracle replay of where the gold path is lost; template-held-out
  slices.
- Fresh-f comparisons between steps are greedy (`b1`) because beam 8 with n-best takes about 2 hours per run with the
  stack features. Only `e1c` was also decoded with beam 8 and n-best (readings above).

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
E1_DATA=$SOP_NLU_LOCAL_DATA/brainvss/e1/v2 strategies/brainvss/e1/run.sh train e1b-s1 --epochs 2 --seed 1 --holder \
  --init $SOP_NLU_LOCAL_DATA/brainvss/e1/runs/e1-s1 --lr 0.005
strategies/brainvss/e1/run.sh decode e1b-s1 dev b1 --beam 1                    # CPU, 3 processes
strategies/brainvss/e1/run.sh decode e1b-s1 dev b8n --beam 8 --nbest 8 --branch 4
strategies/brainvss/e1/run.sh decode e1b-s1 fresh-f b8n --beam 8 --nbest 8 --branch 4      # (the same for e1-s1)
node strategies/brainvss/e1/readings.mjs $SOP_NLU_LOCAL_DATA/brainvss/e1/decode/e1b-s1-fresh-f-b8n-decoded.jsonl out.json \
  --spacy $SOP_NLU_RUNS/2026-11-28-syntax-benchmark-fresh-f/spacy.jsonl --deltas 0,0.5        # readings with spaCy added
/home/salboaie/nlp-venv/bin/python strategies/brainvss/e1/summarize.py $SOP_NLU_LOCAL_DATA/brainvss/e1/runs/e1-s1   # TF decisions vs rVSS
```

`$SOP_NLU_LOCAL_DATA/brainvss/e1/` holds the records written before the holder code was added to the close-atom records (used
by `e1-s1`, `e1-s2`, `e1-nogate-s1`, which ignore it) and `v2/` the records written after (used by `e1b`); `run.sh prep`
now writes the `v2` form, usable by every run. The runs above were queued through a frozen copy of `run.sh`
(`$SOP_NLU_LOCAL_DATA/brainvss/e1/run-frozen.sh`), so that editing the script could not change a queued run.

| File | What |
| --- | --- |
| `prep.py` | the decision records (teacher forcing), soft-receiver terms, per-move requirements; the dev split |
| `model.py` | the model: kinds, route book, gates, forms; the training batch |
| `train.py` | losses, training, decisions under teacher forcing (dev split and fresh f) |
| `decode.py` | free running with a beam; n-best for the 1-3 readings |
| `write.mjs` | moves → circuits (oracle2 replay), validity, exact against the labels |
| `measure.py` | grouping, keys, places; with the two-reading rule of `../b3/two-readings.mjs` |
| `readings.mjs` | 1-3 readings from the reader's scores, per delta |
| `compare.py`, `consistency.py` | E1c's per-step table; decoder contexts checked against training records on gold moves |
| `devset.py`, `summarize.py`, `run.sh` | dev inputs; the teacher-forcing table against rVSS; every command |
