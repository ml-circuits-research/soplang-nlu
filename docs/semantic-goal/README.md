[Home](../README.md) › Semantic-goal layer

# The semantic-goal layer · draft 1

This page: the proposal for the layer above syntax. It covers the purpose, the wire, the kinds, the standard roles, what each part of grammar becomes, the session, the dataset, the checks and the research it follows. Kind: Explanation.

**Status.** Draft 1 of 2026-12-04, under discussion with the owner. The schema (`schemas/semantic-goal/schema.sop`) and the seed examples (`webmeet-dataset/semantic-goal/seed/0001.csv`) follow this page. The checker, the session and the rules baseline in the library still implement draft 0 and are being rewritten.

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

A wire is one action, one state or one described thing. It has a content word and roles.

```sop
@g1 semantic-goal.info concept="live" tense=present agent=$q1 location="Rome"
@q1 semantic-goal.query concept="sister" possessor=user name="Anna"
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

## Values

A value is one of four things.

| Value | Example |
| --- | --- |
| One word in base form | `concept="live"`, `location="Rome"` |
| A whole number | `quantity=3` |
| A standard value (atom) | `tense=past`, `agent=user`, `location=asked` |
| A reference to a wire of the same circuit | `agent=$q1` |

A value is never several words. A thing that needs one word is written as that word; it gets no wire of its own. A thing that needs more (a property, a quantity, a possessor) gets a wire.

Three atoms can stand in any role:

| Atom | Meaning |
| --- | --- |
| `user` | The person writing. Replaces "I", "me", "my". |
| `assistant` | The one addressed. Replaces "you", "your", and the unspoken subject of a command. |
| `asked` | The answer is expected in this place. Replaces the question word. |

## What grammar becomes

| In the sentence | In the circuit |
| --- | --- |
| "a", "an", "the" | The type of the thing's wire: new, or to be found. See "New, known, or to be made". |
| "he", "she", "it", "they", "the X" said before | The wire or word of the thing meant. |
| "I", "you", "my", "your" | `user`, `assistant`. |
| Subject and object; passive; command | `agent`, `theme`, `recipient`. A passive sentence gets the same roles as its active form. A command has `agent=assistant`. |
| Prepositions; adverbs of place and time | A circumstance role: `location`, `time`, `source`, `destination` and the others below. |
| Auxiliaries and verb endings | `tense`, `aspect`, `modality`, `polarity=negative`. The verb is written in base form. |
| "do" in a question; "Can you…", "Could you…", "Please" as a request | Nothing: the type of the wire already says it. |
| "who", "what", "where", "when", "why", "how" | `asked`, in the role where the answer goes. |
| Plural; number words | `quantity`. The noun is written in the singular. |
| "-est", "most"; "-er", "more" | `most="cheap"`, `more="cheap"`. |
| "'s"; "of" for possession; "his", "her", "its", "their" | `possessor`. |
| "is", "are" joining a subject to a description | Nothing: the description is the `concept`, the subject its `theme`. "My laptop is slow" is `concept="slow" theme=…`. |
| "there is", "it" in "it rains" | Nothing. |
| "and" between things | The role repeated: `agent="Tom" agent="Maria"`. |
| "or" between things | `either`, on a wire of its own. |
| "and", "then", "now" between requests | Separate circuits in order, with `depends` where one needs the other's result. |

**When a role is not decided.** Some linking words have several meanings ("for", "with", "in"). When the role cannot be decided, the linking word stays as its own key: `for=$i1`, `in="Romanian"`. The count of such keys in a dataset measures what is not standardised yet.

## The roles

| Role | Answers |
| --- | --- |
| `agent` | Who does it, or who is in the state. |
| `theme` | What it is done to, or what it is about. |
| `recipient` | Who receives it or is told. |
| `possessor` | Whose it is. |
| `location` | Where. |
| `time` | When. |
| `source` | From where or from whom. |
| `destination` | To where or into what. |
| `beneficiary` | For whose benefit. |
| `instrument` | With what means. |
| `manner` | In what way. |
| `cause` | Because of what. |
| `purpose` | What for. |
| `condition` | Under what condition. The condition is a `query` wire: it must be checked. |
| `topic` | About what. |
| `duration` | For how long. |
| `frequency` | How often. |
| `accompanier` | Together with whom or what. |

The other keys of a wire:

| Key | Holds |
| --- | --- |
| `concept` | The content word in base form. |
| `name` | The words of a proper name, in order. |
| `property` | A describing word. |
| `most`, `more`, `less`, `least` | A property held in a higher or lower degree. |
| `quantity`, `minimum`, `maximum` | How many: a number; for `quantity` also `all`, `some`, `none`, `several`, `asked`. |
| `tense` | `past`, `present`, `future`: when it holds, relative to the moment of speaking. Written for statements and questions about facts. A request and a condition have none. |
| `aspect` | `progressive` (ongoing), `perfect` (completed, with a result that still holds). |
| `modality` | `possibility` ("can", "may", "might"), `necessity` ("must", "should", "have to"). |
| `polarity` | `negative`: said not to hold. `asked`: the user asks whether it holds (a yes-or-no question). |
| `speaker` | `assistant` or `system`, when the wire comes from a text the user did not write. |
| `text` | Attachment only: the supplied text, unchanged. |
| `given`, `depends` | Links to other goals. See below. |

## New, known, or to be made

A described thing gets the type that says what must be done with it.

| The thing… | Sign in the sentence | Type |
| --- | --- | --- |
| …should already exist | "the", "my", "this", a name, a pronoun with nothing before it | `query`: find it |
| …is brought in by the user | "a", "an", "some", a number, in a statement | `info`: keep it in mind |
| …is what a request must deliver | "a", "an", a number, in a request | The type of the request: `query` or `task` |

When the thing was already said in the session, no new wire is written: the earlier wire or word stands in the role.

```sop
@g1 semantic-goal.info concept="plan" tense=present aspect=progressive agent=user theme=$i1
@i1 semantic-goal.info concept="party" property="birthday" for=$q1
@q1 semantic-goal.query concept="daughter" possessor=user
```

"I am planning a birthday party for my daughter." The party is new: `info`. The daughter should exist: `query`. A reference that cannot be decided is also a query: "Can you fix it?" with nothing before gives `@q1 semantic-goal.query concept="it"`.

A thing written as one word carries no type. A later stage resolves it by that word.

## Questions

The question word disappears. `asked` stands where the answer is expected.

| Question | Circuit |
| --- | --- |
| "Where does she live?" | `concept="live" tense=present agent=$q1 location=asked` |
| "Did Anna call yesterday?" | `concept="call" tense=past polarity=asked agent="Anna" time="yesterday"` |
| "How many days are there in February?" | `concept="day" quantity=asked in="February"` |
| "What is the capital of Australia?" | `concept="capital" possessor="Australia"` |

In the last one the question is the described thing itself: a query for the capital.

## Links between goals

| Key | Holds |
| --- | --- |
| `given` | Earlier statements, rules or attachments that the goal must take into account. |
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
@g1 semantic-goal.task concept="summarize" agent=assistant theme=$a1 in=$t1
@a1 semantic-goal.attachment concept="text" text="The city council met on Monday. It approved the new budget."
@t1 semantic-goal.task concept="sentence" quantity=2
```

