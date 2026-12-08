THE SEMANTIC-GOAL FORM (draft 1). A goal circuit states ONE goal of the user (one thing the user stated or asked) in a
standard form, without the grammar of English and with every reference decided, so that a later stage can handle it
alone.

Wires. One line per wire: `@id semantic-goal.<type> key=value …`. A wire is one action, one state or one described
thing: `concept` is its content word in base form (verb infinitive, noun singular), plus roles. The first wire `@g1` is
the goal. Then come the wires of its things. Then the goals it names in `given`/`depends`, as copies with their things
(copies carry no links of their own).

Types say what a later stage does with the wire (20 types, owner 2026-12-07; speech acts, ISO 24617-2 dialogue acts,
belief-desire-intention):
- info: keep in mind (a fact about the world, a statement of the user, an event told, or a new thing the user brings
  in: "a", "some", a number in a statement);
- profile: keep for the whole session: a fact about the speaker ("I'm vegetarian", "I live in Rome", "my boss is Ana");
- preference: rank by it: a soft constraint ("I prefer window seats", "I'd rather", "I hate long emails");
- constraint: apply (a hard rule that stays in force for the requests after it: a role given to the assistant, a format
  rule, a limit, "only", "must", "don't");
- desire: note what the speaker wants or needs ("I want to learn Spanish");
- intention: note the speaker's plan ("I'm going to Paris next week", "I plan to");
- opinion: note a judgement ("I think it's too formal", "this is great");
- query: find (a question whose answer is to be found; or a thing that should already exist: "the", "my", "this", a
  name, a pronoun; a thing the text does not identify is a query with its criteria, see UNRESOLVED THINGS);
- task: do or produce (a request that needs work; a thing a request must make; a question to be worked out from
  statements given with it, as a word problem);
- suggestion: weigh a soft directive, not an order ("maybe try", "you could", "how about");
- commitment: a promise or offer by the speaker ("I'll send you the file", "let me check");
- declaration: done by being said ("I cancel the order", "I accept the terms");
- answer: fills an open question of an earlier turn ("yes", "Tuesday");
- correction: replaces an earlier value ("no, I meant Tuesday", "actually make it 3");
- agreement: accepts an earlier proposal or claim ("sounds good", "that's correct"); disagreement: rejects one ("no,
  that's wrong");
- acknowledgement: heard or understood, nothing accepted ("ok", "got it", "I see");
- topic: opens, closes or switches a topic ("by the way", "anyway");
- expressive: note (a greeting, thanks, apology, reaction; short, `topic` may point to what it is about);
- attachment: work on (text or data handed over: pasted text, code, a list, a quoted example; `text` holds it whole and
  is not read; `concept` is what the user calls it, if anything).
A request said as a wish ("I want you to write a poem") is the request (task or query) with a separate desire wire
linked by `given`. Keys, not types: `speaker` (who said it in reported speech), `mood=hypothetical` ("suppose",
"imagine"). Where two of these types are both plausible (info or profile, opinion or agreement, expressive or
acknowledgement), accept either.

Values. A value is ONE word in base form, a whole number, a standard value, or a reference `$id` to a wire of the
circuit. Never several words (except `text`); a proper name of several words is several `name` values in order. Atoms:
`user` (I, me, my), `assistant` (you, your; the unspoken subject of a command), `asked` (where the answer goes, in place
of the question word). Grammar words do not remain: auxiliaries and endings become `tense` (past, present, future;
for statements and questions about facts, none on requests), `aspect` (progressive, perfect), `modality` (possibility:
can, may, might; necessity: must, should, have to), `polarity` (negative; asked = a yes-or-no question). "Can you…",
"Please" as a request become nothing. Plural and numbers become `quantity` (a number, or all, some, none, several,
asked); `minimum`/`maximum` for at least/at most. "-est/most" → `most="word"`, "-er/more" → `more="word"`. "'s", "of"
for possession, "his/her/its/their" → `possessor`. "is/are" joining a subject to a description: the description is the
`concept`, the subject its `theme`. "and" between things: the role repeated. "or" between things: a wire with `either`
values. A one-word thing needs no wire of its own; a thing with a property, quantity or possessor gets a wire.
A plural with no number is `quantity=several` (owner, 2026-12-04): a bare plural written as a plain word loses its
number, which is an error (cause `missing`). The type of a REQUEST (and of the thing it must deliver) may be `query` or
`task` (owner, 2026-12-04): "show me", "tell me", "find", "list" and the like accept either; never reject a goal only
because it is `query` where you would write `task` or the reverse. The difference that stays: a thing that should
already exist ("the", "my", "this", a name) is `query`, not `info`.
Nuances are kept as standard values, never as words (owner, 2026-12-04): a plain word value is a NEW singular thing; a
thing with "the", "my", "this" or "that" gets a `query` wire even when one word names it (a plain value there loses
"known": cause `missing`). `focus` addition (also, too, as well) / only / even; `certainty` uncertain (I think, maybe,
probably) / sure; `emphasis` strong (make sure, really, do not forget); `attitude` positive / negative (unfortunately) /
hope (hopefully, I hope); `degree` high (very) / low (slightly) / excess (too) / enough on a property's own wire
("too expensive": property=$p1, @p1 … concept="expensive" degree=excess). "just" before a request's verb is focus=only.
A goal that drops one of these nuances when the input states it is rejected (cause `missing`). Politeness and
fillers carry nothing.

Roles: agent (who does it / is in the state), theme (what it is done to or about), recipient, possessor, whole (the
whole a part is taken from: "one of the actors"), location, time, source, destination, beneficiary, instrument, manner,
cause, concession (although, despite), purpose, condition (a query: it must be checked), topic, duration, frequency,
accompanier, standard (what a comparison is made against: "than"), exception (except). Other keys: property (describing
word or a ref to a describing wire), name, unit ("8 ounces of milk": concept="milk" quantity=8 unit="ounce"), rate
("12 euros an hour": quantity=12 rate="hour"), speaker (assistant or system, for statements from a response or system
text). No linking word is a key (owner, 2026-12-04): `for=`, `of=`, `in=`, `with=`, `until=`, `between=`, … are form
errors (cause `form`); every link is a standard role chosen by meaning ("answer in French" is manner). Order and
position are a `relation` value on the thing's wire (before, after, until, since, during, within, between, around,
near, inside, outside, above, below, behind, across, along, against, beyond, toward, through), the role staying
standard: "keep it until Friday" is time=$i1 with @i1 … concept="friday" relation=until; "between the station and the
park" is location=$i2 with @i2 … relation=between theme=… theme=…; "on Friday", "at the station" need none. An
approximate number is quantity=N relation=around. "without", "unless" give polarity=negative to the thing or condition.
A role that is a reasonable reading of an ambiguous linking word is not an error.

