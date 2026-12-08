[Home](../../README.md) › [Semantic-goal layer](../../semantic-goal/README.md) › Learning curve and candidate ranker

# Hint heads: how much data, how big a head; a model at the rules' pronoun decisions (2026-12-08)

**Questions (owner).** (1) How much data does a competitive syntacticSegmenter need for its hint heads (act type,
reference, person)? (2) Is it time to train a model that helps the rules more directly, at the decisions they struggle
with? Kind: Reference.

**Answers in short.**

- **The act head for the 17 rarer types is clearly limited by data.** Each doubling of the training pieces added about
  6-8 points (30% → 35% → 40% → 48%) and the gain is not slowing. More data is the only lever that helps it: a bigger
  head did not.
- **The common parts are flattening.** For info/query/task, each doubling now adds about 1 point (77.2% → 77.9% at the
  last doubling). For person, about 0.3 points (95.1% → 95.4%), and the head is barely above "the class each word has
  most often" (95.0%). For reference, about 2 points per doubling (68.5% → 70.1%), but the 313 held-out pronouns
  give about ±2.6 points of noise.
- **A bigger head helps the common parts about as much as one more doubling of data.** Two own layers instead of one
  (100% of the data, 2 seeds): act +1.2 (info/query/task +1.7), reference +2.4, person +0.4, rarer types −2.0.
  Training a copy of the trunk's last layer helped less (act +0.8, reference +1.3).