"in two sentences" keeps its linking word: its role is not decided.

"If it rains tomorrow, cancel the picnic."

```sop
@g1 semantic-goal.task concept="cancel" agent=assistant theme="picnic" condition=$q1
@q1 semantic-goal.query concept="rain" time="tomorrow"
```

## Attachments

An attachment is recognised by cues, not by a strict layout: a colon, quotation marks, a code block, a list, "the following", or a long block before or after an instruction that says "this" or "it". The rule is flexible and will sometimes be wrong; expecting exact form from the user is the greater risk. The attachment keeps what the user calls it as its `concept` ("code", "text").

## The session

A caller opens a session, sends texts with a role, and closes it. The roles are those of a language-model API.

| Role | What the session does |
| --- | --- |
| `request` | Reads the text and returns its goals. |
| `response`, `system` | Reads the text and keeps its wires. Returns no goals. Its wires can be referred to later and carry `speaker`. |

```js
const session = await createGoalSession({strategy, reader})
await session.send({role: 'system', text: 'Answer in at most two sentences.'})
const {goals} = await session.send({role: 'request', text: 'Who wrote Hamlet?'})
await session.close()
```

Each call returns only the goals of the new text, qualified by what was said before. The session keeps the earlier wires, as a language model keeps its context, so earlier text is read once.

## The dataset

`webmeet-dataset/semantic-goal/` holds CSV files with the columns `context`, `input`, `goal1` … `goalN`. `context` and `input` are plain text. Messages of the context are separated by an empty line; a message that starts with `system:` or `response:` has that role, every other message is a request. Each goal cell holds one circuit. The keys of a wire are written in the order of the schema.

## What a program can check

These checks need no language model.

