# brainVSS: state of every part and the experiment plan (2026-11-29)

Read with [DESIGN.md](DESIGN.md) and [README.md](README.md). Measurements are on fresh sample f, whose texts every
brainVSS model held out of training. rVSS a19b trained on every dataset text; the fair rVSS reference is the held-out
rVSS (same recipe without the fresh-f texts): 67.5% exact on webmeet, 72% on general.

## What works and is kept

| Part | Result | Use |
| --- | --- | --- |
| B0, blocks of 8 terms for long texts | 99.5% exact read-back on whole files of up to 180 top wires (no blocks: fails past 32) | the representation for long texts; measure again on real long-text circuits when the long-texts plan has them |
| B1, the book's route book with the grouping given (five drawings with distance, vote, cleanup, per-wire cosine) | keys right 97.31% vs 95.80% for the logistic control (+1.5), 74-75% of messages with every key right vs 57%; reads deeper than trained (depth 4: 94.9% vs 92.2%) | the placement part of the reader; the base of B2 |
| B2, brainVSS as verifier | AUC 0.778 alone (ModernBERT 0.829); mean of both 0.856; 9-17 ms per circuit on CPU, 10-20x faster than ModernBERT | a fast first check; with ModernBERT a better one |

## What did not work as tried, and why

| Experiment | Result | Cause |
| --- | --- | --- |
| r0: a19b's grouping with B1's keys | 72% exact (a19b 81% on texts it saw) | keys chosen without the schema's per-wire constraints; a19b's grouping on seen texts |
| B3: the vote chooses the receiving constellation (our addition, not the book's) | level with its control after a leak fix | the book does not group by vote; it groups by gates, held-aside stars and beacons |
| B3c: a span critic plus a chart (our addition) | 36.5% exact grouping | spans without type or keys; no learned encoder; the schema is not a plain span tree; labels of mixed conventions |
| B3r: choosing among about 10 candidates | verifiers 15-31% exact; between spaCy and a19b only, 84.6% | verifiers trained to flag a suspect circuit, not to choose among near misses |
| beacon as a confidence signal | AUC 0.778 -> 0.781 | no information beyond the guided score |

## Owner decisions

- 2026-11-29: brainVSS must become a reader too (the owner trusts it more, conceptually, than rVSS); E1 is that path.
  Its decoder returns 1-3 circuits from its own VSA margins: one path where a decision is clear, a branch only where
  the top options (place into which open level, close how many levels, hold aside) are within a margin delta.
- 2026-11-29: the beacon stays, in its repaired form (`--beacon-raw`: it votes with its learned strength). It is a
  mechanism of the book, it does not harm keys (3 seeds: 97.31% vs 97.41% without it, within noise) and it raises the
  per-wire cosine the verifier uses (0.63 vs 0.55).

## Not tried yet

- **The book's reader** (`Meaning as a Path`, ch. on the pilot; `vsa-semantic-space/tool/sop/infer.py`): a probe walks the
  words; a learned gate per kind says whether a word opens a frame; words with no beacon yet are held aside and placed
  when a beacon for their kind appears; frames close and condense into their parent; the whole chart is trained by
  cos(S, S*) against the world's constellation. brainVSS has the placement (B1) but not this grouping.
- **B2c**, the learned cleanup of constellation stars, trained with a contrastive margin.
- **A typed span critic** with B1's keys.

## Plan, in order

| # | Experiment | Who | Measured against |
| --- | --- | --- | --- |
| E1 | The book's reader made recursive: gates per kind, held-aside stars, beacons, condensing, B1 placement, trained by per-wire cos(S, S*) plus key cross-entropy | code by Codex (gpt-6.2-astra) in a worktree, CPU smoke tests; trainings by the coordinator through tools/gpu-run.sh | exact circuit and GOAL on fresh f vs the held-out rVSS |
| E2 | B2c learned cleanup (contrastive), then B2 again | Codex, then measured by the coordinator | B2's AUC 0.778; margin right vs near miss |
| E3 | B1 and B2 retrained on the larger, more varied data (new general imports once labelled) | coordinator | the same fresh-f numbers |
| E4 | a chooser trained listwise on registry messages with several judged circuits (B3r v2) | coordinator | spaCy/a19b choice 84.6% |
| E5 | typed span critic with B1 keys (B3c v3), only if E1's grouping stays weak | later | E1 |
| E6 | B0 on real long-text circuits | when the long-texts plan has circuits | B0 on concatenations |

Experiments to repeat when better data exist: B1, B2, B3c (after the old agreement labels are re-judged, since their
conventions differ from the judges'), B3r's reranker, and the held-out rVSS.

## After E1c (2026-11-29, Astra's review in e1/ASTRA-REVIEW-E1C.md)

Keep the holder/lookahead gate inputs; retire the local structural softmax (no common score scale); keep explicit gate
supervision (cosine-only cannot charge a spurious wire). Next, in order: (1) measure B2's value on the real spaCy/rVSS
decision with blind judgments (rescued vs displaced, when one reading suffices, unacceptable singles over emitted
singles); (2) a matched attachment test on frozen gold-prefix states (nominal vs its holder as the relation's
destination; E1c inputs vs adding rVSS's evidence) plus an oracle replay of that choice to size the recoverable gain;
(3) B1 keys on the held-out rVSS grouping vs intact rVSS, and on gold grouping; (4) E1c's unique judged rescues when both
spaCy and rVSS fail (does it earn a third-reading slot). Defer coordination machinery, deep jumps, reopen/point.
Stopping rule: one attachment experiment and, if it succeeds, one decoder integration.

## E7: the text's star by soft reading (owner's direction, 2026-11-29; the priority)

Goal: brainVSS gives a text a star with meaning, built from the text alone, without first having to write a correct
circuit. The book's training target is cos(S, S*): the star built from the text must land near the star of the correct
circuit; the reader does not have to commit to one grouping. E7: (1) soft reading: at each word the route book places it
in every open constellation, weighted by the probability of that choice (and opens/closes as soft weights), so the text's
star is a weighted superposition; (2) trained on the star: near S* of the accepted circuit(s) of the message, far (by a
margin) from S* of near misses (judged rejections, corrections' originals, one-edit variants); (3) measured as a chooser
(rank spaCy, rVSS and their variants by distance to the text's star; pick the closest) against ModernBERT and B2, and
as a verifier (distance as a score, AUC), on held-out texts; later as an embedding for long texts. Astra advises on the
how; the direction does not change without the owner.

**E7b (2026-11-30, `e7b/README.md`): make the soft reader hold the right circuit.**
- **Dev correction.** E7's dev measures dropped the beam's own accepted history; corrected, e7a's dev challenge top-1
  is 54.1% (reported 38.6%). Where the beam holds an accepted circuit, the text star picks right 87% of the time;
  where it does not, 29%.
- **Coverage is the limit.** The beam holds an accepted circuit for 43% of dev messages.
- **Where it is lost** (Astra's trace, 400 dev messages): 34% are moves the decoder never proposes, mostly greedy
  close atoms, gathers and claims, plus reopen/point (6%); 19% are evictions just below the 8th, mostly opens and closes.
- **Star training does not raise coverage.** Round 2 on re-read beams, a constant gate loss, more data, a
  natural-beam mixture, a prefix-survival hinge, a history-weight loss: each ties or does worse. E1c's stack features
  weigh slightly better.
- **Branching raises coverage.** `decode.py --branch-atoms` (greedy decisions branch): dev 43.4% → 50.4%; label in
  the beam on fresh f 60.4% → 68.3% and on nlu 42.4% → 52.4%.
- **But the choice hardly moves**, because the new histories get little weight. Fresh f S2 accepted 90.4%
  (spaCy 92.8%); pool label 54.0% (ModernBERT 30.0%).
- **As a reader**, top-1 exact 45.0% / 29.4% (fresh f / nlu); 1–3 readings hold the label 60.6% / 44.1%.
- **Next.** Re-run the soft star on the repaired E1 reader (`e7b/HANDOVER.md`); the first readout is the mass on
  accepted histories (0.20 now).

## After E1d (2026-11-29, `e1d/README.md`)

Astra's four measurements are done. (1) On fresh f's spaCy/held-out-rVSS disagreements, no verifier picks better than
always taking spaCy: net top-one gain −62 for B2 alone, +6 for ModernBERT, −3 for their mean. B2's value is in deciding
when one reading suffices. The decision was fit on fresh e (set A) and audited frozen on fresh f: with B2 + ModernBERT,
singleton coverage goes 64.2% → 72.8% for unacceptable singles 1.44% → 1.59%. (2) Attachment, nominal or its holder:
a small two-way scorer does not beat E1c's close gate on both close directions (better where the gold stays, worse
where it goes to the holder), so it was not integrated. The oracle replay of that choice alone recovers +4.1 exact on
dev and +1.7 on fresh f. The held-out rVSS gets these attachments right no more often than free-running E1c (84.1% vs
83.5%), so this choice is not where the gap is. (3) B1's word keys on rVSS's grouping and edges: GOAL 81.0% vs 86.8%
intact (0 fixes, 25 breaks among single-key changes). On gold grouping and edges, 90.2%. (4) E1c's unique judged
rescues: 20 of 2,592 messages, so no third-reading slot. Per the stopping rule, the next effort goes to the judged
spaCy/rVSS selector (the one-reading decision), not to E1 decoder changes. If E1 is pursued, the next first-error
classes behind attachment are word keys and the relation-ambiguity mark.

## Self-review and re-prioritised plan (2026-11-30, coordinator)

The owner asked for a review of how the work was run and one consolidated plan instead of many small steps.

### What the evidence supports

| Claim | Evidence | Strength |
| --- | --- | --- |
| The mechanism is enough | every gate right: grouping 85.3%; plus word keys 88.4% (rVSS 73.5%) | strong |
| Train/read mismatches cost whole points | the one fixed (live records) gave dev grouping +3.7 and in-wire coordination 3/112 -> 90/120; eight more are listed | strong |
| The reader cannot express 7.1% of labels | 184 labels need reopen/point or an open at the end | strong |
| E1 is under-trained against rVSS | about 1-3 epochs with its stack parts vs 8; each epoch gives about +1.5-2 dev grouping and -10% close errors | medium (one seed) |
| No architecture change tried so far helps | one softmax, larger memories, head at close, coordination drawing: neutral or worse at equal budget | medium |
| "rVSS's view adds nothing" | a probe trained on 15,000 messages only | weak: do not rely on it |

### What was wrong in the execution

1. Architecture experiments ran on a base with known code defects, so every comparison was confounded.
2. One GPU, no order: low-value runs (larger memories, E7b evals) ran before the main fix.
3. Each variant was judged by a full free decode (25+ minutes of CPU), although a teacher-forced table is enough
   once training and reading agree.
4. Teacher-forced tables were read on fresh f, the held-out set. Selection must use dev; fresh f is for the end.
5. Budgets were unequal and seeds single; small differences were read as results.
6. Several agents edited one working tree; one commit took another agent's unfinished edits.

### The plan: one base, one experimental module, cheap checks

**Fixed in the architecture (principle, no experiment needed):**
1. One state description for training and reading, with the parity check as a standing test (0 differences).
2. The full move set: reopen, point, an open at the end, the message level described like a wire. Target: every
   label's oracle path can be replayed (reachability about 100%, now 92.9%).
3. The same legality rules in training records and in reading.
4. Training budget matched to rVSS (8 epochs) before any comparison with rVSS.

These make the new base, **E1v2** (records v6).

**Experimental, modular, behind a flag:** the gates also read the wires' stars (`--starread`). It is kept only if
it wins the cheap checks at equal budget. No other variant is started without a positive probe.

**Cheap indirect checks, in this order (a later one runs only if the earlier passes):**

| Check | Cost | Passes when |
| --- | --- | --- |
| Parity test | seconds | 0 differences between training records and reading |
| Reachability | minutes, CPU | the label's moves replay for about 100% of dev labels |
| Teacher-forced table on dev records (not fresh f): close errors (premature, missed, stay after a close), open errors, key errors, messages with every move right | 2-3 minutes, GPU | better than the base at the same budget; "every move right" tracks free exact (42.0% vs 40.9% on dev) |
| Paired decode on dev500 | 10 minutes, CPU | more messages fixed than broken (sign test), not only a higher percentage |
| Full dev and fresh f decode, class table against rVSS | 1 hour, CPU | only for the final model of a stage |

**Order of work.** (1) E1v2 base: parity fixes and moves, checks 1-2. (2) `--starread` screened on E1v2 with
check 3, then 4. (3) One long run of the chosen configuration to the matched budget, check 3 after every epoch,
check 5 at the end. (4) The soft star (E7) and the official benchmark on the result. (5) Only then Astra on the
remaining failures.
