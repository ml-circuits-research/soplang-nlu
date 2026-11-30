# brainVSS: everything tried, the results, and possible execution errors (review pack)

Written 2026-11-30 at the owner's request, for a deeper review in an independent session with another harness and
another model. Brief: brainVSS has been worked on for three days and still reads worse than rVSS. Something may be
wrong in how we execute, not only in the ideas. Read this page first; every claim names the record that holds it.

## 1. What brainVSS is and what it must do

- **What it is.** brainVSS is a syntax reader built on VSA (vector symbolic architecture: phase vectors of D=1024,
  binding, bundling, cleanup). It follows the owner's book "Meaning as a Path": a route book of five drawings that
  vote on a key, cleanup, a beacon, constellations condensed into stars, gates for open/close, and stars held aside.
  The design is in `DESIGN.md`. The changes made against the book are in `../../docs/brainvss/book-changes.md`.
- **What it reads.** It reads a message word by word with an explicit stack of open wires and writes a circuit. A
  circuit is a DAG of wires (clause, nominal, relation, coordination) with keyed slots; the schema is in
  `../../docs/schema/`. The stack and move executor is shared with rVSS: `../rvss/model/core.py`. The oracle that
  turns a circuit into moves is `../rvss/hierarchy-checks/v2/oracle2.mjs`, with `late: true`.
- **The comparison reader.** rVSS is a VSA reader with a learned move classifier (pilot: one softmax over 45 moves),
  in `../rvss/model/`. The held-out rVSS, trained without the fresh-f texts, is the fair comparison.
- **The owner's aims.** A reader that groups at least as well as rVSS, that gives each text a star (an embedding),
  and that returns 1-3 readings with measurable uncertainty.

## 2. Data and splits

| Set | What | Use |
| --- | --- | --- |
| E1 training records | from `.local-data/rvss/model/distill19s.jsonl` (+ stations), `prep.py`; v3 = old, v4 = live state (`--live`), v5 = v4 + reopen/point + message level as a wire | training |
| dev | 2,443 messages E1 never trained on (`.local-data/brainvss/e1/dev.jsonl`) | model choice |
| dev500 | fixed random 500 of dev (`.local-data/brainvss/e1/dev500.jsonl`) | quick screens |
| fresh f | 2,592 sampled dataset messages (webmeet 1,892, general 700), 2,581 with derivable label moves (`.local-data/brainvss/b1/fresh-f.jsonl`) | held-out measure |
| nlu | 16,000 held-out messages with Codex labels, never trained on | official benchmark |

Measures (`e1/measure.py`):
- **exact:** the normal-form core equals the label's.
- **grouping exact:** the multiset of wire word sets, each wire's set being its subtree's words.
- **skeleton:** every structural move right (the class tables in `e1/rootcause/classes.py`).
- **GOAL:** judge-accepted, used on the official benchmark only.

**Training sets (checked by the coordinator on 2026-11-30).** The two readers train on nearly the same messages.

| Set | Messages | Overlap |
| --- | --- | --- |
| held-out rVSS: d19nf | 244,479 | its own split files, `d19nf.train.npz` and `d19nf.fresh-f.npz`; fresh f is the dev split (`--dev-split fresh-f`), so not trained on |
| E1: distill19s | 244,488 | trains on it minus fresh f (`prep.py --exclude`) and minus its dev (2,443 messages) |
| between the two | | d19nf and distill19s differ by 3 and 12 texts; 2,586 of the 2,592 fresh-f texts are in d19nf, as its dev split; E1's dev is inside the held-out rVSS's training data |

The labels come from the same distillation.

**Checked:** `d19nf.train.words.json` holds 241,896 messages. 44 of the 2,579 fresh-f word sequences appear in it, probably short duplicate texts such as greetings that occur in other files. That is a 1.7% overlap, so the held-out rVSS's fresh-f numbers may be very slightly optimistic. Whether E1's `--exclude` (by text) leaves the same duplicates is unchecked.

## 3. Everything tried, with results

### 3.1 Before E1 (see `../../docs/brainvss/experiments-working.md`, `experiments-failed.md`)

| Experiment | What | Result |
| --- | --- | --- |
| B0 | blocks for long texts, nothing learned | works |
| B1 | route book placing keys, grouping given | keys 97.31% vs control 95.80%; with gold grouping + jointly legal keys GOAL 90.6% (rVSS 86.6%) |
| B2 | verifier: guided score of a candidate | AUC 0.778; chooses badly among near misses (top-1 of ~10: 14.7%) |
| r0 / r0b | rVSS grouping + B1 keys | 80.2% GOAL vs rVSS's own keys 87.0%: keys must be read with the grouping |
| B3 | the vote chooses the receiving wire inside rVSS's pilot | first run +5.5 = a leak (candidates from the final gold tree); after the fix +0.08, stop rule failed in 3 seeds |
| B3c | span critic + chart over groupings | exact 36.5% (3 seeds) |
| B3r | ~10 candidates chosen by verifiers | chooser 29.5% (ModernBERT) / 14.7% (B2); the "84.6%" was inflated (a19b had seen the texts) |
| E1d | B2/ModernBERT choosing between spaCy and held-out rVSS | no net gain (B2 rescues 68, displaces 130); useful only for deciding single readings (64.2 -> 72.8% at 1.59% wrong) |

