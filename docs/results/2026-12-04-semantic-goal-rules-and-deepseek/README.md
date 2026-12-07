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

## Raising the rules baseline (three rounds of table and pass fixes)

The rows above (set 1, `clean.jsonl`) and a second held-out draw (set 2, `heldout-v2.jsonl`: salt `rules-only-v2`,
15 per source, texts of set 1 left out) are converted again with each version of the rules by `convert-rows.mjs`
(each text as one piece; the first conversion wrote every goal once per sentence) and judged by Codex with
`judge.mjs --rows 30` (only changed goals are judged again). `score-rows.mjs` counts the complete rows. All 480 rows
stay clean (no decision with more than one candidate).

| Rules | Set 1 complete | Set 2 complete |
| --- | --- | --- |
| Before (`before-v1.jsonl`, `before-v2.jsonl`) | 69 of 240 (29%) | 56 of 240 (23%) |
| Round 1, commit dc586fe (`round1-v*.jsonl`) | 100 (42%) | 85 (35%) |
| Round 2, commit b38c71d (`round2-v*.jsonl`) | 107 (45%) | 99 (41%) |
| Round 3, commit ecb730f (`after-v*.jsonl`) | 111 (46%) | 102 (43%) |
| Round 4, commit d4cecdd (`round4-v*.jsonl`): owner decisions 19-21 | 111 (46%) | 109 (45%) |

Goals accepted after round 3: 152 of 289 (set 1), 159 of 307 (set 2). The 213 complete rows of round 3 are in
`complete-rows.jsonl` (source, input, syntax, goals).

What was fixed, by fault group (tables of `worlds/en.goal` and the passes of `strategies/goal-rules`):

| Group | Fix |
| --- | --- |
| Wrappers ("have to", "be able to", "going to", "supposed to", "would you mind", "make sure", "let's") | `wrappers.sop`: the wrapper becomes modality, tense, mood or the subject `we`; the inner verb is the goal |
| Requests said as wishes ("I want", "can I get") | `decisions.sop` rows mood.3b and mood.5b with the verb keys wish and receive of `verbs.sop` |
| Phrasal verbs ("pick up") | particle class: one concept joined with a hyphen (settled case 3) |
| Time words ("tomorrow morning", "two days ago", "this month", "right now") | deictic words, time determiners and "ago" put the phrase in `time` |
| Adverbs that keep a role (only, still, again, here...) | `words.sop` role= keys |
| Asked things ("how long", "how often", "how soon", "what time") | `sequences.sop` rows; the asked thing is the goal (settled case 2) |
| Names ("Diva hotel", "Bank of America", "The Quantum Thief", "Five Guys", "the Butcher's Daughter", codes like HO347) | capitalised runs, title articles, "X of Y" titles and possessive names become `name` values |
| Bare nouns and known things | `decisions.sop` thing rows for sign=bare; a known thing said alone is a query |
| Tense and aspect | nested finite clauses keep their tense; "has been processed" is perfect; weather and expletive "it" disappear |
| Self-repairs ("Stop yoga, oops, pilates", "my Comcast, I mean Xfinity statement", "cancel um cancel") | repair=yes words: the corrected words replace the words before |
| Clock times ("4:30 PM") | class clock: one value "4:30pm" |
| Greetings and fixed expressions ("hey assistant", "thank you", "my bad") | one expressive goal; "assistant" is the recipient |

What remains (Codex causes after round 3, both sets: role 92, missing content 66, type 39, reference 31, form 18,
grammar 12, split 10):

- Show, tell and find requests: Codex wants `task`, the seed and decision kind.4 say `query` (about 15 goals). A
  convention to settle; the rules follow the seed.
- Bare plurals: Codex wants `quantity=several`; the seed writes a plain word.
- Roles that need the meaning of nouns: durations ("two hours"), scores ("0 out of 6 points"), "set X Y Z" commands of
  the generated sources, results of "change to". Word lists may not name nouns, so the rules cannot tell these apart.
- Lower-case multiword names and quoted text that should be an attachment.
- The checker (`lib/semantic-goal.mjs`) still reports content-word-missing for wrapper words (able, mind, sure,
  supposed); the judge accepts these goals.

Benchmark 1 overlap with spaCy syntax (`run-baseline.mjs goals/score` in a copy of `../2026-12-04-semantic-goal-1`):
F1 0.293 (was 0.289), precision 0.266, recall 0.325, exact circuits 12 of 479 (was 14).

## Round 4: owner decisions 19-21 (2026-12-04)

Commit d4cecdd: a thing with "the", "this", "that" gets a `query` wire even when one word names it (case 20); a plural
with no number gets a wire with `quantity=several` (case 19); nuance words, runs and wrappers give `focus`,
`certainty`, `emphasis`, `attitude` (case 21: `words.sop`, `sequences.sop`, `wrappers.sop`). Case 18 needed no rule
change. 46 rows of set 1 and 51 of set 2 changed; Codex judged them again (`*.judge.out`).

| Set | Complete before | Complete after | Changed rows that became complete | Changed rows that lost it |
| --- | --- | --- | --- | --- |
| 1 | 111 | 111 | 2 | 2 |
| 2 | 102 | 109 | 9 | 2 |

Goals accepted: 152 of 289 (set 1), 169 of 307 (set 2). Rows that lost it: "just tell me the address" (Codex reads
"just" as `focus=only`; the rules keep "just" a filler), "I'd rather" (unchanged fault, now visible), "Let the kite turn
into…" (the nominal is both object of "let" and subject of "turn" and is now written as two query wires: before, one
word stood for both), "Does the View has reserved parking?" (type of the new plural wire).

## Cheaper judges for semantic goals (2026-12-04 evening)

60 pilot rows (320 goals) in `judges-60/`, judged again by Codex under the rules of 19:00 (settled cases 18-22):
Codex rejects 143 goals and finds 22 rows complete.

| Judge | Goals agreeing with Codex | Accepts what Codex rejects | Rejects what Codex accepts | Rows agreeing | Rows it calls complete (Codex agrees) |
| --- | ---: | ---: | ---: | ---: | ---: |
| DeepSeek Flash, full rules, high | 179 | 140 | 1 | 25 of 60 | 57 (22) |
| GLM 5.3, full rules, high | 221 | 98 | 1 | 26 of 60 | 56 (22) |
| DeepSeek Flash, seven-check list, low | 207 | 81 | 31 | 42 of 59 | 22 (13) |
| DeepSeek Flash, seven-check list, high | 216 | 78 | 26 | 47 of 60 | 21 (15) |

GLM 5.3 Flash and Mistral Large 4 behaved like DeepSeek with the full rules (3-4 rejections of 320). With the full rules the
cheap models accept almost everything; a short checklist of seven yes/no checks (`tests/benchmark/semantic-goal/judge-checklist.mjs`)
makes DeepSeek judge, but it still misses about half of Codex's rejections. Cost of the checklist at high effort: about
40,000 tokens per 10 rows; Vibe reports 0 USD per call.
