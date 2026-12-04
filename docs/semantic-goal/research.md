[Home](../README.md) › [Semantic-goal layer](README.md) › Research and limits

# Research this follows, and what the layer leaves open

This page: the established research each part of the semantic-goal layer follows, and what the layer does not resolve. Part of [the semantic-goal layer, draft 1](README.md). Kind: Explanation.

## Research this follows

| Source | Idea, and what it is used for here |
| --- | --- |
| Davidson 1967; Parsons 1990 | A sentence describes an event; participants attach by named roles. Used here for: one wire per action or state, with roles. |
| Fillmore 1968; VerbNet; PropBank; Dowty 1991 | A small set of roles, with "who does" and "what is affected" at the centre. Used here for: `agent`, `theme`, `recipient` and the circumstance roles. |
| Abstract Meaning Representation (Banarescu et al. 2013) | A meaning graph without articles and word endings; one node for all mentions of a thing; "unknown" where the answer goes. Used here for: `concept`, shared wires, `asked`. (A linking word kept as a key when its role was unclear was dropped on 2026-12-04: every link is a standard role; form.md, settled case 23.) |
| Uniform Meaning Representation (Van Gysel et al. 2021) | Tense, aspect, modality and links across sentences on top of that graph. Used here for: `tense`, `aspect`, `modality`, `polarity`, links across the session. |
| Discourse Representation Theory (Kamp 1981); file change semantics (Heim 1982) | "a" introduces a new thing; "the" and pronouns find an existing one. Used here for: `info` for new things, `query` for known ones. |
| Austin 1962; Searle 1976; dialogue acts, ISO 24617-2 | Saying something is doing something: stating, requesting, expressing. Used here for: the types of wires. |
| Hamblin 1973 | A question stands for its possible answers. Used here for: `asked` in the role of the answer. |
| Schneider et al. 2018 (SNACS) | The meanings of prepositions form a learnable but ambiguous set. Used here for: linking words kept as keys until a trained reader decides. |

Researchers do not agree on one list of roles. The list here is the common core of those inventories, kept small.

## Not resolved by this layer

- **The sense of a content word.** "bank" stays "bank". Memory and context settle it later.
- **Roles that need knowledge of each verb.** "Anna received a letter" has Anna as the one who receives, not the one who acts. The rules write `agent`; a trained reader and the verb list `worlds/en.valency` can correct it later.
- **Scope.** Which part a "not" or an "every" covers is written only as `polarity` or `quantity` on one wire.

---

Next: [Semantic-goal layer](README.md) · Up: [Semantic-goal layer](README.md)
