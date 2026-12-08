[Home](../../README.md) › [Semantic-goal layer](../../semantic-goal/README.md) › Semantic-goal baseline, judged by the cloud judge

# Semantic-goal baseline judged by the pworker `judge` model (2026-12-08)

This page: an honest current baseline of the semantic-goal reader on the official semantic-goal benchmark, judged by
the pworker virtual model `judge` (Devin SWE-2 first) instead of the local Qwen. Kind: Reference (measurement record).

**Short answer.** About **one goal in three is accepted (33.6%)**, and **one row in five (20.9%)** has every goal
accepted. The earlier 45% came mostly from the Qwen judge, not from a better reader.

## What was measured

| Item | Value |
| --- | --- |
| Reader | brainVSS syntax (model `v24-ka-c24-slim`) + goal rules (`strategies/goal-rules`), segmenter hints off, noun kind head on (`SOP_GOAL_NOUNKIND=on`, see "Defect found" below) |
| Benchmark | `tests/benchmark/semantic-goal/run-official.mjs`, fresh pool (3,000 held-out real turns), a 10% draw with seed 126595970: 300 rows (162 short, 65 long, 73 with context), 1,025 distinct goals |
| Judge | pworker virtual model `judge` through `local-wire-judge.mjs` (wires and references); `--max-usd 0` (no DeepSeek appeal); `--no-labels yes` (no goal accepted unread as an earlier label) |
| Judge store | a fresh store of its own (`SEMANTIC_GOAL_JUDGED`), and a fresh prompt cache, so no earlier Qwen verdict or Qwen answer was reused |
| Engines that judged | SWE-2 alone 966 goals, SWE-2 + Flash confirm 28, Flash 6, Copilot chat 23 (late fallback) |
| Pilot | the first 50 rows of the same draw (seed 126595970, share 0.0167), judged first; 6 verdicts read by hand, 5 clearly right, 1 lenient |

**The judge changed during the run.** At the start `judge` was "SWE-2 judges, Flash confirms acceptances". In the
pworker consensus log, the confirm step appears only in the first 5 minutes of the pilot (13:35–13:40 UTC, 15 calls).
After that the pworker setting was `mode: first`: one verdict from the first available engine, no second opinion. The
full run had no confirm call at all. So almost all verdicts here are SWE-2's alone. One SWE-2 verdict is stricter than Qwen but has not been
checked against our adjudicated truth on its own. The engine screen measured the SWE-2 + Flash pair only.

## Results

| Measure | Value |
| --- | --- |
| **Goals accepted** (every wire and the goal as a whole) | **33.6%** (344 of 1,023 judged; 2 left without a full answer) |
| **Rows with every goal accepted** | **20.9%** (62 of 296 rows with goals; 4 rows gave no goal) |
| Wires plausible | 64.6% (2,365 of 3,661) |
| **Pronouns resolved right** (he, she, it, they …) | **41.4%** (115 of 278) |
| All reference decisions right (pronouns, "the X", "one", fragments) | 54.1% (209 of 386); "the X" 88.8% (87 of 98) |
| **Form check passed** (`checkForm`) | **98.3% of goals** (1,016 of 1,034), 97.6% of rows (289 of 296) |
| Full checker passed (`validateGoals`: form, content words, grammar words, invented words) | 55.7% of rows (165 of 296) |
| Wires with a completeness gap (checker) | 4.6% |
| Rules time with the noun kind head | 88.5 ms per turn (syntax read before; brainVSS read about 2.2 s per piece on the CPU) |

By kind of row:

| Kind | Goals accepted / rows all accepted |
| --- | --- |
| Short (no context, under 100 words) | 34.7% (96 of 277) / 22.2% |
| Long (100 words or more) | 32.7% (200 of 611) / 10.8% |
| With context | 35.0% (48 of 137) / 26.0% |

## Compared with the earlier numbers

The earlier numbers (in `semantic-goal-work.md` and the
[noun kind page](../2026-12-08-nounkind-in-rules/README.md)) came from the fresh-pool draw with seed 560944488, judged by
the local Qwen.

| Measure | Qwen judge, seed 560944488 → `judge`, seed 126595970 |
| --- | --- |
| Goals accepted | 45.4% → **33.6%** |
| Wires plausible | 73.3% → 64.6% |
| Pronouns right | 35.8% (212 judged) → 41.4% (278 judged) |
| All references right | 47.7% → 54.1% |

**Is the drop a reader change or a judge change? Mostly the judge.**

