[Home](../README.md) › Reference

# Reference

This page: the index of every reference page of this documentation, grouped by subject, including the reference pages that live in other sections. Kind: Explanation.

Reference pages hold exact facts to look up: names, options, file formats, rules. They do not teach. For the ideas, start at [Concepts](../concepts/README.md); for a task, see the [How-to guides](../guides/README.md). Current numbers are never repeated here: they are in the run folders of `$SOP_NLU_RUNS`, summarised on the [home page](../README.md#how-quality-is-measured).

## Terms

- [Glossary](glossary.md): every term of the project once, in plain words, with a link to the page that explains it.

## Notation

- [SOP Lang: exact rules](sop-lang.md): the grammar of a wire, values, ids, keys, errors and scope, and the stricter form of this project's circuits.

## The schemas

- [The schemas](schemas.md): every schema of the project (`syntax`, `semantic-goal`, the earlier `nlu`, the outside `w.request`), with one line per wire type.
- [Namespaces and the schema of schemas](namespaces.md): how a schema is written, the naming and namespace rules, the checker `lib/schema.mjs` and `bin/soplang-nlu check`.

## The syntax schema

- [Clause and nominal wires](../schema/clause-and-nominal.md): the keys of `syntax.clause` and `syntax.nominal`, with examples.
- [Relation and coordination wires](../schema/relation-and-coordination.md): the keys of `syntax.relation` and `syntax.coordination`, and a whole message.
- [The five rules](../schema/rules.md): alignment, ambiguous attachment, a shared verb, a measure before a marker, places fixed by position.
- [What must be right, and boundary cases](../schema/correctness.md): what a circuit must get right, where several readings pass, what is left to the next layer.
- [From the nlu schema](../schema/nlu-mapping.md): how each key of the earlier nlu schema maps to the syntax schema.

## Judging and scoring

- [rules.md](../../tests/benchmark/syntax/rules.md): the judges' operational rules, with the grades and the settled cases (wide tables; best read on a computer).
- [Levels L0–L10 and GOAL](../evaluation/levels.md): what each level means and how GOAL is computed.
- [When two circuits are the same](../evaluation/normal-form.md): the normal form and the core.

## Code and tools

- [Library API](library.md): the reader, the exported functions, how a formalizer uses the schema, speed measurement, environment variables.
- [Benchmark tools: sample, run, judge, table](run-tools.md): `sample.mjs`, `run.mjs`, `judge-prepare.mjs`, `check.mjs`, `judge-publish.mjs`, `table.mjs`.
- [Benchmark tools: agreement, conversion of old circuits, the library](analysis-tools.md): `agree.mjs`, `agreed.mjs`, `convert-nlu.mjs`, and the functions of `lib.mjs` and `strategies.mjs`.
- [Conversion tools](conversion-tools.md): `round.mjs` and the check of written circuits.
- [Batch and dataset tools](batch-tools.md): the batch scripts, `pool.mjs`, and the dataset's `layers.mjs`.
- [pworker in this project](../tools/pworker.md): our home, priorities (`workflows/priorities.md`), workflow files, virtual models and safety rules; `SOP_LLM_URL`. How to use pworker: [Ploinky-Worker workflows](../../../external/Ploinky-Worker/docs/workflows.md).
- [Where everything is stored](storage.md): the syntactic files, the registry, run folders and conversion folders, with their formats.
- [Folders and repositories](folders.md): this repository's folders, the status files, the sibling repositories.

## Formalizer details

- [spaCy: how a circuit is written](../formalizers/spacy-details.md).
- [DistilBERT: model, output stage, options, checkpoints](../formalizers/distilbert-details.md).
- [Retired formalizers](../formalizers/retired.md): the eight strategies kept but left out of rounds and benchmark.

## Shared station model

- [The station model](../project/station-model.md) describes the word-class posteriors used by rVSS and brainVSS.

## Current numbers

- [How quality is measured](../README.md#how-quality-is-measured): the latest results, each with its date and run folder.
- [Status page](../STATUS.md): generated on 2026-11-27 for the old WebMeet benchmark; history, not current.

The three full HTML reports hold many of these facts with more detail and their history: [The full reports](../project/reports.md).

Next: [Glossary](glossary.md) · Up: [Home](../README.md)
