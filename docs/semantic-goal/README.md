[Home](../README.md) › Semantic-goal layer

# The semantic-goal layer · draft 1

This page: the proposal for the layer above syntax: its purpose, the wire, the kinds of wire, the state of the work and the open points. The details are on four pages listed below. Kind: Explanation.

**Status.** Draft 1 of 2026-12-04, under discussion with the owner. The schema (`schemas/semantic-goal/schema.sop`) and the seed examples (`webmeet-dataset/semantic-goal/seed/0001.csv`) follow these pages. The checker, the session and the rules baseline in the library still implement draft 0 and are being rewritten.

**What changed from draft 0.** Draft 0 kept the syntax wires inside each circuit and added one wire per reference. The owner rejected that form: the result must be the layer's own, compact, and must say what was understood. Draft 1 keeps no syntax wire and no word of grammar.

## Purpose

The [syntax layer](../schema/overview.md) reads each sentence by itself. It keeps every word and decides no reference.

The semantic-goal layer starts from that reading and writes **what was understood**, in a standard form:

1. The grammar of the language is removed. Articles, pronouns, auxiliaries, question words and word endings do not appear as values.
2. Each reference is decided. The word "she" disappears; in its place stands the wire or the word of the person meant.
3. The content words stay: verbs, nouns, describing words and names, in their base form. A later stage resolves them against memory and knowledge. This layer does not have to resolve everything.
4. Each thing the user stated or asked becomes a separate circuit that a later stage can handle alone.

The layer does not see what earlier requests produced. It works from the texts of the session.

## A wire

A wire is one action, one state or one described thing. It has a content word and roles. A wire can lack the content word when only a role or a quantity is known: "how much" is `@t1 semantic-goal.task quantity=asked`.

```sop
@g1 semantic-goal.info concept="live" tense=present agent=$q1 location="Rome"
@q1 semantic-goal.query concept="sister" name="Anna" possessor=user
```

This is "My sister Anna lives in Rome." The first wire is the state of living. The second is the person. An action and a thing have the same form: `concept` plus roles.

## The kinds

The type of a wire says what a later stage must do with it.

| Type | What a later stage does |
| --- | --- |
| `semantic-goal.info` | Keeps it in mind: what the user states, or a new thing the user brings in. |
| `semantic-goal.query` | Finds it: a question, or a thing that should already exist and must be looked up. |
| `semantic-goal.task` | Does it or produces it: a request that needs work, or a thing that must be made. |
| `semantic-goal.constraint` | Applies it: a rule that stays in force for the requests that follow. |
| `semantic-goal.expressive` | Notes it: a greeting, thanks or reaction, tied to what is discussed. |
| `semantic-goal.attachment` | Works on it: text or data handed over. Its text is kept whole and is not read. |

**Query or task.** A query asks for information that is expected to exist: in the session, in the user's data, or in general knowledge. A task asks for something to be done, made or worked out. The border is flexible; a query may later turn out to be a task.

### Draft 2 of the kinds (2026-12-07, owner direction: general)

The system must be general: any chat, manual or novel. So `info` is split by what a later stage must do, following
standard theory: speech acts (Searle: assertives, directives, commissives, expressives, declarations), the dialogue
acts of ISO 24617-2 (information-providing and -seeking, commissive, directive, feedback, own and partner
communication management, social obligations), the belief–desire–intention model (BDI) of agents, and hard against
soft constraints from constraint satisfaction. Every type below is kept even if today's data rarely shows it;
frequencies only order the work. Not yet in the checker or the rules.

| Type | What a later stage does |
| --- | --- |
| `semantic-goal.info` | Keeps it in mind: a fact about the world, including events reported in a story. |
| `semantic-goal.profile` | Keeps it for the whole session: a fact about the speaker ("I'm vegetarian", "my boss is Ana"). |
| `semantic-goal.preference` | Uses it to rank: a soft constraint, broken if nothing else fits ("I prefer window seats", "I'd rather", "I hate long emails"). |
| `semantic-goal.constraint` | Applies it: a hard constraint, in force until replaced ("only", "must", "don't"). |
| `semantic-goal.desire` | Notes what the speaker wants or needs ("I want to learn Spanish"). The agent of the wanted thing tells desire from request: in "I want you to write a poem" the desire wire points to a task for the assistant. |
| `semantic-goal.intention` | Notes the speaker's plan ("I'm going to Paris next week", "I plan to"). |
| `semantic-goal.opinion` | Notes a judgement ("I think it's too formal", "this is great"); about an earlier answer it usually becomes a constraint for a revision. |
| `semantic-goal.query` | Finds it (unchanged). |
| `semantic-goal.task` | Does it (unchanged). |
| `semantic-goal.suggestion` | Weighs it: a soft directive, not an order ("maybe try", "you could", "how about"). |
| `semantic-goal.commitment` | Notes a promise or an offer by the speaker ("I'll send you the file", "let me check"). |
| `semantic-goal.declaration` | Carries it out by being said: a performative ("I cancel the order", "I accept the terms"). |
| `semantic-goal.answer` | Fills an open question of an earlier turn ("yes", "the blue one", "Tuesday"). |
| `semantic-goal.correction` | Replaces an earlier value, own or the partner's ("no, I meant Tuesday", "actually make it 3"). |
| `semantic-goal.agreement` | Accepts an earlier proposal, offer or claim ("sounds good", "ok, do it"). |
| `semantic-goal.disagreement` | Rejects one ("no, that's wrong", "not that one"). |
| `semantic-goal.acknowledgement` | Notes that the speaker heard or understood ("ok", "got it", "I see"), with nothing accepted. |
| `semantic-goal.topic` | Opens, closes or switches a topic ("by the way", "anyway", "back to the flights"). |
| `semantic-goal.expressive` | Notes it: greeting, thanks, apology, goodbye, reaction (unchanged). |
| `semantic-goal.attachment` | Works on it (unchanged). |

