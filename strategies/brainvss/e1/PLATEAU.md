# brainVSS E1: the plateau after records v6, checked

This page records why the close and open decisions inside the text stopped improving after records v6. It follows
[ASTRA-PLATEAU.md](ASTRA-PLATEAU.md), Codex Astra's review with its "Checked" section. It holds one code change (the
learning-rate groups) and three cheap CPU checks on frozen checkpoints. Kind: Reference (an experiment log), written
2026-11-30, following [RUN-PROTOCOL.md](RUN-PROTOCOL.md).

Short names used here:

| Name | Meaning |
| --- | --- |
| E1 | brainVSS's reader (the book's reader made recursive) |
| rVSS | the held-out recurrent VSS reader, the reference |
| e1l-k4, e2-k5, e2-k6 | the start of the E1v2 stage (trained on records v4); after one epoch on v6; after a second epoch ([RUNS.md](RUNS.md)) |
| records v6 | the training records of E1v2 (`prep.py --live --rp --mwire --parity2`) |
| dev | the 2,443 messages of the training set's dev split (never trained on) |
| teacher forcing | every decision taken on the label's own state, as train.py's evaluation does |
| in-text close error, first / later | a close decision inside the text that differs from the label; first: the first close decision at a word; later: a decision after a close at the same word (`closegroups.py`) |
| missed / premature | the label closes and the gate stays / the label stays and the gate closes |
| PLACE error | a word placed at a key other than the label's |
| phase table | a learned tensor that the model reads as angles through `polar()` (star tables, memory keys) |
| OneCycle | PyTorch's one-cycle learning-rate schedule: warm-up to a peak, then annealing; `pct_start` is the warm-up fraction |
| vote features | the stack gates' 56 inputs from the route book: the incoming word tried as a word and as the opener of a nominal, relation or clause, in the top wire X and in its holder H (8 trials), 7 numbers each |
| `sim` | the route book's match of the combined route address with each key star, Re(addr·R^H)/sqrt(D), before the temperature and the softmax |

## Job 1. Learning-rate groups as rVSS (code)

rVSS trains its phase tables at peak learning rate 0.02 and everything else at 0.005, in two Adam groups, with one
OneCycle schedule whose peaks are the groups' rates and pct_start 0.05. E1 trained everything at one rate: 0.01 from
scratch, 0.005 in every fine-tune.

The new train.py flags are `--lr-phase`, `--lr-scalar` and `--pct-start`. All three are off by default, and the code
path is then the old one. `E1.phase_params()` / `E1.scalar_params()` follow rVSS's rule: a tensor read through
`polar()` is a phase table. SPEED.md, section "Learning-rate groups", lists which tensor goes where and the proof.

- **The default is unchanged.** On 3 CPU training steps, one thread, the losses and the final parameters are
  bit-identical to the commit before.
- **Two groups at the old rate and warm-up are also bit-identical.**
- **The parity test passes.**
- **Commit and snapshot.** Commit f48656f; snapshot `$SOP_NLU_LOCAL_DATA/brainvss/e1/snap-1713363` (f48656f plus this page's
  tool).
- **One departure from the brief.** B1's memory values `A.V`, `B.V`, `Lm.V` are phase tables, so they are in the phase
  group. rVSS puts its own phase-valued memory values `SV` there too. Only the gate memories' values `G1.V` … `G5.V`
  are real numbers, and they go with the scalars.

rVSS's optimiser setup, for a from-scratch pair of e4-k2 (the same snapshot and flags, one difference):
`TRAIN_ARGS="--fast-real --fast-votes --valid-rules 1 --lr-phase 0.02 --lr-scalar 0.005 --pct-start 0.05"`.

## Job 2. Three checks on frozen checkpoints (CPU)

Tool: `rootcause/plateau.py`.

- **How the records are read.** The v6 training records are memory-mapped: the arrays are read in place, and only the
  messages asked for are gathered. The tool's derived indexes equal `Data`'s on the dev records. Peak memory is about
  4 GB per process, with batches of 16 messages.
