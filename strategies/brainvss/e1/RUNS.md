# brainVSS E1: runs

One row per run, as [RUN-PROTOCOL.md](RUN-PROTOCOL.md) asks. Kind: Reference (a log). **Dev** = the 2,443 messages of
the training set's dev split, decoded greedy (beam 1, branching within 3 nats inside a word); the numbers are exact
circuits / grouping (the wires' word sets equal the label's) / label coordinations found exactly, in %. **Records**:
v3 old (contexts from the label's final tree), v4 live (`prep.py --live`), v5 = v4 + reopen/point + the message level
as a wire (`--rp --mwire`), v6 = v5 + the parity fixes (`--parity2`, see [E1L.md](E1L.md) section 4).

## Base lineage (before the protocol: no manifests, commits not recorded)

| Run | Base | One difference | Budget | Dev (greedy) | Commit |
| --- | --- | --- | --- | --- | --- |
| e1c-s1 | e1b-cont-s1 | the stack parts (holder, next wire below, route-book votes, next two words) | 1 epoch with the stack parts (5 in all), records v3 | 42.45 / 51.74 / 40.4 | not recorded |
| e1l-s1 | e1c-s1 | records v4 (live contexts) | +1 epoch | 46.09 / 55.46 / 56.1 | not recorded (code of 0f55c06 + 5652acd) |
| e1l-k3 | e1l-s1 | none (matched chain: one more epoch on v4) | +1 epoch | 47.48 / 57.31 / 57.5 | not recorded |
| e1rp-k3 | e1l-s1 | records v5 (reopen, point, message level as a wire); decoded `--end-open` | +1 epoch (pair: e1l-k3) | 46.3 / 55.83 / 65.3 | not recorded |
| e1l-k4 | e1l-k3 | none (matched chain) | +1 epoch | 48.30 / 58.33 / 58.5 | not recorded |

## Runs under the protocol

| Run | Base | One difference | Budget | Checks | Commit |
| --- | --- | --- | --- | --- | --- |
| e2-k4-v6 | e1l-k4 | read on records v6 (no training; reopen/point outputs added fresh) | none | dev table: close premature 457, missed 3,066 (2,719 after the last word), open 149 / 679, key 438, reopen 163/843, every move right 10.77%; loss 3.786 | 0c1ede9 (E1 code = 8cc2b1a) |
| e2-base | e1l-k4 | records v6 (`--rp --mwire`, parity2) | 470 steps (quarter epoch), seed 1 | dev table: close premature 494, missed 368 (after the last word 1 missed / 2 premature), open 119 / 459, key 476, reopen 44/843, every move right 48.10% (common v4/v6 footing 53.2%; e1l-k4 on v4 56.2%); loss 0.779 | 0c1ede9 |
| e2-star | e1l-k4 | `--starread 4` | not run: the module stays silent as built (E1S.md); re-screened after a zero-start linear read | - | - |
| e1l-k4 fresh f (reference) | - | the previous stage's final model on fresh f, greedy `--end-open`, decoded once as a reference for the end of the E1v2 stage (not a selection) | none | fresh f (2,592 messages): valid 98.8%, exact 56.56%, grouping 66.02%, label coordinations 58.36%; class table against rVSS (grouping right): A1 needs reopen/point 0/111 (rVSS 35), A2 open after the last word 0/67 (5), B coordination inside a wire 65/153 (73), C a word with 2+ closes or opens 774/1,211 (875), D rest 850/1,033 (910), all 1,689/2,581 = 65.4% (rVSS 73.5%); `e2/decode/classes-e1l-k4-fresh-f.json` | a7e1033 |
| e2-k5 dev300 `--valid-rules 1` | e2-k5 (decode only) | decode.py `--valid-rules 1` (job C, context.VALID: no close holding a repeated subject/ellipsis, nor a repeated to outside a relation or after the last word; an ellipsis points only to a clause with a verb; conjuncts of one type) | none | dev300 (the first 300 of dev500): invalid circuits 9 -> 0 (mixed-conjuncts 5, repeated subject 2, ellipsis of a clause without a verb 2), 1 reading now ends with no circuit (the repeated subject one); exact 49.33 -> 49.67%, grouping 58.0 -> 58.33% (1 fixed, 0 broken); reachability unchanged (dev 2,417/2,443, fresh f 2,565/2,581; level 2 would cost 17 dev labels); parity with the rules on both sides 0 differences | 3267abc |
| e2-starlin | e2 base | `--starread-lin` (E1S repair: the four star parts read by a zero-start complex linear map per gate output) | not run (the coordinator schedules the pair) | step 0 = the init (loss parts bit-identical, other gradients within 2e-7); gradient of the new read 0.016-0.11 per batch of 16 (the old `--starread 4`: prototypes 0, part weights only); parity on 200 dev messages with the read switched on (random W): 0 differences | ad10b1a |

## Long run on v6 and the E3 screens (coordinator, 2026-11-30)

Dev = 2,443 messages. "Every move right" is train.py's teacher-forced count. Close errors are inside the text,
first close at a word / later close at the same word. The long run used snapshot a7e1033; E3 and E4 use 4bac62f with
`--fast-real --fast-votes --valid-rules 1` (exact speed-up, SPEED.md).

| Run | Base run | What differs | Budget | Every move right | Close errors | Key errors | Free greedy decode |
| --- | --- | --- | --- | ---: | --- | ---: | --- |
| e2-k5 | e1l-k4 | records v6 | 1 epoch | 1,207 (49.41%) | 529 / 304 | 497 | dev500: exact 48.8, grouping 57.8 (e1l-k4 49.6 / 59.0; 29 fixed, 35 broken) |
| e2-k6 | e2-k5 | none | 1 epoch | 1,151 (47.11%) | 536 / 291 | 540 | full dev: exact 47.69, grouping 57.35, coordinations found 70.8 (e1l-k4: 48.30 / 58.33 / 58.5); valid 97.3% |
| e2-k7 | e2-k6 | none | stopped at its start | - | - | - | the chain was stopped by the coordinator: no gain in two epochs |
| e3-base | e2-k5 | fast code, valid rules | 470 steps | 1,198 (49.04%) | 522 / 310 | 488 | - |
| e3-starlin | e2-k5 | `--starread-lin` (gates read wire stars, zero-start linear read) | 470 steps | 1,198 (49.04%) | 521 / 311 | 486 | - (the read trained: weight norm 22.9; no effect) |
| e3-lr1 | e2-k5 | peak learning rate 0.001 | 470 steps | 1,209 (49.49%) | 542 / 310 | 494 | - |
| e4-k2 … e4-k4 | none (from scratch) | the same architecture trained from scratch on v6: 2 epochs at lr 0.01, then one epoch per stage | running | | | | tests whether the plateau comes from the fine-tuned lineage |

Reading: on v6 the fixes raised the coordinations found (58.5% to 70.8%) and removed invalid circuits, but the
close and open decisions inside the text did not move, and key errors rose with training. The star read and the
learning rate make no difference at a quarter epoch.

## Plateau checks on frozen checkpoints (CPU, no training; PLATEAU.md)

Teacher forcing with `rootcause/plateau.py` (snapshot 1713363); in-text close errors are first / later; the training
samples are fixed draws (seed 20261130) of messages e2-k5 trained on.

| Run | Base run | What differs | Budget | Close errors in the text | PLACE errors | Reading | Commit |
| --- | --- | --- | --- | --- | ---: | --- | --- |
| pl-a-dev | e2-k5 | dev, 2,443 messages | none | 529 / 304 (833 of 25,310) | 497 | reproduces RUNS | 1713363 |
| pl-a-train | e2-k5 | 2,443 training messages instead of dev | none | 517 / 298 (815 of 25,520) | 479 | train = dev: underfitting | 1713363 |
| pl-b | e1l-k4, e2-k5, e2-k6 | PLACE flips on v6 dev | none | - | 438 / 497 / 540 | e1l-k4→e2-k6: 185 right→wrong, 83 wrong→right; 60% of the net rise is head/dependent in nominal wires | 1713363 |
| pl-c-i | e2-k5 frozen | zero-start linear close-logit correction on the 56 vote features (fit on 8,000 training messages) | none | 527 / 305 (832) | - | no gain | 1713363 |
| pl-c-ii | pl-c-i | + best legal absolute `sim` and a validity bit per trial (16 features) | none | 526 / 303 (829) | - | no gain over (i): Astra's gate change not built | 1713363 |

## Word keys and close atoms: lookahead and lexical probes (CPU, no training; PLATEAU.md)

Frozen e2-k5, v6 records, teacher forcing; zero-start corrections fit on 8,000 training messages, errors on dev
(PLACE 497 of 29,379, FORM 453 of 9,681 frozen). Tool `rootcause/lookahead.py` (snapshot 515290f for the dumps).

| Run | Base run | What differs | Budget | PLACE errors (dev) | FORM errors (dev) | Reading | Commit |
| --- | --- | --- | --- | ---: | ---: | --- | --- |
| la-1 | e2-k5 | errors by gold/predicted key and the next word | none | 497 | 453 | head/dependent 347; ambiguity 353 of the FORM errors | 515290f |
| la-2a | e2-k5 frozen | + kind posteriors of p+1, p+2, p-1, crossed kinds | none | 495-497 | - | no gain: the next words' kinds are not the missing piece | 515290f |
| la-2b | e2-k5 frozen | form logits + last / first word, punctuation, end | none | - | 457-461 | no gain: no FORM flag | 515290f |
| la-lex-b | e2-k5 frozen | + learned table per word, 9 word keys, words p and p+1 (cutoff 1 / 5 / 20) | none | 432 / 444 / 464 | - | -65 / -53 / -33; no change on words seen < 5 times | 9b13358 |
| la-lex-a | e2-k5 frozen | + word stars of p and p+1 bound to a learned star per wire type (L2 0 / 0.001 / 0.01) | none | 645 / 446 / 479 | - | 20,480 numbers keep most of the gain when regularised | 9b13358 |
| par-c512 | random C=512 model | parity test with `--C 512 --C2 128 --CK 96` | none | - | - | 0 / 0 / 0 / 0 differences, 100% replayed | dd23e60 |
| par-looklex | e2-k5 + random U | parity test with `--look-lex` | none | - | - | 0 / 0 / 0 / 0, 100% replayed (key logits move by up to 6.5) | a35aad7 |
| par-lex | e2-k5 + random tables | parity test with `--lex 5` (10,269 rows) | none | - | - | 0 / 0 / 0 / 0, 100% replayed (key logits move by up to 5.7) | 9b13358 |

## From scratch on v6: the optimiser pair (coordinator, 2026-11-30)

Both: no init, records v6, 2 epochs in one OneCycle, seed 1, batch 128, fast exact code, valid rules. Dev = 2,443
messages, teacher forcing. Close errors inside the text: first / later close at a word.

| Run | What differs | Every move right | Close errors | Premature / missed (all closes) | Open wrong where the label opens | Key errors | Dev loss | Snapshot |
| --- | --- | ---: | --- | --- | ---: | ---: | ---: | --- |
| e4-k2 | one learning rate, 0.01 (as every E1 run so far) | 905 (37.04%) | 719 / 428 | 687 / 462 | 542 | 752 | 1.0869 | 4bac62f |
| e5-k2 | rVSS's optimiser setup: phase tables at 0.02, scalars at 0.005, pct-start 0.05 | 981 (40.16%) | 645 / 387 | 610 / 424 | 512 | 665 | 0.9705 | 1713363 |
| e6-k2 | e5-k2's setup with 512 word kinds (`--C 512`; second-level and constellation kinds stay 64) | 961 (39.34%) | 730 / 449 | 670 / 511 | 545 | 650 | 0.9744 | 9b13358 |

Reading: the optimiser setup alone gives +76 messages with every move right at the same budget, with fewer errors
of every kind (closes -10%, keys -12%). It becomes the base for the from-scratch runs that follow (e6-k2: 512 word
kinds). For reference, the old lineage after 9 epochs is at 1,207; these runs are at 2.

Reading of e6-k2 (the owner's question whether 64 word kinds are too few): at the same budget 512 kinds do not help.
Word-key errors fall a little (665 to 650) and close-atom errors too (589 to 580), but the gates get worse (close
errors +14%, opens wrong 512 to 545), and 20 fewer messages have every move right. The number of kinds is not the
limit at this budget; 64 stays. Not tested: more epochs with 512, and 512 for the second-level kinds. Note: chain 2
evaluated e6-k2's close groups without `--C 512` (snapshot 9b13358 built the default shape and dropped the kind
stars silently); the numbers above are the redone ones. From commit 72b5584 an evaluation takes the model's shape
from its saved arguments.

## Stage s1: epoch 3 from e5-k2, three arms (coordinator, 2026-11-30 afternoon)

All from e5-k2, one epoch, rVSS's later-stage learning rates (phase tables 0.005, scalars 0.002, warm-up 0.05),
records v6, seed 1, batch 128. One difference per arm against s1-k3. Scripts: `$SOP_NLU_LOCAL_DATA/brainvss/e1/e2/chain3.sh`
(snapshot 9b13358) and `chain4.sh` (snapshot 72b5584 = 9b13358 + the `--kind-lex` flag, off by default, and the
evaluation fix; parity test 0 differences with the flag on and off).

| Run | What differs | Result |
| --- | --- | --- |
| s1-k3 | - (the base: one more epoch) | every move right 1,011 (41.38%); key errors 611; close errors first / later 616 / 363; opens wrong 466; dev loss 0.8692 |
| s1-k3-lex5 | `--lex 5`: a learned table per word over the 9 word keys, for the word and the next word (0.7 MB) | every move right 1,041 (42.61%, +30); key errors 521 (-15%); close errors 642 / 367 (+26 / +4); opens wrong 471; dev loss 0.8653 |
| s1-k3-kindlex5 | `--kind-lex 5`: a learned row of kind scores per word, added to the window's kind scores (10,269 words, 2.6 MB) | every move right 1,078 (44.13%, +67); key errors 528 (-14%); close errors 600 / 355 (-16 / -8); opens wrong 447 (-19); dev loss 0.8448 |
| s1-k3-both | `--kind-lex 5 --lex 5` together (snapshot 72b5584, chain 8) | every move right 1,097 (44.90%, +86 over s1-k3, +19 over kind-lex alone); key errors 457 (-25%); close errors 599 / 363; opens wrong 431; dev loss 0.8735 |

Reading: both per-word tables help; the index of words and roles (`--kind-lex`) helps every decision (keys, closes, opens), the key table (`--lex`) mostly keys and costs a little on closes. It supports the diagnosis that the kinds were too soft because a word's own identity barely reached them. Next: the from-scratch pairs (no stations, vector stars, general stations), then the winners combined.


## From scratch against e5-k2: what the stations and the word vectors are worth (coordinator, 2026-11-30 evening)

Each run is e5-k2 (2 epochs from scratch, records v6, seed 1, rVSS's learning-rate groups) with one difference.
Dev, teacher forcing. e5-k2: every move right 981; key errors 665; close errors 645 / 387; opens wrong 512; dev loss 0.9705.

| Run | Result |
| --- | --- |
| e7-nost: `--no-stations`, the kinds without the station model (snapshot 0d46914) | every move right 770 (-211); key errors 1,176 (+77%); close errors 724 / 512; opens wrong 666; dev loss 1.1551 |
| e8-dist: `--dist-stars`, word stars from the PPMI + SVD vectors (64 dims, scale 2.0) join the kind window (snapshot 572f8e8) | every move right 929 (-52); key errors 681; close errors 635 / 462; opens wrong 548; dev loss 1.0219 |
| e9-g: records v6g, the stations of the station model `general-2026-11-30` in place of `webmeet-2026-11-27` (snapshot 8cc2b1a records, 9b13358 training) | every move right 950 (-31); key errors 709; close errors 649 / 474; opens wrong 543; dev loss 1.0784 |

Reading: the stations are worth a lot to brainVSS as it is built (without them every decision is worse; key errors
almost double), so the book's form without a category source does not work at this budget. Neither the word stars
from vectors nor the general station model helped at 2 epochs from scratch, against the probe (vectors cut key errors
60% over stations alone). A likely reason, to check: in E1 everything a word says reaches the decisions only through
its soft kind (a 64-way softmax of the normalised window), while the probe fed the vectors straight to the classifier.
The size of the noise of a from-scratch pair is not known yet: e5-k2-s2 (seed 2) is queued (chain 8), and until it
is read, differences of 30 to 50 messages are not conclusive.

## Long training and the large set, measured on the official sample (coordinator, 2026-11-30/12-01 night)

s1-k3-both continued one epoch per stage on records v6 to epoch 9 (chain 9; teacher-forced dev every move right:
k4 1,175, k5 1,215, k6 1,229, k7 1,250, k8 1,279, k9 1,326 = 54.28%; the old lineage e2-k5 had 1,207 at 9 epochs),
then continued on records v7, the large labelled set (chain 10, snapshot 5fc3380, tables carried over by word: 10,200
of 22,804 rows). Free reading (greedy, valid rules) of the 1,600 messages of the official sample seed 1, levels with
the verdicts known so far (no new judging: Codex stopped at its usage limit):

| Model | Result |
| --- | --- |
| e2-k5 (the morning model, 9 epochs, no tables) | equal to a label variant 572; accepted earlier 396; rejected 597; not judged 0; GOAL 60.5% |
| s1-both-k9 (9 epochs on v6, both tables) | equal 610; accepted 311; rejected 138; not judged 518; GOAL at least 57.6% |
| v7c-k10 (+ 1 epoch of the large set) | equal 673; accepted 354; rejected 95; not judged 457; GOAL at least 64.2%, at most 92.8% |
| v7c-k11 (+ 2 epochs of the large set; v7 dev every move right 2,856 of 5,580 = 51.18%, k10 47.37%) | equal 694; accepted 365; rejected 82; not judged 446; no circuit 13; GOAL at least 66.2%, at most 94.1% |
| v7c-k12 (+ 3 epochs; v7 dev every move right 2,961 = 53.06%) | equal 712; accepted 381; rejected 86; not judged 404; no circuit 17; GOAL at least 68.3%, at most 93.6% |
| v7c-k13 (+ 4 epochs; v7 dev every move right 3,005 = 53.85%) | equal 723; accepted 379; rejected 78; not judged 399; no circuit 21; GOAL at least 68.9%, at most 93.8% |
| v7c-k14 (+ 5 epochs; v7 dev every move right 3,127 = 56.04%) | equal 731; accepted 564; rejected 287; not judged 6; no circuit 12; **GOAL 80.9% judged** (Codex, 2026-12-01), at most 81.3%; with spaCy 92.8%, with spaCy and rVSS 93.7% |
| v7c-k14, 1-3 readings (same model; greedy reading first, then the distinct valid circuits of a beam-8 n-best within 1 nat of the best, at most 3; 1.51 readings per message) | equal 808; accepted 585; rejected 202; not judged 5; no circuit 0; **GOAL 87.1% judged** (spaCy 86.8% with one reading); one reading only: 1,022 messages, 8.2% of them wrong; with spaCy 94.5% |
| v7c-k15 (+ 6 epochs; v7 dev every move right 3,148 = 56.42%) | equal 735; accepted 559; rejected 288; not judged 4; no circuit 14; **GOAL 80.9% judged**, the same as k14: one more epoch at the low rates no longer helps |
| v7c-k15lr (k14 + 1 epoch at the higher rates rVSS used: --lr-phase 0.02 --lr-scalar 0.005; pair of k15) | v7 dev every move right 2,948 = 52.83% (k15 56.42%); equal 683 (k15 735); known rejected 163, not judged 217: worse, not judged further. Hypothesis 1 of rootcause/rvss-d20-vs-k14.md (higher rates) rejected at one epoch |
| v8a (k14 + 1 epoch of records v8 = v7 + 2,829 nvbench-train rows + --held-conjuncts; snapshot a055119; pair of k15) | v8 dev every move right 3,132 = 55.81% (dev key loss 0.52, the forbidden-key spike gone); equal 731; accepted 583; rejected 272; no circuit 14; **GOAL 82.1% judged** (k15 80.9%) |
| v8a, 1-3 readings (greedy first plus beam-8 n-best within 1 nat, at most 3) | equal 816; accepted 587; rejected 124; not judged 73 (Codex budget kept); **GOAL at least 87.7%, at most 92.3%** (k14 the same way 87.1% judged) |
| v8a-ls (k14 + 1 epoch of v8 + --loss-share; pair of v8a) | v8 dev every move right 3,306 = 58.91% (v8a 55.81%); equal 767 (v8a 731); known accepted 575 (550); known rejected 160 (188); not judged 89; GOAL at least 83.9%, at most 89.4% (one reading). **--loss-share wins**: hypothesis 2 of rootcause/rvss-d20-vs-k14.md confirmed |
| v8a-ls, 1-3 readings (greedy first plus beam-8 n-best within 1 nat; 1,088 messages with one reading) | equal 846; accepted 579; rejected 94; not judged 80; **GOAL at least 89.1%, at most 94.1%** |
| v8b-ls (v8a-ls + 1 epoch of v8, the same flags) | v8 dev every move right 3,360 = 59.87% (v8a-ls 58.91%); equal 778 (767); known accepted 570; known rejected 146 (160); not judged 97; GOAL at least 84.3%, at most 90.3% (one reading): still climbing |
| v8b-ls, 1-3 readings | equal 854 (v8a-ls 846); accepted 564; rejected 85 (94); not judged 96; GOAL at least 88.6%, at most 94.6%: fewer known rejections, more unjudged; not installed (v8a-ls stays) until judged or clearly better |
| v8a-srl (k14 + 1 epoch of v8 + --starread-lin, no --loss-share; pair of v8a; started by chain 15 before its driver was stopped) | v8 dev every move right 3,178 = 56.63% (v8a 55.81%); equal 740 (731); known accepted 569 (550); known rejected 207 (188); not judged 74: a small gain, smaller than --loss-share's |
| v8b-ms (v8a-ls + 1 epoch of v8 + --msg-star; pair of v8b-ls; free reading with snapshot 550735c, since chain 19 read with snap-5fc3380, which cannot load UM/UM2) | v8 dev every move right 3,361 = 59.89% (v8b-ls 59.87%), dev loss 0.511 (0.466); equal 769 (778); known accepted 553 (570); known rejected 132 (146); not judged 137 (97); GOAL at least 82.6%, at most 91.2% (v8b-ls 84.3-90.3%): a tie on known verdicts (fewer known rejections, more unjudged circuits); no clear gain, not continued for now |
| v8b-ka (v8a-ls + 1 epoch of v8 + --kind-attn 4, 0.09 MB more; pair of v8b-ls; free reading with snapshot 550735c) | v8 dev every move right 3,363 = 59.93% (v8b-ls 59.87%), dev loss 0.473 (0.466); equal 781 (778); known accepted 554 (570); known rejected 141 (146); not judged 115 (97); GOAL at least 83.4%, at most 90.6% (v8b-ls 84.3-90.3%): a tie, at most a small gain; learned attention over the message does not remove the look-ahead errors at this budget |
| v8a-ls-os (k14 + 1 epoch of v8 + --loss-share --one-softmax; pair of v8a-ls) | v8 dev every move right 3,213 = 57.25% (v8a-ls 58.91%), dev loss 0.581 (0.489); equal 749 (767); known accepted 558 (575); known rejected 179 (160); not judged 103; GOAL at least 81.7%, at most 88.2% (v8a-ls 83.8-89.4%): worse, lost at one epoch. Its free reading with snap-5fc3380 and with snap-550735c gave the same counts (the two snapshots read a model without the new tables alike) |
| v8b-ka-c1 (v8b-ka + 1 epoch of v8, the same flags; chain 19's continuation of the best) | v8 dev every move right 3,402 = 60.62% (v8b-ka 59.93%, v8b-ls 59.87%); equal 810 (v8b-ls 778); known accepted 554; known rejected 120 (146); not judged 109; GOAL at least 85.3%, at most 92.1% (one reading; v8b-ls 84.3-90.3%): the best so far, still climbing with epochs |
| v8b-ka-c1, 1-3 readings (greedy first plus beam-8 n-best within 1 nat; decode --fast, snapshot f556cec: 5 min on 4 CPU processes; 1,140 messages with one reading, 300 with two, 160 with three) | accepted (equal or known accepted, any reading) 1,425; known rejected 85 (v8b-ls 85); not judged 90; GOAL at least 89.1%, at most 94.7% (v8b-ls 88.6-94.6%): the one-reading gain mostly reaches messages the beam already covered |
| v8b-ka-c2 (v8b-ka-c1 + 1 epoch of v8, the same flags) | v8 dev every move right 3,474 = 61.90% (c1 60.62%); one reading: equal 802 (c1 810); known accepted 554; known rejected 113 (120); not judged 123; GOAL at least 84.8%, at most 92.4% |
| v8b-ka-c2, 1-3 readings (decode --fast) | accepted 1,428; known rejected 77 (c1 85, v8b-ls 85); not judged 95; GOAL at least 89.3%, at most 95.2%: the fewest known rejections so far |
| v8b-ka-c3 (chain 20, v8b-ka-c2 + 1 epoch of v8 with `--kind-attn 4`) | v8 dev every move right 3,467 = 61.78%. Greedy free reading had 804 equal, 574 known accepted, 172 known rejected, 37 waiting and 13 with no reading. GOAL 86.1-88.4% at decode time. |
| v8b-ka-c3, 1-3 readings (decode `--fast`) | At decode time, 1,446 accepted, 108 known rejected and 46 waiting. GOAL 90.4-93.3%. |
| v8b-ka-c4 (chain 20, v8b-ka-c3 + 1 epoch of v8 with `--kind-attn 4`) | v8 dev every move right 3,507 = 62.49%. Greedy free reading had 811 equal, 593 known accepted, 146 known rejected, 42 waiting and 8 with no reading. GOAL 87.8-90.4% at decode time. |
| v8b-ka-c4, 1-3 readings (decode `--fast`) | At decode time, 1,473 accepted, 83 known rejected, 42 waiting and 2 with no reading. GOAL 92.1-94.7%. |
| model size | model.pt is 602 MB, but 577 MB of it is the word-star table W (70,384 words × 1,024 complex numbers), a fixed buffer seeded from each word's text (stars.py seeded), never learned: it can be rebuilt at load time. The learned part is about 25 MB (per-word tables TK/TL 7.6 MB, the rest gates and route book) |
| speed benchmark (snapshot 5504afb, 100 timed steps each, GB10) | messages/s: b128 plain 142, b128 bf16 144, b128 bf16 + compile 151, b256 plain 142: the GPU is saturated by memory-bound elementwise work on complex tensors; bf16, compile and larger batches give at most 6%. Results in $SOP_NLU_LOCAL_DATA/brainvss/e1/speed/out/results.md |

v7c-k10 against s1-both-k9: 969 identical circuits; 167 messages move to accepted, 3 move away. One epoch of the
large set (with the benchmark's domains) gives the largest step of the day. Note: v7's dev split (5,580 messages,
all domains) is not v6's (2,443), so the teacher-forced tables of v7 runs are not comparable with earlier ones; a
few v7 dev records carry a gold key the reader's mask forbids (dev key loss 10,043, training key loss 0.06): to check.

## The noise of a from-scratch pair (coordinator, 2026-11-30 evening)

| Run | Result |
| --- | --- |
| e5-k2 (seed 1) | every move right 981; key errors 665; dev loss 0.9705 |
| e5-k2-s2 (seed 2, same code, data and budget) | every move right 883 (-98); key errors 755; close errors 734 / 504; dev loss 1.0413 |

Reading: two seeds of the same from-scratch 2-epoch run differ by about 100 messages with every move right. So
e6-k2 (961), e8-dist (929) and e9-g (950) are inside the noise of e5-k2: not lost, not won. Only e7-nost (770,
without stations) is clearly below both seeds. Arms that start from the same trained model (stage s1) share the
start and should vary less; their noise is not measured yet. From-scratch comparisons need two seeds or the full
budget.

## Second chance list (owner, 2026-11-30: a short screen must not sabotage an approach that works later)

A variant that loses a 1-2 epoch screen is "lost at short budget", not rejected. The plausible ones get a run at the
full budget, paired with the winner, before being dropped:

| Variant | Why it deserves a second chance |
| --- | --- |
| `--dist-stars` (e8-dist, 929 vs 981 at 2 epochs) | the probe shows the vectors carry far more than the stations (key errors -60%); new inputs may need longer to be used |
| general stations (e9-g, 950 vs 981) | 1.1% unknown words against 10.5% on the official sample; the readers trained 2 epochs on a re-drawn station map |
| 512 word kinds (e6-k2, 961 vs 981) | keys improved (650 vs 665); a larger table may need more epochs |

Also learned: the quick test overstated a 3-epoch model against a 9-epoch one on the official sample (exact label
matches 525 vs 572), so models with different budgets are compared only by free reading.

## Lexical screens from e2-k5 (coordinator, 2026-11-30)

470 steps from e2-k5 on v6, the old single learning rate, snapshot 9b13358; base is e3-base (same budget, default
code path identical). Dev, teacher forcing.

| Run | What differs | Size added | Every move right | Key errors | Close errors (first / later) | Dev loss |
| --- | --- | --- | ---: | ---: | --- | ---: |
| e3-base | - | - | 1,198 (49.04%) | 488 | 522 / 310 | 0.5938 |
| e3-looklex | `--look-lex`: the word stars of p and p+1 as a sixth drawing | 0.08 MB | 1,213 (49.65%) | 476 | 522 / 321 | 0.5854 |
| e3-lex5 | `--lex 5`: a table per word over the 9 word keys (words seen 5+ times) | 0.7 MB | 1,202 (49.20%) | 458 | 522 / 311 | 0.6204 |

Reading: both move the key errors the right way (-12 and -30 of 488), less than the frozen probe promised (-51 to
-65), and the every-move-right count stays inside the noise of a quarter epoch. Kept as candidates; to be tested
from scratch on the new optimiser setup, where the model is not stuck.

## Records v8 (E1 editor, 2026-12-01)

v8 = v7's flags plus `prep.py --held-conjuncts`, on `distill21s.jsonl` = `distill20s.jsonl` + 2,829 derived rows of
`webmeet-dataset/syntax/train/general/nvbench-train/` (2,991 Codex-labelled nvBench chart requests, dataset ffffc3420;
162 have no oracle derivation: "wire not placed" 150, pointer to a later wire 10, other 2), origin = accepted_by =
codex, area general. Made by `$SOP_NLU_LOCAL_DATA/rvss/model/make-distill21s.sh` (stations of the new texts:
`stations-d21.jsonl`). Snapshot a055119, `$SOP_NLU_LOCAL_DATA/brainvss/e1/v8/make.sh` and `commands.log`; the train build
peaks at 26 GB (main process), 18 minutes.

| Set | v7 | v8 |
| --- | --- | --- |
| train messages (dev split) | 782,655 (5,580) | 785,484 (5,612) |
| train records | 66,619,323 | 67,133,346 |
| gold keys the key mask forbids | 17 | 0 (17 opens rewritten held) |
| dev, fresh f records | 223,547; 206,451 | the same counts |

Parity (`$SOP_NLU_LOCAL_DATA/brainvss/e1/parity/v8/run.sh`, run s1-k3-both): dev200 0 differences, 200/200 replayed;
nvbench200 0 differences, 199/200 replayed (1 label: an oracle close the reader cannot take, the known can_close
conflict). Training flags for v8: v7c-k14's flags with `--train $SOP_NLU_LOCAL_DATA/brainvss/e1/v8/train --eval
$SOP_NLU_LOCAL_DATA/brainvss/e1/v8/dev`; `--skip-forbidden` changes nothing on v8; `--loss-share` is the hypothesis-2 arm.

## Whole-message context, `--msg-star` (E1 editor, 2026-12-01)

The question (rootcause/k14-official-errors.md, rvss-d20-vs-k14.md): the remaining errors depend on words after the
decision (auxiliary or main verb, verb or noun, where a compound ends, clause form), so does the reader gain from a
star of the whole message? Built (commit 4560267, snapshot `$SOP_NLU_LOCAL_DATA/brainvss/e1/snap-4560267`): `--msg-star`
(off by default; `--msg-star-decay` 0.8, `--msg-star-max` 0). `model.msg_context` makes, per token, from the fixed word
stars (and the punctuation after each word, permuted): the right context (sum over following words of
decay^(j-1) Zs(j) (x) X_{p+j}), the left context (the same with Zs(-j)) and the message star, each normalised. It is
called inside `kinds()`, the one function training and reading share, so the records need nothing new (no v9). Learned:
UM, UM2 (3 x C x D complex, 0.79 M numbers, 3.1 MB), zero-start reads of the three stars into the first and second
level kind scores. Checks: step 0 from v8a-ls equals v8a-ls exactly (keys, gates, open, forms, kinds: max difference 0);
parity with random UM (gates move by up to 2.5): dev200 0/0/0/0, 200/200 replayed; nvbench200 0/0/0/0, 199/200 (the
known can_close label). Step time on CPU (128 messages): kinds 0.35 s -> 1.35 s, the whole step about +5% (within
noise); on the GPU expected +3-5%.

Probes on v8a-ls, dev split (5,612 messages, teacher forcing), `$SOP_NLU_LOCAL_DATA/brainvss/e1/msgstar/`:

| Probe | What is fitted | Dev errors, all records (frozen 4,667) | Groups |
| --- | --- | --- | --- |
| through the kinds (`rootcause/msgstar_probe.py`), full context | UM, UM2 only, 126 steps on 4,000 training messages, real losses | 4,745 (+457 / -535) | messages all right 3,301 -> 3,268; clause forms 194 -> 186; nominal closes 968 -> 995 |
| the same, offsets capped at 3 (local control) | the same | 4,798 (+520 / -651) | worse than full everywhere |
| direct, read into each decision (`rootcause/msgstar_linprobe.py`), 6,000 training messages, L2 1e-3 / 1e-2 | logits + bias per X type + linear read of the stars | close 1,575 -> 1,575 / 1,567 (bias only 1,567); open 1,050 -> 1,047 / 1,045 (bias only 1,041); key 856 -> 867 (bias only 868); form 674 -> 681 (bias only 683) | auxiliary/verb 204 -> 204; nominal head/dependent 490 -> 501; 21+ word messages no change |

Reading: no gain. Read straight into the decisions, the whole-message stars predict nothing beyond a bias
recalibration, the same as the 3-word control; through the frozen kinds they hurt. A linear read of a bundle of
fixed word stars cannot express what these errors need (which word after the decision, combined with what comes
between). The flag stays as a built, checked option; a GPU pair (command below) would only test whether joint training
finds a use the frozen probes cannot show, and is not recommended ahead of the rVSS-gap causes. Next candidate for
whole-message context: a learned one (the kind level iterated over the whole message, or a small bidirectional pass
over the kind stars), measured the same way.

Pair if scheduled (base = v8b-ls, the coordinator's v8a-ls + 1 epoch, snapshot a055119; the flag-off path of
4560267 is the same code):
`tools/gpu-run.sh /home/salboaie/nlp-venv/bin/python $SOP_NLU_LOCAL_DATA/brainvss/e1/snap-4560267/strategies/brainvss/e1/rootcause/tfeval.py $SOP_NLU_LOCAL_DATA/brainvss/e1/snap-4560267/strategies/brainvss/e1 --train $SOP_NLU_LOCAL_DATA/brainvss/e1/v8/train --eval $SOP_NLU_LOCAL_DATA/brainvss/e1/v8/dev --holder --stack --rp --mwire --tf-dev-only --fast-real --fast-votes --valid-rules 1 --kind-lex 5 --lex 5 --seed 1 --bs 128 --loss-share --msg-star --out $SOP_NLU_LOCAL_DATA/brainvss/e1/runs/v8b-ms --epochs 1 --lr 0.005 --lr-phase 0.005 --lr-scalar 0.002 --pct-start 0.05 --init $SOP_NLU_LOCAL_DATA/brainvss/e1/runs/v8a-ls`

## Learned whole-message context, `--kind-attn` (E1 editor, 2026-12-01)

The learned version `--msg-star`'s probes asked for. Built (commit 550735c, snapshot `$SOP_NLU_LOCAL_DATA/brainvss/e1/snap-550735c`):
`--kind-attn N` (off by default; `--kind-attn-dk` 16, `--kind-attn-passes` 1). In `kinds()` (the function training and
reading share), after the first-level kind distribution pi of every word is made (window, `--msg-star`, `--kind-lex`),
`model.kind_attend` lets every word attend to all words of its message: N heads, queries pi @ KAq and keys pi @ KAk
(16 numbers per head), plus a learned bias per head and signed relative distance (exact up to 8 words, then 2 buckets per
doubling, 15 each side); the values are the kind distributions pi; the heads' outputs go through KAo (N C x C, zero at
the start) into the kind logits, and pi is recomputed. The messages are padded to (messages, longest, C) and masked: no
loop over words. With `--kind-attn 4`: 24,700 numbers, 0.09 MB.

Checks (`rootcause/kindattn_check.py`, `$SOP_NLU_LOCAL_DATA/brainvss/e1/kindattn/`): step 0 from v8a-ls equals v8a-ls exactly
(keys, gates, open, forms, kinds pi and kap: max difference 0, parity/v8 dev200); batched equals one message at a time
(max 7e-7, two passes); parity with random KAo, KAr (gates move by up to 7.5, the top kind changes on 13% of records):
dev200 0/0/0, 200/200 replayed; nvbench200 0/0/0, 199/200 (the known can_close label). CPU time of `kinds()` on 128
messages (1,986 tokens, 4 threads): forward 0.255 s -> 0.254 s, forward + backward 0.71 s -> 0.74 s (within noise).

Arm (base v8b-ls, snapshot a055119; the flag-off path of 550735c is the same code):
`tools/gpu-run.sh /home/salboaie/nlp-venv/bin/python $SOP_NLU_LOCAL_DATA/brainvss/e1/snap-550735c/strategies/brainvss/e1/rootcause/tfeval.py $SOP_NLU_LOCAL_DATA/brainvss/e1/snap-550735c/strategies/brainvss/e1 --train $SOP_NLU_LOCAL_DATA/brainvss/e1/v8/train --eval $SOP_NLU_LOCAL_DATA/brainvss/e1/v8/dev --holder --stack --rp --mwire --tf-dev-only --fast-real --fast-votes --valid-rules 1 --kind-lex 5 --lex 5 --seed 1 --bs 128 --loss-share --kind-attn 4 --out $SOP_NLU_LOCAL_DATA/brainvss/e1/runs/v8b-ka --epochs 1 --lr 0.005 --lr-phase 0.005 --lr-scalar 0.002 --pct-start 0.05 --init $SOP_NLU_LOCAL_DATA/brainvss/e1/runs/v8a-ls`

## Reading speed, `decode.py --fast` (E1 editor, 2026-12-02)

Not a training run: the reader made faster with the same readings (SPEED.md "Reading"). Decodes made with `--fast`
from commit 6bdba8a on give the same moves as before up to float rounding (checked: official sample greedy 1,600/1,600,
beam 300/300 n-best lists, long texts greedy 263/263 and beam 33/33; log-scores within 7e-5). Decode scripts may add
`--fast`; the library worker uses it by default. `--end-gather` (off by default) changes readings that would otherwise
end with no reading; the worker uses it only as a second try for those.

## All readings judged (Codex, 2026-12-02)

Codex (gpt-6.2-sol, full mode) judged the 1,371 readings still waiting across 18 brainVSS runs of the official sample
(packets 49-53 of `docs/results/2026-11-30-official-1/judging`); at most 4 messages per run stay without a verdict.
The table includes later verdicts for c2, c3 and c4. GOAL counts a message as accepted when any reading equals a label
or receives an L8 verdict. The denominator is all 1,600 messages.

| Run | GOAL |
| --- | --- |
| v8b-ka-c4, 1-3 readings (installed) | 92.5% (1,480 accepted, 117 rejected, 2 with no reading, 1 waiting) |
| v8b-ka-c2, 1-3 readings | 92.1% (1,474 accepted) |
| v8b-ka-c1, 1-3 readings | 91.9% |
| v8b-ls, 1-3 readings | 91.0% |
| v8b-ka-c3, 1-3 readings | 90.9% (1,454 accepted, 145 rejected, 1 waiting) |
| v8a-ls, 1-3 readings | 90.5% |
| v8a, 1-3 readings | 88.1% |
| v8b-ka-c1 / v8b-ka-c2, greedy | 88.3% / 88.3% |
| v8b-ls, greedy | 87.1% |
| v8b-ka, v8b-ms, v8a-ls, v8a-ls-srl, v8a-ls-os, v8a-srl, v8a, greedy | 86.1, 85.8, 85.6, 85.1, 84.0, 82.9, 82.1% |
| k15, k15lr, greedy | 80.9, 78.3% |

The earlier c2 analysis covers its 128 rejected messages at the time and 1,714 plausible circuits that match no label (869 messages; 395 given by 10 or
more runs): `$SOP_NLU_LOCAL_DATA/brainvss/codex-judge-2026-12-02.md`, `$SOP_NLU_LOCAL_DATA/brainvss/l10-candidates-2026-12-02.jsonl`.

## Chain 21 on records v9 (2026-12-02)

`v9-ka-c5` continued from `v8b-ka-c4` for one epoch with the c4 flags and learning rates.
The training records changed from v8 to v9. Snapshot `6caec66` carried all 22,944 c4 word rows into
each of the two 23,142-row lexical tables. The 6,233 training steps took 1h 33m 37s.
The teacher-forced percentages use each archive's internal dev split.

| Run | Messages | Close premature | Close missed | Stay after a close wrong | Open where the label places | Open wrong where the label opens | Key errors | Reopen / point choice / point target wrong | Messages with every move right | Dev loss |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | --- | ---: | ---: |
| v8b-ka-c4 | 5612 | 725 | 743 | 277 | 224 | 710 | 702 | 29 of 446 / 35 of 572 / 61 of 41689 | 3507 (62.49%) | 0.5204 |
| v9-ka-c5 | 5776 | 739 | 745 | 289 | 221 | 742 | 703 | 29 of 469 / 30 of 575 / 58 of 42771 | 3603 (62.38%) | 0.5345 |

On the 1,600-message official sample, both c5 decodes used the words and gaps from `readerInput` in
`6caec66`. This updated the gaps on 13 messages and preserved all station keys. The 1–3 reading
result used greedy first, then distinct beam readings within one nat of the best beam score.
Codex judged all 116 new readings in packet 56. The table scores both models after judging.

| Run | Readings | L9 | L10 | L8 | Accepted (GOAL) | Rejected | Waiting | No reading (L0) |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| v8b-ka-c4 | 1–3 | 873 | 274 | 333 | 1,480 (92.50%) | 118 | 0 | 2 |
| v9-ka-c5 | Greedy | 808 | 233 | 391 | 1,432 (89.50%) | 156 | 0 | 12 |
| v9-ka-c5 | 1–3 | 876 | 275 | 336 | 1,487 (92.94%) | 112 | 0 | 1 |

With 1–3 readings, c5 gained acceptance on 26 messages and lost it on 19, for a net gain of
7 messages (+0.44 percentage points). The c5 reader returned one reading on 1,157 messages,
two on 278, and three on 164.

Installed `v9-ka-c5-slim` as the library model on 2026-12-02.

## Chain 22 on records v10 (December 2 iteration)

`v10-ka-c6` started from `v9-ka-c5` and completed one epoch in 6,246 steps (1h 34m 30s). Both runs used the same architecture, optimization flags and seed. Each lexical table carried over all 23,142 c5 word rows into the 23,245-row v10 vocabulary. The v10 archive incorporates the convention relabels and new gap examples. The teacher-forced percentages use each archive's internal dev split. [Records and checks](../../../docs/models/brainvss-records/v10.md)

| Run | Messages | Close premature | Close missed | Stay after a close wrong | Open where the label places | Open wrong where the label opens | Key errors | Reopen / point choice / point target wrong | Messages with every move right | Dev loss |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| v9-ka-c5 | 5776 | 739 | 745 | 289 | 221 | 742 | 703 | 29 of 469 / 30 of 575 / 58 of 42771 | 3603 (62.38%) | 0.5345 |
| v10-ka-c6 | 5796 | 738 | 731 | 292 | 215 | 721 | 649 | 29 of 469 / 36 of 575 / 60 of 42925 | 3650 (62.97%) | 0.5314 |

The official seed-1 sample contains 1,600 messages. The greedy and beam decoders both used snapshot `1f0a0b3`. Published readings reserve the first slot for valid greedy output, then add distinct beam-8 readings within one nat, up to three in all. Codex judged the new sample circuits (107 items across 3 packets). The original run key and prior verdicts were preserved.

| Run | Reading policy | L9 | L10 | L8 | Accepted (GOAL) | Rejected | Waiting | No reading |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| v9-ka-c5 | Raw greedy | 808 | 233 | 391 | 1,432 (89.50%) | 156 | 0 | 12 |
| v9-ka-c5 | First published | 808 | 236 | 392 | 1,436 (89.75%) | 163 | 0 | 1 |
| v9-ka-c5 | Up to three | 876 | 275 | 336 | 1,487 (92.94%) | 112 | 0 | 1 |
| v10-ka-c6 | Raw greedy | 824 | 215 | 403 | 1,442 (90.12%) | 150 | 0 | 8 |
| v10-ka-c6 | First published | 824 | 216 | 403 | 1,443 (90.19%) | 156 | 0 | 1 |
| v10-ka-c6 | Up to three | 892 | 270 | 331 | 1,493 (93.31%) | 106 | 0 | 1 |

Allowing up to three readings gained 23 messages and lost 17 relative to c5. On the first published reading, c6 gained 35 and lost 28.

Installed `v10-ka-c6-slim` (24.0 MB) as the library model on 2026-12-03. All 240 greedy circuits, reading lists and
station posteriors matched the official references from snapshot `1f0a0b3`; all inputs matched its c6 decode inputs.
The older verifier input file differed only at “St.” in “High St. Kensington”. Median CPU time: 250 ms (four workers).

## Chain 23: capacity through deeper message context (2026-12-03)

Chosen change: `--kind-attn-passes 2` instead of c6's single pass, keeping four heads and all other architecture,
records v10 and loss flags. A second pass can attend to already contextualized word kinds. The one-pass attention
was useful in chain 19; no deeper attention training run is recorded. The earlier 512-word-kind screen and enlarged
pair memories did not establish a gain, so they are not repeated. This adds 24,700 learned numbers (98,800 bytes),
with an expected slim export near 24.1 MB. The attention tensors gain a pass dimension, so this run starts from scratch
rather than silently dropping incompatible c6 tensors.

Budget: five epochs, about eight GPU hours at c6's 1h 35m per epoch. The original scratch-chain schedule is retained:
two uninterrupted epochs, phase/scalar peak rates 0.02/0.005 and 5% warm-up, then three separate one-epoch continuations
at 0.005/0.002. Seed 1, batch 128. `chain23.sh` uses only `tools/gpu-run.sh`, sequentially, and freezes a committed
snapshot. `--epoch-checkpoints` saves/evaluates epoch 1 without restarting the initial two-epoch optimizer/scheduler.
A CPU smoke run found its final tensors bit-identical with checkpointing disabled.

Compare each epoch's internal-dev every-move-right count with c6's 3,650/5,796 (62.97%). The final official comparison
uses raw greedy and up to three published readings, new Codex verdicts and `extract-many.mjs` against
`brainvss-v10kac6gb`. This is a budgeted scratch capacity screen, not a matched-exposure isolation of architecture:
c6 has a much longer inherited training history. The experiment is not installed as the library model.

Preflight checks: the two-pass CPU smoke trained four steps and saved epoch 1 at step 2; final state tensors were
bit-identical with checkpointing disabled. The standing 200-message parity test passed with the two-pass smoke model
(0 context, score, legality or forced-loop differences; 153 seconds).

### Training result

All five epochs completed from snapshot `7190d0c`: 31,230 steps, 28,198 training seconds (7h 49m 58s),
plus loading and dev evaluation. Every stage logged zero forbidden gold-key records. The slim checkpoint is
24,110,417 bytes (24.11 MB), with 5,263,106 learned parameters; it is exported under
`$SOP_NLU_LOCAL_DATA/brainvss/e1/chain23/v10-ka2-k5-slim` and is not installed.

Each dev row uses the same 5,796 v10 internal-dev messages as c6. The epoch-1 checkpoint preserves the initial
two-epoch schedule; epochs 3–5 initialize from the preceding two-pass checkpoint, carrying all 23,245 lexical rows.

| Epoch | Run | Every move right | Difference from c6 (pp) | Premature / missed closes | Key errors | Dev loss |
| --- | --- | ---: | ---: | ---: | ---: | ---: |
| Reference | v10-ka-c6 | 3,650 (62.97%) | 0.00 | 738 / 731 | 649 | 0.5314 |
| 1 | v10-ka2-k2/epoch-1 | 2,746 (47.38%) | -15.60 | 1199 / 1046 | 1100 | 0.9451 |
| 2 | v10-ka2-k2 | 3,148 (54.31%) | -8.66 | 924 / 927 | 898 | 0.7403 |
| 3 | v10-ka2-k3 | 3,306 (57.04%) | -5.94 | 867 / 856 | 792 | 0.6575 |
| 4 | v10-ka2-k4 | 3,412 (58.87%) | -4.11 | 819 / 823 | 726 | 0.6136 |
| 5 | v10-ka2-k5 | 3,485 (60.13%) | -2.85 | 781 / 795 | 680 | 0.6164 |

### Official result after Codex judging

Both decodes used snapshot `7190d0c` and the chain22 reading policy: raw greedy, then greedy first plus distinct
beam-8 readings within one nat, up to three in all. The sample and frozen labels are unchanged; all 5,820 earlier
item identities were preserved. Codex (`gpt-6.2-sol`, full mode, medium effort) judged all 237 new circuits in
packets 60–65: 89 accepted and 148 rejected. All verdicts and corrections passed the format, quoted-word and
syntax checks; no new circuit or sample message remains waiting. Codex calls used `/dev/null` stdin, with prompts
and raw answers kept under `$SOP_NLU_LOCAL_DATA/brainvss/e1/chain23/judge-calls/`. No variants were published.

| Run | Reading policy | L9 | L10 | L8 | Accepted (GOAL) | Rejected | Waiting | No reading |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| v10-ka-c6 | Raw greedy | 824 | 215 | 403 | 1,442 (90.12%) | 150 | 0 | 8 |
| v10-ka-c6 | First published | 824 | 216 | 403 | 1,443 (90.19%) | 156 | 0 | 1 |
| v10-ka-c6 | Up to three | 892 | 270 | 331 | 1,493 (93.31%) | 106 | 0 | 1 |
| v10-ka2-k5 | Raw greedy | 798 | 237 | 384 | 1,419 (88.69%) | 171 | 0 | 10 |
| v10-ka2-k5 | First published | 798 | 238 | 385 | 1,421 (88.81%) | 179 | 0 | 0 |
| v10-ka2-k5 | Up to three | 868 | 287 | 318 | 1,473 (92.06%) | 127 | 0 | 0 |

The new reader gained acceptance on 39 messages and lost it on 59, a net loss of 20 (-1.25 percentage points).
On the first published reading it gained 60 and lost 82, a net loss of 22 (-1.38 points). It returned one reading
on 1,120 messages, two on 329 and three on 151; none were left without a reading.

This capacity screen did not beat c6 or reach the owner’s GOAL >95% within the five-epoch budget. Dev continued
to improve through epoch 5, and the scratch run has less inherited exposure than c6, so this does not establish
that a second attention pass is useless at matched exposure. Both attention output maps trained (norms 34.11
and 33.69); the saved architecture differs from c6 only in `kind_attn_passes`, with matching records, seed, batch
size and loss flags. The installed model remains `v10-ka-c6-slim`.

Reproduction: `$SOP_NLU_LOCAL_DATA/brainvss/e1/e2/chain23.sh`; manifests beside each checkpoint; dev and official score
summaries in `$SOP_NLU_LOCAL_DATA/brainvss/e1/chain23/{dev-summary,scores}.json`. The final comparison was made with
`node $SOP_NLU_LOCAL_DATA/brainvss/v8als-review/extract-many.mjs brainvss-v10kac6gb brainvss-v10ka2k5gb`, then
`node $SOP_NLU_LOCAL_DATA/brainvss/e1/chain23/score.mjs`. Its complete paired rows are retained locally as
`$SOP_NLU_LOCAL_DATA/brainvss/e1/chain23/comparison.jsonl`.

## Chain 24: full-budget continuation of two-pass attention (2026-12-03)

Continue `v10-ka2-k5` on records v10 for up to three further epochs (`k6`, `k7`, `k8`), using
the later c-lineage one-epoch recipe: `--lr 0.005 --lr-phase 0.005 --lr-scalar 0.002
--pct-start 0.05 --init <previous>`. Snapshot `7190d0c`, architecture, seed 1, batch 128 and
loss flags remain those of chain23. A plausible variant gets this continuation because its
five-epoch scratch screen was still improving and had less exposure than c6.

After every epoch, evaluate all 5,796 internal-dev messages and stop if the gain over the
previous epoch is below 0.3 percentage points, calculated from exact counts. Before each epoch,
log `df` and stop below 15 GiB free. Retain `model.pt` only for the last and best new epoch;
delete only checkpoints explicitly created by chain24. Existing chains are left intact.
GPU training uses `tools/gpu-run.sh` sequentially. Reproduction:
`$SOP_NLU_LOCAL_DATA/brainvss/e1/e2/chain24.sh`; state and dev summaries:
`$SOP_NLU_LOCAL_DATA/brainvss/e1/chain24/`. The best new dev reader received the same official
raw-greedy and greedy-first 1–3 reading evaluation as chain23, with Codex judging of new
circuits and `extract-many.mjs` against `brainvss-v10kac6gb`. The experiment is not installed.

Only k6 ran: 6,246 training steps in 5,612 seconds (1h 33m 32s), with zero forbidden gold-key
records. Both lexical tables carried over all 23,245 rows. It improved by 13 messages, or
0.224293 percentage points, so the requested early-stop rule skipped k7 and k8. The last and
best new epoch are both k6; its `model.pt` is retained. No checkpoint pruning was needed.
The pre-epoch disk check recorded 53 GiB available, above the 15 GiB cutoff.

| Epoch | Run | Every move right | Gain over previous (pp) | Difference from c6 (pp) | Premature / missed closes | Key errors | Dev loss |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Reference | v10-ka-c6 | 3,650 (62.97%) | — | 0.00 | 738 / 731 | 649 | 0.5314 |
| 5 (chain23) | v10-ka2-k5 | 3,485 (60.13%) | — | -2.85 | 781 / 795 | 680 | 0.6164 |
| 6 | v10-ka2-k6 | 3,498 (60.35%) | +0.2243 | -2.62 | 784 / 780 | 664 | 0.6086 |
| 7–8 | Not run: gain below 0.3 pp after k6 | — | — | — | — | — | — |

### Official result after Codex judging

Both decodes used snapshot `7190d0c` on the unchanged 1,600-message official sample. Published
readings reserve the first slot for valid greedy output, then add distinct beam-8 readings
within one nat, up to three in all. All 6,057 earlier item identities were preserved. Codex
(`gpt-6.2-sol`, full mode, medium effort) judged all 143 new circuits in packets 66–69:
37 accepted and 106 rejected. Every verdict and correction passed the quoted-word and syntax
checks; all published readings passed syntax validation and no new circuit remains waiting.
Item 6194 needed validator feedback about illegal nested coordination before its correction
passed; the judges' grading rules were unchanged. Prompts and raw answers are retained under
`$SOP_NLU_LOCAL_DATA/brainvss/e1/chain24/judge-calls/`; every Codex call used `/dev/null` stdin.

| Run | Reading policy | L9 | L10 | L8 | Accepted (GOAL) | Rejected | Waiting | No reading |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| v10-ka-c6 | Raw greedy | 824 | 215 | 403 | 1,442 (90.12%) | 150 | 0 | 8 |
| v10-ka-c6 | First published | 824 | 216 | 403 | 1,443 (90.19%) | 156 | 0 | 1 |
| v10-ka-c6 | Up to three | 892 | 270 | 331 | 1,493 (93.31%) | 106 | 0 | 1 |
| v10-ka2-k6 | Raw greedy | 804 | 217 | 388 | 1,409 (88.06%) | 184 | 0 | 7 |
| v10-ka2-k6 | First published | 805 | 218 | 388 | 1,411 (88.19%) | 189 | 0 | 0 |
| v10-ka2-k6 | Up to three | 889 | 270 | 325 | 1,484 (92.75%) | 116 | 0 | 0 |

Against c6, k6 gained GOAL acceptance on 41 messages and lost it on 50: net -9 (-0.56 percentage
points). Its first published reading gained 55 and lost 87: net -32 (-2.00 points). It returned
one reading on 1,110 messages, two on 330 and three on 160. Against k5, GOAL improved by 11
messages (+0.69 points), while first-reading acceptance fell by 10 (-0.63 points). This
continuation did not beat c6; the installed model remains `v10-ka-c6-slim`.

Reproduction after training/decoding: `node $SOP_NLU_LOCAL_DATA/brainvss/e1/chain24/evaluate.mjs`.
It runs `node $SOP_NLU_LOCAL_DATA/brainvss/v8als-review/extract-many.mjs brainvss-v10kac6gb
brainvss-v10ka2k6gb`, followed by `$SOP_NLU_LOCAL_DATA/brainvss/e1/chain24/score.mjs`. Dev counts,
official scores and judging checks are retained under `chain24/{dev-summary,scores,verdict-check}.json`;
the complete paired rows are local in `chain24/comparison.jsonl`. No variants were published.

## Chain 25: continuation of v10-ka-c6 (2026-12-03)

Chain25 uses the chain22 snapshot `1f0a0b3`, v10 records, seed 1, batch 128 and the same one-epoch
command for each checkpoint, initialized from its predecessor. The learning rates were 0.005
for the base and phase parameters and 0.002 for the scalar parameters, with `--pct-start 0.05`.
The c8 gate was a gain of at least 0.2 percentage points over c6 on the 5,796-message dev split.

| Run | Initialized from | Steps | Every move right | Gain (pp) | Premature / missed closes | Key errors | Dev loss | Free GiB before epoch |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| v10-ka-c6 | v9-ka-c5 | 6,246 | 3,650 (62.97%) | — | 738 / 731 | 649 | 0.5314 | — |
| v10-ka-c7 | v10-ka-c6 | 6,246 | 3,685 (63.58%) | +0.6039 | 747 / 756 | 670 | 0.5210 | 99.7 |
| v10-ka-c8 | v10-ka-c7 | 6,246 | 3,617 (62.41%) | -1.1732 | 762 / 770 | 692 | 0.5237 | 82.4 |

c7 met the continuation threshold and c8 completed the two-epoch budget.
c7 had the higher dev count and received the official evaluation. Chain25 retained c7 as its best checkpoint
and c8 as its last. Training took 5,745 seconds for c7 and 5,664 seconds for c8. All 125 logged steps
in each epoch reported zero forbidden key records.

### Official results

Both readers used the same 1,600 messages. The first published slot takes the valid greedy
circuit when available. The remaining slots admit distinct beam-8 circuits within one nat,
up to three readings per message.

Codex (`gpt-6.2-sol`, full mode, medium effort) judged all 105 new circuits in packets 70–72 using the
c6 rubric from snapshot `1f0a0b3`. It accepted 44 and rejected 61. All 6,200 earlier item identities
were preserved. The 1,600 decode inputs were byte-identical to c6’s.

| Run | Reading policy | L9 | L10 | L8 | Accepted (GOAL) | Rejected | Waiting | No reading |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| v10-ka-c6 | Raw greedy | 824 | 215 | 403 | 1,442 (90.12%) | 150 | 0 | 8 |
| v10-ka-c6 | First published | 824 | 216 | 403 | 1,443 (90.19%) | 156 | 0 | 1 |
| v10-ka-c6 | Up to three | 892 | 270 | 331 | 1,493 (93.31%) | 106 | 0 | 1 |
| v10-ka-c7 | Raw greedy | 820 | 230 | 392 | 1,442 (90.12%) | 148 | 0 | 10 |
| v10-ka-c7 | First published | 821 | 230 | 393 | 1,444 (90.25%) | 155 | 0 | 1 |
| v10-ka-c7 | Up to three | 895 | 269 | 335 | 1,499 (93.69%) | 100 | 0 | 1 |

Up to three readings gained 23 and lost 17 messages relative to c6 (+6 net).
The first published reading gained 28 and lost 27 messages relative to c6 (+1 net).

Reproduce training, decoding and judging with `$SOP_NLU_LOCAL_DATA/brainvss/e1/e2/chain25.sh all`.
The paired comparison used `extract-many.mjs brainvss-v10kac6gb brainvss-v10kac7gb`.
The dev decision, official scores and verdict checks are in `$SOP_NLU_LOCAL_DATA/brainvss/e1/chain25/`.

Installed `v10-ka-c7-slim` (24,011,537 bytes) as the library model. On 240 official messages,
the slim export matched all station posteriors, greedy circuits and lists of readings. The older
verifier input differed at “St.” in “High St. Kensington”. The library matched all 1,600 c7 decode
inputs. Median CPU time was 288 ms per message with four workers. All 10 syntax-contract tests
passed after switching the library link.

## Chain 26 — c7 continuation on records v11 (2026-12-03)

The installed c7 reader led chain25 with 1,499 accepted official messages. Chain26
remeasured its full checkpoint on the v11 internal dev split before training. Each epoch
used the chain25 flags, seed 1, batch size 128, learning rates 0.005 (base and phase) and
0.002 (scalar), and `--pct-start 0.05`. The training and decoder code in the v11 records
snapshot `f634bbd` matches the starting HEAD `540cc82`. Both epochs used the same
799,377 fitting messages and 5,796 held-out dev messages.

| Run | Initialized from | Steps | Every move right on v11 dev | Gain over previous (pp) | Dev loss | Free GiB before epoch |
| --- | --- | ---: | ---: | ---: | ---: | ---: |
| v10-ka-c7 | Chain25 checkpoint | 0 | 3,686 (63.60%) | — | 0.5167 | — |
| v11-ka-c9 | v10-ka-c7 | 6,246 | 3,890 (67.12%) | +3.5197 | 0.4481 | 81.4 |
| v11-ka-c10 | v11-ka-c9 | 6,246 | 3,881 (66.96%) | -0.1553 | 0.4815 | 80.1 |

c9 gained 204 correct messages over c7, clearing the 12-message threshold for c10
(0.2 percentage points before rounding). c10 finished nine messages behind c9.
The chain retained both full checkpoints, c9 as best on dev and c10 as last. Each epoch
transferred all 23,245 lexical rows in both tables and logged zero forbidden key records
at all 125 reporting steps. Training took 5,957 seconds for c9 and 6,022 seconds for c10.

### Official v1 sample

As in chain25, only the highest-dev checkpoint received official evaluation. c9 used the
same 1,600 input rows as c7, byte for byte. The first published slot takes valid greedy
output when available. Beam search at width 8 adds distinct readings within one nat, up
to three in total. The paired comparison used `extract-many.mjs brainvss-v10kac7gb
brainvss-v11kac9gb`.

| Run | Reading policy | L9 | L10 | L8 | Accepted (GOAL) | Rejected | Waiting | No reading |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| v10-ka-c7 | Raw greedy | 820 | 230 | 392 | 1,442 (90.12%) | 148 | 0 | 10 |
| v10-ka-c7 | First published | 821 | 230 | 393 | 1,444 (90.25%) | 155 | 0 | 1 |
| v10-ka-c7 | Up to three | 895 | 269 | 335 | 1,499 (93.69%) | 100 | 0 | 1 |
| v11-ka-c9 | Raw greedy | 812 | 267 | 357 | 1,436 (89.75%) | 153 | 0 | 11 |
| v11-ka-c9 | First published | 814 | 268 | 357 | 1,439 (89.94%) | 160 | 0 | 1 |
| v11-ka-c9 | Up to three | 879 | 321 | 302 | 1,502 (93.88%) | 97 | 0 | 1 |

On up to three readings c9 gained 24 messages and lost 21 against c7. On the first
published reading it gained 27 and lost 32. The historical comparison uses c7's
greedy-first ordering. A separately fitted c7 selector scored 1,446 on the first reading.

Codex (`gpt-6.2-sol`, full mode, medium effort) used c7's rubric from `1f0a0b3`
to judge the 126 new circuits in packets 74–77. It accepted 73 and rejected 53.
All corrections passed validation and all 6,316 prior item identities were preserved.

Reproduce with `$SOP_NLU_LOCAL_DATA/brainvss/e1/e2/chain26.sh all`. Matched dev counts, verdict
checks and official scores are under `$SOP_NLU_LOCAL_DATA/brainvss/e1/chain26/`.

Installed `v11-ka-c9-slim` (24,011,601 bytes) through the library's `current` link.
On the 240-message verification sample, all station posteriors, raw greedy circuits and
lists of readings matched the official c9 outputs. The verifier's older inputs differed
on “High St. Kensington”. The library matched the c9 decoder inputs on all 1,600 rows.
Median CPU time was 286 ms per message with four workers. All 11 syntax-contract tests passed.

On the full sample, the installed default returned the first published reading on 1,599
of 1,600 messages. On `syntax/eval/nlu/mtop/0011.csv#68`, its end-gather retry recovered a greedy
circuit where the official decoder fell back to beam. The scores above use the official
chain25 reading policy throughout.

## Real-text records v12 to v17: c11 to c19 (2026-12-04/05)

From c11 on, the records and results of each run are written in eval-results, not here. Every run below is one epoch
with c9's command (`runs/v11-ka-c9/manifest.json`), only `--train`, `--init` and `--out` changed (c19 adds
`--ctx-role`); builds and commands are in `$SOP_NLU_LOCAL_DATA/brainvss/e1/v<NN>/` (README, `make.sh` or `make-labels.sh`,
`train.sh`). Results: official benchmark v3, one reading, NLU / real pieces (normal text where measured); tables in
`docs/results/2026-12-04-official-3/`.

| Run | Records, init | Official v3 | Installed | Record |
| --- | --- | --- | --- | --- |
| v12-ka-c11 | v12 (v11 + 14,412 real-segment labels, K = 5), from c9 | 90.2% / 65.9% | 2026-12-04 18:24 | `docs/results/2026-12-04-v12-real-segments/` |
| v13-ka-c12 | v13 (7,128 judged labels, K = 3), from c9 | 89.6% / 65.4% | no | `docs/results/2026-12-04-official-3/` |
| v14-ka-c13 | v14 (33,443 rows, 5,411 Codex-written), from c9 | 90.8% / 67.1% | 2026-12-04 21:30 | `docs/results/2026-12-04-official-3/` |
| v14-ka-c14 | v14, from c13 | 90.5% / 69.0% (69.8%) | 2026-12-05 00:29 | `docs/results/2026-12-04-official-3/` |
| v15-ka-c15 | v15 (+ 4,356 long and targeted labels, K = 2), from c14 | 90.5% / 68.2% | no | `docs/results/2026-12-05-long-labels/` |
| v15-ka-c16 | v15, from c15 | 90.1% / 68.8% | no | `docs/results/2026-12-04-official-3/` |
| v16ns-ka-c17ns | v16ns (v15 + 27,804 pieces cut with no style token), from c14 | 91.0% / 70.6% (71.2%) | 2026-12-05 17:36 | `docs/results/2026-12-05-pieces-c17/` |
| v16-ka-c17 | v16 (v15 + 47,793 pieces, DeepSeek style token), from c14 | 90.6% / 70.1% | no | `docs/results/2026-12-05-pieces-c17/` |
| v17-ka-c18 | v17 (v15 + about 21,500 pieces cut from gold circuits), from c14 | 90.6% / 70.3% (71.4%) | no | `docs/results/2026-12-05-c18/` |
| v16ns-ka-c19 | v16ns + `--ctx-role $SOP_NLU_LOCAL_DATA/brainvss/ctxrole/f0`, from c14 | 91.6% / 73.1% (74.7%) | 2026-12-05 23:58 | `docs/results/2026-12-05-c19-ctx-role/` |

Note: the run `v16ns-ka-c17ns` was first named `v16-ka-c17`; its `manifest.json` (and the slim model's) still give
that name and `--train $SOP_NLU_LOCAL_DATA/brainvss/e1/v16/train`. The folder `v16` was later rebuilt with the DeepSeek-style
pieces for c17, so that path no longer holds c17ns's records (they are in `v16ns/`).