Keys, not types, for what does not change the handling: who said it when it is reported speech (`speaker`, the existing key: "she
said that ..." gives `speaker=$q1`; `source` stays the role "from where or whom"), a supposed or conditional world (`mood=hypothetical` for "suppose", "imagine", "if"), and the
nuances already settled (`focus`, `certainty`, `emphasis`, `attitude`).

**Indirect requests** (a request said as a statement of desire, "I want you to write a poem", "I need a summary",
"could you"): the request is the goal, and the desire is its own wire, linked by `given`; no word is lost.

```sop
@g1 semantic-goal.task concept="write" agent=assistant theme=$t1 given=$w1
@t1 semantic-goal.info concept="poem"
@w1 semantic-goal.desire concept="want" agent=user theme=$g1
```

**Why the split helps context.** `answer`, `correction`, `agreement`, `disagreement`, `acknowledgement` and an
`opinion` on an earlier reply point backwards by their nature: once the type is found from linking words and
common verbs ("no", "actually", "I meant", "sounds good", "too"), the rules know to look for the earlier turn they
complete. `profile`, `preference` and `constraint` are what the session registry carries forward.

## The pages

1. [Values, roles and what grammar becomes](form.md): values, the table from grammar to circuit, the roles and other keys, new and known things, questions. *Reference.*
2. [Goals, examples, attachments and the session](goals.md): links between goals, what one goal circuit holds, more examples, attachments, the session API, the dataset format. *Reference.*
3. [Checks and planned strategies](checks.md): what a program can check without a language model, and how goal circuits will be written. *Explanation.*
4. [Research this follows, and what the layer leaves open](research.md). *Explanation.*

The schema file of this layer is `schemas/semantic-goal/schema.sop`; every schema of the project, with one line per wire type: [The schemas](../reference/schemas.md). The same sentences in both layers: [Syntax and semantic goals](../concepts/syntax-and-semantics.md).

## State of the implementation

| Part | State on 2026-12-04 |
| --- | --- |
| Schema, this page, 26 seed rows (41 circuits) | Draft 1. |
| Checker `lib/semantic-goal.mjs`, session `lib/goal-session.mjs`, tests | Draft 1. The checker accepts all 26 seed rows. |
| Rules baseline `strategies/goal-rules/`, with its word and decision tables in `worlds/en.goal/` | Draft 1: three passes (each clause, references, types and links). It writes 34 of the 41 seed circuits exactly. [Measurements](../../tests/benchmark/semantic-goal/README.md). |
| Trained scorer for the choices the rules cannot make (role of a linking word, what a pronoun means, which statements bear on a request) | Not started. The rules log every such choice with its candidates. |
| Benchmark with written and judged circuits | Benchmark 1: 100 held-out real rows (40 long, 30 medium, 30 with context), 479 goal circuits written by Claude Opus; the judge (Codex) accepts 376 (78.5%) and finds 59 rows complete. The rules baseline with spaCy syntax: 14 circuits equal, overlap F1 0.289 (Smatch-style), the judge accepts 59 of its 580 goals; brainVSS syntax: 13, 0.267, 49 of 589. [Results and open questions](../../eval-results/2026-12-04-semantic-goal-1/README.md). |
| Real sessions without labels | 2,996 rows in `webmeet-dataset/semantic-goal/real-pending*`, 291 of them held out. |

## Open points for the owner

1. **Decided (owner, 2026-12-04):** a request and the thing it must deliver may be `query` or `task`; both are accepted ([settled case 18](form.md#settled-cases)). A new thing in a statement is `info`; a thing that should already exist is `query`.
2. **Plural decided (owner, 2026-12-04):** a plural with no number is `quantity=several` and gets a wire ([settled case 19](form.md#settled-cases)). Known or new and the speaker's nuances decided too (owner, 2026-12-04: keep every nuance, as semantic values, not words): [settled cases 20 and 21](form.md#settled-cases), keys `focus`, `certainty`, `emphasis`, `attitude`.
3. **Decided (owner, 2026-12-07):** a request wrapped in a wish ("I want you to write a poem") keeps both: the task is the goal and the wish is a `desire` wire linked by `given` (see Draft 2 of the kinds).
4. **Decided provisionally, for review (cases 10, 14 and 17 confirmed by the owner on 2026-12-06: a reference not found in the text is marked as outside the text, never guessed):** the 17 open questions of benchmark 1, each settled by one rule in [Settled cases](form.md#settled-cases). Two change the schema without a new key: `quantity` takes `more` and `less`, and `aspect` may be given twice (perfect progressive). The checker now accepts a statement named in `given` that comes after the request in the same text. The training rows written by Codex follow these rules.

## Standard, new here, particular

**Standard.** Events with roles, thematic roles, meaning graphs without grammar words, new and known things, dialogue acts: see the table in [Research this follows](research.md#research-this-follows).

**New here.** The type of every wire, also of a described thing, says what a later stage must do with it. The circuit of each goal is complete by itself. No linking word stays as a key: every link is a standard role, and order or position is a `relation` value on the thing's wire ([settled case 23](form.md#settled-cases)).

**Particular.** The examples are English and were written for this draft; labelled real sessions will replace them.

---

Next: [Values, roles and what grammar becomes](form.md) · Up: [Documentation home](../README.md)
