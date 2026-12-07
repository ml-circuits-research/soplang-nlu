# brainVSS E1d: the experiments after Astra's review of E1c

This page covers the four measurements that Codex gpt-6.2-astra recommended after E1c
([../e1/ASTRA-REVIEW-E1C.md](../e1/ASTRA-REVIEW-E1C.md)), and the reconciliation of the first-error counts. For each one
it gives what was done, the numbers, every simplification, and the commands. Kind: Reference. Read it with
[../PLAN.md](../PLAN.md), [../e1/README.md](../e1/README.md), [../r0b/README.md](../r0b/README.md) and
[../README.md](../README.md) (B1, B2).

Fresh sample f has 2,592 messages (1,892 webmeet, 700 general). Its texts were held out of every brainVSS training and of
the held-out rVSS (`$SOP_NLU_LOCAL_DATA/brainvss/b3/rvss-nf.jsonl`). Nothing below was tuned on fresh f. "Acceptable" means
judged level L8, L9 or L10: `levelOf` in `tests/benchmark/syntax/lib.mjs`, with the registry, the four-readers run
(`docs/results/2026-11-29-fresh-f-four-readers`) and this experiment's Codex verdicts. The Codex judge was
`judge-batch.mjs --mode full --rows 150`, gpt-6.2-sol medium, at most 3 processes.

## Results in short