- **A decision-level candidate ranker does not beat the rules yet.** It was trained on 1,751 pronoun decisions (the
  rules' candidates, the features the rules compute, the segmenter trunk's states, and Qwen's agreed answer).
  Cross-validated, the rules are right 54.4% of the time and the ranker 52.0-53.2%. Used as a cautious override (change
  the rules' choice only when the ranker is much surer), it reaches 54.5-54.8%, which is within noise. The ranker is
  slowly getting better with more labels (+1.1 points per doubling), but it would need several thousand more labels
  just to reach the rules.
- **Most of what the rules miss cannot be fixed by reordering their candidates.** For 18% of the decisions (320 of
  1,751), the right antecedent is not on the rules' list at all, because a hard filter removed it. The largest single
  cause: "he"/"she" keep only candidates with some sign of a person, which drops person nouns such as "actress",
  "lady" and "gentleman" (99 decisions).
- **Recommendation, in order.** First, fix the candidate filters at the decision point: the person sign of a noun
  (learned, not a word list), the agreement in number, and possessives that may take the subject of their own clause.
  This is worth up to about 11% of these decisions. Second, use a two-layer hint head when the hints are next retrained:
  a cheap gain of about +1 to +2 points. Third, get more act data where the rarer types are, because that head is
  limited by data. A ranker that reorders candidates is worth retrying only once about 5,000 or more decision labels
  exist and the filters are fixed, so that it can see the candidates they now drop.

## Terms used here

| Term | Meaning |
| --- | --- |
| Hint heads | The small model on the frozen segmenter trunk that gives the semantic-goal rules per-word hints: act (goal type of the word's wire), ref (where a pronoun points: a word of the piece, "outside" the piece, or "none"), person (speaker, addressee, third, group). `strategies/syntactic-segmenter/hints.py`. |
| Piece | One sentence-sized part of a text, as the segmenter reads it. The unit of the hint data. |
| Rarer types | The 17 goal types other than info, query and task (constraint, profile, opinion, …). |
| l1, l2 | One or two own transformer layers in the hint heads (h4 uses l1). |
| u1 | A trainable copy of the trunk's last layer and final norm under the heads (the trunk itself unchanged; at reading time this costs one more layer). |
| Decision | One pronoun the goal rules resolve (`bindPronoun`, `strategies/goal-rules/references.mjs`): candidates with weights, the heaviest chosen. |
| Qwen's agreed answer | The answer of the rows-by-asking route ([train-ask.md](../../semantic-goal/train-ask.md)): the local Qwen answers twice, with the things numbered in two orders, and only the same answer both times counts. |
| OUT | The antecedent is not in this text, or there is none. |

## Part 1: learning curve of the hint heads

**Method.** `experiments/learning-curve/curve.py`, the same recipe as h4 (frozen trunk `combvss-current`, 1 own
layer, 40 epochs, 1,024 tokens per batch, lr 1e-3, class weights to the power 0.5). The training uses h4's data
snapshot (`hints/h4-data/data.jsonl`, not rebuilt), 12.5%, 25%, 50% and 100% of its 11,457 training pieces. The pieces
are drawn by whole source ids and nested (each smaller set is inside the larger one, for each seed), with the same 300
dev pieces held out in every run. Two seeds per size, all measured on the same 1,336 held-out pieces (h4's eval split:
3,942 act words, 436 of them of the rarer types, 313 pronouns, 4,623 person words). CPU only, 3 runs at a time on a
busy machine (load around 35), so the times below are about 3 times h4's 290 s.

Check: 100% with 1 layer gives act 74.6% (seed mean), against h4's 75.2%, inside the seed spread.

| Training pieces (seed mean of 2) | 1,434 | 2,866 | 5,731 | 11,457 |
| --- | --- | --- | --- | --- |
| act, all labelled words | 69.0% | 71.2% | 73.2% | 74.6% |
| act, info/query/task | 73.7% | 75.8% | 77.2% | 77.9% |
| act, the 17 rarer types | 30.4% | 34.6% | 40.4% | 48.2% |
| ref, all | 65.0% | 65.3% | 68.5% | 70.1% |
| ref: antecedent in the piece (102) | 34.3% | 36.3% | 35.8% | 43.6% |
| ref: outside (191) | 86.4% | 86.1% | 90.1% | 88.0% |
| ref: none (20) | 17.5% | 15.0% | 30.0% | 35.0% |
| person | 93.2% | 94.4% | 95.1% | 95.4% |

Seed spread (half the difference of the two seeds): under 1 point for act, info/query/task and person; 0.2-3.3
points for rarer types; 0.8-1.4 points for ref. The ref sub-kinds are small (20 "none"): read them as direction only.

**Fit: accuracy grows linearly in log2 of the data (the last three sizes).**

| Head | Points per doubling | Next doubling (~23k pieces), extrapolated | Two more (~46k) | Reading |
| --- | --- | --- | --- | --- |
| act, all | +1.7 | 76.3% | 78.0% | Slowing (+2.3, +2.0, +1.4 per doubling). |
| act, info/query/task | +1.1 | 78.9% | 80.0% | Flattening (+2.1, +1.4, +0.7). |
| act, rarer types | +6.8 | about 55% | about 62% | Not flattening (+4.2, +5.8, +7.8): limited by data. |
| ref, all | +2.4 | about 72.5% | about 75% | Rising, but inside noise per step. |
| person | +0.5 | 95.8% | 96.3% | Flat; at the level of a per-word lookup (95.0%). |

The extrapolations assume that the new data is like the old. Doubling the act data for the rarer types means more rows
of those types, which is what the rare-types loop is gathering. Every run fits its training pieces almost fully
(train act 96-100%, ref 99-100%). Training longer on the small sets (12.5% for 160 epochs, 25% for 80) did not help:
act 68.9% and 71.4% against 70.0% and 71.1% for the same seed at 40 epochs. So the small sizes were not undertrained.

**Capacity at 100% of the data.**

| Variant (seed mean) | act | info/query/task | rarer types | ref | ref in piece | ref outside | person | Head size | CPU time (busy machine) |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| l1 (h4's recipe), 2 seeds | 74.6% | 77.9% | 48.2% | 70.1% | 43.6% | 88.0% | 95.4% | 0.38 M params | 814 s |
| **l2**, 2 seeds | **75.8%** | **79.5%** | 46.2% | **72.5%** | 46.6% | **91.4%** | **95.8%** | 0.72 M | 932 s |
| l1 + u1, 2 seeds | 75.4% | 78.9% | 47.5% | 71.4% | 46.1% | 89.3% | 95.4% | 0.72 M | 987-1,428 s |
| l2 + u1, 1 seed | 76.1% | 79.5% | 49.5% | 71.2% | 43.1% | 91.6% | 95.8% | 1.07 M | 1,848 s |
| l2 at 50% of the data, 1 seed (l1 seed 1: 73.4 / 77.5 / 40.6 / 70.0) | 73.4% | 77.6% | 39.0% | 70.9% | 47.1% | 88.5% | 95.1% | 0.72 M | 699 s |

**Which heads are limited by data and which by the model.**

| Head | Limited by | Evidence |
| --- | --- | --- |
| act, rarer types | Data | +6.8 points per doubling and rising; a bigger head gives −2.0 (l2) to +1.3 (l2+u1, one seed). |
| act, info/query/task | Mostly the model now | +0.7 at the last doubling; l2 gives +1.7, about two doublings' worth. |
| ref | Both, and label quality | +2.4 per doubling and +2.4 from l2, both within the ±2.6 noise of 313 pronouns. The h4 diagnosis found wrong "outside" labels where the antecedent is in the same piece (h5's data relabels them). |
| person | Neither: it is near its ceiling on these labels | 95.4%, against 95.0% for a per-word lookup; +0.5 per doubling, +0.4 from l2. |

**What this means for the semantic-goal rules.** On the official rows, the h3 → h4 step (2.3 times the data: act
+1.6, rarer +8, ref +1.3 on held-out) did not move the rules with hints above the rules alone ([h4
results](../2026-12-08-segmenter-hints-h4/README.md)). The diagnosis there found that how the rules use a hint matters
at least as much as the hint's accuracy. One more doubling, or l2, buys gains of the same size as that step. Expect
the same: a better head on its own pieces, and no measured gain for the rules unless the rules change how they use it
(h5 started that).

## Part 2: a model at the rules' decision points

### How the rules decide today

| Decision | How |
| --- | --- |
| Pronoun antecedent (`references.mjs` `bindPronoun`) | Every earlier mention is a candidate unless a hard filter removes it: binding rules (not the subject or a thing of the pronoun's own clause; a reflexive takes only that subject), number agreement, gender and "it"-vs-person agreement in the entity registry, no times, no possessive's own head. Then "he"/"she" keep only candidates with a sign of a person (a name, a "who" clause, a person verb, an earlier he/she), and with none only a doer. Weight: by role (subject 80, complement 50, relation 40, other 30), halved per sentence back, +30 for a person-like candidate of a person pronoun, −30 for "it", +60 for a parallel role of the same verb, +60 for a chain of the same pronoun. The heaviest wins (`decisions.mjs` `decide`); with no candidate, the pronoun is outside the text. |
| Goal type (`acts.mjs`, `pieces.mjs`) | By mood and cue words of the clause (question → query, imperative → task, statement → info, function-word cues for the rarer types). The act hint may retype only to the types of `lexicon/en.goal/decisions.sop` (constraint, commitment; h5 rules). |

### The data: decisions with Qwen's agreed answer

`experiments/decision-ranker/extract.mjs` reads the 4 rows-by-asking batches again (b0001-b0004, 650 lines) with
the current goal rules. A module hook (`hook.mjs`, `decisions-wrap.mjs`; the rules themselves are not changed) records
every pronoun decision with the rules' candidates and their features (weight, role, sentence, position, number, person
sign, chain), and also every earlier mention before the filters (the "wide" list). Each decision is matched to the
batch's agreed answer (by piece, word and use). The right option is the candidate whose head (base form) is the head
of Qwen's answer, or OUT for "outside" and "none". All 1,751 answers were matched. File:
`$SOP_NLU_LOCAL_DATA/semantic-goal/decision-ranker/ref-decisions.jsonl`.

| The 1,751 decisions | Count | Rules right |
| --- | --- | --- |
| Antecedent in the rules' candidate list | 925 (53%) | 59.7% |
| OUT (outside or none) | 506 (29%) | 79.2% |
| Antecedent removed by a filter (not in the rules' list) | 320 (18%) | 0% |
| All | 1,751 | **54.4%** |

These are not random pronouns. The route asks about pronouns where the rules are uncertain (two or more things of the
pronoun's number near it, or the chosen thing two or more sentences back) and about the ones they left unresolved. So
54.4% is the rules' accuracy at their hard decisions, not on all pronouns. The labels are Qwen's, agreed in two
orders: they were not checked by hand here (a hand check of Qwen-written references in the h4 report found about 11
of 15 right).

**Why the right antecedent was not in the list (320).** Each case is put under the first filter that fits the gold
mention's recorded features.

| Cause | Decisions | Examples (pronoun → Qwen's antecedent) |
| --- | --- | --- |
| "he"/"she": only candidates with a person sign kept | 99 | her → actress, her → lady, he → gentleman |
| Not among the rules' mentions at all (no mention with that head) | 100 | their → team, it → music |
| Number disagrees (the mention's number, or a generic plural/singular) | 71 | they → dolphin (species, generic), it → pacts, she → grandma (marked plural) |
| Subject of the pronoun's own clause, or a thing of the same clause | 25 | their → gentlemen ("The gentlemen never offer their arms"), he → Lion ("As for the Lion, he sniffed") |
| Other filters | 25 | itself → inspiration |

### The ranker

`experiments/decision-ranker/ranker.py`. Options of a decision: the rules' candidates (plus, in the "wide" variant,
the mentions the filters removed) and OUT. Features per option: the rules' weight, rank and choice, role, sentence
distance, recency, number agreement, group, name, person sign, chain, same clause, subject of own clause, crossed with
the pronoun's kind (it, they, he, she, this/that). OUT gets the pronoun's kind, the number of rules candidates and the
heaviest weight. Scorers: a conditional logit (one linear score per option, softmax over the decision's options), an
MLP with 32 hidden units, and the linear scorer plus a bilinear term on the segmenter trunk's states at the pronoun and
at the option's head word (PCA to 16 dimensions). CPU, about 7 minutes for everything. Measured by 5-fold
cross-validation grouped by text (no text in two folds), and by training on b0001-b0003 and testing on b0004.

| Variant | Cross-validated (1,751) | Fixed / broken vs rules | In list (925) | Filtered (320) | OUT (506) | Last batch only (545): rules / ranker |
| --- | --- | --- | --- | --- | --- | --- |
| Rules alone | **54.4%** | | 59.7% | 0% | 79.2% | 56.5% |
| Linear, rules' list | 52.7% | 79 / 109 | 59.2% | 0% | 74.1% | 53.6% |
| MLP, rules' list | 50.9% | 121 / 182 | 55.4% | 0% | 75.1% | 50.8% |
| Linear, wide | 53.2% | 97 / 118 | 59.2% | 2.2% | 74.5% | 54.7% |
| MLP, wide | 47.4% | 107 / 230 | 51.8% | 3.4% | 67.2% | 47.9% |
| Linear + trunk states, wide | 52.0% | 161 / 203 | 57.7% | 7.8% | 69.6% | 51.4% |

The trunk states let the ranker find some of the filtered antecedents (7.8% of them), but it loses more elsewhere.
With 1,400 training decisions, the MLP and the trunk term overfit.

**As a cautious override** (`override.py`; linear, wide): keep the rules' choice unless another option's probability
is higher by at least t.

| L2 strength | t = 0 | t = 0.2 | t = 0.4 | Changed choices at t = 0.2 (fixed / broken) |
| --- | --- | --- | --- | --- |
| 0.001 | 53.2% | 54.7% | 54.6% | 399 (37 / 33) |
| 0.01 | 53.6% | 54.7% | 54.5% | 312 (19 / 14) |
| 0.03 | 54.0% | **54.8%** | 54.5% | 314 (12 / 5) |

The best setting gives +0.4 points (7 net decisions of 1,751), which is not a measured gain. Most changed choices
swap two mentions of the same thing, so they leave the result as it was.

**With more labels** (training folds cut to 25%, 50%, 100% of their texts; linear, wide): 50.1%, 51.5%, 53.2%. That
is about +1.5 points per doubling. If the trend holds, it would reach the rules (54.4%) at about 2,800 training
decisions and pass them by a few points only at 10,000 or more. This is an extrapolation from three points.

### Labels: what exists and what the route yields

| Item | Count |
| --- | --- |
| Pronoun decisions with an agreed answer, today (b0001-b0004) | 1,751 (91 + 556 + 559 + 545) |
| Per batch of 200 lines | about 550 agreed pronoun answers (of about 650 uncertain links and 200 unresolved pronouns asked; about 20% not settled in two orders) |
| Per hour, the loop running alone on Qwen | about 3,000 (b0003 and b0004 took 10 minutes each, b0002 14 minutes) |
| Per day | about 30,000-70,000 when the loop has Qwen for 10-24 hours; it shares Qwen with the other loops |
| Candidates left | 159,630 lines (38,187 long texts) at about 2.75 pronoun answers per line in the top band |

So labels are not the bottleneck for long. A day of the loop gives 10 to 40 times today's 1,751. Human coreference
corpora are also already in `webmeet-dataset/corpus-annotations/` (GUM, LitBank, GAP, WinoGrande). Their pronouns could
train the same ranker, or the person sign of nouns, without asking Qwen.

### Goal type: an abstaining classifier (design, with the numbers it would start from)

The idea: at the rules' type decision, a small classifier sees the rules' type and the act head's probabilities at
the goal's head word. It answers "keep", "change to X", or abstains, and changes the type only where its held-out
precision is high. Here is how sure the h4 act head is on held-out words (`act-confidence.py`), by predicted type and
probability:

| Predicted type | All: words, precision | p ≥ 0.9 | p ≥ 0.95 |
| --- | --- | --- | --- |
| info | 1,455, 74.4% | 990, 84.9% | 858, 87.6% |
| query | 1,592, 81.3% | 1,134, 88.9% | 966, 90.8% |
| task | 521, 73.5% | 355, 87.6% | 318, 89.0% |
| constraint | 126, 48.4% | 66, 69.7% | 55, 76.4% |
| the other 16 types | 248, 58.1% | 145, 73.8% | 126, 73.8% |

Even at p ≥ 0.95, a rarer-type prediction is wrong one time in four. The h4 diagnosis found that a threshold does not
separate right from wrong retypes. Until the rarer-type data grows (Part 1: +6.8 points per doubling), a type
classifier could only take over for constraint at high confidence, which is what the h5 rules already allow. Its
labels can come from the same asking route: one question, "which of these types is this goal?", asked only where the
rules' type and the hint disagree. Expected gain now: the h4 diagnosis estimate, about +3 goals of 1,134 (+0.3 point).

## Recommendation, with the expected gain of each

| Option | Expected gain | Cost | Verdict |
| --- | --- | --- | --- |
| Fix the pronoun filters at the decision point: a learned person sign of nouns (from he/she answers and the coreference corpora; no noun lists in the rules), number from the mention plus generic plurals, possessives allowed to take the subject of their own clause | Up to 195 of these 1,751 decisions (11%) are blocked by these filters today. Realistically a part of that, as many hard-decision pronouns as all the hint variants so far | Rules work plus one small learned score | **First** |
| Two own layers in the hint heads (l2) at the next retrain | Held-out: act +1.2, info/query/task +1.7, ref +2.4, person +0.4 (rarer −2.0) | 0.35 MB more; about 2× CPU training time | **Yes, cheap** |
| More act data for the rarer types | +6.8 points per doubling on the rarer types; +1 or less on the rest | Qwen time (rare-types loop) | **Yes, for act only** |
| More data for person | +0.5 per doubling, near a per-word lookup | | No |
| Decision-level ranker that reorders candidates | 0 now (−1.2 to +0.4 points); maybe a few points at 10,000 or more labels with the wide list | Labels come quickly (about 3,000 per hour) | **Later**: retrain after a day of the asking loop and after the filter fixes, with the wide list, keeping the rules' choice unless the ranker is clearly surer |
| Unfrozen last trunk layer | Less than l2 for more cost | One more layer at reading time | No |

## How to repeat

| Step | Command (from `soplang-nlu/`) |
| --- | --- |
| One curve run | `python experiments/learning-curve/curve.py --trunk $SOP_NLU_LOCAL_DATA/brainvss/model/combvss-current --data $SOP_NLU_LOCAL_DATA/syntactic-segmenter/hints/h4-data/data.jsonl --frac 0.25 --seed 1 [--layers 2] [--unfreeze 1] --out <res.json>` |
| All curve runs | `$SOP_NLU_LOCAL_DATA/syntactic-segmenter/hints/curve-2026-12-08/run.sh` over `jobs.txt` (results `f<frac>-s<seed>-l<layers>-u<unfreeze>-e<epochs>.json`) |
| Decisions | `cd experiments/decision-ranker && node --import ./hook.mjs extract.mjs $SOP_NLU_LOCAL_DATA/semantic-goal/decision-ranker/ref-decisions.jsonl` |
| Ranker | `python ranker.py --data .../ref-decisions.jsonl --out .../ranker.json --trunk $SOP_NLU_LOCAL_DATA/brainvss/model/combvss-current`; `python override.py .../ref-decisions.jsonl .../override.json` |
| Act confidence | `python act-confidence.py <trunk> .../hints/h4/hints.pt .../hints/h4-data/data.jsonl .../act-confidence-h4.json` |

---

Up: [Semantic-goal layer](../../semantic-goal/README.md) · Previous: [Segmenter hints h4](../2026-12-08-segmenter-hints-h4/README.md)
