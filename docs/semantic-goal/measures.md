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
| **Flexible** | It is a real goal of the message (not a piece that asks or states nothing), and its type is right (request, question, statement, …). Inside it, roles, words or references may be wrong. |
| **Normal** | Flexible, and also: no word the user said with meaning is lost, every pronoun and name points to the right thing, nothing is invented, and the goal is neither merged with another nor split. A value on a neighbouring role (place for topic), a form detail or a grammar word is forgiven. |
| **Perfect** | The judge accepts every wire exactly as the schema ([form.md](form.md)) asks. |

Four type pairs count as the same type (owner, 2026-12-09; [form.md](form.md), "Conventions where both readings are
correct"): `suggestion`/`query` for "What about X?", `constraint`/`task` for a rule-verb request next to another
request, `desire`/`info` for "I would like to …", `profile`/`info` for a present statement about the user. The judge
rules (v2) accept either, and the program metrics count them as agreeing and report how many goals agree only that way.

A "missing" verdict whose words are present in the circuit (for example a name written as a plain value instead of a
`query` wire) is a form issue: it is forgiven at the normal level.

## What the levels do not show

The judge checks only the goals the reader wrote. A goal the user asked for that the reader never wrote is not counted
here. That is measured on the fixed gold set ([gold set results](../results/2026-12-08-gold-set/README.md)) as goal
recall: "did we find everything the user asked?" Both questions are needed: "is what we wrote understood?" and "did we
find all of it?".

## First numbers

Recomputed from the judged baseline of 2026-12-08 (seed 126595970, 1,024 goals; see
[the baseline](../results/2026-12-08-semantic-goal-baseline-judge/README.md)):

| Level | Goals right |
| --- | --- |
| Flexible | 87.0% |
| Normal | 53.0% |
| Perfect | 33.6% |

Below flexible (13%): 90 goals of the wrong type and 43 pieces that are no goal. These are the deepest errors and come
first. Between flexible and normal: 192 lost words, 113 wrong references, 30 merged or split goals, 13 invented values.
