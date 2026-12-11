[Home](../README.md) › [Semantic-goal layer](README.md) › Goals, examples, session

# Goals, examples, attachments and the session

This page: how goals link to each other, what one goal circuit holds, more examples, attachments, the session API and the dataset format. Part of [the semantic-goal layer](README.md). Kind: Reference.

## Links between goals

| Key | Holds |
| --- | --- |
| `given` | The statements, rules or attachments that the goal must take into account, whoever made them: the user, a response or a system text. They come from earlier texts or from the same text, before or after the request. |
| `depends` | Requests whose result is needed first. |

A **constraint** stays in force: every later query and task carries it in `given`, until another constraint replaces it. A constraint replaces an earlier one with the same `concept` and the same roles.

A request also depends on every `query` wire among its things: the thing must be found before the request can be carried out. `depends` adds the dependence on another whole request.

```sop
@g1 semantic-goal.task concept="book" agent=assistant theme=$q1 depends=$g2
@q1 semantic-goal.query concept="flight" most="cheap" destination="Rome"
@g2 semantic-goal.query concept="find" agent=assistant theme=$q1
```

This is the second goal of "Find the cheapest flight to Rome and book it." The word "it" is gone: the thing booked is the wire of the flight.

## A goal circuit

One circuit states one goal and can be handled alone.

1. Its first wire, `@g1`, is the goal.
2. Then come the wires of its things.
3. Then come the goals it names in `given` and `depends`, each with its things, without their own `given` and `depends`.

A thing named by several wires of the circuit is one wire. That shared wire is how the circuit says "the same thing".

## More examples

"Remind me to call the dentist tomorrow."

```sop
@g1 semantic-goal.task concept="remind" agent=assistant theme=$t1 recipient=user
@t1 semantic-goal.task concept="call" agent=user theme="dentist" time="tomorrow"
```

"The budget was not approved by the council."

```sop
@g1 semantic-goal.info concept="approve" tense=past polarity=negative agent="council" theme="budget"
```

"Summarize the following text in two sentences: …"

```sop
@g1 semantic-goal.task concept="summarize" agent=assistant theme=$a1 manner=$t1
@a1 semantic-goal.attachment concept="text" text="The city council met on Monday. It approved the new budget."
@t1 semantic-goal.task concept="sentence" quantity=2
```

"in two sentences" is the form of the result: `manner` (no linking word is a key; [settled case 23](form.md#settled-cases)).

"If it rains tomorrow, cancel the picnic."

```sop
@g1 semantic-goal.task concept="cancel" agent=assistant theme="picnic" condition=$q1
@q1 semantic-goal.query concept="rain" time="tomorrow"
```

## Attachments

An attachment is recognised by cues, not by a strict layout: a colon, quotation marks, a code block, a list, "the following", or a long block before or after an instruction that says "this" or "it". The rule is flexible and will sometimes be wrong; expecting exact form from the user is the greater risk. The attachment keeps what the user calls it as its `concept` ("code", "text"). When the user names nothing, the attachment has no `concept`.

## The session

A caller opens a session, sends texts with a role, and closes it. The roles are those of a language-model API.

| Role | What the session does |
| --- | --- |
| `request` | Reads the text and returns its goals. |
| `response`, `system` | Reads the text and keeps its wires. Returns no goals. Its wires can be referred to later. Its statements and rules carry `speaker`: `assistant` for a `response` text, `system` for a `system` text. |

```js
const session = await createGoalSession({strategy, reader})
await session.send({role: 'system', text: 'Answer in at most two sentences.'})
const {goals} = await session.send({role: 'request', text: 'Who wrote Hamlet?'})
await session.close()
```

Each call returns only the goals of the new text, qualified by what was said before. The session keeps the earlier wires, as a language model keeps its context, so earlier text is read once.

**Diagnostics (2026-12-11).** The goals of a request are checked before they are returned. Each goal keeps `kind` and `sop` and gets `status` and `issues`; the answer also holds `unresolved` and `coverage`.

| Field | What it says |
| --- | --- |
| `status: complete` | No check finds anything and no wire has a gap. |
| `status: partial` | A gap (a missing doer or object, a fragment), a grammar word of the goal not accounted, an invented or vague word, a constraint not named. |
| `status: ambiguous` | The reader left a choice open: a pronoun kept as the content word, or a linking word kept as a key. |
| `status: invalid` | The circuit breaks the form. |
| `unresolved` | Words of the input that no goal holds: `[{word, at, kind}]`. They are open obligations, not dropped content. |

**Context with roles.** `goalsOf({context, input, …})` takes the earlier messages best as a list with roles: `[{role: 'response', text: '…'}]` (`user` and `assistant` are accepted for `request` and `response`). A context written as one text is the dataset format below. That format cannot tell a response of two paragraphs from a response followed by a user message. `"response: Alice owns a red car.\n\nI prefer quiet places."` is read as a response and then a user request. Who sends the text format: the dataset's `context` column, read by the benchmarks and the judge. They decode it with one function (`contextMessages`), so the judge sees the turns the reader saw. nlu-demo sends each message with its role and never uses the text format.

**The entity registry.** `session.entities()` lists every thing mentioned so far. Each has an id that lasts across
turns (`e1`, `e2`, …), its number, whether it is a person or a group, its gender when "he" or "she" took it up, and
the turn and sentence where it was first said, with all its mentions. References resolve against it by explainable
rules: the most recent thing that fits, agreement in number, person and gender, "this"/"that" for a whole clause, and
"they" for the two persons said last. A reference that nothing fits is an entity of kind `outside`: outside the text,
never guessed.

**Session rules.** In a `response` text, "I" is the assistant and "you" the user. What a turn does to earlier turns:

| Rule | What happens |
| --- | --- |
| `answer` | It fills the open question of the response before it: the value takes the role the question asked for. |
| `correction` | It replaces a value: the new value takes the role of the earlier value of the same kind, and the session holds it from then on. |
| `agreement`, `disagreement` | They attach (`topic`) to the last proposal of the response: its latest question, suggestion or offer. |
| "And for tomorrow?", "And a red one." | The last request is re-used with only what is said changed. |
| `profile`, `preference`, `constraint` | They are carried forward: every later query and task has them in `given` until one with the same concept and roles replaces them. |
| "Ok, …" before a request | The request is the goal; the acknowledgement is its own wire, linked by `given`. |

## The dataset

`webmeet-dataset/semantic-goal/` holds CSV files with the columns `context`, `input`, `goal1` … `goalN`. `context` and `input` are plain text. Messages of the context are separated by an empty line; a message that starts with `system:` or `response:` has that role, every other message is a request. A context with a response of several paragraphs is written as JSON instead: `[{"role": "response", "text": "…"}, {"role": "request", "text": "…"}]`. The roles and the limits of the messages are then explicit. Each goal cell holds one circuit. The keys of a wire are written in the order of the schema.

---

Next: [Checks and strategies](checks.md) · Up: [Semantic-goal layer](README.md)
