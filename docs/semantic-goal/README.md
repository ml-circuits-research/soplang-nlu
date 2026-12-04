[Home](../README.md) › Semantic-goal layer

# The semantic-goal layer · draft 0

This page: the proposal for the layer above syntax: its purpose, its wire types, how a circuit is built, the session API, what a program can check, the planned strategies and the open questions. Kind: Explanation.

**Status.** Draft 0 of 2026-12-04. The owner proposed the layer, its name, the kinds `info`, `query` and `task`, the session and the dataset format. The kinds `constraint` and `material`, the `anaphora` wire and the keys are proposed here and wait for the owner's decision. A first implementation exists: see [State of the implementation](#state-of-the-implementation).

## Purpose

The [syntax layer](../schema/overview.md) reads each sentence by itself. It keeps every word and binds no pronoun. A long text is read as a series of sentences and layout parts.

The semantic-goal layer reads the new input of a **session** together with what the user said before. It writes one circuit for each thing the user stated or asked. Each circuit says three things:

1. Its **kind**: a fact to keep, a question to look up, or a request to solve.
2. What its pronouns and short forms **refer to**.
3. Which earlier statements **bear on it**.

A later stage can then handle each circuit alone: store it, look it up, or plan tools for it. The layer does not see what earlier requests produced. It works only from what the user wrote.

## The wire types

A semantic-goal circuit holds one goal wire, the syntax wires it needs, and anaphora wires. The schema is declared in `schemas/semantic-goal/schema.sop`.

| Goal wire | The user… |
| --- | --- |
| `semantic-goal.info` | States a fact. A later stage stores it. |
| `semantic-goal.constraint` | Says how results must be or how to proceed. It is stored and applied to other goals; it is not carried out by itself. *Proposed.* |
| `semantic-goal.material` | Supplies text or data to work on. The user does not assert it, so it is not stored as facts. *Proposed.* |
| `semantic-goal.query` | Asks for information that is expected to exist: in the session, in the user's data, or in general knowledge. A later stage looks it up. |
| `semantic-goal.task` | Asks for something to be done, made or worked out. A later stage plans and solves it. |

Every goal wire has the same keys.

| Key | Holds |
| --- | --- |
| `content` | The clause or coordination of the input that states the goal. Its words belong to this goal alone. |
| `given` | A clause stated elsewhere, in the same input or earlier in the session, that bears on this goal. It is copied into the circuit with its own wires. |
| `unresolved` | A wire of the content that refers to something no text of the session states. A later stage should ask. |

One more wire ties a word to what it stands for.

| Wire | Holds |
| --- | --- |
| `semantic-goal.anaphora` | `anaphor`: a wire of the content whose reading depends on an earlier wire: a pronoun, a definite phrase ("the party"), or a fragment that leaves words out ("And in Paris?"). `antecedent`: the wire or wires it stands for, copied from where they were stated. |

"I" and "you" are not bound: they always mean the user and the assistant.

## How a circuit is built

1. The input is cut into sentences and layout parts, as the syntax readers already do.
2. A syntax reader writes the circuit of each part.
3. Each independent clause becomes the `content` of one goal. A subordinate clause stays with its main clause. Clauses joined by "and" become separate goals when each could stand alone.
4. The goal gets its kind.
5. Each pronoun, definite phrase or fragment of the content gets an `anaphora` wire, or is listed as `unresolved`.
6. The clauses that bear on the goal are copied in as `given`.

The syntax wires are never changed. A circuit therefore has two parts that a program can tell apart:

- **Own part:** the wires reached from `content`. They are the syntax circuit of that clause.
- **Copied part:** the wires reached from `given` and `antecedent`. They are syntax wires of other clauses of the session.

A part that only addresses the listener ("Thanks!") yields no goal.

Four details that the seed rows fix:

- **Which goals get givens.** A query or a task gets givens. A constraint gets the tasks of its text. An info gets none.
- **Which clauses can be givens.** Clauses of info, constraint and task goals. Never a query or material.
- **A copied clause keeps its own bindings.** When a given holds a pronoun, its anaphora wire is copied too.
- **Material can come after the phrase that names it.** In "Summarize the following text: …" the anaphor "the following text" stands before its antecedent.

## Examples

The session so far is "My sister Anna lives in Rome." The new input is "Where does she live?"

