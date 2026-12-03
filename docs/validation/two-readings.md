[Home](../README.md) › [Validating circuits](README.md) › The two-reading rule

# The two-reading rule

This page: the simplest rule found so far for giving 1-2 readings per message (one when spaCy and rVSS agree, both
otherwise), why it beat the verifiers and the rerankers, and its numbers measured by exact match and by judges.
Kind: Explanation.

## The rule

> Give one reading when spaCy and rVSS write the same core; give both readings when they differ.

It follows the owner's decision that a reader may return 1-3 circuits and counts as right when one is acceptable
([How a circuit is judged](judging-a-circuit.md#readers-may-return-1-3-circuits)). Two readers built from different
sources (spaCy from a trained dependency parser, rVSS from VSA moves learned from labels) rarely make the same
mistake, so their agreement is the strongest confidence signal found; their disagreement marks the doubtful
messages.

## How it was found (brainVSS B3r)

B3r ([b3r/README.md](../../strategies/brainvss/b3r/README.md)) asked whether the right circuit is among a few
candidates and whether a verifier can pick it. On fresh f the label was among spaCy's and a19b's circuits for 96.7%
of messages (top 3 97.1%, top 10 97.5%), but no verifier chose well among ten close candidates (ModernBERT 29.5%,
B2 14.7%). A reranker's selective thresholds did not carry from fresh e to fresh f (single readings wrong 1.5% to
4.4%). Giving both readings when they differ needs no threshold at all.

## Three measurements

**1. Exact, with a19b** (a19b had trained on these texts: too high):

| Area | Label among readings, singles wrong, readings |
| --- | --- |
| webmeet | 96.2%, 1.5%, 1.36 |
| general | 96.6%, 2.4%, 1.27 |

**2. Exact, with the held-out rVSS** (same recipe, never saw fresh f; epoch 8 of the
[held-out curve](held-out.md)):

| Area | Label among readings, singles wrong, readings |
| --- | --- |
| webmeet | 87.1%, 5.0%, 1.38 |
| general | 92.3%, 4.4%, 1.29 |

**3. Judged, with the held-out rVSS** (GOAL: an acceptable circuit among the readings; Astra asked for this
endpoint; [four-readers run](../../eval-results/2026-11-29-fresh-f-four-readers/table.md)):

| Area | Acceptable among readings, singles acceptable, readings |
| --- | --- |
| webmeet | **96.3%**, 99.4% of 1,157, 1.39 |
| general | **96.7%**, 98.0% of 495, 1.29 |

On the messages where they disagree, spaCy's circuit is acceptable 81.0% (webmeet) / 88.8% (general), the held-out
rVSS's 66.5% / 64.4%.

## What the numbers say

- **Exact match hides most of the rule's value.** With a reader that never saw the texts, exact says 87%; judges
  say 96%. Many "wrong" readings are other acceptable circuits.
- **Single readings are safe on webmeet.** When the two readers agree, the circuit is acceptable 99.4% of the time
  on webmeet and 98.0% on the general corpora; this is the operating point the owner asked for (single readings
  wrong at most about 2%).
- **The cost is about 1.3-1.4 readings per message**, more where the readers are weaker (the general corpora have
  fewer agreements: 49.6% against 64.5% on webmeet, see [Calibration](calibration.md)).
- Other readers in place of rVSS give less: brainVSS E1 with spaCy holds the label in 82.0% / 90.3% (exact), E1c
  82.9% / 91.1%, against the held-out rVSS's 86.8% / 92.3% on the same labels
  ([e1/README.md](../../strategies/brainvss/e1/README.md)).

## What is still to do

- The 2026-11-29 journal proposed a confidence for each of one to three readings, plus "ask". Current dataset labels choose one attachment in each circuit. Readers can return several readings when the attachment is uncertain.
- Astra's advice for a calibrated version: a small model trained on judged outcomes estimates the risk that a single
  reading is wrong; set the threshold on one split, audit it on another with a one-sided 95% bound
  ([ASTRA-ADVICE.md](../../strategies/brainvss/e1/ASTRA-ADVICE.md), section 2).
- To measure on the [official benchmark](official-benchmark.md), where no reader has seen the texts.

---

Next: [Held-out measurement](held-out.md) · Up: [Validating circuits](README.md)
