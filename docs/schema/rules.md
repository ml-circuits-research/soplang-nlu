[Home](../README.md) › [Syntax schema](README.md) › The five rules

# The five rules

This page: the schema's Rules 1 to 5, exactly: alignment, ambiguous attachment, a shared verb, a measure before a marker, places fixed by position. Kind: Reference.

The wire types and keys are on [Clause and nominal wires](clause-and-nominal.md) and [Relation and coordination wires](relation-and-coordination.md). The rules below say how a formalizer uses them. Grammar terms used here (prepositional phrase, verb particle, infinitive, nonfinite clause) are explained in [Grammar: the clause](../concepts/grammar-clause.md) and [Grammar: phrases](../concepts/grammar-phrases.md).

## Rule 1. Alignment: every word exactly once

1. A quoted value is one word of the message, or a run of words that stand next to each other, written as in the message: `marker="next to"`.
2. Every word of the message is covered by exactly one value. Punctuation marks are not words and no value covers them. The marks are: `. , ; : ! ? ( ) [ ] { } " ' — – - … / \` and the curly quotes. Every other sign is a word: "%", "&", "+", "=". A mark inside a value is ignored when the value is matched, so "x-axis" covers the words "x" and "axis".
3. When the same run of words occurs more than once in the message, values claim occurrences in the order the circuit is written, top to bottom and left to right. Each value takes the earliest occurrence whose words are all still free.

A formalizer therefore writes repeated words in the order of the message. It does not have to work the order out by hand: `writeCircuit` in `lib/syntax.mjs` takes the wires with the position of each value and writes them in an order that satisfies the rule. The function is described in [Library API](../reference/library.md).

```sop
# put the box on the box
@c1 syntax.clause form=imperative verb="put" complement=$n1
@n1 syntax.nominal dependent="the" head="box"
@r1 syntax.relation from=$c1 to=$n2 marker="on"
@n2 syntax.nominal dependent="the" head="box"
```

`@n1` is written first, so it claims the first "the" and the first "box". Writing `@n2` before `@n1` would swap which box is the complement of "put".

**Known limit.** Suppose one coordination holds the first and the third "and" of a message and another holds the second. No order of the two wires gives each value its own occurrence, because a value always takes the earliest free one. The circuit cannot say which "and" belongs to which wire, and it does not need to: two values that hold the same word are the same in the circuit. `writeCircuit` then writes the wires in the order of the message; the rule gives the first wire the first and the second "and" and the other wire the third. Every word is still covered once, and the circuit is valid. It refuses a circuit only when even this order leaves a word uncovered. Measured: this happens in 2 to 8 of 1,831 messages, depending on the formalizer, mostly with "and", "then" and "right".

`writeCircuit` has written such wires in the order of the message since commit d12c190; before, it refused the circuit. [Decision 2](decisions-review-1.md#decision-2-every-word-exactly-once-was-undefined) says that the rarity of crossing claims had not been checked on the sample; the figure above is the later, measured one.

## Rule 2. Ambiguous attachment

Each dataset label chooses one attachment and records it in `from`. In "put the cat on the table", "on the table" can describe where to put the cat or which cat to put somewhere. A reader can express this uncertainty across its one to three readings. The two readings differ in the start of the relation.

```sop
# The destination of "put"
@r1 syntax.relation from=$c1 to=$n2 marker="on"

