[Home](../README.md) › [Reference](README.md) › The schemas

# The schemas

This page: every schema the project uses or has used, what it is for, and one line per wire type. Kind: Reference.

A **schema** says which wire types a circuit may hold, which keys each type has and what values the keys take. It is itself written in SOP Lang ([Schemas: which wires may exist](../concepts/schemas.md)). A **wire** is one line of a circuit: `@id type key=value …`.

## Which schema is which

| Schema | What it is for |
| --- | --- |
| `syntax` | **Current.** How one sentence is built. Every word kept, no reference decided. File `schemas/syntax/schema.sop`. |
| `semantic-goal` | **Current, the layer above syntax (since 2026-12-04; 20 wire types since 2026-12-07).** What was understood, without grammar, one circuit per thing the user stated or asked. File `schemas/semantic-goal/schema.sop`. |
| `core` | **The schema of schemas.** The wire types `core.module`, `core.type`, `core.slot` that every schema is written in, and the naming rules. File `schemas/core/schema.sop`; page [Namespaces and the schema of schemas](namespaces.md). |
| `nlu` | **Earlier, not used by the current readers.** A detailed schema that mixed structure with some meaning; used until 2026-11-27. File `schemas/nlu/schema.sop`. |
| `w.request` | **Outside this repository.** What a request asks of the WebMeet application, in its own vocabulary. In `sop-knowledge-worlds`. |

## syntax

Detail: [The syntax schema](../schema/README.md).

| Wire type | Means |
| --- | --- |
| `syntax.clause` | A verb with what belongs to it (subject, complements, auxiliaries, modifiers), or a group of words with no verb (`form=fragment`). |
| `syntax.nominal` | A noun with the words that depend on it, or a pronoun, name or number. It does not say which thing is meant. |
| `syntax.relation` | A tie between two wires, usually marked by a linking word (`marker`): a preposition, "'s", a subordinator. |
| `syntax.coordination` | Wires joined side by side, as by "and" or "or". |

## semantic-goal

Detail: [The semantic-goal layer](../semantic-goal/README.md). Every type has the same keys: `concept` (the content word in base form) plus standard roles such as `agent`, `theme`, `location`. The type says what a later stage must do with the wire. A wire must be complete (content keys `concept`, `name`, `text`, `either`, `topic`, `whole`; the doer and object its verb needs) and names in `inferred` the keys whose values were inferred from the context, not said: [Complete wires](../semantic-goal/form.md#complete-wires), [Said or inferred](../semantic-goal/form.md#said-or-inferred).

| Wire type | Means |
| --- | --- |
| `semantic-goal.info` | Keep it in mind: what the user states, or a new thing the user brings in. |
| `semantic-goal.query` | Find it: a question, or a thing that should already exist and must be looked up. |
| `semantic-goal.task` | Do it or produce it: a request that needs work, or a thing that must be made. |
| `semantic-goal.constraint` | Apply it: a rule that stays in force for the requests that follow. |
| `semantic-goal.expressive` | Note it: a greeting, thanks or reaction. |
| `semantic-goal.attachment` | Work on it: text or data handed over, kept whole and not read. |
| `semantic-goal.profile` | Keep it for the session: a fact about the speaker. |
| `semantic-goal.preference` | Rank by it: a soft constraint. |
| `semantic-goal.desire` | Note what the speaker wants or needs. |
| `semantic-goal.intention` | Note the speaker's plan. |
| `semantic-goal.opinion` | Note a judgement. |
| `semantic-goal.suggestion` | Weigh it: a soft directive. |
| `semantic-goal.commitment` | Note a promise or offer by the speaker. |
| `semantic-goal.declaration` | Carried out by being said (a performative). |
| `semantic-goal.answer` | Fills an open question of an earlier turn. |
| `semantic-goal.correction` | Replaces an earlier value. |
| `semantic-goal.agreement` | Accepts an earlier proposal or claim. |
| `semantic-goal.disagreement` | Rejects one. |
| `semantic-goal.acknowledgement` | Heard or understood, nothing accepted. |
| `semantic-goal.topic` | Opens, closes or switches a topic. |

## nlu (earlier)

The readers wrote this schema until 2026-11-27; then the smaller `syntax` schema replaced it. The library still exports its checker, `createAnalysisValidator`, for old tools and tests ([Library API](library.md)). Do not confuse it with the dataset folder `syntax/eval/nlu/`, which holds held-out messages labelled in the `syntax` schema.

| Wire type | Means |
| --- | --- |
| `nlu.clause` | A clause with a predicate, finer argument keys (`direct_object`, `predicative_entity` …) and an optional act. |
| `nlu.entity` | A thing, with determiner, modifiers, head and optional classifications such as `color=red`. |
| `nlu.relation` | A relation of a named kind (`beside`, `on` …) with the word that cues it. |
| `nlu.coordination` | Clauses or entities joined side by side. |

How each key maps to `syntax`: [From the nlu schema](../schema/nlu-mapping.md). The period itself: [The nlu-schema period](../project/nlu-period.md).

## w.request (outside this repository)

Declared in `sop-knowledge-worlds`, file `docs/worlds/w.request/schema.sop`. The older semantic labels of the WebMeet dataset (`legacy/semantic/`) use it ([Worlds of knowledge](../concepts/worlds.md)).

| Wire type | Means |
| --- | --- |
| `w.request.request` | One request: its act (make, change, remove …), its mood and its verb. |
| `w.request.target` | What the request acts on, and whether it is new or existing. |
| `w.request.constraint` | A condition: an attribute of the application and its value. |
| `w.request.lookup` | Something the text does not say, to be found in the context. |
| `w.request.unread` | A content word that no constraint took. |
| `w.request.filler` | Words that carry no part of a request ("please"). |

---

Next: [Glossary](glossary.md) · Up: [Reference](README.md)