- **The sets.** Dev is the dev split of the training records, the same records train.py evaluates. The training
  samples are fixed draws (seed 20261130) of 2,443 and of 8,000 training messages. e2-k5 saw all of them in its epoch.
- **The tool reproduces RUNS.md exactly.** e2-k5 in-text close errors 529 / 304, PLACE errors 497; e1l-k4 438 and e2-k6
  540 PLACE errors.
- **Files.** The per-record dumps and results are in `$SOP_NLU_LOCAL_DATA/brainvss/e1/plateau/`.

```sh
P=strategies/brainvss/e1/rootcause/plateau.py; R=$SOP_NLU_LOCAL_DATA/brainvss/e1/runs; O=$SOP_NLU_LOCAL_DATA/brainvss/e1/plateau
python $P dump $R/e2-k5 $O/e2-k5-dev.npz --set dev --feats --bs 16
python $P dump $R/e2-k5 $O/e2-k5-train.npz --set train --n 2443 --feats --bs 16
python $P groups $O/e2-k5-dev.npz $O/e2-k5-train.npz
python $P flips $O/e1l-k4-dev.npz $O/e2-k5-dev.npz $O/e2-k6-dev.npz
python $P probe $O/e2-k5-train8000.npz $O/e2-k5-dev.npz
```

### a. Training messages against dev (e2-k5)

| e2-k5, teacher forcing | dev (2,443) | training sample (2,443) |
| --- | --- | --- |
| In-text close errors, first: missed / premature / total | 226 / 303 / 529 | 238 / 279 / 517 |
| In-text close errors, later: missed / premature / total | 120 / 184 / 304 | 126 / 172 / 298 |
| In-text close errors, all (rate) | 833 of 25,310 (3.29%) | 815 of 25,520 (3.19%) |
| After the last word | 2 of 5,815 | 3 of 5,980 |
| PLACE errors (rate) | 497 of 29,379 (1.69%) | 479 of 29,629 (1.62%) |

Reading: the model makes as many close and PLACE errors on messages it trained on as on dev. The difference (18 close
errors) is within the noise of the counts (about ±29). The gates cannot fit what they see. E1 underfits; it does not
overfit.

### b. PLACE errors per key and the flips between checkpoints (v6 dev, 29,379 PLACE records)

| Gold key (n) | e1l-k4 | e2-k5 | e2-k6 |
| --- | ---: | ---: | ---: |
| dependent (8,021) | 158 | 184 | 207 |
| head (9,621) | 158 | 163 | 171 |
| verb (4,217) | 30 | 31 | 40 |
| auxiliary (692) | 29 | 35 | 40 |
| modifier (1,599) | 27 | 41 | 41 |
| discourse (600) | 32 | 38 | 35 |
| negation (35) | 4 | 4 | 6 |
| marker, conjunction | 0 | 1 | 0 |
| **all** | **438** | **497** | **540** |
| Wire type: nominal (17,642) / clause (7,139) / relation (3,872) / coordination (726) | 316 / 122 / 0 / 0 | 347 / 148 / 2 / 0 | 378 / 159 / 3 / 0 |

| Flips | right→wrong | wrong→right | In nominal wires | In clause wires | Commonest new wrong choices (gold → chosen) |
| --- | ---: | ---: | --- | --- | --- |
| e1l-k4 → e2-k5 | 150 | 91 | 98 / 67 | 50 / 24 | dependent→head 60, head→dependent 38, modifier→verb 12, auxiliary→verb 11 |
| e2-k5 → e2-k6 | 151 | 108 | 106 / 75 | 43 / 32 | dependent→head 60, head→dependent 46, verb→auxiliary 13, auxiliary→verb 9 |
| e1l-k4 → e2-k6 | 185 | 83 | 126 / 64 | 56 / 19 | dependent→head 79, head→dependent 47, auxiliary→verb 15, verb→auxiliary 14, modifier→verb 12 |

