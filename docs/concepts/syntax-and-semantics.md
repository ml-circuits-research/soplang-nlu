[Home](../README.md) › [Concepts](README.md) › Syntax and semantic goals

# Syntax and semantic goals: the two layers

This page: the two layers of the project side by side, on the same sentences, and why syntax comes first.
Kind: Explanation.

## Two layers, two schemas

The project reads a user's English text in two steps. Each step writes a circuit in SOP Lang, in its own
schema.

| Layer | What its circuit says |
| --- | --- |
| Syntax | How each sentence is built: clauses, nominals, the ties between them. Every word is kept; nothing is decided about what a word refers to. Schema `syntax`. |
| Semantic goal | What was understood: one wire per action, state or thing, with standard roles; each reference decided; one circuit per thing the user stated or asked. Schema `semantic-goal`, draft 1 of 2026-12-04. |

The syntax layer is the measured, working part. The semantic-goal layer is a draft under discussion with
the owner ([its page](../semantic-goal/README.md)).

## One sentence in both layers

"My sister Anna lives in Rome."

**Syntax.** A clause with the verb "lives"; its subject is the nominal "My sister"; "Anna" stands beside
it; "in" ties "Rome" to the clause.

```sop
@c1 syntax.clause form=declarative verb="lives" subject=$n1
@n1 syntax.nominal dependent="My" head="sister"
@n2 syntax.nominal head="Anna"
@r1 syntax.relation from=$n1 to=$n2
@r2 syntax.relation from=$c1 to=$n3 marker="in"
@n3 syntax.nominal head="Rome"
```

**Semantic goal.** One state, "live", with who is in it and where. "lives" becomes `concept="live"` and
`tense=present`. "My" becomes `possessor=user`. "in" becomes the role `location`. The sister should
already exist for the user, so her wire is a `query`: a later stage must find her.

```sop
@g1 semantic-goal.info concept="live" tense=present agent=$q1 location="Rome"
@q1 semantic-goal.query concept="sister" name="Anna" possessor=user
```

## A reference decided

The user then asks "Where does she live?"

**Syntax.** The sentence alone: "she" stays the word "she".

```sop
@c1 syntax.clause form=interrogative modifier="Where" auxiliary="does" verb="live" subject=$n1
@n1 syntax.nominal head="she"
```

**Semantic goal.** "she" is replaced by the sister's wire. "Where" becomes `location=asked`: the answer
goes there. `given` brings in the earlier statement the answer needs.

```sop
@g1 semantic-goal.query concept="live" tense=present agent=$q1 location=asked given=$g2
@q1 semantic-goal.query concept="sister" name="Anna" possessor=user
@g2 semantic-goal.info concept="live" tense=present agent=$q1 location="Rome"
```

## A request

"Can you fix it?", with nothing said before.

**Syntax.** A question: auxiliary "Can", subject "you", complement "it".

```sop
@c1 syntax.clause form=interrogative auxiliary="Can" verb="fix" subject=$n1 complement=$n2
@n1 syntax.nominal head="you"
@n2 syntax.nominal head="it"
```

**Semantic goal.** The question form is a polite request, so the wire is a `task`. "you" becomes
`assistant`. "it" cannot be decided, so it becomes a `query` with the criteria the pronoun gives (one thing, not a person), to be resolved later from the context or a knowledge base.

```sop
@g1 semantic-goal.task concept="fix" agent=assistant theme=$q1
@q1 semantic-goal.query quantity=1 animacy=nonhuman
```

## Side by side

| Aspect | Syntax · Semantic goal |
| --- | --- |
| Reads | One sentence alone · The text with what was said before in the session. |
| Values | The words as written · Content words in base form, plus standard values (`user`, `asked`, `past` …). |
| Grammar words | Kept in place · Turned into types, roles and standard values. |
| References | Not decided · Decided, or left as a `query`. |
| Output | One circuit per sentence · One circuit per thing stated or asked. |
| Checked by | A program (schema, every word once) and a judge · A program (form, content words) and a judge; the checker is being rewritten. |

The sources: [the syntax schema in brief](../schema/overview.md), the semantic-goal
[purpose and kinds](../semantic-goal/README.md) and [what grammar becomes](../semantic-goal/form.md#what-grammar-becomes).
The circuits above are the seed examples, `webmeet-dataset/semantic-goal/examples/0001.csv`, and their syntax in
`tests/fixtures/semantic-goal/seed-syntax.sop`.

## Why syntax first

How a sentence is built can be found from the words alone, for any application, and a program can check
it. The semantic-goal layer then starts from a checked structure instead of raw text. Neither layer knows
the application: the sense of a word ("bank") and the objects of an application are settled by a later
stage, with knowledge ([Worlds of knowledge](worlds.md)).

An earlier version of this page compared syntax with `w.request`, the meaning schema of the WebMeet
application: [Syntax and w.request (history)](../history/syntax-and-w-request.md).

## Standard, new here, particular

**Standard.** Separating [syntax](https://en.wikipedia.org/wiki/Syntax) from
[semantics](https://en.wikipedia.org/wiki/Semantics); events with roles and meaning graphs without
grammar words ([Research](../semantic-goal/research.md)).

**New here.** Both layers written as SOP Lang circuits, each checked against a schema in the same
notation; the type of a semantic wire says what a later stage must do with it.

**Particular.** The examples are English and were written for the semantic-goal draft.

---

Next: [Worlds of knowledge](worlds.md) · Up: [Concepts](README.md)
