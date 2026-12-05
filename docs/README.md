# soplang-nlu documentation

This page: the start of the documentation: what the project is for, its two layers, its schemas, its readers,
how quality is measured, and the map of the pages. Kind: Explanation.

## What the project is for

soplang-nlu is a library that turns a user's English text into small formal **circuits**: lists of facts in
the [SOP Lang](concepts/sop-lang.md) notation, one fact (a **wire**) per line, written `@id type key=value …`.
A later program can check a circuit and act on it, which it cannot do with free text.

One example. The user writes "My sister Anna lives in Rome."

The **syntax** circuit says how the sentence is built, with the words as written:

```sop
@c1 syntax.clause form=declarative verb="lives" subject=$n1
@n1 syntax.nominal dependent="My" head="sister"
@n2 syntax.nominal head="Anna"
@r1 syntax.relation from=$n1 to=$n2
@r2 syntax.relation from=$c1 to=$n3 marker="in"
@n3 syntax.nominal head="Rome"
```

The **semantic-goal** circuit says what was understood, without the grammar: a state "live", who is in it,
where, and that the sister is someone to look up (`query`), the user's own (`possessor=user`).

```sop
@g1 semantic-goal.info concept="live" tense=present agent=$q1 location="Rome"
@q1 semantic-goal.query concept="sister" name="Anna" possessor=user
```

`$n1` is a reference to the wire named `@n1`. Both circuits are taken from the project's examples
(`tests/fixtures/semantic-goal/seed-syntax.sop`, `webmeet-dataset/semantic-goal/seed/0001.csv`).

## The two layers

| Layer | What it does |
| --- | --- |
| Syntax | Reads each sentence by itself into clauses, nominals, relations and coordinations. Every word is kept in exactly one place; no reference is decided ("she" stays "she"). Working and measured. |
| Semantic goal | Starts from the syntax reading and writes what was understood: one wire per action, state or thing, with standard roles; each reference decided; one circuit per thing the user stated or asked, typed by what a later stage must do with it. Draft 1 of 2026-12-04, under discussion. |

Both layers on the same sentences: [Syntax and semantic goals](concepts/syntax-and-semantics.md).

## The schemas

A schema says which wire types and keys a circuit may use. All of them, one line per wire type:
[The schemas](reference/schemas.md).