Reading: the rise from 438 to 540 has two parts.

- **About 60% is the head-or-dependent choice of a word inside a nominal wire** (dependent +49, head +13).
- **Most of the rest is the clause keys verb, auxiliary and modifier** (+35).

It is not a few rare keys. It is also not a degradation of every key: marker and conjunction stay at 0, and relation and
coordination wires stay near 0. Each epoch moves about 250 PLACE records across the boundary in both directions, for a
net 40 to 60 wrong. The shared head/dependent boundary of nominals swings, with a drift toward the wrong side. This
fits Astra's reading: training for the new v6 gate tasks moves shared kinds and route parameters, and the keys pay.

### c. Astra's frozen probe: the combined address's absolute match for the close gate

Setup:

- **Model.** Frozen e2-k5.
- **Correction.** A zero-start linear correction of the close logit (logit + w·f + b; w and b start at 0). Features are
  standardised; LBFGS fit with L2 1e-4.
- **Fit and score.** Fitted on the in-text CLOSE records of 8,000 training messages (84,110 records); in-text close
  errors counted on dev (25,310 records).
- **Variant (i).** The 56 vote features the gate already reads.
- **Variant (ii).** (i) plus, for each of the 8 trials (staying in the top wire X, moving to the holder H; as a word and
  as each opener type), the best legal absolute `sim` and a validity bit (16 features).
- **Extra variants (iii) and (iv).** (i) and (ii) with every feature taken once per top wire type, so a nominal top can
  weigh a feature differently from a clause top.

| Variant | Features | Dev in-text close errors: first / later / total | Nominal top | Training sample total (of 2,692) | Dev loss | Dev records fixed / broken against the frozen gate |
| --- | ---: | --- | ---: | ---: | ---: | --- |
| frozen e2-k5 | - | 529 / 304 / 833 | 570 | 2,692 | 0.08696 | - |
| (i) vote features | 56 | 527 / 305 / 832 | 569 | 2,691 | 0.08698 | 38 / 37 |
| (ii) + absolute matches | 72 | 526 / 303 / 829 | 565 | 2,685 | 0.08691 | 39 / 35 |
| (iii) = (i) per top type | 285 | 527 / 301 / 828 | 565 | 2,671 | 0.08704 | 55 / 50 |
| (iv) = (ii) per top type | 365 | 524 / 305 / 829 | 565 | 2,669 | 0.08711 | 58 / 54 |

"Nominal top" errors are the cases where "a relation opener in the top wire" has exactly one legal key, so the vote's
best and margin are constant (Astra's point). They are 570 of the 833.

Reading: (ii) does not beat (i). It removes 3 errors of 833, and 4 in the single-legal-key cases, all within noise.

- **The correction cannot even fit the training sample.** It removes 7 to 23 of 2,692 training errors.
- **Splitting by top type adds fit on train only.** Dev loss gets worse.
- **Where the information lacks.** The absolute match carries almost no linear evidence about these closes beyond what
  the gate already has, and the vote features none beyond what the trained gate already reads from them. A linear probe
  cannot rule out a nonlinear use, but the cheap test Astra set says not to build this change.

## What the three checks say together

1. **E1 underfits.** Training errors equal dev errors (a), and the close gate's own route-book inputs, absolute match
   included, cannot be recombined to fit the training closes better (c). The limit of the in-text closes sits upstream
   of the gate's readout: in what the kinds, pair codes and stack summaries encode, or in information the gate does not
   receive at all.
2. **The PLACE rise is a trade on shared parameters** (b): the nominal head/dependent boundary and the clause verb
   keys swing between epochs while total loss falls.
3. **The optimiser setup is a fair next test of the underfitting** (job 1). Phase tables at 4 times the scalars'
   rate, one schedule with a short warm-up, as rVSS: the from-scratch pair of e4-k2.
4. **Astra's section-5 gate change is dropped** on this evidence, as Astra itself advised if the frozen probe showed no
   gain.

## Where E1 loses to rVSS under teacher forcing, by decision (coordinator, 2026-11-30)

The same 2,581 fresh-f messages and the same count of decisions (rVSS's moves; `result.json`, "moves (as rVSS counts
decisions)" for E1's `e1l-k4` on records v4; `$SOP_NLU_LOCAL_DATA/brainvss/b3/runs/heldout-e8/by-decision.json` for the
held-out rVSS). Both read every decision on the label's own state.