| Step | Result (fresh f unless said) | Decision |
| --- | --- | --- |
| 1a. Choosing between spaCy and held-out rVSS where they disagree (940 messages) | net top-one change against always-spaCy: B2 alone −62 (68 rescued, 130 displaced), ModernBERT +6, B2 + ModernBERT −3; a perfect judge would gain +89 | reranking these two readings has no top-one value |
| 1b. "One reading suffices", fit on fresh e, frozen, audited on fresh f | B2 + ModernBERT: singleton coverage 64.2% → 72.8%, unacceptable singles 1.44% → 1.59%, set coverage 96.18% → 95.95%, mean readings 1.358 → 1.272; B2 alone: 68.6%, 1.69%; ModernBERT alone: 68.5%, 1.46% | B2's value is here: as a partner of ModernBERT, deciding when one reading is enough |
| 2. Matched attachment test (nominal or its holder) | E1c close gate 88.4% right on dev (91.5% on fresh f); scorer with E1c inputs 89.4% (89.1%), with rVSS inputs 90.0% (89.7%): better where the gold stays, worse where it goes to the holder | neither scorer wins on both close directions: no decoder integration (Astra's rule) |
| 2. Oracle replay of that choice alone | dev: exact 43.8% → 48.0%, grouping 53.1% → 58.9% (101 messages gained, 0 lost); fresh f: exact 53.8% → 55.6%, grouping 62.6% → 65.9% (45 gained, 0 lost) | recoverable, but a perfect choice would close about 2 of the 14 exact points to rVSS on fresh f |
| 2. Who gets these attachments right | free-running E1c 83.5%, held-out rVSS 84.1% on the same 2,645 fresh-f boundaries | the gap to rVSS is not in this choice |
| 3. B1 word keys on held-out rVSS's grouping and edges | GOAL 81.0% vs 86.8% for intact rVSS; with one word key changed: 0 fixes, 25 breaks; on gold grouping and edges 90.2% (webmeet 92.1%, general 85.0%) | B1's keys added afterwards do not help rVSS; a hybrid is capped near 90% |
| 4. E1c's unique rescues (spaCy and rVSS both unacceptable) | 20 of 2,592 messages (0.77%) for a third reading on 35% of messages | E1c does not earn a third-reading slot |
| First-error counts | greedy `e1b` dev: 983 exact + 1,460 with a first difference = 2,443; the old table's 1,455 rows are those failures, its "1,016 exact" was a wrong figure | reconciled |

## 1. B2 on the real spaCy / held-out rVSS decision

**Judging.** Every distinct spaCy circuit and every held-out rVSS circuit on fresh f now has a judge's verdict. That
includes the 877 circuits that had only counted as acceptable because they matched an earlier label that no judge had
seen (an "agreement" label). Codex judged 478 circuits. 5 of them came back as rejections whose corrected circuits were
invalid, so they were judged again in verdict-only mode (all 5 rejected). Of the 399 agreement circuits judged for the
first time, 5 were rejected (1.3%). When spaCy and the held-out rVSS write the same circuit, it is now acceptable on
98.96% of webmeet messages (1,145 of 1,157) and 97.98% of general messages (485 of 495).

**Scores.** B2 is the guided score (route book `b2/runs/rb-noA`, which never saw set A or fresh f), calibrated exactly as
in `b2/calibrate.py`: one logistic regression fit on set A of the registry. ModernBERT is `holdout-e5`. Both were run on
all 6,961 distinct circuits of fresh f and fresh e, on the CPU.

### (a) Choosing one reading where spaCy and the held-out rVSS disagree (fresh f)

There are 940 disagreements: 735 webmeet, 205 general. On these, spaCy is acceptable 774 times and rVSS 621 times; both
are acceptable 532 times and neither 77 times. "Rescued" means spaCy was unacceptable and the chosen rVSS reading was
acceptable. "Displaced" means spaCy was acceptable and the chosen rVSS reading was not. "Net" is rescued minus displaced,
which is the change in top-one acceptable readings.

| Chooser | Area | rVSS chosen | Rescued | Displaced | Net | Top-one acceptable |
| --- | --- | ---: | ---: | ---: | ---: | ---: |
| always spaCy | all / webmeet / general | 0 | 0 | 0 | 0 | 82.3% / 80.5% / 88.8% |
| B2 alone | all | 555 | 68 | 130 | **−62** | 75.7% |
| | webmeet | 442 | 61 | 96 | −35 | 75.8% |
| | general | 113 | 7 | 34 | −27 | 75.6% |
| ModernBERT holdout-e5 | all | 453 | 76 | 70 | **+6** | 83.0% |
| | webmeet | 363 | 68 | 58 | +10 | 81.9% |
| | general | 90 | 8 | 12 | −4 | 86.8% |
| B2 + ModernBERT (mean) | all | 479 | 80 | 83 | **−3** | 82.0% |
| | webmeet | 376 | 72 | 62 | +10 | 81.9% |
| | general | 103 | 8 | 21 | −13 | 82.4% |
| judge (oracle) | all | 89 | 89 | 0 | +89 | 91.8% |

On fresh f's disagreements, no verifier improves on always taking spaCy. B2 alone loses 62 acceptable readings. The
mean of B2 and ModernBERT breaks even overall: it gains 10 on webmeet and loses 13 on general. On the fit split (fresh e,
set-A texts, where rVSS was a model that had trained on those texts), the same choosers gain +33 (B2), +46 (ModernBERT)
and +49 (mean). That rVSS is better on fresh e than on fresh f: 263 of 323 webmeet disagreements acceptable there,
against 489 of 735 here. The 84.6% "chooser" figure from B2's README came from a set where rVSS was strong. Against the
held-out rVSS, picking between the two readings has no top-one value.

### (b) One reading suffices: the decision fit on fresh e, audited frozen on fresh f

On a disagreement, the chooser picks a reading, and a confidence model says whether that reading alone suffices. The
confidence model is a logistic regression over the two circuits' scores and "the pick is spaCy's". It was fit on the
443 judged disagreements of fresh e whose texts are in set A (993 messages). The threshold t is the lowest one whose
disagreement singles on that split are at most 2% unacceptable. Then t was frozen and applied to fresh f. The baseline
is the two-reading rule: one reading when spaCy and rVSS agree, both when they disagree.

| Confidence from | t | Area | Unacceptable singles / singles | Singleton coverage | Disagreement singles (unacceptable) | Set coverage | Mean readings |
| --- | ---: | --- | ---: | ---: | ---: | ---: | ---: |
| baseline (two-reading rule) | | all | 1.44% | 64.2% | 0 | 96.18% | 1.358 |
| | | webmeet | 1.20% | 61.7% | 0 | 95.98% | 1.383 |
| | | general | 2.02% | 70.9% | 0 | 96.71% | 1.291 |
| B2 + ModernBERT | 0.946 | all | **1.59%** | **72.8%** | 225 (6) | 95.95% | 1.272 |
| | | webmeet | 1.41% | 71.1% | 179 (5) | 95.72% | 1.289 |
| | | general | 2.03% | 77.4% | 46 (1) | 96.57% | 1.226 |
| B2 alone | 0.922 | all | 1.69% | 68.6% | 116 (6) | 95.95% | 1.314 |
| | | webmeet | 1.51% | 66.5% | 92 (5) | 95.72% | 1.335 |
| | | general | 2.12% | 74.3% | 24 (1) | 96.57% | 1.257 |
| ModernBERT alone | 0.935 | all | 1.46% | 68.5% | 112 (2) | 96.10% | 1.315 |
| | | webmeet | 1.27% | 66.6% | 93 (2) | 95.88% | 1.334 |
| | | general | 1.94% | 73.6% | 19 (0) | 96.71% | 1.264 |

Here B2 has measurable value, but mostly together with ModernBERT. The frozen B2 + ModernBERT decision answers 8.7 more
points of messages with one reading (64.2% → 72.8%) for +0.15 points of unacceptable singles (1.44% → 1.59%) and −0.23
points of set coverage. The disagreement singles it adds are 2.7% unacceptable (6 of 225), against the 2% target on
the fit split. B2 alone adds half as many singles at a worse rate (6 of 116, 5.2%). ModernBERT alone adds about as many
as B2 alone at a better rate (2 of 112). The 2% operating point holds overall for webmeet. General is at 2.0% already
under the baseline, because its agreement singles are 2.0% unacceptable.

## 2. Matched attachment test on frozen gold-prefix states

**Boundaries** (`attach.py`). The gold moves have just placed word s−1. The constellation X on top is a nominal that E1
may close (it has a head and nothing held aside). The gold moves then close k constellations and open a relation at s.
The holder H is the nearest open nominal, clause or coordination below X; relations in between are skipped. A
two-way boundary has k = 0 (stay in X) or k = k_H (go to H).

| Set | Messages | Relation boundaries under a closable nominal | Two-way | Gold stays / gold to H | Deeper than H | No holder |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| train (every 8th message, dev and fresh f left out) | 29,925 | 42,370 | 35,012 | 55.2% / 44.8% | 4,653 | 2,608 |
| dev split | 2,443 | 3,449 | 2,870 | 1,587 / 1,283 | 356 | 215 |
| fresh f | 2,581 | 3,217 | 2,645 | 1,463 / 1,182 | 397 | 171 |

**Scorer** (`attach_fit.py`). For each destination it computes s(d) = MLP over that destination's evidence, the shared
evidence and lexical embeddings. It is trained with a two-way cross-entropy (hidden 64, 3 seeds). The epoch was chosen
on 10% of the training messages; 12 epochs left it undertrained, so the table shows the 40-epoch runs.
- E1c inputs: wire type; the kind posterior and lexical identity (a hashed embedding) of the head or verb and of the
  opener; occupied and empty keys; distances; the depth of H; the route book's votes for word s in that destination (as
  the opener of a relation: log-probability of `rel`, best, margin, each of the five drawings' similarity with `R_rel`;
  as a word: best, margin). Shared: the kinds and lexical identities of s, s+1 and s+2; the number of stars held aside.