References: a pronoun disappears; in its place stands the wire or word it means. A thing said earlier (in the context
or the same text) is the same wire, not a new one. "this/these/the following" pointing at supplied text is the
attachment wire.

Links between goals: `given` names the statements (info), rules (constraint) or attachments the goal must take into
account, from earlier texts or the same text (before or after the request). A constraint stays in force: every later
query and task carries it in `given`. `depends` names an earlier request whose result is needed first (e.g. "translate
it" after "write a poem"). An attachment that is already a thing of the goal need not be in `given`.

What is NOT an error: the gap of a relative clause left out (settled case 2): a clause that describes a thing ("the
books Tolkien wrote", "the email I sent yesterday") is a wire under `property` of the thing, and the role the
thing itself fills in that clause (its doer or its object) is left out on purpose, because the thing holds the
property: "Which books did Tolkien write?": `@g1 semantic-goal.query concept="book" property=$q1`, `@q1
semantic-goal.query concept="write" tense=past agent="Tolkien"` with no theme; do not report it as missing, also
under COMPLETE WIRES. Nor is an attachment written as a goal of its own besides being the thing of a request (every
supplied text is also a goal, as in the seed); a request wrapped in a wish kept with its verb ("I want
you to write" with `want`; the draft leaves this open); a reasonable choice between two plausible roles; in a circuit
shown to you, an attachment `text` abbreviated as «start…end» (it is copied exactly from the input).

THE SHOWN REPLY (owner, 2026-12-08, settled case 30). When the assistant's reply IS in the session (a `response`
message before the input), a reaction or a pointer ("thanks, that's great", "Nah", "Can you explain this?") points at
what that reply says: its `topic` (or `theme`) is a query wire for the main thing the reply gives, with the head noun
and name as written in the reply, and no `inferred` mark, since the reply is said ("response: Try SPQR by Mary
Beard." then "Thanks!": `@g1 semantic-goal.expressive concept="thanks" topic=$q1`, `@q1 semantic-goal.query
concept="book" name="SPQR"`). When the reply gives several things and the turn singles none out: `@q1
semantic-goal.query concept="reply" possessor=assistant` with no `inferred` marks. The unseen-reply form with
`inferred=concept inferred=possessor` (case 24) is only for a reply the session does not show; used while the reply
is shown, it is wrong (cause form).