| Decision | n | E1 wrong | rVSS wrong | E1's excess |
| --- | ---: | ---: | ---: | ---: |
| all | 66,844 | 2,182 | 1,339 | +843 |
| place (a word's key) | 27,232 | 579 | 270 | +309 |
| close inside the text (with its atoms) | 10,410 | 512 | 359 | +153 |
| close after the last word (with its atoms) | 8,412 | 213 | 107 | +106 |
| coordination opened | 562 | 127 | 43 | +84 |
| open | 18,164 | 595 | 521 | +74 |
| reopen and point | 132 | 132 | 28 | +104 |
| claim | 1,932 | 24 | 11 | +13 |

Reading, with E1's own record table of the same run: its pure key errors on words are 459 (PLACE records), against
at most 270 errors of any kind at rVSS's place moves; its close gate misses 347 of the 10,410 in-text closes, about
what rVSS gets wrong there atoms included (359); its close atoms (clause form, relation ambiguity) are wrong 387
times of 9,328, and after the last word every "close wrong" is an atom error (the close was forced). So under
teacher forcing **the largest excess is the word keys, then the close atoms**; the timing of in-text closes is about
level with rVSS. Reopen/point and coordinations were addressed by records v5/v6. In free reading a wrong head or
dependent key then blocks or allows a close (267 of E1c's 1,031 first grouping divergences follow one of its own
wrong keys; the key oracle alone gives +5.8 grouping), which is why the errors showed up as "grouping".
The route book's key vote sees the opener, the previous member, the path, the beacon and the kind window, but not
the next word; rVSS's pilot sees the kinds of the next four words at every decision. Head or dependent inside a
nominal is exactly the choice that depends on what follows.

## Word keys and close atoms: the lookahead (2026-11-30)

The question from the section above: does E1 lose the word keys and the close atoms because its key vote does not see
the next word? Frozen e2-k5, v6 records, teacher forcing, CPU only. Tool: `rootcause/lookahead.py` (commits 515290f and
9b13358). Dumps and results are in `$SOP_NLU_LOCAL_DATA/brainvss/e1/lookahead/`. Fits use the 8,000 training
messages of section c (97,878 PLACE records, 31,997 FORM records); errors are counted on dev (29,379 PLACE, 9,681 FORM).

Short names used here:

| Name | Meaning |
| --- | --- |
| p, p+1, p+2, p-1 | the word being placed, the next word, the one after it, the previous word |
| kind posterior | the 64 probabilities of a word's kinds (`pi`, B1's first level) |
| zero-start correction | a learned term added to the frozen model's logits, zero before fitting (as in section c) |
| form (a), form (b) | the two forms of per-word evidence the owner asked to compare (below) |

### Job 1. Where the errors are

