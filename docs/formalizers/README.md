[Home](../README.md) › Formalizers

# Formalizers

This page: the index of the section on formalizers. It says what a formalizer is, why there are several, which one is active, which are experimental, retired or being built, and which page describes each. Kind: Explanation.

## What a formalizer is

A formalizer is a program that reads one message alone and writes one [circuit](../concepts/first-circuit.md) for it: a few lines of SOP Lang that write down the grammatical structure of the message, in the [syntax schema](../schema/README.md). It sees no earlier message and no knowledge of the application.

In the terms of natural language processing, a formalizer is a [parser](https://en.wikipedia.org/wiki/Parsing). It finds the grammatical structure of a sentence and writes it down.

Each formalizer lives in a folder `strategies/<name>/` of the repository. The code calls a formalizer a **strategy**, and the two words mean the same here.

A strategy exports an object `{name, schema: 'syntax', open}`. The common reader (`lib/reader.mjs`) opens it, sends it messages and checks every circuit it returns against the schema. The exact contract is in [Library API](../reference/library.md). How to write a new one is in [Write a new formalizer](../guides/write-a-formalizer.md).

## Why there are several

Each formalizer reads English from a different source of knowledge:

| Source | Formalizer |
| --- | --- |
| Treebanks | spaCy's parser was trained by its makers on [treebanks](https://en.wikipedia.org/wiki/Treebank): English sentences annotated with their structure. |
| Labels | DistilBERT is fine-tuned on this project's accepted circuits, the [labels](../evaluation/dataset.md). |
| Labels and raw text | rVSS and brainVSS learn to write circuits from labelled examples. Both use probabilities from the [station model](../project/station-model.md), trained on raw text. |
| Hand-written | Prolog and Z3 hold grammars written by hand. |

This is deliberate. When formalizers from different sources write the same circuit for a message, this agreement is evidence that the circuit is right. Formalizers that read from one source repeat each other's faults, so their agreement says little. [Agreement between formalizers](../evaluation/agreement.md) explains how agreement is measured and used.

## Active

- [spaCy](spacy.md): an outside dependency parser, with this project's circuit writer, repairs and word lists. *Explanation.*
  - [spaCy: how a circuit is written](spacy-details.md): the transport, the steps, every repair, the repair rounds, the tests. *Reference.*

- [brainVSS](../brainvss/README.md) can return up to three readings. The explainable one and **the default, recommended reader** (owner decision 2026-12-07): first on normal text and long pieces on the latest official run ([status and open ideas](../brainvss/status-and-ideas.md)).
- [combVSS](../../strategies/combvss/README.md): brainVSS + rVSS with the ensemble chooser (since 2026-12-06). Highest on NLU messages.
- [rVSS](../rvss/README.md) uses a trained pilot to build each circuit. The fastest.

These four (spaCy as the reference) are the supported strategies (owner decision 2026-12-06), measured separately on
the [official benchmark](../validation/official-benchmark.md). The ones below are archived: too weak, not measured.

## Archived (formerly experimental)

Archived since 2026-12-06: kept runnable, not measured, not improved.

- [DistilBERT](distilbert.md): a small transformer model, fine-tuned on this project's circuits. *Explanation.*
  - [DistilBERT: model, output stage, options, checkpoints](distilbert-details.md). *Reference.*
- [Prolog (experimental)](prolog.md): a hand-written grammar in Prolog. *Explanation.*
- [Z3 (experimental)](z3.md): a hand-written grammar written as constraints and solved by the Z3 solver. *Explanation.*


## Others

hmm-rules retired 2026-12-03 (official GOAL 56.3%); see git history.

- [Retired formalizers](retired.md): eight formalizers kept in the code. Each is too close to one of the earlier benchmark readers, so they are left out of the [conversion rounds](../evaluation/conversion.md) and the [benchmark](../evaluation/benchmark.md). They still run by name. *Reference.*

## Comparing

- [Speed and cost: what to consider](speed.md): how speed is measured, what each formalizer needs to run, and which comparisons are not like for like. *Explanation.*

## How each formalizer page is built

Every formalizer page has the same headings, in this order:

1. **What it is**: the program, its source of knowledge, where its code is.
2. **How it reads a message**: the steps, in short.
3. **Standard, new here, particular**: which parts are established, which were designed in this project, and which hold only for this project's data. The three labels are explained in [What is new here](../project/what-is-new.md#the-three-labels).
4. **Speed and cost**: one line. The comparison is on [Speed and cost](speed.md).
5. **Known limits**: what it gets wrong or cannot do.
6. **Run it**: links to the how-to guides.
7. **Details**: the reference page, where there is one.

## Which is most accurate, which is fastest

On the latest official run ([2026-12-07, seed 53835861](../../eval-results/2026-12-07-official-4-s53835861/README.md)):
brainVSS is first on normal text (87.9%) and the default; combVSS is first on NLU (97.9%); rVSS is the fastest
(107 ms median per text, brainVSS 654 ms). Older study: the [CPU speed and first-reading study](../../eval-results/2026-12-03-speed-and-combination/README.md) compares all three active readers on the 1,600-message [official benchmark](../../eval-results/2026-11-30-official-1/README.md).


---

Next: [spaCy](spacy.md) · Up: [Home](../README.md)