| Check | Finding |
| --- | --- |
| Reader change | The reader of today, run on the old draw (seed 560944488), gives the same goals as the old run on 288 of 300 rows; 833 of 859 goals are unchanged (97%). The reader moved by about 3% of goals. |
| Draw | The kind mix differs (long rows give 60% of the goals here, 49% before). Re-weighting the old per-kind rates to this mix gives 44.9%, so the mix explains less than 1 point. |
| Same goals, both judges | 111 goals have both a Qwen verdict (old store) and a new verdict. Qwen accepted 49 (44%), the new judge 42 (38%). They agree on 80 of 111 (72%): 19 accepted only by Qwen, 12 only by the new judge. Small sample: the gap is not significant on its own (McNemar 19 vs 12). |
| Pronouns | Pronouns went **up** (36% → 41%) although the judge is stricter. The ref filters and the noun kind head are a reader change in the right direction; the judge also differs on references, so the size of the gain is not certain. |

So most of the 12-point drop in goals comes from the stricter judge and from draw noise (a 300-row draw moves by a few
points). It does not come from the reader. **The real goal accuracy of the rules is about one in three**, below the
40–45% given before, against a target of 95%. To split the judge effect from draw noise exactly, the old draw would need
the new judge too (about 860 goals, about 90 minutes of SWE-2).

## Why goals are rejected

Each rejected goal is counted once, by the first wrong wire the judge names: 679 rejected goals. In the examples, "goal"
is the circuit the rules wrote, shortened; "judge" is the judge's cause, word for word.

| Cause (first wrong wire) | Rejected goals |
| --- | ---: |
| role: a value is on the wrong role (location for "on", "within", "over", "at") | 201 |
| missing: a said word, a doer or a part is not in the goal | 200 |
| reference: a pronoun or name is bound to the wrong thing | 90 |
| type: the wrong kind of goal (statement vs question, request vs info, suggestion) | 79 |
| grammar: a grammar word kept as content ("a" as a manner, "most" as a thing) | 32 |
| form: a wrong head word or a common noun written as a name | 30 |
| link: `given` or `depends` points to the wrong goal | 23 |
| invented: a value nobody said ("many", a delimiter as a fact) | 15 |
| the goal as a whole (none, split, merged) | 7 |

Counted over all wrong wires (a goal can have several): role 389, missing 365, reference 222, type 118, form 77,
grammar 52, invented 46, link 23.

### Two real examples per cause

**1. role (201)**

- Text: "Please review and share feedback on an investment portfolio comprised of AMZN, BIPC, GOOGL, NVO, PEP and QDV5"
  - Goal: `@g1 semantic-goal.task concept="share" agent=assistant theme="feedback" location=$i1` …
  - Judge: "on" is topic, not location.
- Text: "Yet FDR is valued over most other presidents deapire tanking the wellbeing of his countrymen. …"
  - Goal: `@g1 semantic-goal.info concept="value" tense=present theme="FDR" location=$i1` …
  - Judge: «over most other presidents»: the comparison is wired as location, not as standard.

**2. missing (200)**

- Text: "Teach me english language, first create plan how we gonna do it … Also articles and tenses, you will soon see yourself"
  - Goal: `@g1 semantic-goal.info concept="article" quantity=several`
  - Judge: «and tenses»: tenses dropped; also focus=addition lost.
- Text: "write cute sweet full of love message to aaron from katie, and ask how is he coping ?how is father;s condtion ? …"
  - Goal: `@g1 semantic-goal.query concept="be" tense=present agent="condtion" manner=asked`
  - Judge: «father;s condtion»: a definite thing needs a query wire with possessor father.

**3. reference (90)**

- Context: "Can you give me a few band recommendations for bands that are similar to Crumb?" Text: "They are an indie rock band with psychedelic and chill sounds."
  - Goal: `@g1 semantic-goal.opinion concept="band" property="indie" property="rock" … theme=$t1`, with `$t1` = the recommendations
  - Judge: «They»: the theme should be Crumb, not the recommendations.
- Text: "… But he was crucial in establishing the US global empire."
  - Goal: `@q1 semantic-goal.query concept="empire" property="global" possessor=user`
  - Judge: «US»: the US empire is bound to the user.

**4. type (79)**

- Context: "How many years of high school are there in the USA? / How about for the UK?" Text: "What about for Singapore?"
  - Goal: `@g1 semantic-goal.suggestion concept="year" quantity=asked … location=$q2` (`$q2` = USA)
  - Judge: a question, not a suggestion; also location binds USA.
- Text (song lyrics after "如何理解该句子？"): "Our eyes facing forward with courage untold …"
  - Goal: `@g1 semantic-goal.query concept="eye" property=$q1 quantity=several possessor=user`
  - Judge: a statement, not a thing to find.

**5. grammar (32)**

- Text: "I wake up feeling a little tired every morning, and sometimes I dread starting the work day."
  - Goal: `@i1 semantic-goal.info concept="feel" agent=user theme=$i2 manner="a" manner="little" manner="tired"`
  - Judge: "a" kept as a manner value; tired needs degree=low.
- Text: "Write a follow up worrying in case itd just a TTG thon"
  - Goal: `@t1 semantic-goal.task concept="up" property="follow" …`
  - Judge: the head word is "follow up", not "up" with dangling properties.

