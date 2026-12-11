[Home](../README.md) › [Semantic-goal layer](README.md) › How goals are counted

# How semantic-goal results are counted: three levels

This page: why every semantic-goal result is reported at three levels (flexible, normal, perfect), what each level
asks of a goal, and which kind of application each level fits. Kind: Explanation. Decided by the owner on 2026-12-09.

## Why three levels

People write vaguely, wrongly, or in a language that is not their own. A reader that has to be exact in every detail
says nothing useful about whether the circuits can be used. The later stages that turn a goal into an action can also
be tolerant: when a place and a topic are confused, knowledge of the things involved usually shows what was meant.
Sometimes the text itself does not settle it.

Different applications need different strictness, so one number is not enough:

| Application | Level it needs |
| --- | --- |
| A chat assistant: a reply that misses a nuance is corrected in the next turn | flexible |
| An agent that acts: it must do the right thing to the right objects; the exact role name can be recovered from knowledge | normal |
| Analysis of legal or contract documents: every role, condition and exception counts | perfect |

## What each level asks of one goal

All three levels are computed from the same judge verdicts, wire by wire. No extra LLM call is needed.

| Level | A goal counts as right when |
| --- | --- |
| **Flexible** | It is a real goal of the message (not a piece that asks or states nothing), and the goal's own type is right (request, question, statement, …). Inside it, roles, words, references and the type of an inner thing or clause may be wrong. |
| **Normal** | Flexible, and also: every inner wire has the right type, no word the user said with meaning is lost, every pronoun and name points to the right thing, nothing is invented, and the goal is neither merged with another nor split. A value on a neighbouring role (place for topic), a form detail or a grammar word is forgiven. |
| **Perfect** | The judge accepts every wire exactly as the schema ([form.md](form.md)) asks. |

Four type pairs count as the same type (owner, 2026-12-09; [form.md](form.md), "Conventions where both readings are
correct"): `suggestion`/`query` for "What about X?", `constraint`/`task` for a rule-verb request next to another
request, `desire`/`info` for "I would like to …", `profile`/`info` for a present statement about the user. The judge
rules (v2) accept either, and the program metrics count them as agreeing and report how many goals agree only that way.

**Inner-wire types (owner, 2026-12-11; levels version 2).** A wrong type on an inner wire (a thing or a clause inside
the goal, not `@g1`), inside a goal whose own type and intent are right, costs the normal level and keeps flexible.
Example: "Always use a formal tone" as a `constraint` whose "formal tone" wire is a `query` (it only describes, so v3
says `info`) is flexible, not below. These distinctions are hard to call, and a later stage still knows what kind of
goal it has. A wrong type of `@g1` or of the goal as a whole still puts the goal below flexible. Version 1 (2026-12-09 to
2026-12-11) put every wrong wire type below flexible; numbers under version 1 and version 2 are not comparable
(`levels.mjs` `LEVELS_VERSION`; `levelOf(record, {version: 1})` gives the old count).

A "missing" verdict whose words are present in the circuit (for example a name written as a plain value instead of a
`query` wire) is a form issue: it is forgiven at the normal level.

## What the levels do not show

The judge checks only the goals the reader wrote. A goal the user asked for that the reader never wrote is not counted
here. That is measured on the fixed gold set ([gold set results](../results/2026-12-08-gold-set/README.md)) as goal
recall: "did we find everything the user asked?" Both questions are needed: "is what we wrote understood?" and "did we
find all of it?".

## Measures beside the levels (2026-12-11)

An independent audit of the evaluation (2026-12-11) showed that the levels can reward leaving content out. Two goals,
one accepted and one rejected, give normal 50%. Drop the rejected goal and normal becomes 100%, though nothing was
fixed. The levels keep their meaning. These measures are reported beside them, in `run-official.mjs score` and in
`gold-metrics.mjs`:

| Measure | What it counts |
| --- | --- |
| Content words held | Recall over the whole input: the content words some goal holds (`validateGoals` coverage). A dropped goal lowers it. |
| Clauses held | The clauses of the syntax reading whose content word some goal holds (`clauseCoverage`). |
| Complete turns, per level | Turns with at least one goal, every goal at that level, and no content word left out. An unjudged goal fails the turn. |
| Executable goals | See the next section. |
| Gold: of all gold goals | Act type, frame roles and references with the unmatched gold goals counted as wrong. Before, they counted only matched pairs. |
| Gold: reference identity | The filler must be the same entity: same head and same name words. "author Alice" and "author Bob" share a head but are different entities. |

A judgment that is incomplete (the judge did not answer for every wire) is `unknown`: counted, at no level. Before
2026-12-11 it counted as normal.

## Executable semantics (proposal and first measure, 2026-12-11)

**Why.** `normal` forgives a wrong role, a grammar word, a form detail and a wrong link. If the agent and the
recipient are swapped, the judge's cause is `role`, and the goal is still normal. A program that acts on the goal would
send the message to the wrong person. Normal is right for finding what the user talks about. It does not show that a
goal is correct enough to execute.

**Criterion.** A goal is executable when these parts are exact:

- the actor;
- the object;
- the recipient;
- the polarity (a negation and its scope);
- the conditions (`given`, `depends`, time and place limits);
- the alternatives (`either`);
- the order of operations and of ordered operands ("12 minus 37").

**Measure now (cheap, no new judging).** The judge already names a cause for each wrong wire. A goal is executable
when the judge accepted it, or when every wrong wire has cause `grammar` (a grammar word kept as a value, which no
agent reads differently). Every other cause breaks it:

| Cause | Why it is not executable |
| --- | --- |
| `role` | Actor, object or recipient is wrong. |
| `reference` | The wrong thing. |
| `missing` | Even when the words are in the circuit: a "not" on the wrong wire changes the scope. |
| `invented` | A value the user did not say. |
| `type` | The wrong kind of goal. |
| `form` | A linking word as a key: the role is undecided. |
| `link` | A wrong `given` or `depends`: conditions and order. |

A fault of the goal as a whole also breaks it. Code: `levels.mjs` `executableOf`.

**Next step (not done).** Checks without a judge, run on small tasks with a deterministic result: arithmetic, filters,
recipients, conditions and order (the audit's experiment X8). An action that is extra or missing counts as an error.
Then the judge-based measure above can be checked against execution.

## First numbers

These are the first numbers (judge rules v1, levels version 1). The current headline is judge rules v3 with levels
version 2: [baseline under v3](../results/2026-12-11-baseline-v3/README.md).

Recomputed from the judged baseline of 2026-12-08 (seed 126595970, 1,024 goals; see
[the baseline](../results/2026-12-08-semantic-goal-baseline-judge/README.md)):

| Level | Goals right |
| --- | --- |
| Flexible | 87.0% |
| Normal | 53.0% |
| Perfect | 33.6% |

Below flexible (13%): 90 goals of the wrong type and 43 pieces that are no goal. These are the deepest errors and come
first. Between flexible and normal: 192 lost words, 113 wrong references, 30 merged or split goals, 13 invented values.