### 3.2 E1: the book's reader (`e1/README.md`)

| Run | What | Fresh f exact (webmeet / general) |
| --- | --- | --- |
| e1-s1 | gates, held-aside stars, beacons, 2 epochs | 43.8 / 44.6 |
| e1b | chosen on dev | 47.7 / 52.7 |
| e1c (E1c) | gates see the holder and lookahead (Astra) | 51.6 / 53.4 (control 48.8 / 52.1) |
| E1c rank 2 | local softmax over structural alternatives | worse (dev 22.3% / 35.3% vs 42.5%) |
| E1c rank 3 | coordination drawing | no change |
| held-out rVSS | | 67.1 / 72.3 |
| spaCy | | 77.7 / 87.6 |

### 3.3 E7 / E7b: the text's star by soft reading (`e7/README.md`, `e7b/README.md`)

- **The text star.** It is a probability-weighted mix of the stars of E1's 8 beam histories, trained to land near
  the accepted circuit's star.
- **As a chooser among ~39 near misses (fresh f):** exact 53.6%, against ModernBERT 30.0% and B2 14.5%. This works.
- **Between spaCy and rVSS:** accepted 90.3%, against always-spaCy 92.8% (nlu 78.2% vs 85.9%).
- **Why it cannot do better:** where the beam holds an accepted circuit, the star picks right 87% of the time; the
  beam holds one for only 43% of dev.
- **E7b, branching more decisions:** coverage 43.4 -> 50.4% (dev), but the choice is unchanged. The newly found
  histories get little weight.
- **E7b as a reader:** top-1 is about 70% acceptable on fresh f and about 57% on nlu (estimated from a Sol sample).

### 3.4 Root cause of the grouping gap (night of 2026-11-30)

Sources: `e1/ROOT-CAUSE.md` (Fable agent), `e1/OPUS-ROOT-CAUSE.md`, `e1/ASTRA-ROOT-CAUSE.md`,
`e1/SOL-ROOT-CAUSE.md`, `e1/results/rvss-vs-e1c-breakdown.md`.

- **The gap on fresh f.** The whole skeleton is right for E1c 1,550 vs rVSS 1,898 (gap 348). At the first failing
  level, the wire count is wrong for E1c 23.9% vs rVSS 13.7%, the boundaries 15.5% vs 12.1%, the types ~0%, and the
  keys 2.3% vs 0.5%.
- **Causes:**
  1. Gates were trained on the label's final tree, not the live state (72 messages).
  2. Moves the walk cannot make: reopen/point and an open at the end of the message (40).
  3. Weaker single decisions everywhere (236), 4 in 5 on a nominal.
- **Oracle on E1c:** every gate right gives grouping 85.3% (base 61.4%); every gate plus word keys gives 88.4%.
  Closes alone recover +10.7, opens with type +7.5, together +18.8.
- **Probes:**
  - E1c's own gate is wrong on 2.39% of close decisions; a plain 2-layer network on the same information 2.99%;
    plus rVSS's view parts 2.95%; with rVSS's kinds 2.86 / 2.70%.
  - Perfect word kinds (gold-key one-hots) remove at most 44 of 824 close errors.
  - Pair-memory sharpness predicts errors: 0.69% when both memories are sharp, 6.64% when both are diffuse.
- **The owner's hypotheses:**
  - H1 (cleanup or normalisation wrong): refuted. Reading equals training numerically; hard cleanup hurts.
  - H2 (extra bundling): true of the star (cosine 0.885 -> 0.972 with a cleaned address) but it does not touch the
    gates.
  - H3 (several closes or opens at one word): such words are 6-7x riskier for both readers, but hold 27% of the
    excess.

### 3.5 Repairs and screens (night and morning of 2026-11-30)

| Run (dev, greedy, exact / grouping / label coordinations found) | Result |
| --- | --- |
| e1c-s1 | 42.45 / 51.74 / 40.4 |
| e1c-cont-s1 (+1 epoch on old records, control) | 44.29 / 53.01; fresh-f close errors 829 -> 742 |
| e1c-gm1024-s1 (pair memories 1,024 slots) | 44.0 / 52.89; no gain: capacity is not the limit |
| `--relax-head` (decode) | 0 of 2,443 decodes change |
| e1l-s1 (live records v4, +1 epoch) | 46.09 / 55.46 / 56.1; fresh f grouping 64.8% (control 61.7%); in-wire coordination words 90/120 (was 3/112) |
| e1l-k3 (+1 epoch on v4) | 47.48 / 57.31 / 57.5 |
| e1rp-k3 (v5: reopen/point + message level as a wire, `--end-open`), pair of e1l-k3 | 46.3 / 55.83 / 65.3 |
| e1one-k3 (close/open/place in one softmax), pair of e1l-k3 | 46.7 / 56.65 / 58.0 |
| S2: head re-keyed when a nominal closes (decode only, dev500) | grouping 56.4 / exact 47.0 vs 57.8 / 48.4 (3 fixed, 10 broken) |
| `--end-open` on e1c | 0 of 2,592 readings change |
| S1: gates read wire stars (`--starread 4`) | built, screening |
| e1l-k4 | training |

