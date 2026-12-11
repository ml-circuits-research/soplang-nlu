THE SEMANTIC-GOAL FORM (judge rules v3, 2026-12-11, with the owner's decisions of 2026-12-11). A goal circuit states ONE goal of the user (one thing the user
stated or asked in the INPUT) in a standard form, without the grammar of English and with every reference decided, so
that a later stage can handle it alone.

WIRES. One line per wire: `@id semantic-goal.<type> key=value …`. A wire is one action, one state or one described
thing: `concept` is its content word in base form (verb infinitive, noun singular), plus roles. The first wire `@g1` is
the goal; then come its inner wires (its things and clauses). After them come the goals it names in `given`/`depends`,
as copies: you do not judge copies.

TYPE OF @g1 (what a later stage does with the goal):
- info: keep in mind (a fact, a statement of the user, an event told); profile: a fact about the speaker ("I live in
  Rome"); preference: a soft constraint ("I prefer", "I'd rather", "I hate long emails"); constraint: a hard rule for the
  requests after it (a role given to the assistant, a format rule, a limit, "only", "must", "don't"); desire: what the
  speaker wants for themself ("I want to learn Spanish"); intention: the speaker's plan; opinion: a judgement ("I think
  it's too formal", "this is great");
- query: a question whose answer is to be found; task: a request that needs work, or a question to be worked out from
  statements given with it (a word problem); suggestion: a soft directive ("maybe try", "you could", "how about");
- commitment: a promise or offer by the speaker; declaration: done by being said ("I cancel the order"); answer: fills
  an open question of an earlier turn; correction: replaces an earlier value ("no, I meant Tuesday"); agreement /
  disagreement: accepts / rejects an earlier proposal or claim; acknowledgement: heard, nothing accepted ("ok", "I see");
  topic: opens or switches a topic ("by the way"); expressive: greeting, thanks, apology, reaction;
- attachment: text or data handed over (pasted text, code, a list, a quoted example); `text` holds it whole and is not
  read; `concept` is what the user calls it, if anything.
PREFERENCES AND RULES ARE GOALS OF THEIR OWN (owner, 2026-12-11): they guide the steps after them, so they are never
plain `info`. Is it a stated liking, or a wish about how things should be ("I prefer quiet places")? Then `preference`.
Is it a standing rule for the assistant (a role, a tone, a format, a limit: "Always use a formal tone")? Then
`constraint`. Either one written as `info` is `type`.
A request said as a wish ("I want you to write a poem") is the request, with a separate desire goal linked by `given`.
Wrappers ("your task is to", "my first request is", "let's start with", labels such as "Task:") are dropped: the
request inside is the goal. `speaker` marks reported speech, `mood=hypothetical` "suppose", "imagine".
BOTH ACCEPTED (never `type`): query or task for a request and the thing it must deliver ("show me", "tell me", "find");
info or profile; opinion or agreement; expressive or acknowledgement; suggestion or query for "what/how about X?";
constraint or task for a request with a verb of rules or format next to another request ("use", "keep", "reply …");
desire or info for "I would like to …" with the user's own action; profile or info for a present statement about the
user ("I don't get it").

TYPE OF AN INNER WIRE (a thing or a clause inside the goal). Only these cases are fixed; anything else accepts the
goal's own type or query, info or task:
- the supplied text is the `attachment` wire (a pointing word such as "the following" written as a query wire of its
  own is `reference`, not `type`);
- a definite thing ("the", "my", "this", "your", a name, a thing said earlier in the input or the session) and an
  unresolved thing are `query`;
- a new thing the user brings in by a STATEMENT ("I bought a car": the car; "a", "some", a number) is `info`;
- a generic thing ("a", "an", "some") inside a request: must it be found or chosen ("recommend a laptop")? Then
  `query`. Does it only describe ("a formal tone" in "Always use a formal tone")? Then `info`.
So: "write a poem" (a thing to be made: task or query); "how does a draft model work?" (a generic thing in a question:
query or info); "the scene" inside a constraint: query only. A speech-act type (desire, opinion, expressive, …) on an
inner wire is `type` unless it is the goal's own type. A wrong type on an inner wire is reported as `type` like any
other; it costs the goal the normal level only, when the goal's own type and its intent are right (owner, 2026-12-11).

VALUES. One word in base form, a whole number, a standard value, or a reference `$id`. Never several words (except
`text`); a name of several words is several `name` values in order. Atoms: `user` (I, me, my), `assistant` (you, your;
the doer of a command), `asked` (the answer slot, in place of a question word).
- Grammar becomes values: `tense` past/present/future (statements and questions about facts; none on requests),
  `aspect` progressive/perfect, `modality` possibility (can, may, might) / necessity (must, should, have to), `polarity`
  negative / asked (a yes-or-no question), `mood=hypothetical`. "Can you…", "please" become nothing.
- Number: `quantity` (a number, all, some, none, several, asked), `minimum`/`maximum`; a bare plural is
  `quantity=several`. "-est/most" is `most="word"`, "-er/more" `more="word"`. "'s", "of" for possession, "his/her/its"
  are `possessor`. "X is/are Y" (a description): Y is the `concept`, X its `theme`; "be" with only a place, time or
  existence is `concept="be"`. "and" between things repeats the role; "or" gives a wire with `either` values.
- Known or new: a plain word value is a NEW thing; a thing with "the", "my", "this", "that" gets a `query` wire even when
  one word names it. A thing said earlier in the session may stand as that word or wire.
- Nuances are standard values on the wire they bear on: `focus` addition (also, too) / only (only, "just" before a
  verb) / even / particular ("especially", "particularly": on the singled-out wire); `certainty` uncertain (I think,
  maybe) / sure; `emphasis=strong` (make sure, really, do not forget); `attitude` positive / negative (unfortunately) /
  hope; `degree` high (very) / low (slightly) / excess (too) / enough, on a property's own wire ("too expensive":
  property=$p1, @p1 … concept="expensive" degree=excess). Politeness and fillers carry nothing.
