# Semantic-goal: rules-only rows and DeepSeek Flash as writer and judge (2026-12-04)

DeepSeek is `deepseek-v4-1-flash-1017` through Mistral Vibe (`--model vibe:deepseek-v4-1-flash-1017`, thinking low;
`tests/benchmark/llm-call.mjs`). Codex is `gpt-6.2-sol`, medium effort.

## Syntax judging: DeepSeek agrees with Codex

| Test | Result |
| --- | --- |
| 50 circuits of official benchmark v3 (packet r2/0001), verdict mode | same verdict on 49 of 50; DeepSeek accepted one circuit Codex rejected |
| Cost | 103 s and about 56,000 tokens for 50 rows |

DeepSeek now shares the judging of official benchmark v3 with Codex (`judge-batch.mjs --engine vibe`).

## Rules-only rows

`select-rules-only.mjs`: sentences with an accepted syntax circuit, 4 to 25 words, 15 per source from 16 sources,
converted by the rules baseline (`strategies/goal-rules`), kept only when no decision had more than one candidate and
no undecided linking key is left. About 45% of the sentences tried qualify (240 kept of 533 tried).

| Judge of the 240 rows | Rows complete | Goals accepted |
| --- | --- | --- |
| Codex | 69 (29%) | 116 of 325 |
| DeepSeek | 153 (64%) | 169 of 325 |

Codex's causes of rejection: role 64, missing content 39, reference 28, split 19, type 18, form 13, grammar 12,
invented 10. Examples: "pick up" written as `manner="up"`; the expletive "it" of "it is time" made a reference;
"a week from today" lost; "what show is on tomorrow night" dropped. These are faults of the rule tables.

## DeepSeek on semantic goals

| Test | Result |
| --- | --- |
| DeepSeek judging the 150 pilot rows Codex judged | goals: same verdict on 492 of 595; DeepSeek accepted 101 that Codex rejected, rejected 2 that Codex accepted. Rows: DeepSeek complete where Codex not on 50 |
| DeepSeek writing the 50 pilot sentences, Codex judging | 14 of 50 rows complete (Codex as writer: 38 of 50 in the pilot) |

Conclusion: DeepSeek is a good syntax judge and takes that load off Codex; for semantic goals it is too lenient as a
judge and too weak as a writer. Rules-only conversion is not yet good enough to skip the writer: the rule tables
need the fixes above first.