**Summary.** Only two things improved E1: the live-state records (a bug fix) and more epochs (about +1.5-2 grouping
per epoch). Every architectural change so far was neutral or worse at equal budget: one softmax, reopen/point
overall (better on coordinations), larger memory, head at close, and E1c ranks 2 and 3.

## 4. Possible execution errors and confounds (to check)

Found and fixed (they show the kind of error that happens here):

1. **B3's first run leaked:** its candidates were summarised from the final gold tree.
2. **The fresh f measure leaked for a19b,** which had trained on those texts. r0 and B3r's 84.6% were inflated.
3. **E1's training records described wires from the label's final tree** (`prep.py nb_of`). Teacher-forced numbers
   looked fine (0.95) while reading got 3 of 111 right. Fixed by `prep.py --live` with `context.py`.
4. **E7's dev measure dropped the beam's own accepted history** from the mixture, so dev top-1 was understated by
   about 17 points. Held-out sets were unaffected.

Still open (Astra and Sol listed these from the code; counts not measured unless stated):

5. **Claim contexts after a gather differ:** prep uses `nb=0, origin_now(nh)`, the decoder uses the real members and
   `S.p`.
6. **Close legality differs:** `can_close` is applied in decoding, not in the training stay records.
7. **End-of-message control:** the decoder forces closes and finishes at an empty `M`, so some legal oracle moves
   are impossible.
8. **Gather key mask:** `allowed = m.dom[xt] | True` admits every key in decoding, unlike `resolve` in training.
9. **`child_kinds` can see the future:** it is compiled from a child's final descendants and keys, so it can show
   contents a reopened wire gets later.
10. **Lookahead index:** training uses `b['right']`, decoding clamps to `self.n`; this may differ near the end.
11. **Score scale:** `GateMem` and route scoring divide by sqrt(D) where the similarity uses D, a 32x logit scale.
    A learned temperature may absorb it, or not.
12. **Overflow:** `log1p(exp(±g))` in the close decoder can overflow, while training uses stable `logsigmoid`.
13. **Counts that do not reconcile:** the E1 dev first-error rows sum to 1,455 while failures are 1,427. ROOT-CAUSE
    sections 8 and 9 give 58.1% vs 1,357 all-right; Astra noted this.
14. **Unequal training budgets:** E1c had about 5 epochs vs rVSS 8. The question to Astra and Sol wrongly said rVSS
    had roll-in.
15. **One seed per variant.** Screens on dev500 carry about ±2 points of noise; the oracle runs covered 1,040 of
    2,581 messages.
16. **Code versions differed between runs.** All agents shared one working tree. Commit 5652acd captured another
    agent's half-done edits. E7b decoded with a snapshot (6c71f84). Some decodes ran with live contexts, others not.
    The same decode.py was used within each comparison, so results should be re-checked from clean commits.
17. **Label convention drift** is about 1.6-3.1% of word boundaries against their pattern's majority. Multi-sentence
    messages kept as one top wire: 22% of judge labels, 6% in fresh f. Both readers train on the same labels.
18. **Kinds are soft:** the top kind gets 0.11-0.16 of the probability, and so do rVSS's (0.14). Kinds that never
    become crisp may mean the kind training signal is weak in both readers.
19. **Beam settings differ:** greedy (b1) vs beam 8 with n-best (b8n). Check that compared numbers use the same
    setting.
20. **readLabels() / readRegistry()** no longer fit a 10 GB node heap. Fresh-f writes now pass `--gold` with the
    moves; check that this changes no measure.

## 5. Questions for the reviewer

1. Is the gate design (two key-value memories over bound pair codes, plus a linear part) able to learn attachment
   at all, or is the binding (orthogonal combinations) the fundamental reason it learns slowly and generalises badly?
2. Are rVSS and E1 trained and measured on comparable data and budgets (section 2, item 14)?
3. Which of items 5-12 could cost whole points? Is there a cheap check for each?
4. Why does the text star choose well (87% when the beam holds the answer) while the gates read badly? Can the star
   itself drive grouping, for example by scoring partial constellations, instead of the gates?
5. Is something wrong in how experiments are run? Consider shared tree, single seeds, subset screens and unequal
   budgets.

## 6. Where everything is

- Code: `strategies/brainvss/` (e1/, e7/, e7b/, b1/, b2/, b3*/, r0b/), and `strategies/rvss/model/`.
- Records and runs: `.local-data/brainvss/` (git-ignored, on the owner's machine).
- Plan and journal: `PLAN.md`, `../../improvements-ideas.md`.
- Docs: `../../docs/brainvss/`.
