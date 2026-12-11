[Home](../README.md) › [Semantic-goal layer](README.md) › Values, roles, grammar

# Values, roles and what grammar becomes

This page: the values a key may hold, what each part of English grammar becomes in a goal circuit, the standard roles and the other keys, new and known things, the settled cases, and questions. Part of [the semantic-goal layer](README.md). Kind: Reference.

## Values

A value is one of five things.

| Value | Example |
| --- | --- |
| One word in base form | `concept="live"`, `location="Rome"` |
| A whole number | `quantity=3` |
| A decimal number (a measure, settled case 36) | `measure=2.5` |
| A standard value (atom) | `tense=past`, `agent=user`, `location=asked` |
| A reference to a wire of the same circuit | `agent=$q1` |

A value is never several words. A thing that needs one word is written as that word; it gets no wire of its own. A thing that needs more (a property, a quantity, a possessor) gets a wire.

Two keys are special. A proper name of several words is written as several `name` values, one word each, in order: `name="William" name="Shakespeare"`. The `text` of an attachment holds the whole supplied text, because that text is not read.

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
| "he", "she", "it", "they", "the X" said before | The wire or word of the thing meant. With nothing that fits: a query wire with the criteria the pronoun gives (see [Unresolved things](#unresolved-things)). |
| "I", "you", "my", "your" | `user`, `assistant`. |
| Subject and object; passive; command | `agent`, `theme`, `recipient`. A passive sentence gets the same roles as its active form. A command has `agent=assistant`. |
| Prepositions; adverbs of place and time | A circumstance role: `location`, `time`, `source`, `destination` and the others below, by meaning. Order or position ("until", "before", "between", "near") is also `relation` on the thing's wire (settled case 23). |
| Auxiliaries and verb endings | `tense`, `aspect`, `modality`, `polarity=negative`. The verb is written in base form. |
| "do" in a question; "Can you…", "Could you…", "Please" as a request | Nothing: the type of the wire already says it. |
| "who", "what", "where", "when", "why", "how" | `asked`, in the role where the answer goes. |
| Plural; number words | `quantity`. The noun is written in the singular. A word that exists only in the plural keeps its form ("thanks", "news"). |
| "this", "that", "these", "the following", "below", pointing at something | The wire or word of the thing pointed at. For supplied text, the attachment wire. |
| "-est", "most"; "-er", "more" | `most="cheap"`, `more="cheap"`. |
| "'s"; "of" for possession; "his", "her", "its", "their" | `possessor`. |
| "is", "are" joining a subject to a description | Nothing: the description is the `concept`, the subject its `theme`. "My laptop is slow" is `concept="slow" theme=…`. |
| "is", "are" with only a place, a time or what exists | `concept="be"`: "The keys are on the table" is `concept="be" tense=present agent=$q1 location=$q2` (settled case 27). |
| "there is", "it" in "it rains" | Nothing. |
| "and" between things | The role repeated: `agent="Tom" agent="Maria"`. |
| "or" between things | A wire that lists the alternatives in `either`: for "tea or coffee", `either="tea" either="coffee"`. The role points at that wire. |
| "and", "then", "now" between requests | Separate circuits in order, with `depends` where one needs the other's result. |
| "or" between requests, questions or statements | One goal that lists them in `either`, each a wire of its own (settled case 33). |

**No linking word is a key** (owner, 2026-12-04). Every link is a standard role of the schema. A linking word with several meanings ("of", "in", "for", "with", "on", "by", "as", "like", "at", "to", "about", "over", "through") gets the role its meaning has in the sentence: "answer in Romanian" is `manner="Romanian"`, "a gift for Ana" is `beneficiary="Ana"`. A word of order or position ("until", "after", "between", "near") also gets a standard role, and the order or position becomes the `relation` value on the thing's wire (settled case 23). The checker reports a linking word written as a key (`linking-word-key`).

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
| `result` | What the theme becomes or is declared to be (object predicative, settled case 37). |
| `purpose` | What for. |
| `condition` | Under what condition. The condition is a `query` wire: it must be checked. |
| `topic` | About what. |
| `duration` | For how long. |
| `frequency` | How often. |
| `accompanier` | Together with whom or what. |
| `whole` | The whole a part or member is taken from (partitive): "one of the actors" is `quantity=1 whole=$q1`. |
| `concession` | In spite of what: "although it rains", "despite the cost". |
| `standard` | What a comparison is made against ("than", "as … as"): "cheaper than the train" is `more="cheap" standard=$q1`. |
| `exception` | What is left out ("except", "apart from"): "every day except Sunday" is `concept="day" quantity=all exception="Sunday"`. |

The other keys of a wire:

| Key | Holds |
| --- | --- |
| `concept` | The content word in base form. |
| `name` | The words of a proper name, in order. |
| `property` | A describing word. |
| `most`, `more`, `less`, `least` | A property held in a higher or lower degree. |
| `quantity`, `minimum`, `maximum` | How many: a number; for `quantity` also `all`, `some`, `none`, `several`, `more`, `less`, `asked`. |
| `animacy` | A criterion of an unresolved thing: `human` ("he", "she") or `nonhuman` ("it", "this", "that"). See [Unresolved things](#unresolved-things). |
| `gender` | A criterion of an unresolved person: `male` ("he"), `female` ("she"); never guessed from a name. |
| `unit` | The unit a quantity is measured in: "8 ounces of milk" is `concept="milk" quantity=8 unit="ounce"`; "the volume in cubic feet" is `concept="volume" unit=$t1` (a unit with a describing word gets a wire). |
| `rate` | The unit each quantity is counted against ("per", "a", "an", "each"): "12 euros an hour" is `concept="euro" quantity=12 rate="hour"`. |
| `relation` | How the thing stands to what it is said of, in order or position: `before`, `after`, `until`, `since`, `during`, `within`, `between`, `around`, `near`, `inside`, `outside`, `above`, `below`, `behind`, `across`, `along`, `against`, `beyond`, `toward`, `through`. Settled case 23. |
| `tense` | `past`, `present`, `future`: when it holds, relative to the moment of speaking. Written for statements and questions about facts. A request and a condition have none. |
| `aspect` | `progressive` (ongoing), `perfect` (completed, with a result that still holds); both for the perfect progressive. |
| `modality` | `possibility` ("can", "may", "might"), `necessity` ("must", "should", "have to"). |
| `polarity` | `negative`: said not to hold. `asked`: the user asks whether it holds (a yes-or-no question). |
| `identity` | `asked`: the user asks which one it is. On the query wire of a noun that a question word asks about ("what year", "which city"); a definite thing ("the year") has none and is resolved from the context. |
| `focus` | `addition` ("also", "too", "as well"), `only` ("only", "just" meaning only), `even` ("even"), `particular` ("especially", "particularly": the thing is singled out among others; Quirk et al., particularizing focus). |
| `certainty` | `uncertain` ("I think", "maybe", "probably"), `sure` ("definitely", "certainly", "of course"). |
| `emphasis` | `strong`: insistence ("make sure", "really", "do not forget to"). |
| `attitude` | The speaker's feeling about it: `positive` ("luckily"), `negative` ("unfortunately"), `hope` ("hopefully", "I hope"). |
| `degree` | How far a property holds: `high` ("very", "extremely"), `low` ("slightly", "a bit"), `excess` ("too"), `enough` ("enough"). |
| `speaker` | Who said it, when the user did not: `assistant` for a statement or rule from a `response` text of the session, `system` for one from a `system` text, or the wire of the person a reported statement is attributed to ("she said that the train was late": `speaker=$q1`; "you said": `speaker=assistant`). It is written on the wire of the statement or rule only; the things inside it carry none. |
| `mood` | `hypothetical`: the wire holds in a supposed or imagined world, not the actual one ("suppose", "imagine", "what if"). |
| `text` | Attachment only: the supplied text, unchanged. |
| `given`, `depends` | Links to other goals. See [Links between goals](goals.md#links-between-goals). |
| `inferred` | The keys of the wire whose values were inferred from the context, not said. See [Said or inferred](#said-or-inferred). |

## Complete wires

Owner's requirement (2026-12-07): every wire is complete, intelligible and follows the schema; no vague piece of a
wire. The schema says it with the keys `content`, `head` and `argument` of the schema of schemas
([Complete wires](../reference/namespaces.md#complete-wires)); the checker is `checkComplete` of
`lib/semantic-goal.mjs`. A wire is incomplete when:

| Gap | What is wrong | Example |
| --- | --- | --- |
| fragment | It holds none of `concept`, `name`, `text`, `either`, `topic`, `whole`: only modifiers, or nothing. A query wire with criteria is no fragment: it is an [unresolved thing](#unresolved-things). `quantity=asked` is no criterion. | `@i3 semantic-goal.info quantity=some`; `@q3 semantic-goal.query quantity=asked` |
| no verb | A statement or question (it has `tense`, `aspect`, `modality` or `polarity=asked`) with no content word. | `@g1 semantic-goal.info tense=present agent=$q1 location=$i1` |
| missing doer | Its head word is an action and no `agent` says who does it; or a state or passive with neither `agent` nor `theme`. | `@i2 … concept="eat" time="now"` in "He buys a sandwich to eat now" |
| missing object | Its verb needs an object in every frame of `lexicon/en.valency` and no `theme` or `topic` holds it. | `@g1 semantic-goal.task concept="send" agent=assistant` |
| dangling reference | A `$id` names no wire of the circuit. | `theme=$q9` with no `@q9` |
| undecided reference | A pronoun or pointing word stays as the content word. Since 2026-12-07 always incomplete: a thing nothing fits is written by its criteria ([Unresolved things](#unresolved-things)). | `@q1 semantic-goal.query concept="it"` |

When a head word is an action: a verb of the valency table on a wire that holds `tense`, `aspect`, `modality`, `mood`
or `agent`, or a word used mostly as a verb (the WordNet counts of `lexicon/en.valency/pos.sop`) with a role; a wire
with a key only a thing holds (`quantity`, `possessor`, `property`, …) is a thing. A state: a describing word with a
verbal key and no doer; it needs a `theme`. Needs nothing: a clause that describes a thing (under `property`: the
thing fills its gap, settled case 2), and the dialogue acts and attachments (`expressive`, `acknowledgement`,
`agreement`, `disagreement`, `answer`, `topic`, `attachment`). The two forms left open before (owner, 2026-12-07) are
decided: the unseen reply is `concept="reply" possessor=assistant inferred=concept inferred=possessor` (settled case
24), and "be" with only a place, a time or what exists is `concept="be"` (settled case 27).

The rules (`strategies/goal-rules/fill.mjs`) fill a missing role from the context, nearest first: the clause (a clause
with no finite verb takes the doer of the action above it), the turn, the session; a role nothing fits stays open and
the checker reports it. The official benchmark's judge has the same rule (judge rules with `COMPLETENESS`, from
2026-12-07): scores before and after it are not comparable.

## Said or inferred

Owner (2026-12-07): the layer fills roles from the context, the required ones and the optional ones that help a later
stage (time, place, beneficiary, purpose, condition carried over from an earlier sentence, the implied addressee, the
object of an elliptical verb). A later stage must tell what was said from what was inferred. One key says it, on any
wire:

| Key | Holds |
| --- | --- |
| `inferred` | The name of a key of the same wire whose values were inferred from the context, not said in the text. Repeated for several keys; written last. Every value of a key named here is inferred; a key not named is said. A key whose value is said is never named, so a said value and an inferred value of one key are never written together (the said one is kept). |

```sop
@g1 semantic-goal.info concept="buy" tense=present agent=$q1 theme=$i1
@q1 semantic-goal.query concept="Wade"
@i1 semantic-goal.info concept="sandwich" purpose=$i2
@i2 semantic-goal.info concept="eat" agent=$q1 time="now" inferred=agent
```

"Wade buys a sandwich to eat now": nobody says who eats; the rules infer the buyer. Any key may be named: a role
(`agent`, `theme`, `time`, `location`, `beneficiary`, `purpose`, `condition`, `recipient`, …), `rate`, or `concept` (a
noun left out and taken from an earlier thing: "Clementine baked 72 cookies. Jake ate some." gives
`concept="cookie" quantity=some inferred=concept`). The checker reports `inferred=` that names a key the wire does not
hold, `inferred` itself, or a link (`inferred-key-absent`).

## Unresolved things

Owner's principle (2026-12-07): sometimes the text does not hold the information to decide what a thing is. The layer
then says so explicitly in the wire and leaves the decision to the later rules and heuristics: the thing is a **query
wire that carries criteria**, not a value. The criteria help the later stage find the real object, from the context
first, then from a knowledge base (an implicit context). What the layer can extract, it extracts; what it cannot, it
marks; it never guesses.

| The text gives | Criteria on the query wire |
| --- | --- |
| A noun ("your suggestion", "the report") | `concept` and what is said of it: `concept="suggestion" possessor=assistant` |
| "it", "its", "itself", "this", "that" | `quantity=1 animacy=nonhuman` |
| "he", "him", "his" / "she", "her" | `quantity=1 animacy=human gender=male` / `gender=female` |
| "they", "them", "their", "these", "those" | `quantity=several` (number only: "they" may be a person, a group or things) |
| "one", "ones" ("the red one") | `quantity=1` or `quantity=several`, with what is said of it: `property="red" quantity=1` |
| A property or relation of the thing | Kept on the wire (`property`, `possessor`, a role) |

The pronoun word itself is never a value. The roles that point at the thing use the wire (`theme=$q1`). The type
`query` already says "find it", so no other key marks the wire as unresolved: a query wire with no head word and at
least one criterion is unresolved by its form, and `checkComplete` accepts it; an empty query wire, `quantity=asked`
alone, and a pronoun kept as the content word stay incomplete. The keys `animacy` and `gender` are the established
grammatical features of pronouns (Corbett, *Gender*, 1991; the animacy hierarchy of Silverstein, 1976); they are
criteria only, written from the pronoun, never from a name.

```sop
@g1 semantic-goal.task concept="fix" agent=assistant theme=$q1
@q1 semantic-goal.query quantity=1 animacy=nonhuman
```

"Can you fix it?" with nothing before.

```sop
@g1 semantic-goal.info concept="break" tense=past speaker=$q1 theme=$q2
@q1 semantic-goal.query quantity=1 animacy=human gender=female
@q2 semantic-goal.query quantity=1 animacy=nonhuman
```

"She said it was broken." with nothing before.

**"how much" with no noun** (settled case 28). `quantity=asked` is the answer slot; it stands on a wire whose head
word is the dimension measured. When the context says the dimension (a price in dollars, a weight, a time), that word
is the head with `inferred=concept`; otherwise the dimension stays open but explicit, `concept="amount"`. The measured
thing is its own wire, unresolved if the text does not say it:

```sop
@g1 semantic-goal.query concept="amount" quantity=asked possessor=$q1
@q1 semantic-goal.query quantity=1 animacy=nonhuman
```

"How much is it?" with nothing before. "How much will Geoff spend?" gives `theme=$q2`, `@q2 semantic-goal.query
concept="amount" quantity=asked`. The rules write `amount` today; they do not yet infer the dimension from the context.

## New, known, or to be made

A described thing gets the type that says what must be done with it.

| The thing… | Sign in the sentence, and type |
| --- | --- |
| …should already exist | "the", "my", "this", a name, a pronoun with nothing before it. Type: `query`: find it. |
| …is brought in by the user | "a", "an", "some", a number, in a statement. Type: `info`: keep it in mind. |
| …is what a request must deliver | "a", "an", a number, in a request. Type: the type of the request, `query` or `task`. |

When the thing was already said in the session, no new wire is written: the earlier wire or word stands in the role.

```sop
@g1 semantic-goal.info concept="plan" tense=present aspect=progressive agent=user theme=$i1
@i1 semantic-goal.info concept="party" property="birthday" beneficiary=$q1
@q1 semantic-goal.query concept="daughter" possessor=user
```

"I am planning a birthday party for my daughter." The party is new: `info`. The daughter should exist: `query`. A reference that cannot be decided is also a query, with the criteria the text gives: "Can you fix it?" with nothing before gives `@q1 semantic-goal.query quantity=1 animacy=nonhuman` ([Unresolved things](#unresolved-things)).

A thing written as one word carries no type. A later stage resolves it by that word.

## Settled cases

Each row settles one case met in [benchmark 1](../results/2026-12-04-semantic-goal-1/README.md#open-questions-of-the-specification) (the number is that of its list of open questions). Decided provisionally on 2026-12-04, for the owner's review.

| Case | Rule and example |
| --- | --- |
| 1. A question that asks what something is | A query wire with no `concept` and the thing in `topic`. "What is a language model?": `@g1 semantic-goal.query topic=$q1`, `@q1 semantic-goal.query concept="model" property="language"`. A question for a thing found by its description stays the thing itself ("the capital of Australia"). |
| 2. The gap of a relative clause (owner rule 2026-12-07 on complete wires, applied 2026-12-11) | The clause is a wire under `property` of the thing, and the role of the gap points back to the thing that holds the property: the clause has its doer and its object like every wire. The role comes from the place of the gap: a subject gap is `agent` (`theme` in a passive), an object gap is `theme`, a gap after a linking word takes that word's role. "a consultancy that has supported X": `@q1 semantic-goal.query concept="consultancy" property=$q2`, `@q2 semantic-goal.info concept="support" tense=present aspect=perfect agent=$q1 theme="X"`. "Which books did Tolkien write?": `@g1 semantic-goal.query concept="book" property=$q1`, `@q1 semantic-goal.query concept="write" tense=past agent="Tolkien" theme=$g1`. The pointer is not marked `inferred`: the relative word ("that", "which", "who") is said and stands for the thing, so the value is read from the text (grammatical recovery), not taken from the context. The circuit has a cycle (thing, clause, thing) by design; the checker accepts a link back to the goal only from the clause under its `property`. Before 2026-12-11 the role of the gap was left out. Behind the switch `relgap`. Only a relative clause has such a gap: one said with no linking word or with a relative or question word; a clause after a linking word ("the effect of using X", "a sandwich to eat", "if you get criticized") does not point back. A past participle with no auxiliary ("a witch named Steven", "based on X") takes the thing as `theme`, never as `agent`. When the thing is the description of "be" ("My uncle is a teacher who loves chess") the clause points at the wire of that description (switch `relgapfix`, 2026-12-11). |
| 3. Phrasal verbs and fixed idioms | One `concept`: the words in base form joined by hyphens. "Find out the price": `concept="find-out" theme="price"`; "they hit it off": `concept="hit-it-off"`. |
| 4. "each", "per", "a", "an" for a rate | The counted thing carries `rate` with the unit; "each X" as subject is X with `quantity=all`. "Each table has 4 legs": `agent=$i1 theme=$i2`, `@i1 … concept="table" quantity=all`, `@i2 … concept="leg" quantity=4 rate="table"`. |
| 5. Amounts without a stated degree | `quantity=more` or `quantity=less`; an approximate number is `quantity=N relation=around` (settled case 23); "more than N", "less than N" of counted things are `minimum=N+1`, `maximum=N-1`. "Tell me more": `theme=$t1`, `@t1 semantic-goal.task quantity=more`; "about 4000 words": `concept="word" quantity=4000 relation=around`. |
| 6. Perfect progressive | Both values of `aspect`, perfect first. "She has been recovering": `tense=present aspect=perfect aspect=progressive`. The rules wrote only `perfect` until 2026-12-11 (meaning conservation B9, switch `aspects`). |
| 7. Wrappers, labels and adverbs | Wrappers ("make sure that", "your task is to", "my first request is", "let's start with", section labels such as "Task:") are dropped: the request inside is the goal. Adverbs of stance or emphasis ("so", "just", "really", "also", "as well", "unfortunately") are dropped. Adverbs that change what is said ("already", "again", "only", "instead") stay as `time`, `frequency` or `manner`. "Your task is to summarize the text" is `concept="summarize" agent=assistant theme=…`. |
| 8. Material with no request | Only what is said is written: pasted material alone is one attachment goal; a system prompt of rules is its constraints. No implied request is added. "Story prompt: They all screamed…": `@g1 semantic-goal.attachment concept="prompt" property="story" text="They all screamed…"`. |
| 9. A text in another language | Values are the base forms of that language; its function words are removed like the English ones and roles are decided by meaning. "przekonwertuj ten kod na PyQt6": `concept="przekonwertować" agent=assistant theme=$a1 destination="PyQt6"`. |
| 10. A role with no word in the input | Written when the context names the thing clearly (a fragment or ellipsis completed from an earlier turn), with the wire of that thing; otherwise left out. After "Adobe CC is too expensive", "Any FOSS alternatives?": `@g1 semantic-goal.query concept="alternative" property="FOSS" theme=$q1`, `@q1 semantic-goal.query name="Adobe" name="CC"`. |
| 11. Signs for units | A sign becomes the standard word of its unit. "$2,000": `concept="dollar" quantity=2000`; "25%": `concept="percent" quantity=25`. |
| 12. Existence; "or" between describing words | "is there", "are there" ask a wire with no `concept`, `polarity=asked` and the things in `theme`: "Are there pros and cons?": `@g1 semantic-goal.query polarity=asked theme="pro" theme="con"`. Describing words joined by "or" go to a wire under `property` with `either` values: `property=$i1`, `@i1 semantic-goal.info either="true" either="false" either="uncertain"`. |
| 13. Labels and multipliers | A label after a noun is a `name`: "story 1": `concept="story" name="1"`. A multiplier is a wire for "times": "five times the size of Sophie's": `concept="times" quantity=5 theme=$i1`, `@i1 … concept="size" possessor="Sophie"`. |
| 14. Pointers into a text | A part of a supplied text has the attachment as `possessor`: "line 3 of this code": `concept="line" name="3" possessor=$a1`. A pointer to a text the row does not hold ("this reply") is an unresolved thing with its noun: `@q1 semantic-goal.query concept="reply"`. |
| 15. One request said twice; two verbs on one thing | A request said twice is one goal; details of the repeat join it. Two verbs are two goals that share the thing; in requests the second `depends` on the first. "The data were selected and preprocessed": two `info` goals, `concept="select"` and `concept="preprocess"`, each with `theme="data"`. |
| 16. Misspelled and coined words | Values carry the corrected spelling of a misspelled word; a coined word or name keeps the user's form. "the moudel bellow": `concept="model"` and `location="below"`. The checker may flag a corrected word as invented; the flag is accepted. |
| 17. Replies the context does not hold | A reference to an earlier reply that the row does not hold is an unresolved thing with the noun as its criterion, with `possessor=assistant` when "your" says whose. "your suggestion": `@q1 semantic-goal.query concept="suggestion" possessor=assistant`. |
| 18. Query or task for a request (owner, 2026-12-04) | A request may be typed `query` or `task`, and so may the thing it must deliver; both are right, and the next layer handles both. "Show me the flights to Rome": `semantic-goal.query` or `semantic-goal.task`. A thing that should already exist stays `query`. |
| 19. A plural with no number (owner, 2026-12-04) | `quantity=several`, so the thing gets a wire; the number is never lost. "Recommend books about Rome": `theme=$t1`, `@t1 semantic-goal.task concept="book" quantity=several topic="Rome"`. |
| 20. Known or new, for a thing of one word (owner, 2026-12-04: keep the nuance) | A plain word value is a new thing, singular: "send a bike" is `theme="bike"`. A thing that should already exist ("the", "my", "this", "that") gets a `query` wire even when one word names it: "send the bike" is `theme=$q1`, `@q1 semantic-goal.query concept="bike"`. A pointing word ("this", "that") or "my" adds nothing else ("my" is `possessor=user`). |
| 21. Nuances of the speaker (owner, 2026-12-04) | Words that add, limit, hedge, insist or feel become standard values on the wire they bear on, never the words: `focus`, `certainty`, `emphasis`, `attitude`. "Also send it to Ana": `focus=addition`. "I like pasta, especially carbonara": `focus=particular` on the carbonara wire. "I think the meeting is at 5": `certainty=uncertain` on the statement. "Make sure you save it": `emphasis=strong` on the request. "Unfortunately the train is late": `attitude=negative`. Politeness ("please", "could you") and fillers ("so", "well", "just" as a filler) carry nothing and are dropped. This replaces the dropping of stance adverbs in case 7 and of wrappers that insist ("make sure"). |
| 22. "just", "too", degrees (2026-12-04) | "just" before the verb of a request means only: "just tell me the address" is `focus=only`; elsewhere "just" is a filler or a time word ("just now": `time`). "too" before a describing word is a degree, not an addition. A property with a degree gets its own wire: "too expensive" is `property=$p1`, `@p1 semantic-goal.info concept="expensive" degree=excess`; "very small" is `degree=high`. "I hope" is `attitude=hope`, like "hopefully". A nuance goes on the wire it is meant for, also when the syntax ties the word elsewhere ("vegetarian food only": `focus=only` on the food). |
| 23. Linking words and relations (owner, 2026-12-04 21:45) | No linking word is a key: every link is a standard role, chosen by meaning ("of", "in", "for", "with", "on", "by", "as", "like", "at", "to", "about", "over", "through"). Order and position become a fixed `relation` value on the thing's wire; the role stays standard. "Keep it until Friday": `@g1 semantic-goal.task concept="keep" agent=assistant theme=$q1 time=$i1`, `@i1 semantic-goal.info concept="friday" relation=until`. "between the station and the park": `location=$i2`, `@i2 semantic-goal.info relation=between theme=$q1 theme=$q2`. "on Friday", "at the station" need no relation: `time="friday"`, `location="station"`. Before, after, until, since and during are `time`; a position word is `location`, or `time` when it says a time ("within 2 days"); "the difference between A and B" is `theme`, still with `relation=between`. "without" and "unless" give `polarity=negative` to the thing or the condition ("coffee without sugar": `accompanier=$i1`, `@i1 … concept="sugar" polarity=negative`). Roles added for this: `whole` ("one of the actors"), `unit` ("8 ounces of milk": `concept="milk" quantity=8 unit="ounce"`), `rate` (was `per`), `standard` (was `than`), `concession` ("although", "despite"), `exception` ("except"). |
| 24. The unseen reply (owner, 2026-12-07) | When a request follows another request with no `response` text between them, the assistant's reply is in no text of the session. A "this", "that", "these", "those" with nothing before it in the turn points at that reply, never a thing of the earlier turn; "it" may take it up again. The reply is written as the reply to be found, both values taken from the session (owner, 2026-12-07): `@q1 semantic-goal.query concept="reply" possessor=assistant inferred=concept inferred=possessor`; a reaction has it as `topic=$q1`, "Can you explain this?" as `theme=$q1`. Before 2026-12-07: `concept="this"` and `possessor=assistant` alone (no head word). A thing taken up from an earlier turn is `query` in the new goal, and the earlier request is not copied in or linked. |
| 25. Pasted material (2026-12-07) | Material the user hands over (an essay, a story, a script, a table) is one attachment, not the user's statements (settled case 8). It is found by layout and function words: a lead that points forward ("the following", "below", a colon after "this", "these", "here", a separator line), a message laid out as a script, a long quotation inside a sentence. Headings and labels with no verb ("Task:", "[Slide 3]") are no goals (case 7). The user's own lists and rules after such a lead are not material (case 39). |
| 26. The 20 wire types (owner, 2026-12-07) | How the rules recognise each type: the table below. A type stays even if today's data rarely shows it. |
| 27. "be" with only a place, a time or what exists (owner, 2026-12-07) | Every statement and question has a verb: `concept="be"`, the thing as `agent` (or `theme`). "The keys are on the table": `@g1 semantic-goal.info concept="be" tense=present agent=$q1 location=$q2`; "Where is the meeting?": `concept="be" tense=present agent=$q1 location=asked`; "Are there pros and cons?": `concept="be" polarity=asked theme="pro" theme="con"`. A description stays the head word ("My laptop is slow", case 12 for "what is X"). |
| 28. "how much" with no noun (owner, 2026-12-07) | The asked amount is the answer slot on a wire whose head is the dimension: the context's word with `inferred=concept` when the context says it, else `concept="amount"`; the measured thing is its own wire ([Unresolved things](#unresolved-things)). |
| 29. Unresolved things (owner, 2026-12-07) | A thing the text and the session do not identify is a query wire with the criteria the text gives, never the pronoun word: [Unresolved things](#unresolved-things). Replaces the undecided reference `concept="it"` of cases 10, 14 and 17. |
| 30. The shown reply (owner, 2026-12-08) | When the assistant's reply IS in the session (a `response` text before the turn), a reaction or a pointer ("thanks, that's great", "Nah", "Can you explain this?") points at what that reply says, not at a reply to be found: its `topic` (or `theme`) is a query wire for the main thing the reply gives, with the head noun and name as written in the reply, and no `inferred` mark, since the reply is said: `user: Can you recommend a book about Rome?` / `response: Try "SPQR" by Mary Beard.` / `user: Thanks, that's great!` gives `@g1 semantic-goal.expressive concept="thanks" topic=$q1` and `@q1 semantic-goal.query concept="book" name="SPQR"`. When the reply gives several things and the turn singles none out, the topic is `@q1 semantic-goal.query concept="reply" possessor=assistant` with no `inferred` marks. Settled case 24 (the unseen reply, marked inferred) applies only when no reply text is in the session. |
| 31. The asked noun keeps its wire (owner, 2026-12-11) | "Published in what year?", "Which city did she move to?", "What country does it operate from?": the role holds a query wire with the noun as head and `identity=asked` (`time=$q1`, `@q1 semantic-goal.query concept="year" identity=asked`), never the bare `time=asked`, which dropped the noun. Which-questions ask which one it is, so the key is `identity`; it tells the asked noun from a definite one ("the year"), which stays a plain query wire resolved from context. When the noun only names the role ("what time", "which place", "when") the bare `asked` stays (the role already says it). "How many X" stays `quantity=asked`; "how much" stays as in case 28. A schema that cannot express a nuance is extended, not left to drop it. |
| 32. One referent, one wire (meaning conservation B2, 2026-12-11) | A thing that two or more slots of a circuit point at (found by a reflexive, a pronoun, a controller or a shared subject) is one wire, whatever its words: "A dog bit itself": `@g1 semantic-goal.info concept="bite" tense=past agent=$i1 theme=$i1`, `@i1 semantic-goal.info concept="dog"`. A plain word value is always a mention of its own: "A dog bit a dog" stays `agent="dog" theme="dog"`, two dogs. Identity is never read from equal words ([goals.md](goals.md): a shared wire says "the same thing"). Before 2026-12-11 the writer turned a shared one-word thing into its word in each slot. Switch `identity`. |
| 33. "or" between requests, questions or statements (meaning conservation B3, 2026-12-11) | One goal with no head word that lists the alternatives in `either`, like "or" between things (the grammar table); each alternative is a wire of its own with its type, doer and roles. The goal takes the type of the first alternative. "Open the door or close the window": `@g1 semantic-goal.task either=$t1 either=$t2`, `@t1 semantic-goal.task concept="open" agent=assistant theme=$q1`, `@q1 semantic-goal.query concept="door"`, `@t2 semantic-goal.task concept="close" agent=assistant theme=$q2`, `@q2 semantic-goal.query concept="window"`. "and" keeps one goal per request. "nor" is not "or" (it joins negated statements) and is unchanged. Before 2026-12-11 "or" gave two goals, the same as "and", so "do one" read as "do both". Switch `goalor`. |
| 34. A negated linking word (meaning conservation B4, 2026-12-11) | "not" on a linking word negates the thing of the link, not the action: `polarity=negative` on the thing's wire, as "without" does (case 23). "Send the report not to Alice": `@g1 semantic-goal.task concept="send" agent=assistant theme=$q1 destination=$q2`, `@q2 semantic-goal.query name="Alice" polarity=negative` (send it, but not to Alice); "Don't send the report to Alice" stays `polarity=negative` on the goal. A thing that carries such a value keeps its wire even when one word names it. "not without" cancels out. A negated link to a clause ("not because it rains") has no wire to carry the negation and is still open (counted `linkNegationsOnClauses`). Before 2026-12-11 the negation was dropped. Switch `linkneg`. |
| 35. A negated quantifier; two values for one key (meaning conservation B5, 2026-12-11) | "not" before a quantifier or a number ("not every", "not all", "not many", "not 5") negates the quantifier, not the action and not the thing: the quantity stays and the thing's wire gets `polarity=negative` (a polarity on a thing's wire negates its amount, as "without" does in case 23). "Not every student passed": `@g1 semantic-goal.info concept="pass" tense=past agent=$i1`, `@i1 semantic-goal.info concept="student" quantity=all polarity=negative` (some may have passed). "No student passed" stays `quantity=none` (none passed). A key that holds one value never silently keeps the first of two different values: the rules write both and the checker reports the repeated key, so that the conflict is seen (counted `valueConflicts`). Before 2026-12-11 "not" gave `quantity=none`, the writer dropped `all`, and the two sentences read the same. Known source of conflicts still open: multipliers read as counts ("5 times as many marbles": `quantity=5 quantity=several`; the form is case 13). Switch `quantneg`. |
| 36. Counts and measures (meaning conservation B8, 2026-12-11) | `quantity` is a count: a whole number or a standard amount. A number with a fractional part is a measure: `measure` with the number written bare (value kind `decimal`), in the unit the head word or `unit` names. "Use 2.5 liters": `@t1 semantic-goal.task concept="liter" measure=2.5`; "Use 2 liters" stays `concept="liter" quantity=2`, because the rules cannot tell a unit from a counted thing without a list of nouns. A range takes decimals too: "between 1.5 and 2.5 liters" is `minimum=1.5 maximum=2.5`; "exactly 2.5" is `measure=2.5`. The step N+1 for a strict bound (case 5) is for whole counts only; a strict bound on a measure is written as said ("more than 2.5": `minimum=2.5`) and stays an open question. Before 2026-12-11 "2.5" was a describing word and the plural added `quantity=several`. Switch `measure`. |
| 37. Control and object predicatives: verb frames (meaning conservation B7, 2026-12-11) | Who does an infinitive and what a second thing after the verb is are read from the verb's frame, declared in `webmeet-dataset/lexicon/en.goal/verbs.sop` (common verbs of saying and causing; no other word is named). `control=object` (tell, ask, persuade, order, allow, …): the one after the verb is the `recipient` and does the infinitive, which is the `theme`: "John told Mary to leave": `@g1 semantic-goal.info concept="tell" tense=past agent="John" theme=$i1 recipient=$q1`, `@i1 semantic-goal.info concept="leave" agent=$q1`, `@q1 semantic-goal.query name="Mary"`. `control=subject` (promise): the doer does it. Without `control=` the default stays: the recipient, else the doer. `predicative=object` (elect, appoint, declare, consider, …): two things after the verb are the `theme` and its `result` (new role, VerbNet's Result): "They elected John president": `theme="John" result="president"`. "John gave Mary a book" stays `recipient="Mary" theme="book"`. For the recipient a name or a noun the noun-kind head reads as living counts as a person. Before 2026-12-11 "Mary" was the theme and John did the leaving; "president" was the theme and John the recipient. Switch `frames`. |
| 38. Calendar dates (meaning conservation B12, 2026-12-11; nlu-demo fail-proposal date-value-consumer-contract) | A date is one wire with the head word `date` and the parts of an ISO 8601 calendar date the text says, as whole numbers `year`, `month`, `day`; only the parts said, so the precision stays. The order word stays as `relation` on that wire (case 23): "since 2020-01-01": `time=$i1`, `@i1 semantic-goal.info concept="date" year=2020 month=1 day=1 relation=since` (from that day on); "January 2020": `year=2020 month=1`; "1 Jan 2020": `year=2020 month=1 day=1`; "since 2020": `concept="date" year=2020 relation=since` (a year, never a day); "between 2021-03-15 and 2021-04-01": `relation=between` with the two date wires as `theme`. A leap day that exists (2024-02-29) is a day; a date that does not exist (2023-02-30) is kept as written and left to resolve: `@q1 semantic-goal.query concept="date" name="2023-02-30" relation=until`, never another day. A date token is never an arithmetic operation; "2020 - 1" stays `concept="subtract" theme=2020 theme=1`. A month name alone ("in January") and a year with no order word ("in 1978") keep their earlier forms. An ordering word of a thing ("the earliest report that …") stays on that thing's wire (`most="early"` on the report), not on the clause. Before 2026-12-11 "2020-01-01" was `concept="subtract" theme=2020 theme=1 theme=1`. Switch `dates`. |
| 39. The user's own content and material (2026-12-11; judge rules v3, owner question 3) | Text the user writes to say what they want is the user's own content: its requests, rules and constraints are goals, each list item or rule one goal, however long the text. Examples: a numbered list of instructions ("Please change the plan as follows: 1. Add a day in Rome 2. Keep the budget under 500 euros" gives two task goals), a system prompt of rules ("You are a classifier. … Rules: - Never …", settled case 8), a specification, the plot of a story the user asks to be written, the user's own situation ("1. I have one plug 2. I want …"). Text given to be processed is material: to improve, translate, summarize, check, rewrite, answer about or choose from, or quoted or pasted from elsewhere ("I got this error:", "here is my essay:"). Its only goal is the request to process it; the material stays whole as `text` of one attachment (case 25), and its sentences are not goals, even when they read as requests ("Use a dark theme" inside a prompt the user asks to improve). A list item that is only a noun phrase ("1. Apples 2. Pears") is no goal of its own: it is a theme of the request before the colon. The cutter tells the two apart by form (switch `ownlists`, `strategies/goal-rules/pieces.mjs`): a verb of processing before the colon, quote marks, code, a script layout or a story told in the past mark material; items that are imperatives, rules to the hearer ("You are …", "Always …", "Never …", "must"), questions or the speaker's own statements mark own content. |

### How each type is recognised

The rules (`strategies/goal-rules/acts.mjs`, cue table `lexicon/en.goal/acts.sop`) look at cue words (discourse words,
function words, common verbs; never a noun or a describing word of a particular thing), at the opening words of a
piece, at the start of a turn, and at the texts before it in the session. The first six types come from the mood of
the clause (`lexicon/en.goal/decisions.sop`).

| Type | Recognised by |
| --- | --- |
| `info` | A statement that no rule below claims. |
| `profile` | A statement in the present, with no aspect and no modality, whose subject is the user ("I'm vegetarian", "I live in Rome") or a thing of the user ("my boss is Ana"). |
| `preference` | The user's verb "prefer"; "like", "love", "enjoy", "hate", "dislike" in a plain statement ("I hate long emails"). |
| `constraint` | A negated or limited request, a scope ("from now on"), a role given to the addressee ("You are a …"), "make sure"/"ensure" around a clause about the result; in a text with another request, a request that says how to do it (a common verb of rule or format: "follow", "use", "include", "avoid", "keep", "output", …; or "each"/"every" thing of an earlier request: "Write each slogan in one line"); a statement of necessity not about the user ("The answer must contain …"). |
| `desire` | The user's "want", "need", "wish" when the wanted action is the user's own ("I want to learn Spanish"). |
| `intention` | The user's "plan", "intend", "aim"; the user's future ("I'll …", "I'm going to …") with no condition and nobody it is for. |
| `opinion` | The user's "think", "believe", "feel", "find" said as a statement; a description said of a pointing word, a reply or an attachment ("this is great"); a hedged description ("I think it's too formal"). |
| `query`, `task` | A question or a request (cases 18 and 1); a request said as a wish ("I want you to write a poem", "I need a summary") is the request, with the wish as a `desire` wire linked by `given` (its `theme` is the request). |
| `suggestion` | A request or question that opens with "maybe", "perhaps", "how about", "what about", "why not", "you could", "you might"; the user's "suggest", "recommend" in a statement. |
| `commitment` | The user's "promise", "swear", "guarantee", "offer"; the user's future for the addressee ("I'll send you the file"); "let me check", "let me see". |
| `declaration` | The user's "accept", "cancel", "decline", "confirm", "approve", "refuse", "withdraw", "quit", "declare", "forgive", "resign", "choose", "select", "pick" in the plain present, not negated ("I choose 2."). |
| `answer` | After a response that asked something, or after an unseen reply: "yes", "no" or a short thing said alone at the start of the turn; after a response that asked, also the first statement of the turn ("I am traveling from Germany."). Points back: `topic` is that question (or the reply to be found). The value takes the role the question asked for ("Which day?" … "Tuesday": `@g1 semantic-goal.answer time="Tuesday" topic=$q1`, when the question has `time=asked`); "no" to a yes-or-no question gives `polarity=negative`. |
| `correction` | A turn after another that opens with "actually", "instead", "I meant", "no, I meant"; the user's "meant". Points back: `topic` is the goal corrected. The new value takes the role of the earlier value of the same kind (a number, a time word, a name, a thing with the same concept): "Book a table on Monday" … "No, I meant Tuesday" gives `@g1 semantic-goal.correction location="Tuesday" topic=$g2`, and the session holds the new value from then on. |
| `agreement` | "yes", "yeah", "sure", "exactly", "correct" said alone; "sounds good", "that works", "go ahead"; the user's "agree"; "that's correct", "that's right". Points back to the last proposal of the response: its latest question, suggestion or offer. |
| `disagreement` | "no", "nope" said alone; "not that …"; the user's "disagree" or a negated "agree"; "that's wrong". Points back. |
| `acknowledgement` | "ok", "okay", "alright", "understood", "noted" said alone; "got it", "I see", "makes sense". Points back. Said just before a request in the same sentence ("Ok, how long does it last?"), the request is the goal and the acknowledgement (or agreement) is its own wire, linked by `given` (owner, 2026-12-07: no nuance lost). |
| `topic` | A piece that opens with "by the way", "btw", "anyway", "back to", "speaking of", "moving on", "on another note": a wire of its own before the goal, `topic` naming that goal. |
| `expressive` | A greeting, thanks, apology or other reaction word ("thanks", "great"); after an unseen reply its `topic` is the reply. |
| `attachment` | Material handed over (case 25). |
| Key `mood=hypothetical` | A clause in a piece that opens with "suppose", "imagine", "what if", "pretend", "assume". |
| Key `speaker` | A statement whose verb is one of saying ("say", "tell", "claim", "state", "mention", "report", "write") and whose subject is not the user: the reported clause is the goal, with `speaker` = the one who said it (`speaker=$q1`, or `speaker=assistant` for "you said"). |

### Conventions where both readings are correct

Owner decision, 2026-12-09. For these pairs both types are right. The judge accepts either (judge rules v2), and the
program metrics (`gold-metrics.mjs` act type, `goal-seg-dev.mjs types`) count them as agreeing. They also report how
many goals agree only through such a pair. The rules reader still writes the type of the table above.

| Case | Both accepted |
| --- | --- |
| "What about X?", "How about X?" | `suggestion` or `query` |
| A request with a verb of rules or format next to another request ("add 3 …, then reverse", "Reply to this and be funny") | `constraint` or `task` |
| "I would like to …" with the user's own action | `desire` or `info` |
| A present statement about the user ("I don't get it", "I have heard …") | `profile` or `info` |

## Questions

The question word disappears. `asked` stands where the answer is expected.

| Question | Circuit |
| --- | --- |
| "Where does she live?" | `concept="live" tense=present agent=$q1 location=asked` |
| "Did Anna call yesterday?" | `concept="call" tense=past polarity=asked agent="Anna" time="yesterday"` |
| "How many days are there in February?" | `concept="day" quantity=asked time="February"` |
| "What is the capital of Australia?" | `concept="capital" possessor="Australia"` |
| "What time is my first meeting?" | `concept="meeting" property="first" possessor=user time=asked` |
| "Published in what year?" | `concept="publish" tense=past time=$q1`, `@q1 semantic-goal.query concept="year" identity=asked` |
| "Which city did she move to?" | `concept="move" tense=past agent=$q1 destination=$q2`, `@q2 semantic-goal.query concept="city" identity=asked` |

In the fourth one the question is the described thing itself: a query for the capital. In the last one the noun after the question word names a standard role ("what time", "which place"), so `asked` stands in that role.

When the noun after the question word names something else ("what year", "which city", "what country"), the noun is kept: the role holds a query wire with the noun as its head and `identity=asked` ([settled case 31](#settled-cases)). `time=asked` alone would lose the type of the answer. "Which one is it?" with no noun stays a bare `asked`. "How many X" stays `quantity=asked`.

**Query or task.** A question is a `query` when its answer is to be found: in the session, in memory or in the world. It is a `task` when the answer has to be worked out from statements given with it, as in "Mara earns 12 euros an hour. Yesterday she worked for 3 hours. How much did she earn?".

---

Next: [Goals, examples and the session](goals.md) · Up: [Semantic-goal layer](README.md)