```sop
@g1 semantic-goal.query content=$c1 given=$c2
@c1 syntax.clause form=interrogative modifier="Where" auxiliary="does" verb="live" subject=$n1
@n1 syntax.nominal head="she"
@a1 semantic-goal.anaphora anaphor=$n1 antecedent=$n2
@c2 syntax.clause form=declarative verb="lives" subject=$n2
@n2 syntax.nominal dependent="My" head="sister"
@n3 syntax.nominal head="Anna"
@r1 syntax.relation from=$n2 to=$n3
@r2 syntax.relation from=$c2 to=$n4 marker="in"
@n4 syntax.nominal head="Rome"
```

The first three lines are the goal and its own part. The anaphora wire binds "she" to "My sister". The last six lines are the earlier statement, copied as a given.

One input can yield several goals. "Write a short poem about autumn. Use at most eight lines. Do not mention leaves." yields one task and two constraints. The task carries both constraints as givens:

```sop
@g1 semantic-goal.task content=$c1 given=$c2 given=$c3
@c1 syntax.clause form=imperative verb="Write" complement=$n1
@n1 syntax.nominal dependent="a" dependent="short" head="poem"
@r1 syntax.relation from=$n1 to=$n2 marker="about"
@n2 syntax.nominal head="autumn"
@c2 syntax.clause form=imperative verb="Use" complement=$n3
@n3 syntax.nominal dependent="at" dependent="most" dependent="eight" head="lines"
@c3 syntax.clause form=imperative auxiliary="Do" negation="not" verb="mention" complement=$n4
@n4 syntax.nominal head="leaves"
```

A reference with nothing to bind to is marked. The input "Can you fix it?" in an empty session:

```sop
@g1 semantic-goal.task content=$c1 unresolved=$n2
@c1 syntax.clause form=interrogative auxiliary="Can" verb="fix" subject=$n1 complement=$n2
@n1 syntax.nominal head="you"
@n2 syntax.nominal head="it"
```

More examples are the 14 seed rows of `webmeet-dataset/semantic-goal/seed/0001.csv`.

## Query or task

The owner's definition: a query retrieves data from memory; a task needs solving or thinking. The proposed working rule:

- A question is a **query** when a statement of the session answers it directly, or when no statement of the session bears on it ("What is the capital of Australia?").
- A question is a **task** when statements bear on it without answering it ("Mara earns 12 euros an hour… How much did she earn?"), or when it asks for a reason, a method, a choice or a calculation.
- A request to do or make something is a task. A request to show, list or tell stored information is a query.

A later stage can always fall back from a query to a task when the lookup finds nothing.

## The session

A caller opens a session, sends texts and closes it. Each call returns the goals of the new text only. The session keeps what earlier texts stated, as a language model keeps its context, so earlier text is read once.

```js
const session = await createGoalSession({strategy, reader})
const {goals} = await session.send('My sister Anna lives in Rome.')
const next = await session.send('Where does she live?')
// next.goals: [{kind: 'query', sop: '@g1 semantic-goal.query …', unresolved: []}]
await session.close()
```

The session stores the syntax circuits of earlier parts, the things mentioned so far, and the earlier goals. Input of any length is read part by part.

## The dataset

`webmeet-dataset/semantic-goal/` holds CSV files with the columns `context`, `input`, `goal1` … `goalN`. `context` and `input` are plain text: what the user wrote before, and the new text. Each goal cell holds one circuit. A session of several turns is several rows.

## What a program can check

These checks need no language model.

| Check | What it verifies |
| --- | --- |
| Coverage | Every word of the input is in the own part of exactly one goal. Only listener-only parts and the joining word of split clauses stay outside. |
| Provenance | Every copied wire repeats a clause or nominal of the session's text. Nothing is invented. |
| Same syntax | The own part of each goal equals the syntax circuit of its clause. |
| No free reference | Every third-person pronoun and demonstrative of an own part is an anaphor or is listed as unresolved. |
| Agreement | An anaphor and its antecedent agree in number, as the function words show. |
| Lookup | When a statement of the session answers a query, a fixed matcher finds it from the query circuit. |
| Session order | Sending texts one by one gives the same goals as any other split of the same text. Later texts never change earlier goals. |
| Changed input | Renaming a person throughout changes only that name. Adding an unrelated statement changes nothing. Removing the statement that holds an antecedent turns the anaphor into `unresolved`. |