- rVSS inputs: the same, plus station-HMM posteriors (of s, s+1, s+2, the next content word, and each destination's
  head and opener), the last closed wire (type, key, held or not, size, distance, whether it is the destination's child)
  and the held-aside items by type and level.

Baselines on the same boundaries: E1c's close gate of X (it closes, so the relation goes to H), and E1c's two whole paths
as its decoder scores them (stay plus open a relation in X, against close X, place it, close the relations in between,
stay in H, open a relation in H).

| Decision (right %) | dev: all | dev: gold stays | dev: gold to H | fresh f: all | fresh f: gold stays | fresh f: gold to H |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| E1c close gate (baseline) | 88.36 | 86.01 | 91.27 | 91.53 | 90.36 | 92.98 |
| E1c whole paths | 89.83 | 90.67 | 88.78 | 93.04 | 95.08 | 90.52 |
| scorer, E1c inputs (seeds 1 / 2 / 3) | 89.13 / 89.23 / 89.83 | 89.1 / 90.2 / 91.6 | 89.2 / 88.0 / 87.6 | 89.72 / 88.58 / 89.07 | 92.0 / 90.9 / 91.9 | 86.9 / 85.7 / 85.5 |
| scorer, rVSS inputs (seeds 1 / 2 / 3) | 90.28 / 89.86 / 89.86 | 91.2 / 90.7 / 89.9 | 89.2 / 88.8 / 89.8 | 90.40 / 89.30 / 89.30 | 93.2 / 91.3 / 91.1 | 86.9 / 86.8 / 87.1 |

The scorer did not win on both close directions. It is better than the close gate where the gold stays in the nominal
(fewer premature closes), and worse where the gold goes to the holder. Overall it gains about 1.0 (E1c inputs) and
1.6 (rVSS inputs) points on dev, but loses about 2.4 and 1.8 points on fresh f. Against E1c's own whole-path score it
is level on dev and 3 to 4 points worse on fresh f. Paired on dev against the gate (seed 1, E1c inputs): it is right
where the gate is wrong 185 times, and wrong where the gate is right 163 times. rVSS's extra evidence adds about 0.6
points on dev. Following Astra's rule, neither scorer wins, so neither was integrated into the decoder.

**Where rVSS gets the attachment right** (`attach_inspect.py`, fresh f, the same 2,645 two-way boundaries): this checks
where each reader's own final reading puts the relation that begins at s.

| Reader | Right | Where gold stays | Where gold goes to H | No relation opened at s | Other destination |
| --- | ---: | ---: | ---: | ---: | ---: |
| E1c `e1cc`, free running (greedy) | 83.48% | 87.42% | 78.60% | 126 | 299 |
| held-out rVSS | 84.08% | 87.29% | 80.12% | 151 | 253 |
| E1c with the oracle's attachment (below) | 90.81% | 94.26% | 86.55% | 95 | 136 |

At these boundaries the free-running E1c places the relation almost as well as the held-out rVSS: 0.6 points apart, on
the same 2,645 cases. The 14-point exact gap between them is not in this choice.

**Oracle replay** (`decode_attach.py --oracle`, greedy, the same decoder as `e1cc` b1). At a gold two-way boundary, the
close gates are forced towards the gold destination. The destination is found by its words before s in E1c's own
stack. Nothing else is supplied.

| Decoding (greedy) | Set | Valid | Exact | Grouping exact | Grouping with types | Word keys right | Attachment right at the boundaries |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: |
| E1c `e1cc-s1` | dev all | 95.87% | 43.84% | 53.09% | 52.84% | 95.53% | 79.72% |
| E1c + oracle attachment | dev all | 95.82% | **47.97%** | **58.94%** | 58.66% | 95.59% | 90.35% |
| E1c / + oracle | dev webmeet | 95.23 / 95.18% | 42.57 / 46.33% | 53.00 / 58.38% | | | |
| E1c / + oracle | dev general | 97.58 / 97.58% | 47.27 / 52.42% | 53.33 / 60.45% | | | |
| E1c `e1cc-s1` | fresh f all | 96.30% | 53.82% | 62.61% | 62.61% | 95.05% | 83.48% |
| E1c + oracle attachment | fresh f all | 96.22% | **55.56%** | **65.90%** | 65.90% | 95.09% | 90.81% |
| E1c / + oracle | fresh f webmeet | 95.51 / 95.45% | 53.12 / 54.65% | 61.55 / 64.74% | | | |
| E1c / + oracle | fresh f general | 98.43 / 98.29% | 55.71 / 58.00% | 65.47 / 69.05% | | | |

Messages exact with the oracle and not without it: 101 on dev and 45 on fresh f. None went the other way. Even with the
oracle, about 10% of the boundaries stay wrong: 111 dev boundaries open no relation at s, and 158 put it somewhere else
because E1c's own stack had already left the gold path. The first errors with the oracle (dev, `results/oracle-dev-b1-first-error.json`)
show the next classes: word key 283, relation ambiguity 218 (181 without the oracle), premature close 217 (329), missed
close 133 (212), type of an open 120, open versus place 91, reopen or point 71. Fixing this choice brings out the
relation-ambiguity mark and the word keys behind it.

The oracle gain is moderate: +4.1 exact points on dev and +1.7 on fresh f, against a 14-point gap to the held-out rVSS.
The scorer did not win on both close directions, so Astra's second branch (integrate its score difference) does not
apply. Her fallback branch says to inspect where rVSS gets the attachment right. It does so no more often than E1c, so
deeper stack memory for this choice is not where the gap is.

## 3. B1 keys on a supplied grouping, with the supplied structural edges kept

r0b re-keyed every star of the supplied grouping, child wires included. Here (`b1keys.py`) B1's frozen route-book scores
(r0b's cache, `full-beacon-raw-s1`) set only the words' keys, decoded jointly legal per wire (r0b's word part). Every
child wire keeps the key the grouping reader gave it (subject, complement, rel, to, conjunct, ellipsis), and so do
pointers and gathered conjuncts. As a check, the reader's own moves were replayed: 68.48% exact, against 68.52% for
rVSS's circuits; 1 circuit does not derive. Codex judged the 49 new circuits that no earlier verdict covered. Levels in
this table count this experiment's verdicts on agreement labels, so intact rVSS is 86.8% here; the four-readers table
had 87.0%.

| Reader (fresh f) | Exact (all) | GOAL all | webmeet | general |
| --- | ---: | ---: | ---: | ---: |
| held-out rVSS, intact | 68.52% | **86.8%** | 86.4% | 88.1% |
| rVSS grouping and edges, B1 word keys (E1d) | 61.38% | 81.0% | 81.8% | 78.9% |
| rVSS grouping, B1 re-keys every star (r0b joint) | 60.80% | 80.0% | 80.8% | 77.7% |
| gold grouping and edges, B1 word keys (E1d) | 84.76% | **90.2%** | 92.1% | 85.0% |
| gold grouping, B1 re-keys every star (r0b joint) | 83.22% | 88.8% | 90.7% | 83.6% |

With rVSS's grouping, B1 changes the word keys in 380 messages (703 words; 1 word in 114 messages, 2 in 223, 3 or
more in 43). Message by message against intact rVSS:

| Messages | Both accepted | Only rVSS accepted | Only B1 keys accepted | Neither |
| --- | ---: | ---: | ---: | ---: |
| all that differ (381) | 109 | 158 | 6 | 108 |
| B1 changed exactly 1 word key (114) | 49 | **25** | **0** | 40 |
| B1 changed 2 word keys (223) | 55 | 114 | 6 | 48 |
| B1 changed 3 or more (43) | 5 | 18 | 0 | 20 |

B1's keys on rVSS's grouping fix nothing that rVSS's own keys got wrong when they change a single key: 0 fixes, 25
breaks. Over all changed messages there are 6 fixes and 158 breaks. Keeping the supplied edges is about 1 point better
than r0b's full re-keying (81.0% against 80.0%; 26 messages accepted only with the edges kept, 0 the other way), and
still 5.8 points below intact rVSS. With the gold grouping and gold edges, B1's word keys reach 90.2%. That is above
intact rVSS on webmeet (92.1% against 86.4%) and below it on general (85.0% against 88.1%). Against rVSS: 248 messages
accepted only with B1 on gold grouping, 161 only with rVSS. So a hybrid of a better grouping with B1's keys is capped
near 90% GOAL. The grouping reader's keys, read together with its grouping, are better than B1's keys added afterwards.

## 4. E1c's unique judged rescues: does it earn a third-reading slot?

The best E1c candidate on dev is `e1cc-s1`, greedy, decoded on fresh f (`../e1/` outputs). Codex judged the 70 E1c
circuits on messages where spaCy and the held-out rVSS are both unacceptable and E1c writes a new valid circuit (65,
then 5 more after the agreement circuits were judged).

| Area | Messages | spaCy and rVSS both unacceptable | E1c new and valid there | E1c accepted there (unique rescues) | A third reading added (E1c differs from both) | of which spaCy and rVSS already disagree | Rescues among those |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| all | 2,592 | 99 | 81 | **20** (0.77%) | 916 (35%) | 519 | 12 |
| webmeet | 1,892 | 76 | 63 | 18 (0.95%) | 679 | 420 | 10 |
| general | 700 | 23 | 18 | 2 (0.29%) | 237 | 99 | 2 |

E1c does not earn a third-reading slot. Giving it the slot whenever it differs from both readers adds 0.35 readings
per message for +0.77 points of set coverage. 8 of the 20 rescues are on messages where spaCy and rVSS agree, so taking
them would also end those messages' single readings. Adding E1c only where spaCy and rVSS already disagree costs 519
extra readings (+0.20 per message) for 12 rescues (+0.46 points).

## The first-error counts (1,455 against 1,427)

`first_error.py` walks the decoded moves beside the gold moves. An open is compared without its key in the holder;
that key is compared when both close. Each message counts once, at its first difference. On `e1b-s1` greedy on the dev
split, the decode the E1 table was taken from:

| | Messages |
| --- | ---: |
| exact (write.mjs against the gold moves of `dev.jsonl`) | 983 |
| no difference in the moves | 983 (all of them exact; no exact message differs, no identical one is inexact) |
| with a first difference | 1,460 |

The two halves sum to the 2,443 messages. The E1 README's "1,016 exact" matches no decode: greedy `e1b` has 983, beam 8
has 1,000 and `e1b-cont` has 1,026. Its rows sum to 1,455, which is the failure count of the greedy decode (1,460) less
5 messages; the 2 with no reading are probably among them. So the error budget was right, and the exact figure printed
beside it was wrong. With one category per message (premature close 352, word key 293, missed close 218, relation
ambiguity 185, type of an open 130, open versus place 89, reopen or point 59, where a closed one goes 46, clause form
31, one side ends first 31, claim 24, no reading 2), the table sums to 1,460. For `e1cc-s1`: 1,071 exact, 1,372 with a
first difference (premature close 329, word key 271, missed close 212, relation ambiguity 181, type of an open 113, open
versus place 82, reopen or point 61, where a closed one goes 45, one side ends first 37, claim 22, clause form 18, no
reading 1).

## Simplifications (none silent)

| What | How it is simplified |
| --- | --- |
| fit split for "one reading suffices" | No judged messages other than fresh f have a held-out rVSS reading (the held-out rVSS trained on every other text). The fit used fresh e (set-A texts), where rVSS is a17, which had trained on those texts, so rVSS is stronger there than on fresh f. B2's route book never saw set A, but B2's 12-weight calibration was fit on set A's registry judgments, which include fresh e's. ModernBERT holdout-e5 was trained without fresh e |
| threshold target | t keeps the disagreement singles at ≤2% on the fit split, a portable target. The overall rate also includes agreement singles, which differ between the two samples |
| judging | One Codex judge per circuit, not blind across readers (each circuit judged alone, without the other reader's circuit). 5 circuits whose full-mode corrections were invalid were judged in verdict-only mode. This experiment's verdicts are in `$SOP_NLU_LOCAL_DATA/brainvss/e1d/*/judging*` and are not published to the registry |
| B2 features | Recomputed for every circuit with this experiment's station posteriors. They agree with B2's earlier features within 0.032 on the 2,296 shared circuits. ModernBERT scores agree within 2e-5 |
| attachment boundaries | Only relations opened right after a placed word, under a nominal on top with a head and nothing held aside. Destinations deeper than the holder (397 on fresh f) are left out. The holder skips relations in between |
| scorer data | Every 8th training message (29,925 messages, 35,012 boundaries), not the full set. Features come from E1c's frozen kinds and route book. The lexical identity is a hashed embedding (16,384 buckets, 8 dimensions) |
| scorer epochs | 12 epochs left the scorer undertrained (validation still rising), so it was rerun at 40 epochs. Both runs are kept (`results/attach-fit-12ep.json`, `attach-fit-40ep.json`). The conclusion holds for both |
| whole-path baseline | Each closing constellation is placed by its best key, and close atoms are decoded greedily, as the decoder does with beam 1 |
| oracle replay | Greedy (beam 1). The gold destination is matched to E1c's stack by its words before s. When no open constellation has them (E1c went astray earlier), nothing is forced. Only the close gates are forced, and only until something opens at s; the relation's open, its key and every word key stay E1c's. A forced decision scores log 1. A first replay lacked the "until something opens at s" check and forced closes of constellations just opened for the relation (it lost 69 exact messages on fresh f); its outputs were deleted |
| integration | Not run, because the scorer did not win on both close directions (Astra's rule). `decode_attach.py --scorer --weight` is written but was never decoded with a nonzero weight; without hooks the decoder gives E1c's moves exactly (30 dev messages checked), and the score term is added only when the weight is nonzero |
| E1c's third reading | Only `e1cc-s1` greedy was judged, not its beam n-best |
| B1 word keys | r0b's frozen scores were read with r0b's independent keys as context. The word part is decoded per wire, and child keys are never revised |

## Commands

```sh
B=$SOP_NLU_LOCAL_DATA/brainvss; D=$B/e1d/b2; R=$SOP_NLU_LOCAL_DATA/rvss/model; PY=/home/salboaie/nlp-venv/bin/python; ST=$R/stations.jsonl,$R/stations-fresh-f.jsonl
F=$SOP_NLU_RUNS/2026-11-28-syntax-benchmark-fresh-f; E=$SOP_NLU_RUNS/2026-11-28-syntax-benchmark-fresh-e
# 1. readings, levels, circuits to judge; verifiers; the decision
node --max-old-space-size=24000 strategies/brainvss/e1d/circuits.mjs $SOP_NLU_RUNS/2026-11-29-fresh-f-four-readers $F/spacy.jsonl $B/b3/rvss-nf.jsonl $D/fresh-f --parts $D/judging-f --write-parts 1
node --max-old-space-size=24000 strategies/brainvss/e1d/circuits.mjs $E $E/spacy.jsonl $E/rvss.jsonl $D/fresh-e --parts $D/judging-e --write-parts 1 --only $B/b2/registry-A-texts.jsonl
for k in 1 2 3; do node tests/benchmark/syntax/codex/judge-batch.mjs $D/judging-f/part-$k.csv --mode full --rows 150 & done; wait   # (then judging-e)
#   (run circuits.mjs again without --write-parts to read the verdicts)
node strategies/rvss/data/stations.mjs $D/stations-e1d.jsonl $D/fresh-f.circuits.jsonl $D/fresh-e.circuits.jsonl
for s in fresh-f fresh-e; do node strategies/brainvss/b2/to-moves.mjs $D/$s.circuits.jsonl $D/$s.moves.jsonl
  CUDA_VISIBLE_DEVICES= $PY strategies/brainvss/b2/features.py $B/b2/runs/rb-noA $D/$s.moves.jsonl $D/stations-e1d.jsonl $D/feat-$s.jsonl --threads 3; done
#   ModernBERT: score.py --in $D/mb-in.jsonl (the two circuit files, fresh f first, numbered in order) --model $SOP_NLU_LOCAL_DATA/verifier/models/holdout-e5
$PY strategies/brainvss/e1d/b2_decision.py $D $D/decision.json
# 2. boundaries (CPU, 2 shards for train), the scorer, the replay
M=$B/e1/runs/e1cc-s1; A=$B/e1d/attach
$PY strategies/brainvss/e1d/attach.py extract $M $B/e1/dev.jsonl $ST $A/dev.npz
$PY strategies/brainvss/e1d/attach.py extract $M $B/b1/fresh-f.jsonl $ST $A/fresh-f.npz
$PY strategies/brainvss/e1d/attach.py extract $M $R/distill19s.jsonl $ST $A/train-0.npz --every 8 --skip-dev --exclude $R/fresh-f-inputs.jsonl --shard 0/2   # and 1/2
$PY strategies/brainvss/e1d/attach_fit.py $A $A/fit-40ep.json --inputs e1c,rvss --epochs 40
$PY strategies/brainvss/e1d/attach_inspect.py $B/b1/fresh-f.jsonl $A/inspect-fresh-f.json e1cc-free=$B/e1/decode/e1cc-s1-fresh-f-b1-decoded.jsonl rvss-heldout=$B/r0b/rvss-nf.moves.jsonl
$PY strategies/brainvss/e1d/decode_attach.py $M $B/e1/dev.jsonl $ST $A/decode/oracle-dev-b1-decoded.jsonl --oracle $B/e1/dev.jsonl
$PY strategies/brainvss/e1d/decode_attach.py $M $R/fresh-f-inputs.jsonl $ST $A/decode/oracle-fresh-f.part0 --oracle $B/b1/fresh-f.jsonl --shard 0/2   # and 1/2
node strategies/brainvss/e1/write.mjs <decoded> <outputs> [--gold $B/e1/dev.jsonl]; $PY strategies/brainvss/e1/measure.py <decoded> <outputs> <gold> <measure.json>
# 3. B1 word keys on the supplied grouping and edges
for g in rvss-nf gold; do $PY strategies/brainvss/e1d/b1keys.py $B/b1/runs/full-beacon-raw-s1 $B/r0b/$g.moves.jsonl $ST $B/r0b/$g $B/e1d/b1keys/$g.jsonl; done
node strategies/brainvss/r0b/write.mjs $B/e1d/b1keys/rvss-nf.jsonl $B/b3/rvss-nf.jsonl $B/e1d/b1keys/a-rvss-nf
node strategies/brainvss/r0b/write.mjs $B/e1d/b1keys/gold.jsonl gold $B/e1d/b1keys/b-gold
V=$B/e1d/b1keys/judging,$B/r0b/judging-a,$B/r0b/judging-b,$D/judging-f
node --max-old-space-size=24000 strategies/brainvss/e1d/pairwise.mjs export $V b1w-rvss=$B/e1d/b1keys/a-rvss-nf.joint.jsonl b1w-gold=$B/e1d/b1keys/b-gold.joint.jsonl
node --max-old-space-size=24000 strategies/brainvss/e1d/pairwise.mjs table $V rvss=$SOP_NLU_RUNS/2026-11-29-fresh-f-four-readers/rvss-heldout.jsonl \
  b1w-rvss=$B/e1d/b1keys/a-rvss-nf.joint.jsonl r0b-joint=$B/r0b/a-rvss-nf.joint.jsonl b1w-gold=$B/e1d/b1keys/b-gold.joint.jsonl \
  r0b-gold=$B/r0b/b-gold.joint.jsonl --pairs rvss:b1w-rvss,b1w-gold:rvss --by $B/e1d/b1keys/rvss-nf.jsonl:word_keys_changed --out $B/e1d/b1keys/pairwise.json
# 4. E1c's unique rescues
V=$B/e1d/third/judging,$D/judging-f; S="spacy=$F/spacy.jsonl second=$B/b3/rvss-nf.jsonl third=$B/e1/decode/e1cc-s1-fresh-f-b1-outputs.jsonl"
node --max-old-space-size=24000 strategies/brainvss/e1d/pairwise.mjs export $V $S --both-fail spacy,second   # judge the parts, then:
node --max-old-space-size=24000 strategies/brainvss/e1d/pairwise.mjs third $V $S --out $B/e1d/third/third.json
# first errors
$PY strategies/brainvss/e1d/first_error.py $B/e1/decode/e1b-s1-dev-b1-decoded.jsonl $B/e1/decode/e1b-s1-dev-b1-outputs.jsonl $B/e1/dev.jsonl out.json
```

## Files

| File | What |
| --- | --- |
| `circuits.mjs` | step 1: spaCy's and the second reader's readings with levels and who settled them; distinct circuits; Codex parts |
| `b2_decision.py` | step 1: choosers on disagreements (rescued, displaced, net), the one-reading decision fit on fresh e and audited on fresh f |
| `attach.py` | step 2: boundaries on gold-prefix states, both destinations' evidence, E1c's gate and whole-path scores |
| `attach_fit.py` | step 2: the two-way scorer (E1c inputs, rVSS inputs, ablations), measured against E1c on the same boundaries |
| `attach_inspect.py` | step 2: where each reader's final reading puts the relation at the gold boundaries |
| `decode_attach.py` | step 2: E1c's decoder with the oracle's attachment, or with the scorer's score difference at those boundaries |
| `b1keys.py` | step 3: B1's word keys on a supplied grouping with its structural edges kept |
| `pairwise.mjs` | steps 3 and 4: judged levels, message-by-message comparisons, exports to judge, unique rescues of a third reader |
| `first_error.py` | where a free reading first leaves the gold moves, crossed with exact |
| `results/` | copies of every measure (the large files and the verdicts are in `$SOP_NLU_LOCAL_DATA/brainvss/e1d/`) |