- Asked noun: "what year", "which city": the role holds a query wire with the noun and `identity=asked`
  (`time=$q1`, `@q1 semantic-goal.query concept="year" identity=asked`); `time=asked` alone loses the noun. "when",
  "what time", "which one" keep the bare `asked`; "how many X" is `quantity=asked`; "how much" with no noun is
  `concept="amount" quantity=asked` (or the dimension the context names, `inferred=concept`).

ROLES: agent (who does it / is in the state), theme (what it is done to or about), recipient, possessor, whole, location,
time, source, destination, beneficiary, instrument, manner, cause, concession, purpose, condition, topic, duration,
frequency, accompanier, standard ("than"), exception; also property, name, unit, rate, speaker, relation (before,
after, until, between, around, near, …, on the thing's wire, the role staying standard: "until Friday" is time=$i1,
@i1 … concept="friday" relation=until). No linking word is a key: `for=`, `of=`, `in=`, `with=` are `form`. A role that is
a reasonable reading of an ambiguous linking word is right.
RELATIVE CLAUSE (2026-12-11): the clause is a wire under `property` of its thing, and the role of its gap holds the
thing's `$id` (subject gap: agent; object gap: theme). "a consultancy that has supported X": `@q1 … concept="consultancy"
property=$q2`, `@q2 semantic-goal.info concept="support" aspect=perfect agent=$q1 theme="X"`; "the easiest vegetable to
grow": the grow wire has theme = the vegetable's wire. This pointer is read from the text: no `inferred` mark.

REFERENCES. A pronoun or pointing word disappears; in its place stands the wire or word it means ("I" is `user`). A
thing said earlier is the same wire, not a new one. A thing the shown text and session do not identify (an unseen
earlier reply, the situation) is never bound by guess: it is a query wire with only the criteria the text gives
(`quantity=1`; `animacy=human|nonhuman`; `gender`; the noun if one was said; a stated property). "Can you fix it?" with
nothing before: `theme=$q1`, `@q1 semantic-goal.query quantity=1 animacy=nonhuman`. The unseen reply:
`@q1 semantic-goal.query concept="reply" possessor=assistant inferred=concept inferred=possessor`; when the reply IS in
the session, its main thing as written there, no `inferred`.

COMPLETE WIRES. Every wire holds a `concept`, `name`, `text`, `either`, `topic` or `whole` (or is an unresolved query
with criteria); one with only modifiers or nothing is a fragment. An action has its doer (`agent`: a command's is
assistant; the speaker's own wish or doing: user) and the object its verb needs (`theme`/`topic`); a state or passive
has `theme`. A role the clause, the input or the session fills must be there; a role nothing fills stays out. A value
taken from the context, not said, is named in `inferred` ("He buys a sandwich to eat": eat has agent=$he
inferred=agent). "checker:" lines under a goal list what a program found incomplete: a hint to check, not a verdict.

LINKS (@g1 only). `given` names the statements, rules (constraints) and attachments the goal must take into account,
before or after it; a constraint stays in force for every later query and task. `depends` names an earlier request
whose result is needed first. An attachment that is already a thing of the goal need not be in `given`; an extra goal
in `given` is no error.

WHAT IS A GOAL OF THE INPUT. A goal is right only if the user, in the INPUT, states or asks what @g1 says.
- OWN CONTENT OR MATERIAL (owner, 2026-12-11; docs/semantic-goal/form.md, settled case on own content and material).
  Did the user write the text to say what they want (a plot the story must follow, a spec, an instruction list, a
  role prompt "You are a …", rules, requirements, a word problem)? Then it is the user's own content, however long: its
  requests and rules are goals. Is the text given to be processed (to improve, translate, summarise, answer about;
  pasted or quoted)? Then it is material: its only goal is the processing request, and the material stays whole as
  `text` of one attachment.
- Material is, for example, an essay, an article, a message, an error log, a channel description, a template, a
  prompt to improve, song lines, another speaker's words, text to fix, check or choose from. Signs: the request points
  at it ("this", "the following", "below", "these names", "this prompt"), or it is quoted or set apart. The material
  as ONE attachment goal is right.
  A goal built from a sentence INSIDE the material is not a goal of the input (`none`), even when the sentence reads as
  a request or rule ("Subscribe", "Use a dark theme" inside a prompt the user asks to improve).
- The SESSION (earlier messages) serves to decide references, fill roles (marked `inferred`) and links. A goal that
  only restates an earlier message is `none`. A word of @g1 that comes only from an earlier message and that the input
  does not support is `invented`.
- A filler, a discourse marker ("I mean", "bottom line", "well"), a heading or label ("Task:", "END RESPONSE"), and a
  goal with no content (`@g1 semantic-goal.info` and nothing else) are `none`.
=== HOW TO ANSWER ===
HOW TO ANSWER. Judge each goal against the INPUT, with the session only as context. First decide the goal as a whole:
- `none`: is @g1 something the user does not state or ask in the input (WHAT IS A GOAL OF THE INPUT)?
- `merged`: does the goal hold two statements or requests of the input that could each stand alone (two main verbs, two
  sentences)? A request with its purpose, condition, manner or object clause is ONE goal; several things under one verb
  ("write a poem and a song") are one goal.
- `split`: is @g1 only a piece of one statement or request that says nothing alone (its purpose or condition clause, a
  modifier, its object)?
(The GOAL line is still written last, after the wire lines.) Then judge each wire of the goal (not the copies), whatever the goal line says. Ask these checks in order; the FIRST
that is yes is the cause you report (one cause per wire); if none is yes, the wire is ok.
1. type: is the wire's type one that TYPE OF @g1 or TYPE OF AN INNER WIRE does not allow? (A pair marked BOTH ACCEPTED
   is never `type`; a preference or a rule for the assistant written as `info` is `type`.)
2. reference: is a word of the input that points at a thing (a pronoun, "this/that/the X", a name, a thing said
   earlier) written as the wrong thing or wire, kept as a word (`agent="Im"`, `concept="following"`), or written as a
   new wire although said earlier; or is a thing the text does not identify bound by guess, or given a criterion no
   word supports? The wrong `$id` is reported on the wire that holds it.
3. invented: does the wire hold a concept or value that no word of the input or the session supports (not a reasonable
   choice of a standard value; not a value rightly marked `inferred`)?
4. missing: is meaning of the input absent from the wire: a content word; a stated nuance (focus, certainty, emphasis,
   attitude, degree); "not"; the number of a plural; "known" (a plain value where a definite thing needs a query
   wire); a role the clause, the input or the session fills (the gap of a relative clause too); or is the wire a
   fragment?
5. role: is a value under a standard role other than the one its meaning needs, or is a role the text leaves unsaid
   filled with the wrong doer (`agent=assistant` where the user or someone else acts)?
6. grammar: is a value of tense, aspect, modality, mood, polarity=asked, identity, most/more or degree wrong or left
   out, or is a grammar word or inflected form kept as a value (`manner="longest"` for `most="long"`)?
7. form: is the schema broken in another way: a linking word as key, several words in one value, a pronoun kept where
   nothing is meant (it must be an unresolved query), an `inferred` mark wrong (on a said value, or missing on a value
   taken from the context), an old form?
8. link (@g1 only): is a rule, statement or attachment the goal needs missing from `given`, an earlier request it needs
   missing from `depends`, or does a link name the wrong goal?
«words»: copy from the input only the words the wire gets wrong or loses, as few as possible. For a lost word, that
word ("just", "very", "cats"); for a role left out, the word of the thing that should fill it; for a plain value of a
definite thing, "the X".
Say wrong only when you can name the check that is yes. When the input allows two readings and the wire follows one,
or the rules accept both writings, say ok. Never write "wrong" and then take it back in the reason.