| Check | What it verifies |
| --- | --- |
| Form | Types, keys and standard values follow the schema. Every reference points inside the circuit. The first wire is the goal. |
| Content words | Every content word of the input appears, in base form, as a value of some goal. |
| Grammar words | Every grammar word of the input is accounted for: it became a type, a role, a standard value or a decided reference. A table of grammar words says what each can become. |
| Nothing invented | Every word value is the base form of a word of the session. |
| No vague word | No pronoun, article, auxiliary or question word is a value, except as the `concept` of a query for an undecided reference. |
| Order | A referred wire was stated earlier. Standing constraints are present on every later request. |
| Changed input | Renaming a person throughout changes only that name. Removing the sentence that names a thing turns its later mentions into queries. |
| Against syntax | The content words grouped under one clause or nominal of the syntax circuit are under one wire here. |

A language model judges what remains: whether the roles, the decided references and the types are plausible to a reader who sees the context and the input. That judgment is the final criterion, as for syntax.

## Planned strategies

| Strategy | How it decides |
| --- | --- |
| Rules | Converts the syntax circuit: removes grammar by the table above, takes base forms from the verb and noun form tables, gives the sure roles, keeps the linking word where the role is not sure, decides references by recency and agreement. It is the baseline. |
| Written labels | A language model writes the circuits of real sessions; a second one judges them. Accepted circuits become the dataset. |
| Trained reader | An extension of brainVSS reads goal wires from the text with the same moves it uses for syntax, plus a pointer for a shared wire. It learns the roles and references the rules cannot decide. |

**Vector comparison.** The roles here are not the roles of syntax, so the two circuits of one sentence no longer have the same vector by construction. Their content words can still be compared in the vector space; the correspondence of roles has to be learned.

## State of the implementation

| Part | State on 2026-12-04 |
| --- | --- |
| Schema, this page, 26 seed rows (41 circuits) | Draft 1. |
| Checker `lib/semantic-goal.mjs`, session `lib/goal-session.mjs`, rules `strategies/goal-rules/`, tests | Still draft 0; being rewritten. |
| Real sessions without labels | 2,996 rows in `webmeet-dataset/semantic-goal/real-pending*`, 291 of them held out. |

## Research this follows

| Idea | Source | Used here for |
| --- | --- | --- |
| A sentence describes an event; participants attach by named roles | Davidson 1967; Parsons 1990 | One wire per action or state, with roles. |
| A small set of roles, with "who does" and "what is affected" at the centre | Fillmore 1968; VerbNet; PropBank; Dowty 1991 | `agent`, `theme`, `recipient` and the circumstance roles. |
| A meaning graph without articles and word endings; one node for all mentions of a thing; "unknown" where the answer goes | Abstract Meaning Representation (Banarescu et al. 2013) | `concept`, shared wires, `asked`, a linking word kept as a key when its role is unclear. |
| Tense, aspect, modality and links across sentences on top of that graph | Uniform Meaning Representation (Van Gysel et al. 2021) | `tense`, `aspect`, `modality`, `polarity`, links across the session. |
| "a" introduces a new thing; "the" and pronouns find an existing one | Discourse Representation Theory (Kamp 1981); file change semantics (Heim 1982) | `info` for new things, `query` for known ones. |
| Saying something is doing something: stating, requesting, expressing | Austin 1962; Searle 1976; dialogue acts, ISO 24617-2 | The types of wires. |
| A question stands for its possible answers | Hamblin 1973 | `asked` in the role of the answer. |
| The meanings of prepositions form a learnable but ambiguous set | Schneider et al. 2018 (SNACS) | Linking words kept as keys until a trained reader decides. |

Researchers do not agree on one list of roles. The list here is the common core of those inventories, kept small.

## Not resolved by this layer

- **The sense of a content word.** "bank" stays "bank". Memory and context settle it later.
- **Roles that need knowledge of each verb.** "Anna received a letter" has Anna as the one who receives, not the one who acts. The rules write `agent`; a trained reader and the verb list `worlds/en.valency` can correct it later.
- **Scope.** Which part a "not" or an "every" covers is written only as `polarity` or `quantity` on one wire.

## Open points for the owner

1. A new thing in a statement is `info` and a thing a request must deliver has the type of the request. The alternative is `query` for everything that must be obtained.
2. A thing written as one word loses the difference between "a bike" and "the bike". The alternative is a wire for every new thing, also when one word names it.
3. A request wrapped in a wish ("I want you to write a poem") could be written as the request alone. The seed does not do this yet.

## Standard, new here, particular

**Standard.** Events with roles, thematic roles, meaning graphs without grammar words, new and known things, dialogue acts: see the table above.

**New here.** The type of every wire, also of a described thing, says what a later stage must do with it. The circuit of each goal is complete by itself. An undecided linking word stays visible as a key, so the unstandardised part can be counted.

**Particular.** The examples are English and were written for this draft; labelled real sessions will replace them.

---

Up: [Documentation home](../README.md)
