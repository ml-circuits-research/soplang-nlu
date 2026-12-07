[Home](../README.md) › [brainVSS](README.md) › Changes against the book

# brainVSS: what is changed against the book

This page: every place where brainVSS departs from the book ["Meaning as a Path"](https://scriptahub.com/books/meaning/as/a/path/bk-85adcf86fc264f11/en/full_content.html)
and its repository, with the evidence that justified the change, so the book can be revised. Kind: Reference.

The owner wrote the book; it aims at short texts and points a direction. On 2026-11-30 the owner pre-approved
improvements of its ideas when the data supports them and they stay in its spirit. Each change is listed here when
it lands, by the agent that made it.

## All departures at a glance (2026-12-05)

The installed model is c19 (model 19, with the contextual word-role channel; installed 2026-12-05 23:58). "In c19"
means the installed model uses the change.

| Change against the book | Status |
| --- | --- |
| Branching at closing and gathering (`--branch-atoms`) | option, not in the library default |
| Training records describe the live state (`--live`, records v4 and later) | in c19 |
| A wire may open after the last word (`--end-open`) | in c19 |
| Training and reading agree on every decision (records v6, parity test) | in c19 |
| A conjunct waits held aside for its coordination (`--held-conjuncts`) | in c19 |
| Valid circuits by construction (`--valid-rules 1`) | in c19 |
| Gates see the holder, the ancestor and two words ahead (E1c) | in c19 |
| Gates read wire stars (`--starread`, `--starread-lin`) | screened, not kept |
| Word categories from a learned station model, not a dictionary or tagger | in c19 |
| More word kinds (`--C 512`) | screened, no gain; 64 kept |
| Per-word key table (`--lex`) | in c19 |
| A learned row of kind scores per word (`--kind-lex`) | in c19 |
| Fixed whole-message stars (`--msg-star`) | tied, not kept |
| Learned attention over the message (`--kind-attn`); not vector-symbolic | in c19 |
| Loss terms weighted by their share (`--loss-share`) | in c19 |
| A retry that gathers repeated keys after the last word (`--end-gather`) | in the library, as a retry |
| A first reading chosen by a fitted ranker | built; not used by c19 |
| A turn read part by part; a list label tied by code | in the library |
| A contextual word-role tagger as an added input (`--ctx-role`); a neural tagger | in c19; owner's decision open |
| One small neural model for syntax hints, syntacticSegmenter, in place of the c19 tagger and the tiny cutter (owner decision 2026-12-06) | trained; brainVSS run c21 prepared, not run |
| Long texts cut by a separate model, pieces read, joined by code | experiment, not in the library |
| Training pieces with circuits cut from judged labels; "to" pieces written as commands | in c19's data |
| Fixed star tables left out of the reading file (slim model) | in the library; readings identical, not a design change |
| D = 1024 with blocks instead of D = 2048 | owner's decision of 2026-11-28; confirmed by the capacity check of 2026-12-04 |

Two points the owner should see:

- **Two parts are not vector-symbolic.** `--kind-attn` (attention heads over the message) and the c19 word-role tagger
  (a small transformer encoder) are standard neural parts beside the book's stars. They feed the word kinds; every
  decision is still made by the book's gates and route book.
- **The c19 tagger is a tagger.** The owner excluded dictionaries and taggers as category sources (2026-11-28). This
  one is not an outside tool: it is trained only on this project's own circuits and is saved inside the model. It
  still gives each word a category from its context, which is what the exclusion was about, so it needs the owner's
  decision. c19 was installed on 2026-12-05 23:58 on its measured gain while that decision is open. On 2026-12-06 the
  owner called a neural layer in front of brainVSS, whose hints the vector-symbolic reader then confirms,
  "interesting"; later that day the owner decided: one small neural model for syntax (syntacticSegmenter, below)
  replaces the tagger and the tiny cutter, its hints are only scores, and the exclusion is relaxed for a tagger
  learned only from the project's circuits.

## How to read a row

| Column | Meaning |
| --- | --- |
| Book | what the book (or its repository) does |
| brainVSS now | what brainVSS does instead |
| Why | the measured failure that motivated it, with exact counts |
| Evidence | the experiment and its result (paired, held-out), with the record's path |
| Status | proposed / landed / reverted |

## Changes

| Part | Book | brainVSS now | Why | Evidence | Status |
| --- | --- | --- | --- | --- | --- |
| (rows are added as changes land) | | | | | |
| Reading (E1's decoder) | the reader's few choices made at closing and gathering are single decisions: the close atoms (clause form, relation ambiguity), the conjuncts a coordination gathers and the keys of claimed held-aside stars | with `decode.py --branch-atoms` (E7b; off by default), these also branch like a word's key: the second clause form or the other ambiguity mark, and the second option of the most uncertain gather or claim decision, each when it is within the branching limit (4 nats) | on 400 dev messages, the accepted history left e7a's beam because the decoder never proposed the move in 134 (33.5%): the ambiguity atom 52, a coordination's gathers 19, a claim 12, a clause form 6 | full dev (1,288 messages, e7a): the forced accepted history is in the beam for 49.8% vs 42.2% (113 rescued, 16 lost); decoding time about 1.65×; `strategies/brainvss/e7b/README.md` | landed (option) |
| The state a gate or a key is trained on (E1's training records) | the book trains and reads one chart per sentence from the same walk; it has no wire that waits inside another one. E1, made recursive, described a wire in training by the label's final tree (the longest prefix of its final rows already members) and in reading by the live state | with `prep.py --live` (records v4; off by default) every record describes the wire asked, its holder and the wire below by their members as they stand at the decision, through `context.py` `live_members`, the function `decode.py` reads with: a conjunct waiting in its holder (at the key its coordination will take) is shown, with that key filled | a coordination that opens inside a clause or relation was read right at 3 of 111 words (rVSS 120 of 148) and in 1 of 153 messages (rVSS 73); on the same model and the same 153 "stay" decisions before such a coordination the gate is right 149 times with the training record and 11 times with the reader's own context; under teacher forcing those moves looked right 91-95% of the time (a leak: the missing conjunct told the answer) | `rootcause/context_check.py`: decisions whose members differ between record and reader 479 of 16,374 on v3, 0 on v4 (largest score difference 0.084); run `e1l-s1` (e1c + one epoch on v4) against the control `e1c-cont-s1`: fresh f, greedy: coordination words inside a wire read right 90 of 120 against 4 of 118, class B messages 50 against 1 of 153, grouping 1,673 against 1,592 of 2,581 (+3.1 points), exact circuits 55.8% against 53.2%; coordination at the message level 174 of 189 against 169 of 175; `strategies/brainvss/e1/ROOT-CAUSE.md` sections 4, 7, 9; `$SOP_NLU_LOCAL_DATA/brainvss/rootcause/context-check-e1c*.json` | landed (option `prep.py --live`; records v4 and run `e1l-s1` are the new base) |
| The end of the message (E1's walk) | the book ends the reading at the end of the sentence; E1's walk closes every wire after the last word and ends the message as soon as nothing is held aside, so no wire can open over the closed top wires | with `decode.py --end-open` (off by default) the open gate is asked at the message level after the last word even when nothing is held aside (end, or a coordination over the closed top wires), as the training records already do | 67 of the 2,581 fresh-f labels open a wire after the last word where the walk has ended the message (60 a coordination of top wires with no conjunction); E1c groups 0 of them right (rVSS 5) | measured on `e1c-s1`, fresh f, greedy: 0 of 2,592 readings change; the gate never chooses the coordination because at the message level it sees no members (the message level has no rows). Needed next: the message level described like a wire. `$SOP_NLU_LOCAL_DATA/brainvss/rootcause/decode/e1c-s1-fresh-f-b1eo-*`, `rootcause/support.py` | landed (option), no gain yet |
| Training and reading agree on every decision (E1's records v6) | the book trains and reads one chart per sentence with one walk; it does not say how a learned reader's training examples must match its reading | with `prep.py --parity2` (records v6; off by default) the records are written only where the reader asks a gate, over the options it allows, with one set of legality rules (`context.py`) for both; after the last word the close gate is asked where a coordination could still open; a single-valued key may hold conjuncts waiting for their coordination; closed stars' kinds as they stood when they closed; the station posteriors rounded alike. A standing test (`rootcause/parity_check.py`, `tests/brainvss-e1-parity.test.mjs`) replays the records through the reader's own code and its real loop | Astra and Sol listed eight places where training and reading compute different things (REVIEW-PACK section 4, items 5-12); the first such repair (live records, v4) gave +3.7 dev grouping | 1,000 fresh-f messages, v5 against v6: context fields differing 3,731 → 0, decision scores differing by more than 0.05 549 → 0 (largest 6.1 → 0.001), legal options differing 40,884 → 0; labels the reader's rules can replay: dev 87.6% (no reopen/point) / 96.5% (v5) / 98.9% (v6), fresh f 92.4 / 98.5 / 99.4%; `strategies/brainvss/e1/E1L.md` section 4, `$SOP_NLU_LOCAL_DATA/brainvss/e1/parity/` | landed (records v6, base E1v2; training not yet run) |
| A conjunct waiting for its coordination (E1's training records) | the book has no wire waiting inside another one | with `prep.py --held-conjuncts` (records v8; off by default) a conjunct that the oracle would park at its coordination's key, where that key does not take the conjunct's type (a clause or relation at complement or subject), waits held aside in its holder instead, as the reader can build it; the coordination gathers it from there. The final circuit is unchanged | 17 key records in 7 messages of records v7 had a gold key the key mask forbids (one gave a dev loss of 10,043); the reader could never take the label's step | 7 labels: reader's loop replays 0 → 7, forbidden gold keys 17 → 0, parity 0 differences; `strategies/brainvss/e1/rootcause/v7-forbidden-gold-keys.md` | landed (option; records v8) |
| Valid circuits by construction (E1's reader, job C, 2026-11-30) | the book's reader writes one chart per sentence; its schema constraints are checked after reading | with `--valid-rules 1` (`context.VALID`, used by both `prep.py` and `decode.py`, and kept in the model's arguments by `train.py`; off by default), the reader cannot build the states that end in invalid circuits: (1) a wire cannot close while a single-valued key holds two stars, for subject and ellipsis anywhere, for `to` outside a relation, and for any key after the last word (a coordination must gather them first); (2) an ellipsis points only to a clause that has a verb; (3) a coordination's conjuncts are of one type (the conjunct key is masked for a star of another type, and a gather keeps the type of its best pick) | records v6 let a second star wait at a single-valued key for its coordination, and in free reading the coordination sometimes never opened; the forced close after the last word did not check `can_close` | labels: no wire closes with a repeated subject or ellipsis, every repeated `to` sits on a relation and is reopened later (dev 20, training sample 214), every ellipsis points to a clause with a verb, no mixed conjuncts; reachability unchanged (dev 2,417/2,443, fresh f 2,565/2,581); e2-k5 on dev300 (the first 300 messages of dev500): invalid circuits 9 to 0, exact 49.33 to 49.67%, 1 fixed / 0 broken; parity 0 differences with the rule on both sides; records differ from v6 in 2 of 21,457 point-choice (POINTC) records (kept v6). `strategies/brainvss/e1/RUNS.md`, `rootcause/v6defects.py`, `reach_valid.py`, `invalid.mjs` | landed (level 1, applied at decoding; from e2-k7 the models carry it) |
| What the close and open gates see (E1c, 2026-11-29, on Astra's advice) | the book's gate is one number per word category; it does not look at the wire above | the gates also get (a) a summary of the top wire, of its holder (the wire that contains it) and of the next ancestor, (b) the next two words' kinds, and (c) **hypothetical votes**: the route book is asked how well the incoming word would fit in the top wire and in its holder, as a plain word or as the opener of a nominal, a relation or a clause (2 places x 4 cases = 8 runs); the gate reads only numbers from them (the best key's score, its margin, each drawing's best match). The word is not placed there; it is evidence for "stay in this wire or close it" | attachment: "on Monday" hangs on "meeting" or on "book"; the pair (opener, incoming word) cannot tell | E1c against an equal-training control: premature nominal closes -12%, missed -7%, fresh-f exact +2.4; all vote numbers removed: +61 close errors (of 829) and +103 open errors (of 444). Cost (profile of 2026-11-30, `strategies/brainvss/e1/SPEED.md`): half of the forward pass and 69% of the memory kept for learning | landed (E1c); being made cheaper with identical numbers |
| The gates' evidence (E1's close and open gates) | the book's gate is one number per word category; DESIGN made it a gate on the pair (opener, incoming star), E1's two pair memories G1, G2 (256-slot lookups over bound pair codes) | proposed, behind `train.py --starread P` (off by default): beside G1/G2 the gates also read wire stars as bundles, linearly, as rVSS reads its view: the open wire's kind-track star so far (Σ R_key ⊗ Zs(p_s − p_member) ⊗ kind, / √n) bound with its type, alone and with the incoming word's kind; the holder's star; the last closed wire's condensed star; scored against P prototype stars per gate output, part weights starting at 0 | 724 of 829 close errors fall where a G1/G2 lookup is diffuse; bound codes are near-orthogonal, so each combination is learned alone, while a star is a sum and similar wires share terms | screen at equal budget (470 steps from e1l-k3, v4): dev table close errors 852 vs 835, open 496 vs 517, key 478 vs 458, messages with every move right 1,157 vs 1,160; dev500 grouping 17 fixed / 14 broken (p = 0.72). Not a test: the part weights stayed at about 0.01 (with u = 0 the prototypes get no gradient). `strategies/brainvss/e1/E1S.md` | proposed; the zero-start linear readout is built (`train.py --starread-lin`, commit ad10b1a: step 0 reads as the init, its gradient is non-zero from the first step, parity 0 differences). Screened 2026-12-01 as v8a-srl: dev every move right 55.81% → 56.63%, a smaller gain than `--loss-share`; not continued, not in the installed model |
| Where word categories come from: the station model (B1, E1 and rVSS; since 2026-11-28) | the book does not discover categories: it takes each word's category from a dictionary or a tagger, and names "unknown category = broken key" as its limit | the owner excludes dictionaries and taggers, so the category is built from two learned sources. (1) A **station model**: a hidden Markov model (HMM) with 25 stations, learned without labels from raw text (its hand-written legend names only function words); for each word it gives probabilities over the stations. (2) The **kinds**: 64 kind stars learned with the reader; a word's kind is a soft cleanup of its window (word stars, the stations' probabilities, punctuation). The stations are an input of the kind, one step before the route book's drawings vote on a key: they are not a drawing. The alternative closer to the book is kinds from letters and neighbours only, with no station model | the owner's decision of 2026-11-28 (DESIGN.md, question 1): keep the stations, for a clean comparison with rVSS a19b, which had them. Until 2026-11-30 the station model was read straight from the folder of another reader (`strategies/hmm-rules`) and had been learned only from the WebMeet text: it does not know 10.5% of the words of the official sample | in a trained E1 the stations' weights in the kind window (2.1-2.4 for the word, about 1.2 for its neighbours) are larger than the word stars' (1.9 and 0.2-0.8). Not measured yet: the reader without stations; the reader with a station model learned from the general text (1.1% unknown words) | landed in B1/E1 from the start. Measured 2026-11-30 (two epochs from scratch): without stations every move right 981 → 770 and key errors +77%; the general-text station model did not help (950). Since 2026-12-03 a separate, versioned component shared with rVSS (`models/stations/webmeet-2026-11-27`, [Station model](../project/station-model.md)); every installed model uses it |
| The word kinds' number (E1's kinds, 2026-11-30) | the book's reader (a19b, B1) cleans each word up to one of 64 kind stars | with `train.py --C N --C2 N --CK N` (default 64, from scratch only) the numbers of word kinds, second-level kinds and constellation kinds can be raised | the owner suspects 64 is too few; on frozen e2-k5 every kind is used (effective 62.3 of 64), the posterior is soft (a word's reading spreads over about 38 kinds, median top probability 0.10), and a frequent word spreads over a median of 5.5 top kinds | from-scratch pair at equal budget (2026-11-30): 64 kinds 981 messages with every move right, 512 kinds 961 (`e1/RUNS.md`, e6-k2); `strategies/brainvss/e1/PLATEAU.md` | screened, no gain; the installed model keeps 64 kinds. The sharper kinds came instead from `--kind-lex` (below) |
| The key vote hears the word itself and the next word (E1's route book, 2026-11-30) | the route book's key vote (five drawings) reads a word only through its kind; the book has no drawing for the words that follow | with `train.py --look-lex` a sixth drawing, the lexical lookahead drawing: the word's fixed star and the next word's, each bound to a learned star of the wire type (zero at the start), join the vote; with `--lex N` instead, a learned table per word over the 9 word keys for the word and for the next word (words seen fewer than N times fall back to the kinds) | E1 makes 497 key errors on dev (rVSS at most 270 on fresh f); the next words' kinds add nothing (frozen probe 495-497), because the kind window gives the neighbouring words' stars almost no weight; the words' identities do | frozen probe on dev, fit on 8,000 training messages: table per word 497 → 432 (0.46 MB) or 444 (cutoff 5); drawing form 497 → 446 with 20,480 numbers (0.08 MB); words seen fewer than 5 times unchanged (27-29 of 27); parity tests 0 differences. Stage s1 (one epoch from e5-k2, 2026-11-30): `--lex 5` every move right 1,011 → 1,041, key errors -15%; with `--kind-lex 5` 1,097 (+86), key errors -25%; `--look-lex` (470-step screen) 1,198 → 1,213, within noise; `strategies/brainvss/e1/PLATEAU.md`, `e1/RUNS.md` | landed: `--lex 5` in every model since stage s1, including the installed c17ns; `--look-lex` not kept |
| A learned index of words and their roles (E1's kinds, 2026-11-30, the owner's form) | the book's reader cleans each word up to a kind star from its window alone (word stars, stations, gaps); a word has no learned entry of its own | with `train.py --kind-lex N` (off by default) each word seen at least N times has a learned row of C numbers, added to its kind scores before the softmax: `pi = softmax(beta_k * cos(window, K) + TK[word])`. The window still votes, so a word with several roles keeps them and the context picks. Rarer and unknown words share one row and fall back to the window. The table starts at zero, so a model continues from a checkpoint unchanged | the kinds are soft: a word spreads over about 38 of the 64 kinds and its top kind gets 0.10; the temperature `beta_k` does not move in training (30.0 at the start, 30.1-30.5 after 2 to 9 epochs). A kind star close to n random word stars has cosine about 1/sqrt(n) with each, so the cleanup alone cannot be sharp for a large category. Every decision reads a word only through its kind, while rVSS reads word stars directly and makes half the word-key errors (270 vs 579, fresh f, teacher forcing) | paired run from the stage's base, one epoch, against the same epoch without the flag (stage s1, 2026-11-30): dev messages with every move right 1,011 → 1,078 (+67 of 2,443), key errors -14%, closes and opens also fewer; `strategies/brainvss/e1/RUNS.md` (stage s1) | landed: `--kind-lex 5` in every model since stage s1, including the installed c17ns |
| Whole-message context for every word (E1's kinds) | a word's category comes from a window of neighbouring words; the book's star of the whole text is not read by the decisions | with `--msg-star` (off by default) each word's kind also hears three fixed stars of the whole message (the following words bound to their distance, the preceding words, the bundle of all words), read by learned maps that start at zero; one function for training and reading | the remaining errors depend on words after the decision (auxiliary or verb, verb or noun, compound ends, clause form), and they grow with message length (`e1/rootcause/k14-official-errors.md`) | CPU probes on v8a-ls, dev 5,612 messages: read into the decisions, no gain over a bias recalibration (close 1,575 -> 1,567-1,575, key 856 -> 867, bias alone 868); through the frozen kinds, worse (4,667 -> 4,745 record errors); `e1/RUNS.md`, "Whole-message context" | built, probe negative; GPU pair run 2026-12-02 (v8b-ms against v8b-ls): a tie on known verdicts; not continued, not in the installed model |
| Learned whole-message context for every word (E1's kinds) | a word's category comes from a window of neighbouring words; nothing learned reads the whole text | with `--kind-attn N` (off by default) each word's first-level kind distribution attends to the kind distributions of all words of its message (N learned heads, keys and queries from the kinds plus a learned bias per relative distance), and the result joins the word's kind scores through a map that starts at zero; one function for training and reading | the fixed whole-message stars of `--msg-star` predicted nothing beyond a bias; the remaining errors need which word comes after the decision and what lies between, which a learned attention can select | step 0 from v8a-ls reads exactly as v8a-ls; parity 0 differences (dev200, nvbench200) with random tables; 0.09 MB with 4 heads; no CPU time cost on 128 messages; `e1/RUNS.md`, "Learned whole-message context" | landed: v8b-ka (2026-12-02) a tie with its pair at one epoch; its continuations became the best line and every model since (the `ka` in c2 to c19). A second pass (`--kind-attn-passes 2`, 2026-12-03, from scratch) lost to c6 (official v1 88.69% against 90.12% greedy) and is not used |

## Changes since 2026-12-01

Each change in one table: what the book does, what brainVSS does now, why, the evidence, the status.

### Loss terms weighted by their share (`--loss-share`, 2026-12-01)

| Row | Content |
| --- | --- |
| Book | The book trains its reader by one loss; DESIGN sums the key, gate and per-wire terms, each with weight 1. |
| brainVSS now | Each loss term (key, close, open, gather, reopen, point ...) is weighted by its share of the batch's weighted records, as rVSS d20 trained. |
| Why | rVSS d20 read better than brainVSS k14 on the official sample; the loss weighting was hypothesis 2 of `e1/rootcause/rvss-d20-vs-k14.md`. |
| Evidence | v8a-ls against v8a (same start, one epoch): dev every move right 55.81% → 58.91%; official v1 known rejections 188 → 160. `e1/RUNS.md`. |
| Status | Landed; every model since v8a-ls. |

### A retry that gathers repeated keys after the last word (`--end-gather`, 2026-12-02)

| Row | Content |
| --- | --- |
| Book | The reading ends at the end of the sentence. |
| brainVSS now | When a reading ends with no finished path, the message is read again with `decode.py --end-gather`: after the last word, a coordination opened on a wire whose single-valued key holds several stars gathers them. |
| Why | Some messages, mostly long ones, ended with no valid reading. |
| Evidence | 25 of 263 official long texts had no greedy reading; the retry read 6 of them. On the official v1 sample it recovered one greedy circuit. `e1/SPEED.md`. |
| Status | Landed in the library as a retry only. |

### A first reading chosen by a fitted ranker (2026-12-03)

| Row | Content |
| --- | --- |
| Book | The reader returns its best path. |
| brainVSS now | Five weights fitted on the dev split pick the first reading among greedy and beam candidates: log-probability margin, greedy or not, number of wires, number of clauses, cosine of the circuit star with the beam's mixed star. |
| Why | The best beam candidate is right far more often than greedy (c7 dev 73.0% against 59.6%). |
| Evidence | c7: official v1 first reading 1,446 against 1,444. c9: dev 1,673 against 1,657. `docs/results/2026-12-03-first-reading/`, `docs/results/2026-12-04-first-reading-c9/`. |
| Status | Built. Used only by models with a `first-reading.json` (c7, c9); c11 to c19 have none, so the installed c19 reads greedy first. |

### A turn read part by part; a list label tied by code (2026-12-03, 2026-12-04)

| Row | Content |
| --- | --- |
| Book | The book reads one sentence at a time; it does not say how a text is cut. |
| brainVSS now | `lib/segmented-reader.mjs` cuts a turn into sentences, list items and literal blocks by shape rules, reads each, and concatenates the circuits. A list label ("1.", "A.", "b)") left as its own part joins the next part, and code writes the label as a nominal tied to the item by a relation. The model does not read the label. |
| Why | Whole turns read as one message: 30.0% GOAL on official v2. Label parts read alone were rejected about 430 times as "tied to nothing". |
| Evidence | Public prompts 33.7% → 39.3% with part-by-part reading. Official v3 real pieces with the label tie: c9 52.9% → 59.9%, c11 59.5% → 65.9%. |
| Status | Landed in the library, for every reader. |

### A contextual word-role tagger as an added input (`--ctx-role`, 2026-12-05)

| Row | Content |
| --- | --- |
| Book | A word's category comes from a dictionary or a tagger ("unknown category = broken key"); brainVSS replaced that by the station model, the 7-word window, the per-word row and attention. |
| brainVSS now | A small transformer encoder (8.7 M parameters, 17.7 MB), trained on this project's circuits, gives each word 14 role probabilities (wire type and key, and a verb's clause form) and the probability that it starts a value. These 15 numbers join the word's kind scores and the word-key scores through maps that start at zero. The static tables stay. In training each text's channel comes from a tagger that never saw it (two halves by text hash). |
| Why | Hand-reading 150 rejected c17ns pieces: 83% of errors are decidable from the 3 words around them; word category in this place and clause form are about 37%. The per-word row is the same in every sentence. |
| Evidence | Tag accuracy on held-out text 97.9% (training pool), 94.8% (real segments); parity test 0 differences. c19 (c17ns's recipe plus this flag) against c17ns on official v3: NLU 91.0% → 91.6%, real pieces 70.6% → 73.1%, normal text 71.2% → 74.7%, turns 46.1% → 50.6%; wrong clause (L1) 467 → 326; worse: non-prose 58.3% → 43.6%, left untied (L6) 18 → 45. `docs/results/2026-12-05-c19-ctx-role/`, `docs/results/2026-12-05-c17ns-diagnosis/`, commit 56ba9b6. |
| Status | Landed in c19, installed 2026-12-05 23:58. The owner's decision on the tagger exclusion is still open (see the points above). |

### One small neural model for syntax hints: syntacticSegmenter (owner decision 2026-12-06)

| Row | Content |
| --- | --- |
| Book | A word's category comes from a dictionary or a tagger. On 2026-11-28 the owner excluded dictionaries and taggers as category sources for brainVSS; c19 added a tagger trained only on the project's circuits while that question was open. |
| Owner decision | 2026-12-06: build one small neural model for syntax, syntacticSegmenter, that replaces the c19 word-role tagger and the tiny clause cutter and gives deeper hints. Its outputs are only scores for the readers: brainVSS builds and validates the circuit, rVSS agreement can raise confidence, and the model never decides a circuit alone. This relaxes the 2026-11-28 tagger exclusion for a tagger learned only from the project's own circuits (no outside tool, no outside labels). |
| brainVSS now | A shared transformer encoder (6 layers, width 192; 9.5 M parameters, 19.3 MB) with heads for: word role and value start (the c19 channel, same 15 numbers), the clause cut with attachments (the tiny cutter's task), noun-phrase boundaries, how each wire is pointed to (subject, complement, relation end, conjunct), and the two wires each linking word ties. Every label is computed by code from the gold circuits of `syntax/train/`. The checkpoint keeps the ctxrole interface, so brainVSS uses it with `--ctx-role <segmenter folder>`; two fold models (split by text hash) give each training message a channel from a model that never saw it, as in c19. |
| Why | One model instead of two (the c19 tagger 17.7 MB, the cutter 5.6 MB), sharing what both learn; deeper hints for the errors the c17ns diagnosis names (noun-phrase split and merge, attachment, clause form). |
| Evidence | Held out (the other fold, 5,000 messages per group): word role on real segments 95.5% against the c19 tagger's 94.7-94.8% on the same messages, equal on the training pool (97.9%) and real-segment pieces (94.6-94.8%). Cut head against the tiny cutter on the same held-out rows: exact cut 86.2/85.5% against 84.1/84.0%; on its own test split see the results page. Per-word labels rebuild 93.8% of gold circuits exactly. `docs/results/2026-12-06-syntactic-segmenter/`. |
| Status | Trained (folds f0, f1). brainVSS run c21 (the c20 recipe with the segmenter in place of the tagger) prepared, not run; the long-text chain can use its cut head (`strategies/cutter/e2e.mjs --segmenter`). |

### Long texts cut by a separate model, pieces read, joined by code (2026-12-05)

| Row | Content |
| --- | --- |
| Book | The book aims at short texts. DESIGN's route for long texts is B0: wires condensed into blocks up to one text star. |
| brainVSS now | Experiment: a separate tiny cutter (a 5.4 MB transformer) cuts a long text into clause pieces and names each piece's attach word; brainVSS reads each piece; code joins the circuits. B0 still reads back a text's own circuit. |
| Why | Whole-message accuracy collapses with length although per-move accuracy holds; long real sentences hold constructions not seen in training. |
| Evidence | 50 long texts, strict judge: brainVSS whole 22% (lenient judge), tiny cutter + c17ns merged to 20 words 36%, Gemini cut + c14 42%. [Long texts](long-texts.md). |
| Status | Experiment in `strategies/cutter/` and `strategies/cut-then-read/`; not in the library. |

### Training pieces with circuits cut from judged labels (records v16ns, v16, v17)

| Row | Content |
| --- | --- |
| Book | The book's repository trains on whole sentences. |
| brainVSS now | Clause pieces of real segments, each with the part of the segment's judged circuit that falls inside it, are added to training. A piece with no clause becomes a `fragment` clause; a piece opened by "to" with no subject is written as a command, because read alone it is one. The join sets it back to nonfinite. |
| Why | End to end, brainVSS misread pieces (clauses without subject, imperatives) because it had never seen text cut this way. |
| Evidence | c17ns (with 27,804 pieces) against c14: NLU 90.5% → 91.0%, real pieces 69.0% → 70.6%. [Real-text data](real-text-data.md). |
| Status | In the installed model's data (c17ns and c19). The "to" convention holds only for training pieces, never for whole texts. |

## Root-cause findings that drive the changes (2026-11-30)

Sources: `strategies/brainvss/e1/ROOT-CAUSE.md` (Fable agent), `ASTRA-ROOT-CAUSE.md`, `SOL-ROOT-CAUSE.md`,
`OPUS-ROOT-CAUSE.md`, `strategies/brainvss/e7b/README.md`.

| Finding | Counts (fresh f, 2,581 messages) |
| --- | --- |
| The gap to rVSS is grouping: when wires open and close | whole skeleton right E1c 1,550 vs rVSS 1,898 (gap 348); first divergence a wrong number of closes 672 vs 407 |
| Gates were trained on a state the reader never sees (members from the label's final tree, not the live state) | coordination inside a clause or relation: 1 of 153 messages vs rVSS 73; same decision right 100% with the training context, 0% with the reader's (first 60 messages) |
| Moves the walk cannot make | reopen/point needed by 111 labels (rVSS reads 35); an open at the end of the message forbidden by the walk: 67 labels |
| Gate evidence comes from two 256-slot pair memories read by near-hard attention; the errors sit where the attention is diffuse, but this is not a capacity limit (Opus) | close error 5.4% when the memory attention is least sharp vs 0.3% when sharpest; 724 of 829 close errors where at least one memory is diffuse. With 1,024 slots, one epoch from e1c: 736 close errors vs 742 for the matched control (dev 837 vs 851); a linear readout of the same codes: 829 → 829 |
| More training is the measured lever (Opus) | one more epoch from e1c (`e1c-cont-s1`): close errors 829 → 742 and open errors 444 → 393 (teacher forcing); greedy exact 52.08% → 53.2%, grouping 60.79% → 62.15% on fresh f (dev 42.45% → 44.29%, 51.74% → 53.01%) |
| The close gate's missing information is not in the word kinds (Opus) | gold keys of the incoming word, opener and previous member, with their conjunctions, remove at most 44 of 824 close errors (residual probe); kinds give 94% of gold keys by a linear probe |
| An earlier wrong word key can bar a needed close | 78-80 nominals without a head whose close the declared constraint forbids. Relaxing the constraint at decoding (`decode.py --relax-head`) changes 0 of 2,443 dev decodes: the gate's beacon state ("head still empty") learned the same rule (Opus) |
| Training labels disagree on boundaries only a little, except whole multi-sentence messages (Opus) | minority boundary outcome within a 4-word pattern: judge 2.41%, spaCy 3.13%; one top wire over a multi-sentence message: 22% of judged, 5.5% of spaCy labels |
| With every gate decision right, brainVSS would group better than rVSS | oracle on all gates: grouping 86.4% vs base 60.5% (rVSS 73.5%), on 655 messages |

Next: [What works](experiments-working.md) · Up: [brainVSS](README.md)