# The location of "the cat"
@r1 syntax.relation from=$n1 to=$n2 marker="on"
```

Dataset labels omit `attachment=ambiguous`. The schema still accepts this key, and judges accept a grammatically plausible attachment with or without it.

## Rule 3. A shared verb

In "make A blue and B green" the second conjunct has no verb of its own. Grammar calls this [gapping](https://en.wikipedia.org/wiki/Gapping), a kind of [ellipsis](https://en.wikipedia.org/wiki/Ellipsis_(linguistics)). The fragment names the clause whose verb it shares.

```sop
# make A blue and B green
@c1 syntax.clause form=imperative verb="make" complement=$n1 modifier="blue"
@n1 syntax.nominal head="A"
@c2 syntax.clause form=fragment complement=$n2 modifier="green" ellipsis=$c1
@n2 syntax.nominal head="B"
@k1 syntax.coordination conjunct=$c1 conjunct=$c2 conjunction="and"
```

Both pairs are kept: A with blue, B with green. `ellipsis=$c1` says that "make", with its auxiliaries and its negation, applies to the second pair too.

A fragment without `ellipsis` shares nothing, also when it stands in a coordination:

```sop
# move the box, and thanks
@c1 syntax.clause form=imperative verb="move" complement=$n1
@n1 syntax.nominal dependent="the" head="box"
@c2 syntax.clause form=fragment discourse="thanks"
@k1 syntax.coordination conjunct=$c1 conjunct=$c2 conjunction="and"
```

## Rule 4. A measure before a marker

In "put the lamp two inches from the edge" the measure belongs with "from the edge". The measure is a nominal, and the relation starts at it.

```sop
@c1 syntax.clause form=imperative verb="put" complement=$n1 complement=$n2
@n1 syntax.nominal dependent="the" head="lamp"
@n2 syntax.nominal dependent="two" head="inches"
@r1 syntax.relation from=$n2 to=$n3 marker="from"
@n3 syntax.nominal dependent="the" head="edge"
```

## Rule 5. Places fixed by position

These rules make formalizers agree where a free choice would make their circuits differ for no reason.

1. **A word after the verb that is neither a nominal nor a marker is a `modifier`.** This includes verb particles ([phrasal verb](https://en.wikipedia.org/wiki/Phrasal_verb)) and directions: "tidy up", "move it left".
2. **A word that says how a nominal is, standing after that nominal.** If the nominal is the subject or a complement of the clause, the word is a `modifier` of that clause: "make the box red". If the nominal is the end of a relation with a marker, the word is a `dependent` of that nominal: "with outline gold".
3. **A greeting or thanks alone.** "Hey" or "Thanks" forms a fragment with the word in `discourse`.
4. **The "to" of an infinitive is the marker of a relation.** It marks the relation from the clause before it to the nonfinite clause. When nothing stands before it, as in "to fix the details, edit the members", the relation starts at the main clause.
5. **A number or a name right after a noun.** "block 2", "x 120", "the node Intro": the number or name is a `dependent` in the noun's nominal, or a nominal of its own tied to the noun by a relation without a marker. Both are accepted; neither may leave it tied to nothing. The same holds for a word, letter or phrase cited after a noun that says what kind of expression it is ("the letter q", "the word bombs", "the word 'SALE'"): the noun before it is the `head`, and the cited expression is a `dependent` of that nominal or, as most labels write it, a nominal of its own tied to it by a relation without a marker. The cited expression as `head` with the noun as a `dependent` is not used (label majority, 2026-12-03).
6. **A word that grades a linking word.** "right behind", "just above": the word is a `modifier` of the clause the relation belongs to. A relation has no key for it.
7. **"And", "Then" or "So" at the start of a message.** With nothing before it to join, the word is a `discourse` word.
8. **A conjunction between two words that describe the same noun.** "a savings and credit sacco", "a great and wonderful day": both words and the conjunction between them are `dependent` words of the noun's nominal, in the order of the text. The schema has no wire that joins two dependents. Judged labels write it this way 1,301 times against 40 (counted 2026-12-04).

## Where the judges apply these

The judges' operational rules repeat these conventions and add the cases settled since, under "Settled cases" in [tests/benchmark/syntax/rules.md](../../tests/benchmark/syntax/rules.md). When two circuits count as the same is on [When two circuits are the same](../evaluation/normal-form.md).

## Standard, new here, particular

| Label | What it covers |
| --- | --- |
| Standard | Gapping and prepositional phrase attachment are established terms of grammar. |
| New here | Rule 1 (quoted words aligned by the order of the circuit), the choice of one attachment per reading in Rule 2, the key `ellipsis` of Rule 3, and the conventions of Rules 4 and 5. |
| Particular | The figure in Rule 1's known limit holds for this project's sample of 1,831 messages. |

## Whole turns, lists and quoted material

Read each turn in surface order. A blank line separates blocks. A single line break can wrap a phrase. A heading stands on its own. Use the clause form its words support, or a fragment with a nominal complement for a bare heading. Keep the internal grammar of each sentence, including sentences inside an item or a quotation. Independent blocks can stand in order without an edge. Ordinary dependencies within a sentence still apply across a line wrap.

A run of lettered, numbered or bulleted alternatives has a separate reading for each item in the same circuit. Keep the question as an interrogative. Give a verbal item its own clause, and a bare nominal item a fragment with that nominal as complement. An item number or letter is a nominal head attached to its item by a relation without a marker. Write the label once. Layout alone supplies neither an answer, a conjunction, a shared verb nor a subject. A list that grammatically continues a clause can fill its ordinary syntactic slot.

For example, the complete circuit for `Which is it? A. This B. That` can be written as follows.

```sop
@q syntax.clause form=interrogative verb="is" subject=$it complement=$which
@which syntax.nominal head="Which"
@it syntax.nominal head="it"
@a syntax.nominal head="A"
@f syntax.clause form=fragment complement=$this
@this syntax.nominal head="This"
@ra syntax.relation from=$f to=$a
@b syntax.nominal head="B"
@g syntax.clause form=fragment complement=$that
@that syntax.nominal head="That"
@rb syntax.relation from=$g to=$b
```

A short quoted expression mentioned as a unit can be one nominal. For a passage presented for reading, preserve the clauses inside the quotation and their own forms. Keep the instruction outside it. Use an unmarked relation when a quoted clause is a grammatical argument. A separately presented passage following a completed instruction can stand alongside it in order. A direct question inside quotation keeps its interrogative form.

For example, `Do this: “Is it? It is.”` admits the following circuit.

```sop
@i syntax.clause form=imperative verb="Do" complement=$this
@this syntax.nominal head="this"
@q syntax.clause form=interrogative verb="Is" subject=$it
@it syntax.nominal head="it"
@c syntax.clause form=declarative verb="is" subject=$other
@other syntax.nominal head="It"
```

Keep the existing word alignment for Markdown and literal code. Punctuation omitted by the tokenizer needs no wire, including a hyphen bullet, quote delimiters and the period after a label. Symbols counted as words, including `#`, `*`, `+`, `>` and backticks, must be covered. A visible heading, bullet or quotation prefix can be a nominal head tied to the marked clause by an unmarked relation, just like an item label. Paired emphasis marks can stay with the marked surface or stand as literal symbols tied to it. A code span mentioned as a unit can be a single nominal head with its delimiters. A standalone fenced literal can be a fragment with that literal as its nominal complement. Keep words and operators in their original order.

For example, for the heading `## This`, write a nominal with `head="##"`, a fragment with a nominal complement headed by `This`, and an unmarked relation from the fragment to the prefix. A following paragraph starts its own wires.

---

Next: [What must be right, and boundary cases](correctness.md) · Up: [The syntax schema](README.md)
