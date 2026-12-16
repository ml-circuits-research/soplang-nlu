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
(`tests/fixtures/semantic-goal/seed-syntax.sop`, `webmeet-dataset/semantic-goal/examples/0001.csv`).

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
circuits. Four are supported (owner decision 2026-12-06), each measured on its own. **brainVSS is the default**
(owner decision 2026-12-07). Where syntax stands and what is still open:
**[Syntax status and open ideas](brainvss/status-and-ideas.md)**.

| Reader | What it is |
| --- | --- |
| [brainVSS](brainvss/README.md) | **The default, recommended reader.** A small reader trained on accepted circuits, built on vector-symbolic representations. Explainable, first on normal text and long pieces. Can return up to three readings. |
| [combVSS](../strategies/combvss/README.md) | brainVSS + rVSS: a fitted chooser picks one reading among both readers' candidates. Highest on NLU messages. |
| [rVSS](rvss/README.md) | A trained vector-symbolic reader. The fastest. |
| [spaCy](formalizers/spacy.md) | spaCy's pretrained transformer parser plus this project's circuit writer. The reference. |

The others (DistilBERT, Prolog, Z3 and more) are archived: [Formalizers](formalizers/README.md).
The semantic-goal layer has no measured reader yet; its rules baseline is being rewritten for draft 1.

## How quality is measured

A language-model **judge** reads the text and a circuit and accepts or rejects it by written rules. **GOAL**
is the share of messages whose reading is accepted, or equal to a stored, earlier accepted label
([Levels and GOAL](evaluation/levels.md)). "1 reading" counts only the reader's first reading; "up to 3"
counts a message when any of its readings is accepted.

**Official benchmark v4, since 2026-12-06** ([protocol](validation/official-benchmark.md)): every run draws a fresh
random 10% of the NLU messages and of the held-out real turns (30% on the first run); the four readers read the same
draw; one judge (local Qwen, then DeepSeek Flash for Qwen's rejections). Real turns are cut into pieces (sentences,
list items), each judged alone. Normal text: the real pieces that are prose (code, formulas and tables left out).
Turns: a turn passes when every one of its pieces passes. Latest run:
[2026-12-07, seed 53835861](results/2026-12-07-official-4-s53835861/README.md) (1,600 NLU messages, 488
normal-text pieces):

| Reader | NLU / normal text / turns |
| --- | --- |
| brainVSS (model c24, the default) | 97.4% / 87.9% / 72.7% |
| combVSS (brainVSS model c23 + rVSS) | 97.9% / 87.1% / 69.5% |
| rVSS (model d22seg) | 96.9% / 80.3% / 63.6% |
| spaCy | 90.9% / 85.9% / 67.5% |

The run before: [2026-12-06, seed 230325456](results/2026-12-06-official-4-s230325456/README.md) (30% draw,
brainVSS model c22): combVSS 96.7% / 88.4% / 73.4%, brainVSS 95.9% / 85.2% / 68.0%, rVSS 95.4% / 82.9% / 63.0%,
spaCy 92.3% / 87.7% / 73.4%.

The frozen v3 sample (1,600 NLU messages, 4,991 normal-text pieces), one judge, 2026-12-06:

| Reader | NLU / normal text / turns |
| --- | --- |
| combVSS | 97.0% / 87.4% / 72.9% |
| brainVSS (model c22) | 96.1% / 84.8% / 67.8% |
| rVSS (model d22seg) | 94.9% / 82.4% / 63.6% |
| spaCy | 92.1% / 86.9% / 71.4% |

The same sample with the models installed on 2026-12-07 ([c24](results/2026-12-07-c24/README.md)): brainVSS
c24 96.5% / 87.9% / 71.8%; combVSS with c23 97.2% / 89.1% / 75.2%.

brainVSS's goal is above 95% on normal text ([the plan](brainvss/plan.md); where it stands and what is open:
[status and open ideas](brainvss/status-and-ideas.md)). On official v2 (2026-12-04), where a
whole real turn had to be right in one circuit, the readers scored 30.0% (brainVSS), 49.3% (spaCy) and 29.8% (rVSS)
on real turns ([v2 results](results/2026-12-04-official-2/README.md)).

**Speed on CPU, 2026-12-03** ([results](results/2026-12-03-speed-and-combination/README.md)), median
per message: rVSS 56.1 ms, spaCy 144.0 ms, brainVSS (model c7, one reading) 160.6 ms.

The target of the official benchmark is GOAL 98% on the NLU part
([seed-1 run](results/2026-11-30-official-1/README.md)). How far to trust the numbers:
[Limits of the measurements](evaluation/validity.md).

## Map of the documentation

| Section | What is there |
| --- | --- |
| [Concepts](concepts/README.md) | The ideas from zero: SOP Lang, schemas, the two layers, grammar terms, judging; ends in a tutorial. |
| [Syntax schema](schema/README.md) | The four syntax wire types, the five rules, the design decisions. |
| [Semantic-goal layer](semantic-goal/README.md) | The draft layer above syntax: kinds, roles, grammar table, session, checks, research. |
| [Formalizers](formalizers/README.md) | The readers: what each is, which are active, on hold or retired; speed and cost. |
| [Known reader failures](../known-failures.md) | Dialogue examples, clock markers, rejected questions and the boundary between syntax and tool arguments. |
| [brainVSS](brainvss/README.md) | The default reader: design, what works, what failed, the plan; [status and open ideas](brainvss/status-and-ideas.md). |
| [rVSS](rvss/README.md) | The recursive vector-symbolic reader: the story, the formulas, the model. |
| [Validating circuits](validation/README.md) | How a circuit and a reader are checked: judges, verifiers, calibration, the official benchmark. |
| [Evaluation and labels](evaluation/README.md) | The dataset, levels and GOAL, agreement, the audit, conversion, limits. |
| [How-to guides](guides/README.md) | Run a reader, run the tests and the benchmark, judge, convert, write a reader. |
| [Reference](reference/README.md) | Glossary, SOP Lang rules, the schemas, library API, tools, storage, folders. |
| [Project](project/README.md) | Goal and plan, the owner's decisions, what was tried and dropped, history. |
| [History](history/README.md) | Pages kept for the record: earlier layers, schemas and status pages. |
| [Results](results/README.md) | The light record of every measurement run (README, reports, results); the rest of each run is outside git. |
| [Models](models/README.md) | The installed models and lexicon: what they are, where they are, how to install them on another machine. |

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
2026-11-27 for the old 1,831-message WebMeet benchmark and is kept as history. See [known failures](../known-failures.md) and the
[archived research journal](history/improvements-ideas.md) and [previous fixes](history/fixed_failures.md). Check these pages with
`node docs/tools/check-docs.mjs` ([how](guides/refresh-status.md#step-3-check-the-documentation)).

Outside this repository: `soplang-words-lib/docs/language.md` (the definition of SOP Lang),
`sop-knowledge-worlds/README.md` (the worlds), `webmeet-dataset/README.md` (the data).

---

Next: [Concepts](concepts/README.md)
