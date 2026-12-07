[Home](../README.md) › [Validating circuits](README.md) › The verifiers

# The verifiers

This page: the cheap checks that decide which circuits a judge must read: agreement between spaCy and rVSS, the
ModernBERT cross-encoder, brainVSS B2, and the rules that combine them, with their measured catch rates.
Kind: Reference.

## What a verifier is for

A judge reads every circuit it is sent. A verifier reads the message and one circuit and gives the probability
that a judge would accept it, in milliseconds and without a language model. A circuit flagged by a cheap check goes
to a judge; the rest are accepted on a [calibrated](calibration.md) estimate. Two numbers describe a check:

| Measure | What it says |
| --- | --- |
| flagged | The share of circuits sent to a judge. |
| caught | The share of bad circuits (rejected by a judge) among the flagged ones. |
| AUC | The chance that a bad circuit scores below a good one; 0.5 is chance. |

## Agreement between spaCy and rVSS

The baseline: flag a message when spaCy and rVSS write circuits with different
[cores](../evaluation/normal-form.md). It needs no model. Its blind spot: circuits that both readers write alike
and wrongly (38 bad circuits on fresh e, 19 on fresh f's judged set). On the unverified webmeet messages spaCy and
rVSS agree on 64.5%, on the new general corpora on 49.6%.

## ModernBERT cross-encoder

Details: [verifier/README.md](../../tests/benchmark/syntax/verifier/README.md) (commit `c55185c`).

| Question | Answer |
| --- | --- |
| Model | `answerdotai/ModernBERT-base`, 149 M parameters, one output. |
| Input | The message, then the circuit in normal form, at most 1,024 tokens. |
| Training | Every judged circuit of the registry, plus one program-made corruption of about one accepted circuit in four. |
| Speed | About 540 circuits/s on the GPU, about 15/s on the CPU (4 threads). |
| Model file | `$SOP_NLU_LOCAL_DATA/verifier/models/final/` (not in git). |

**Measured on fresh e**, with a model trained without the fresh-e texts (spaCy / rVSS circuits):

| Rule | Result |
| --- | --- |
| AUC | 0.880 / 0.866 |
| Disagree (baseline) | 83.8% / 84.4% caught |
| Same flag rate | 87.2% / 86.1% caught |
| Disagree or < 0.5 | 39.1% flagged, 94.0% / 94.3% caught |

The last rule is the one recommended in the verifier's README. On the 3,002 judged circuits of the
[calibration](calibration.md) the weighted AUC was 0.825.

## brainVSS B2, the guided score

Details: [brainVSS README, B2](../../strategies/brainvss/README.md#b2-the-verifier-guided-score-learned-calibration).
The candidate circuit's grouping is replayed, the B1 route book places every word with its drawings, and twelve
features (lowest key log-probability, per-wire cosine, drawing agreement, size, ...) enter one logistic regression.
The route book used was trained without the texts it scores.

**Measured on the 2,723 judged circuits of fresh f** (340 bad):

| Scorer | AUC |
| --- | --- |
| brainVSS B2 | 0.778 |
| Size features only | 0.657 |
| ModernBERT (holdout) | 0.829 |
| Mean of the two | 0.856 |

B2 takes 9-17 ms per circuit on the CPU, 10-20 times faster than ModernBERT (170 ms). It is a fast first check and,
with ModernBERT, a better one. It is a poor **chooser** among close candidates: picking among about ten candidates
it found the label in 14.7% of messages (ModernBERT 29.5%) ([B3r](../brainvss/experiments-failed.md#b3r-few-candidates-chosen-by-verification)).
Flagging (is this one circuit suspect, scores compared across many messages) and choosing (which of several close
candidates for the same message is right) are different tasks. B2 as built is a guided score: it replays each
candidate's own grouping and rates how sure the route book is of that candidate's keys, so it prefers candidates whose
keys it would pick itself. The book's own comparison, building the text's star independently and measuring each
candidate's distance to it (the free score), would be a real chooser; it needs brainVSS to read the text by itself and is
not built yet ([insights](../project/insights-2026-11-29.md)).
Adding the beacon's own reading as seven more features gave no gain (AUC 0.778 to 0.781).

## Combined rules, fresh f

On fresh f's judged circuits the disagreement baseline is stronger than on fresh e (only circuits that went to a
judge are in the set):

| Rule | Flagged, caught |
| --- | --- |
| Disagree | 56.2%, 94.4% |
| Or B2 low (5%) | 56.4%, 95.0% |
| Or ModernBERT < 0.5 | 58.9%, 97.6% |
| ModernBERT alone | 17.3%, 59.7% |

ModernBERT adds 11 of the 19 bad circuits disagreement cannot see, for 2.7% more flagged; B2 adds nothing on top of
that rule.

## Which to use

- **Choose which circuits go to a judge:** disagree, or ModernBERT below 0.5.
- **Estimate how many unjudged circuits are right:** the score bins of the [calibration](calibration.md), never the
  raw score.
- **Choose between spaCy's and rVSS's circuit:** the mean of ModernBERT and B2 picks the label in 84.6% of fresh-f (that figure was on rVSS a19b, which had trained on the texts; with the held-out rVSS on fresh f no chooser gains net: B2 rescues 68 and displaces 130, ModernBERT +6, both -3; see [E1d](../../strategies/brainvss/e1d/README.md))
  messages (spaCy alone 80.7%, rVSS a19b 81.3%), but the dev split did not favour it; giving both readings is
  simpler and better ([The two-reading rule](two-readings.md)).

## Pitfalls

- A verifier trained on a text's judged circuits has seen it; every number above uses a model that held the
  measured texts out.
- A verifier trained to flag a suspect circuit does not rank near misses: the deep n-best hypotheses score as high
  as the label or higher (label's mean ModernBERT score 0.86, best other candidate 0.93, B3r).

---

Next: [Calibration](calibration.md) · Up: [Validating circuits](README.md)