| Schema | Status |
| --- | --- |
| [`syntax`](schema/README.md) | Current. Four wire types: clause, nominal, relation, coordination. |
| [`semantic-goal`](semantic-goal/README.md) | Draft 1. Six wire types: info, query, task, constraint, expressive, attachment. |
| [`nlu`](reference/schemas.md#nlu-earlier) | Earlier, replaced by `syntax` on 2026-11-27; kept for old tools. |
| `w.request` | The WebMeet meaning schema, outside this repository; used by the older semantic labels. |

## The readers

A **reader** (the code says *strategy*, older pages say *formalizer*) is a program that writes syntax
circuits. Three are worked on:

| Reader | What it is |
| --- | --- |
| [brainVSS](brainvss/README.md) | A small reader trained on accepted circuits, built on vector-symbolic representations. The project's favourite. Can return up to three readings. |
| [rVSS](rvss/README.md) | An earlier trained vector-symbolic reader, smaller and faster. |
| [spaCy](formalizers/spacy.md) | spaCy's pretrained transformer parser plus this project's circuit writer. |

Others are on hold or retired, among them hmm-rules (retired 2026-12-03): [Formalizers](formalizers/README.md).
The semantic-goal layer has no measured reader yet; its rules baseline is being rewritten for draft 1.

## How quality is measured

A language-model **judge** reads the text and a circuit and accepts or rejects it by written rules. **GOAL**
is the share of messages whose reading is accepted, or equal to a stored, earlier accepted label
([Levels and GOAL](evaluation/levels.md)). "1 reading" counts only the reader's first reading; "up to 3"
counts a message when any of its readings is accepted.

**Official benchmark v3, 2026-12-04, results of 2026-12-05**
([results](../eval-results/2026-12-04-official-3/README.md), [protocol](validation/official-benchmark.md)). One
reading per reader. NLU: 1,600 held-out messages from public NLU datasets. Real pieces: 1,600 real user turns (chat
prompts, maths questions, instructions) cut into sentences and list items, 5,250 pieces, each judged alone. Normal
text: the 4,991 real pieces that are prose (code, formulas and tables left out). Turns: a turn passes when every one
of its pieces passes.

| Reader | NLU / real pieces / normal text / turns |
| --- | --- |
| brainVSS (model c19) | 91.6% / 73.1% / 74.7% / 50.6% |
| spaCy | 89.1% / 82.3% / 83.6% / 64.5% |
| rVSS (model d20) | 86.8% / 60.1% / 61.9% / 35.9% |

brainVSS's goal is above 95% on normal text ([the plan](brainvss/plan.md)). On official v2 (2026-12-04), where a
whole real turn had to be right in one circuit, the readers scored 30.0% (brainVSS), 49.3% (spaCy) and 29.8% (rVSS)
on real turns ([v2 results](../eval-results/2026-12-04-official-2/README.md)).

**Speed on CPU, 2026-12-03** ([results](../eval-results/2026-12-03-speed-and-combination/README.md)), median
per message: rVSS 56.1 ms, spaCy 144.0 ms, brainVSS (model c7, one reading) 160.6 ms.

The target of the official benchmark is GOAL 98% on the NLU part
([seed-1 run](../eval-results/2026-11-30-official-1/README.md)). How far to trust the numbers:
[Limits of the measurements](evaluation/validity.md).

## Map of the documentation

| Section | What is there |
| --- | --- |
| [Concepts](concepts/README.md) | The ideas from zero: SOP Lang, schemas, the two layers, grammar terms, judging; ends in a tutorial. |
| [Syntax schema](schema/README.md) | The four syntax wire types, the five rules, the design decisions. |
| [Semantic-goal layer](semantic-goal/README.md) | The draft layer above syntax: kinds, roles, grammar table, session, checks, research. |
| [Formalizers](formalizers/README.md) | The readers: what each is, which are active, on hold or retired; speed and cost. |
| [brainVSS](brainvss/README.md) | The favourite reader: design, what works, what failed, the plan. |
| [rVSS](rvss/README.md) | The recursive vector-symbolic reader: the story, the formulas, the model. |
| [Validating circuits](validation/README.md) | How a circuit and a reader are checked: judges, verifiers, calibration, the official benchmark. |
| [Evaluation and labels](evaluation/README.md) | The dataset, levels and GOAL, agreement, the audit, conversion, limits. |
| [How-to guides](guides/README.md) | Run a reader, run the tests and the benchmark, judge, convert, write a reader. |
| [Reference](reference/README.md) | Glossary, SOP Lang rules, the schemas, library API, tools, storage, folders. |
| [Project](project/README.md) | Goal and plan, the owner's decisions, what was tried and dropped, history. |
| [History](history/README.md) | Pages kept for the record: earlier layers, schemas and status pages. |

## Where to start

1. This page, then [Syntax and semantic goals](concepts/syntax-and-semantics.md).
2. [Read your first circuit](concepts/first-circuit.md) and [The syntax schema in brief](schema/overview.md).
3. [The semantic-goal layer](semantic-goal/README.md).
4. [The official benchmark](validation/official-benchmark.md) and its latest results above.

## How the pages are written

Each page starts with where it sits (Home › section › page) and a line "This page: … Kind: …". The kinds
follow [Diátaxis](https://diataxis.fr): **Tutorial** (learn by doing), **How-to guide** (one task, step by
step), **Reference** (exact facts) or **Explanation** (why, and the concepts). Pages about a piece of the
project say what is **Standard** (used as the field knows it), **New here** (designed in this project) and
**Particular** (holds only for this project's data or setting).

Numbers appear only with their source and date. The status page [STATUS.md](STATUS.md) was generated on
2026-11-27 for the old 1,831-message WebMeet benchmark and is kept as history. The plan and journal of the
current work: [improvements-ideas.md](../improvements-ideas.md). Check these pages with
`node docs/tools/check-docs.mjs` ([how](guides/refresh-status.md#step-3-check-the-documentation)).

Outside this repository: `soplang-words-lib/docs/language.md` (the definition of SOP Lang),
`sop-knowledge-worlds/README.md` (the worlds), `webmeet-dataset/README.md` (the data).

---

Next: [Concepts](concepts/README.md)
