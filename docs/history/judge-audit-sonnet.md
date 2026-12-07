# Judge audit on real public prompts (2026-12-03)

200 readings from docs/results/2026-12-03-public-prompts (100 accepted, 100 rejected by Codex gpt-6.2-sol; seeded,
make.mjs) re-judged blind by four Claude Sonnet agents (verdicts-*.jsonl); the 25 disagreements arbitrated by one
Claude Opus agent (arbitration.jsonl).

| | Sonnet accepts | Sonnet rejects |
| --- | ---: | ---: |
| Codex accepts | 99 | 1 |
| Codex rejects | 24 | 76 |

Arbitration: Codex right 20 of 25, Sonnet right 5. Estimated Codex verdict accuracy on this sample ~97.5%
(195/200 if the 175 agreements are right). Sonnet is too lenient on long prompts (format examples split, several
words lumped into one head, answer options wired to each other, wrong clause form).

Codex is too strict on one point: the head of a nominal that mentions a word ("the letter q", "the word bombs"):
the dataset labels it both ways (about 52 vs 101 cases) and Codex is itself inconsistent. Open convention to
unify (label guide + judge rules together). Also accepted by arbitration: a compositional parse of a multi-word
name ("River Of No Return") and "time" as a complement in "time travel".
