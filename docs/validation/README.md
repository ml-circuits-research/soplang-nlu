[Home](../README.md) › Validating circuits

# Validating circuits

This page: the index of the section on how a circuit, and a trained reader, is checked: who judges, which cheap
checks come before a judge, how far each check can be trusted, and how a reader is measured without fooling
ourselves. It covers the work of 2026-11-28 and 2026-11-29. Kind: Explanation.

## The problem in four lines

1. A [formalizer](../formalizers/README.md) (the code says *strategy*; the learned ones are also called *readers*)
   writes one [circuit](../concepts/first-circuit.md) per message.
2. There is no human-annotated treebank for this schema, and several circuits can be right for one message, so
   "equal to the label" is not enough: a **judge** reads the circuit by written rules
   ([rules.md](../../tests/benchmark/syntax/rules.md)).
3. Judges cost time and money, and a million messages cannot all be judged, so cheaper checks (agreement between
   readers, a learned **verifier**) decide which circuits a judge must read, and a **calibration** says how often
   the circuits that skip the judge are still right.
4. A reader trained on a text has seen it; measuring it on that text gives a score that is too high
   (**memorisation**). A fair measurement uses texts no reader was trained on (**held out**).

## The path of a circuit, as of 2026-11-29

| Step | What happens |
| --- | --- |
| 1. Write | spaCy and rVSS write a circuit; for held-out data Codex writes it. |
| 2. Validate | `validateSyntax` checks the circuit against the schema; an invalid one is level L0. |
| 3. Compare | Equal to a variant of the label: level L9, no judge needed. |
| 4. Screen | spaCy and rVSS disagree, or the verifier scores it low: it goes to a judge. |
| 5. Calibrate | Where neither flags it, a judged random sample says how often it is right. |
| 6. Judge | Codex (bulk) or Opus (benchmark packets) accepts, or rejects and writes a correction. |
| 7. Publish | Accepted circuits become labels or further variants of the message. |
| 8. Count | The levels table and GOAL, per reader, per area. |

## The pages

Read them in this order; each ends with a link to the next.

1. [How a circuit is judged](judging-a-circuit.md): levels L0-L10, GOAL, judged against exact
   match, variants. *Explanation.*
2. [The judges](judges.md): Opus agents, Codex Sol (verdict and full mode), Codex Astra, and the blind spot checks
   that measured them. *Explanation.*
3. [The verifiers](verifiers.md): the ModernBERT cross-encoder, brainVSS B2, spaCy-rVSS agreement, and the
   rules that combine them. *Reference.*
4. [Calibration](calibration.md): how often an unjudged circuit is right, the reliability table, rule B and its
   fresh check, the per-corpus rule for the general corpora. *Reference.*
5. [The two-reading rule](two-readings.md): give one reading when spaCy and rVSS agree, both otherwise; its exact
   and judged numbers. *Explanation.*
6. [Held-out measurement](held-out.md): why rVSS's fresh-sample numbers were too high, and the honest
   numbers. *Explanation.*
7. [The official benchmark](official-benchmark.md): the held-out NLU set, a fresh 10% per run, long texts,
   the 98% target. *Explanation.*

The tasks themselves (running Codex, publishing its verdicts) are how-to guides:
[Judge and write with Codex](../guides/codex-judge.md) and [Publish Codex verdicts](../guides/codex-publish.md).

## Words used in this section

| Term | Meaning here |
| --- | --- |
| judge | A language model that accepts or rejects a circuit by rules.md and, in full mode, writes a correction. |
| verifier | A small local model that gives the probability a judge would accept a circuit. |
| calibration | Checking a score against judged outcomes, so a score can be read as a probability. |
| held out | Kept out of training, so a measurement on it is not memorisation. |
| fresh sample | A new random sample of messages, drawn for one run with a new seed. |
| exact | The circuit's core equals the label's core. |
| GOAL | The share of messages whose circuit is accepted (L8, L9 or L10). |
| variant | One of up to three acceptable circuits stored for a message (`sop`, `sop2`, `sop3`). |
| AUC | The chance that a bad circuit scores below a good one (area under the ROC curve). |

## Where this sits

The older pages of [Evaluation and labels](../evaluation/README.md) explain the benchmark, the registry, agreement
and the audit as they were built on 2026-11-27; this section adds what changed after: Codex as the bulk judge,
verifiers and their calibration, readers that may give 1-3 readings, held-out measurement and the NLU benchmark.

## Standard, new here, particular

| Label | For validation |
| --- | --- |
| Standard | Model-as-judge; cross-encoders; AUC; stratified sampling with weights; Jeffreys and empirical-Bayes intervals; held-out test sets. |
| New here | Judging by "can the next layer continue"; variants as several acceptable labels; the two-reading rule. |
| Particular | The thresholds and rates hold for this schema, these corpora and these readers. |

---

Next: [How a circuit is judged](judging-a-circuit.md) · Up: [Home](../README.md)