**6. form (30)**

- Text: "You are a professional scriptwriter … [I Found A Will In My Husband's Files. … My Kids Knew.]"
  - Goal: `@g1 semantic-goal.info concept="know" tense=past agent=$q1` / `@q1 semantic-goal.query name="Kids" possessor=user`
  - Judge: a common noun written as a name; needs concept="kid" quantity=several.
- Text: "📖 WHAT IS "SIDE CHAPTERS"? … BEGIN WRITING …"
  - Goal: `@i1 semantic-goal.info concept="begin" relation=before … theme="WRITING"`
  - Judge: theme="WRITING" is not a base-form content word for the activity.

**7. link (23)**

- Context: "I want to talk about "Smooth", a song by Rob Thomas." Text: "Did it win Grammy Awards?"
  - Goal: `@g1 semantic-goal.query concept="win" tense=past polarity=asked agent=$i1 theme=$q1 given=$g2`, `$g2` = the desire "want to talk"
  - Judge: given names a desire, not info, constraint or attachment.
- Context: a question about MagSafe cases. Text: "okay, so because my case's magnets are in the back … that's enough to not cause interference, right?"
  - Goal: `@g1 semantic-goal.query concept="cause" … given=$k1`, `$k1` = the "okay"
  - Judge: given holds an acknowledgement, not info, constraint or attachment.

**8. invented (15)**

- Text: "what was new in Windows 95 compared to Windows 3.1? In what way was Windows 98 more advanced than Windows 95?"
  - Goal: `@g1 semantic-goal.query concept="many" more="many" tense=past … location="way" manner="advanced"`
  - Judge: "many" was not said; wants more="advanced"; depends also wrong.
- Text: "—BEGIN RESPONSE— I've been work 4 years. I am a worker. …"
  - Goal: `@g1 semantic-goal.info name="BEGIN" name="QUESTION"`
  - Judge: a delimiter is not a fact the user stated.

What stands out:

- **Roles after prepositions** ("on", "in", "at", "within", "over") are the largest single cause. The rules map a preposition to one role; the right role depends on the noun (time, place, topic, standard).
- **Missing parts** are mostly lost coordinated words ("articles and tenses") and things that need a query wire with a possessor.
- **Delimiters and prompt scaffolding** ("—BEGIN RESPONSE—", "Rules:") become goals of their own. That is a cheap fix in the cutter.

## Defect found and fixed

`lib/goal-session.mjs` started the noun kind head only when `SOP_GOAL_NOUNKIND` was exactly `on`. Since commit
`f7d3148`, `strategies/goal-rules/nounkind.mjs` has said "on by default", so default runs had the head **off**. The pilot
showed it: the rules took 1.5 ms per turn, not about 130 ms. This run sets `SOP_GOAL_NOUNKIND=on` explicitly. The check
is now `!== 'off'`, as the documentation says. The earlier noun kind measurements set the variable explicitly, so they
are not affected.

## Reproduce

```sh
export SOP_GOAL_NOUNKIND=on SEMANTIC_GOAL_JUDGED=<empty store dir> SOP_NLU_LOCAL_DATA=<local data with an empty semantic-goal/local-judge>
R=$SOP_NLU_RUNS/2026-12-08-judgebase-semantic-goal-official-fresh-s126595970
node tests/benchmark/semantic-goal/run-official.mjs prepare --run $R && node tests/benchmark/semantic-goal/run-official.mjs read --run $R
pworker job run --purpose semantic-goal-judge --name judgebase-full -- node tests/benchmark/semantic-goal/run-official.mjs judge --run $R --max-usd 0 --no-labels yes
node tests/benchmark/semantic-goal/run-official.mjs score --run $R --no-labels yes
node $SOP_NLU_RUNS/judgebase-analyse.mjs $R          # rows all accepted, form check, causes with examples -> analysis.json
node $SOP_NLU_RUNS/judgebase-paired.mjs $R <store>   # same goals, Qwen vs new judge -> paired.json
```

| Data | Where |
| --- | --- |
| Run folders (draw, baseline, results.json, analysis.json, paired.json) | `$SOP_NLU_RUNS/2026-12-08-judgebase-semantic-goal-official-fresh-s126595970`, `…-judgebase-small-…`, `…-judgebase-oldraw-…-s560944488` (reader only, no judging) |
| Verdicts (1,025 goals, 386 references) and raw judge answers | `local-data/soplang-nlu-judge-baseline-2026-12-08/verdicts-store`, `…/semantic-goal/local-judge` |

**Still to do.** The verdicts are in a store of their own. They are not yet in `webmeet-dataset/semantic-goal/verdicts/`,
because a running rewrite job writes to that store and an append rewrites whole shard files. Merge them when that job
ends. The accepted goals are not yet published to the eval rows (`run-official.mjs publish`).

Up: [Results](../README.md).
