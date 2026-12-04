[Home](../README.md) › [Semantic-goal layer](README.md) › Checks and strategies

# Checks and planned strategies

This page: what a program can check in a goal circuit without a language model, and the strategies planned to write goal circuits. Part of [the semantic-goal layer, draft 1](README.md). Kind: Explanation.

## What a program can check

These checks need no language model.

| Check | What it verifies |
| --- | --- |
| Form | Types, keys and standard values follow the schema. Every reference points inside the circuit. The first wire is the goal. |
| Content words | Every content word of the input appears, in base form, as a value of some goal. |
| Grammar words | Every grammar word of the input is accounted for: it became a type, a role, a standard value or a decided reference. A table of grammar words says what each can become. |
| Nothing invented | Every word value is the base form of a word of the session. |
| No vague word | No pronoun, article, auxiliary or question word is a value, except as the `concept` of a query for an undecided reference. |
| Order | A referred wire was stated in an earlier text or in the same text. Standing constraints are present on every later request. |
| Changed input | Renaming a person throughout changes only that name. Removing the sentence that names a thing turns its later mentions into queries. |
| Against syntax | The content words grouped under one clause or nominal of the syntax circuit are under one wire here. |

A language model judges what remains: whether the roles, the decided references and the types are plausible to a reader who sees the context and the input. That judgment is the final criterion, as for syntax.

## Planned strategies

| Strategy | How it decides |
| --- | --- |
| Rules | Converts the syntax circuit: removes grammar by the table of [What grammar becomes](form.md#what-grammar-becomes), takes base forms from the verb and noun form tables, gives the sure roles, keeps the linking word where the role is not sure, decides references by recency and agreement. It is the baseline. |
| Written labels | A language model writes the circuits of real sessions; a second one judges them. Accepted circuits become the dataset. |
| Trained reader | An extension of brainVSS reads goal wires from the text with the same moves it uses for syntax, plus a pointer for a shared wire. It learns the roles and references the rules cannot decide. |

**Vector comparison.** The roles here are not the roles of syntax, so the two circuits of one sentence no longer have the same vector by construction. Their content words can still be compared in the vector space; the correspondence of roles has to be learned.

---

Next: [Research and limits](research.md) · Up: [Semantic-goal layer](README.md)
