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
- **Commit and snapshot.** Commit f48656f; snapshot `.local-data/brainvss/e1/snap-1713363` (f48656f plus this page's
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
- **Files.** The per-record dumps and results are in `.local-data/brainvss/e1/plateau/`.

```sh
P=strategies/brainvss/e1/rootcause/plateau.py; R=.local-data/brainvss/e1/runs; O=.local-data/brainvss/e1/plateau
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
decisions)" for E1's `e1l-k4` on records v4; `.local-data/brainvss/b3/runs/heldout-e8/by-decision.json` for the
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