A language model judges only what remains: whether the kind, the antecedent and the givens are plausible for a reader who sees the context and the input. That judgment is the final criterion, as for syntax.

## Planned strategies

| Strategy | How it decides |
| --- | --- |
| Rules | Kind from the clause form and function words. Antecedent by recency, agreement and grammatical role. Givens from the same input and from statements that share a referent. It is the baseline. |
| VSA memory | The session is a memory of star vectors, one per mentioned thing and one per clause. A small trained scorer ranks antecedents and givens by similarity. |
| brainVSS extension | The transition reader gets three more decisions: the kind, a pointer to an antecedent, a pointer to a given. They are learned from the dataset and expressed in the same vector space as the text star. |

The own part of a goal is the syntax circuit, so its star vector is the one brainVSS already builds. The semantic additions are bindings on top of it. Two graded measures follow: how much of the input's vector the goals cover, and how much of each goal's vector the session's text explains. They are the vector forms of coverage and provenance, and they also apply to a strategy that does not copy wires exactly.

## State of the implementation

| Part | File | State on 2026-12-04 |
| --- | --- | --- |
| Checker | `lib/semantic-goal.mjs` | Schema, own and copied parts, coverage, provenance, free reference, agreement (a warning), same syntax. The lookup check is not written. |
| Session | `lib/goal-session.mjs` | `createGoalSession`, `send`, `close`, and `goalsOf` for one dataset row. |
| Rules baseline | `strategies/goal-rules/` | Kind, antecedent by recency, role and number, givens. Word lists hold function words, number words and the verbs show, list, tell. |
| Tests | `tests/semantic-goal.test.mjs` | 10 tests: the seed is accepted, one broken variant per check is rejected, three changed-input tests. |

**Measured so far.** On the 14 seed rows the baseline writes every goal as the seed does when it gets the seed's syntax, and 12 of 14 rows with the spaCy reader ([seed measurement](../../tests/benchmark/semantic-goal/README.md)). The rules were written with these rows in view, so this shows only that general rules reach the examples.

A first look at unseen text: eight short sessions written by the coordinator after the rules were finished, read with spaCy. All 16 kinds were plausible. Of six references, three were bound right, two wrong and one was missed:

| Text | What the baseline did |
| --- | --- |
| "Tom and Maria moved to Lisbon. They opened a bakery." | Bound "They" to "Lisbon". Two joined names are not offered as one antecedent. |
| "My laptop is slow. I have 8 GB of memory." then "Why is it slow?" | Bound "it" to "memory". The repeated "is slow" is not used as a cue. |
| "List my meetings for tomorrow. Then cancel the last one." | Left "the last one" unbound and unmarked. |

These are the cases a trained scorer and real sessions are needed for.

## Open questions for the owner

1. Are `constraint` and `material` accepted as kinds, or do both fold into `info`?
2. Is the query-or-task rule above the intended border?
3. Does the context hold only the user's texts, or also the assistant's replies when the caller has them?
4. Should a goal say that it needs the result of another goal ("find the cheapest flight and book it"), beyond the anaphora wire that already ties "it" to the flight?
5. A constraint sent in a later message ("Use at most eight lines." after "Write a short poem about autumn."): does it apply to the latest task, or to every later request? In one message it applies to the tasks of that message. The answer also decides whether sending a text sentence by sentence must give the same goals.
6. Where does supplied material end: at the end of the message, or at the next paragraph break?
7. The baseline's lists name a few words beyond linking words: greetings and thanks (to see that a part only addresses the listener), number words, and the verbs show, list, tell. Are these acceptable in rules?

## Standard, new here, particular

**Standard.** The kinds follow the communicative functions of dialogue-act annotation (inform, question, request; [ISO 24617-2](https://en.wikipedia.org/wiki/Dialog_act)). Anaphor and antecedent are the terms of [anaphora resolution](https://en.wikipedia.org/wiki/Anaphora_(linguistics)). "Given" is the term of problem statements. Checks under changed input are [metamorphic tests](https://en.wikipedia.org/wiki/Metamorphic_testing).

**New here.** A goal circuit keeps the syntax wires unchanged and copies what it depends on, so a program can check coverage and provenance without a judge.

**Particular.** The examples are English and were written for this draft; real sessions will replace them.

---

Up: [Documentation home](../README.md)