| Decision (dev) | Errors | Largest groups |
| --- | ---: | --- |
| PLACE (a word's key) | 497 of 29,379 | nominal dependent→head 184, head→dependent 163; clause auxiliary→verb 33, modifier→verb 27, discourse→modifier 25, verb→auxiliary 16 |
| FORM (close atoms) | 453 of 9,681 | relation ambiguity 353 (ambiguous→none 249, none→ambiguous 104); clause form 100; 227 at the close after the last word, 226 inside the text |

- **The next word is almost always there.** Of the 497 PLACE errors, 17 sit on the last word (next word </s>); 480 have
  a next word. The head/dependent errors spread over many top kinds of p+1, with no cluster.
- **A lookup from the kinds does not decide them.** Map (wire type, top kind of p, top kind of p+1) to its majority
  gold key on the training sample. It is right on 155 of the frozen model's 469 seen errors, but wrong on 1,510 seen
  records overall, against the frozen model's 469. Adding p+2 or p-1 makes it worse.
- **The close atoms are mostly relation ambiguity**, not clause form. Their errors spread over the punctuation after
  the wire and the next word's kind.
- **rVSS's errors at place moves by (gold, predicted) were not split.** Its evaluator keeps only right/wrong per
  family, so the split would need a change to b3/train.py and a CPU run. Not cheap; skipped.

### Job 2. Probes (zero-start corrections, fit on training messages, errors on dev)

| Probe | Dev errors (frozen) | Training errors (frozen) |
| --- | --- | --- |
| a. key logits + kind posteriors of p+1 (per wire type) | 495 (497) | 1,688 (1,698) |
| + p+2 | 496 | 1,687 |
| + p-1 | 497 | 1,688 |
| + a crossed table (top kind of p x top kind of p+1, per wire type) | 497 | 1,676 |
| the same, long fit, light regularisation | 489 / 495 | 1,546 / 1,400 |
| the same fit on dev itself (a memorising bound) | 239 | - |
| b. form logits + kind of the word before the close | 457 (453) | 1,480 (1,480) |
| + first word of the wire | 457 | 1,485 |
| + punctuation after the wire, end flag | 459 | 1,478 |
| + last word member, word after next | 461 | 1,477 |

Reading:

- **The next words' kinds add nothing that generalises.** The corrections can fit (the dev-fitted bound reaches 239),
  but what they fit on training messages does not transfer. The kind-addressed lookahead drawing of the brief is not
  justified and was not built. FORM gets no flag: nothing tried moves it.
- **But the words themselves do.** The same correction with learned tables per word, for words p and p+1, takes dev
  from 497 to 439 (-58, 11.7%; 93 fixed, 35 broken; nominal head/dependent 347 → 313). Word p alone: 463; word p+1
  alone: 463.
- **Why the kinds lose it.** The trained kind window gives the neighbouring words' own stars almost no weight:
  `lam` = -0.05, 0.04, 0.09, [the word itself 1.87], 0.13, 0.10, 0.01. The neighbours enter mostly through their
  station posteriors (`lamh` 0.95 for p±1). So the next word's identity barely reaches the key vote, and the word's own
  identity reaches it only through a soft 64-way kind.

### The kinds are soft (the owner's question on their number)

Measured on the dev PLACE words of frozen e2-k5 (`lookahead.py kinds`):

| Measure | Value |
| --- | ---: |
| effective number of kinds (exp of the entropy of the mean posterior) | 62.3 of 64 |
| effective number of kinds by the top-kind histogram | 42.2 |
| kinds that are the top kind of at least 0.1% of words | 63 |
| spread of one word's own posterior (mean exp entropy) | 38.4 kinds; median top probability 0.10 |
| 200 most frequent words: median distinct top kinds / effective number | 5.5 / 3.0 ("the": 14 / 4.5; "on": 10 / 1.4) |

Reading:

- **Every kind is used**, so 64 is not too many.
- **The temperature `beta_k` stayed at 30 from its init.** Each word's reading is a broad mix of about 38 kinds, not a
  choice. A word is spread over several top kinds by its context, which is the intended behaviour.
- **Whether 512 kinds help is the from-scratch pair** (flags `--C`, `--C2`, `--CK`, below).

### The owner's comparison: forms of per-word evidence for the key vote

Zero-start corrections of the key logits, fit on the training sample, errors on dev (frozen 497). "Seen" means the
word's count in the whole training split. 365 dev PLACE records have a word seen fewer than 5 times; the frozen model
makes 27 errors there and 470 on the rest.

| Form | Learned numbers | Size float32 | Dev errors: all / seen < 5 / seen ≥ 5 | Fixed / broken | Nominal head/dependent (347) |
| --- | ---: | ---: | --- | --- | ---: |
| (b) table per word over the 9 word keys, words p and p+1, every word of the sample (6,749 rows) | 121,500 | 0.46 MB | 432 / 27 / 405 | 99 / 34 | 309 |
| (b) the same, words seen ≥ 5 times in the sample (1,764 rows) | 31,770 | 0.12 MB | 444 / 28 / 416 | 92 / 39 | 317 |
| (b') the same over keys x wire types | 300,050 | 1.14 MB | 444 / 28 / 416 | 92 / 39 | 317 |
| (b) words seen ≥ 20 times (608 rows) | 10,962 | 0.04 MB | 464 / 29 / 435 | 74 / 41 | 328 |
| (a) drawing form: fixed word stars of p and p+1 bound to a learned star per wire type, no L2 | 20,480 | 0.08 MB | 645 / 46 / 599 | 244 / 392 | 493 |
| (a) the same, L2 0.001 | 20,480 | 0.08 MB | 446 / 29 / 417 | 102 / 51 | 319 |
| (a) L2 0.01 / 0.1 / 1 | 20,480 | 0.08 MB | 479 / 486 / 495 | 33 / 15, 11 / 0, 2 / 0 | 337 / 341 / 345 |

Reading:

- **Rare words fall back to the kinds.** On words seen fewer than 5 times every form stays at 27-29 errors (frozen 27):
  no gain, no harm. The gain is on the other words (470 → 405-417). The evidence adds to the vote from the kinds; it
  does not replace it.
- **Form (a) keeps most of the gain with the fewest numbers.** With mild regularisation it is level with a 1,764-row
  table (446 against 444). Unregularised, its capacity (one complex star per wire type, read through 1,024 random
  directions) memorises the 8,000 messages: training errors 332, dev 645. In training, the full data (about ten times
  more) and the short budget should regularise it. The L2 was chosen on dev, so 446 is a mild upper bound.
- **Form (b) is a little stronger (432 with every word) and still small.** On the full training vocabulary with cutoff
  5 it has 10,269 rows, 0.7 MB.
- **Wire types in the table add nothing.** The key already names its wire type.
- **Both forms are far under the 50 MB target.** A full learned star per word is not needed.

### Job 3. Built (flags, off by default)

| Flag | What it does | Checks |
| --- | --- | --- |
| `--C`, `--C2`, `--CK` (commit dd23e60) | numbers of word kinds, second-level kinds, constellation kinds (default 64, from scratch only); saved in the args and read back by decode.py, parity_check, plateau, context_check | C=512 / C2=128 / CK=96 builds, a step gives a non-zero gradient on the kinds, decode.Reader reads it back; parity test with that model: 0 / 0 / 0 / 0, 100% of labels replayed |
| `--look-lex` (form (a), commit a35aad7) | the route book's sixth drawing, the lexical lookahead drawing: addr += U0[X type] (x) W_p + U1[X type] (x) rho5(W_next); U starts at zero; a closed constellation gets only the next-word part (the word the reader stands on) | step 0 equals e2-k5 exactly (keys, gates, forms); gradient on U non-zero (0.197 on 16 messages); parity test with a random non-zero U (key logits move by up to 6.5): fields / scores / legality / loop 0 / 0 / 0 / 0, 100% replayed |
| `--lex N` (form (b), commit 9b13358) | two learned tables over the 9 word keys, read by the incoming word and by the next word, added to the key logits; words seen fewer than N times in the training split share the unseen row; the word-to-row map is saved with the model and decode.py maps by the word's text; zero at the start | step 0 equals e2-k5 exactly; gradient on the tables non-zero; parity test with N = 5 (10,269 rows, 0.7 MB) and random tables (key logits move by up to 5.7, 8 of 234 choices change): fields / scores / legality / loop 0 / 0 / 0 / 0, 100% replayed |

The kind-addressed sixth drawing (`--look N`) was drafted, and dropped when the probe showed no gain. A FORM flag was
not built.
