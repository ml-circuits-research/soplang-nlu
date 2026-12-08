[Home](../../README.md) › [Results](../README.md) › Corpus labels as hints: the role head

# Corpus labels as hints for the goal rules: the role head (2026-12-08)

This page: does a small head trained on the human slot labels of the public corpora (`webmeet-dataset/corpus-annotations`,
training side only) help the semantic-goal rules choose the role after a linking word ("on Monday": time; "on the
island": location; "an essay on X": topic)? Kind: Reference (measurement record).

**Short answer.** A small gain, not a clear one. With the head's "person" kind left out
(`SOP_GOAL_ROLEHINT_PERSON=off`), three fresh draws give 12 → 20 accepted goals among the goals that differ (rows 11
better, 3 worse, p = 0.057); that is about +0.3 points of all goals, and the head doubles the time of the rules (about 90
→ 190 ms per turn). The whole head (person kind included) gains less (12 → 18 on two draws, rows 10 / 4, p = 0.18)
because its "person" kind moves things like "Borneo" and "arthritis" to recipient or accompanier. The gain is almost
all time words the rules read as places ("on this weekend", "one day", "at 11 weeks", "in 2-3 years", "today and
tomorrow"). **The default stays off.** Next: give the noun kind head the rules already run a "time" kind instead of a
second model, and add "in this case" as a silent run.

## What the head is and where the rules use it

| Item | Value |
| --- | --- |
| Head | `strategies/syntactic-segmenter/rolehint.py` on the frozen segmenter trunk (brainVSS `combvss-current`); per word, one of 13 kinds of value (time, duration, frequency, location, source, destination, topic, theme, person, instrument, quantity, cause, exception) |
| Labels | corpus-annotations `train/` `roles` (13 dialogue and NLU corpora) + MASSIVE en-US train + our judged semantic-goal train roles; mapping in [corpus-role-labels.md](../../semantic-goal/corpus-role-labels.md). Never `eval/` (used only to measure) |
| Run | r1, 12 epochs, one GPU job (`local-data/soplang-nlu/syntactic-segmenter/rolehint/r1/`) |
| Use in the rules | `strategies/goal-rules/rolehint.mjs`, behind `SOP_GOAL_ROLEHINT=on` (default off). Only where the linking table (`linking.sop`) still leaves several roles open after the rules' own conditions: the head picks among the table's candidates when its support is at least 0.6; a second complement it reads as a time (p ≥ 0.8) becomes `time` |

Since commit d7239f6 (the [linking-word role fixes](../2026-12-08-goal-rules-roles-missing/README.md)) the rules
decide "in", "on", "for", "with", "between", "by" from the verb, the thing they hang on and the noun kind head. Where
a row's condition decides the role, the role head is not asked. So the head acts only on what those fixes left open.

## 1. The head's accuracy against the rules' choice (held-out labels, no judge)

Items: a labelled word after a linking word whose table row leaves several roles open (`rolehint.py measure-link`).
"Rules" here is the table's first candidate, what the rules take when nothing decides (before d7239f6 this was every
such case; after it, only the cases its conditions leave open).

| Held-out set | Items | Rules right | Head right |
| --- | ---: | ---: | ---: |
| corpus `train/`, split by source id (held out of the head's training) | 11,837 | 28.8% | 96.1% |
| corpus-annotations `eval/` (never trained on) | 9,069 | 23.8% | 93.8% |
| our judged semantic-goal train roles, held out by source id | 63 | 88.9% | 90.5% |

Per linking word, all three sets together (21,193 items): "for" 7.9% → 94.4%, "on" 9.3% → 92.5%, "at" 20.7% → 96.6%, "with" 14.2% →
97.0%, "in" 77.5% → 97.5%. The head's own word accuracy on corpus `eval/` is 89.6% (63,468 labelled words).

These numbers flatter the head: the corpora are mostly short assistant commands ("remind me at 5 pm", "weather for
today"), where the table's first candidate (location for "at", beneficiary for "for") is nearly always wrong and the
answer is a time. On our own kind of text (the last row) the head is about as good as the table.

## 2. Rules with and without the head, judged

| Item | Value |
| --- | --- |
| Rules | the same code on both sides of each pair: f194933 (after the linking-word fixes) for draws 1 and 2; for draw 3 7f853b3, which only adds an implicit-parts head that is off by default |
| Draws | three fresh 10% draws of the fresh pool (300 rows each): seed 205601007 (new), seed 255712621 (the draw of the first, stale measurement, read again), seed 119504890 (new; person kind off only) |
| Syntax | brainVSS `v24-ka-c24-slim`, shared cache: the same readings on both sides |
| Judge | only the goals that differ, through pworker's virtual model `judge`, `job batch`, about 10 goals per request (`tests/benchmark/semantic-goal/judge-differing.mjs`, rules `judge-rules ce7ef15a1c83`, complete wires required); verdicts in stores of their own. The engines behind `judge` were devin-swe2 with devin-flash (draws 1, 2) or DeepSeek (draw 3) as fallback; a goal judged once is reused, not judged again |
| Numbers | goals accepted only without the head, only with it; rows better or worse; two-sided sign test on rows |

How often the head changes a choice:

| Draw | Open choices the head was asked | Changed | Rows that differ |
| --- | ---: | ---: | ---: |
| 205601007 | 287 | 20 | 15 |
| 255712621 | 282 | 27 | 16 |
| 119504890 (person kind off only) | 270 | 22 | 15 |

With the person kind off, 16 of the 287 (draw 1) and 23 of the 282 (draw 2) choices change.

Judged, only the goals that differ (A: head off, B: head on; "open" = goals the judge's answer did not cover):

| Draw | Variant | Rows differ | Accepted only off | Accepted only on | Rows better / worse | p |
| --- | --- | ---: | ---: | ---: | --- | ---: |
| 205601007 | whole head | 15 | 5 | 8 | 5 / 2 | 0.45 |
| 255712621 | whole head | 16 | 7 | 10 | 5 / 2 | 0.45 |
| **two draws** | **whole head** | 31 | **12** | **18** | **10 / 4** | **0.18** |
| 205601007 | person kind off | 11 | 4 | 7 | 4 / 1 | 0.38 |
| 255712621 | person kind off | 14 | 4 | 9 | 5 / 0 | 0.06 |
| 119504890 | person kind off | 15 | 4 | 4 | 2 / 2 | 1 |
| **three draws** | **person kind off** | 40 | **12** | **20** | **11 / 3** | **0.057** |

Accepted share of a draw: a draw has about 1,000 goals, so +8 accepted goals over three draws is about +0.3 points.
Most changed goals stay rejected on both sides: they are long goals rejected for other wires.

Speed: the head runs as a second model in a Python worker, per piece; the rules took 84-92 ms per turn without it and
165-213 ms with it (same machine, same cached syntax).

### What the head changes (read by hand)

| Text | Without the head | With it | Judge |
| --- | --- | --- | --- |
| "What are some organization tasks I can focus on this weekend?" | `location=` weekend | `time=` weekend | rejected → accepted |
| "I was thinking of trying to run a Mcdonalds or Burger King one day." | "one day" as `recipient`, and the restaurants as theme of "day" | `time=` one day, theme the restaurants | rejected → accepted |
| "predict what kind of books will be popular in 2-3 years" | `location=` years | `duration=` years | rejected → accepted (a point in time would fit better than duration) |
| "So how much ice is expected in central Kentucky today and tomorrow?" | today and tomorrow as `theme`, ice as `recipient` | `time="today" time="tomorrow"`, ice the theme | rejected → accepted (the head's time reading of a second complement) |
| "walk me through an unconventional approach to multiplication" | `location=` approach, relation through | `instrument=` approach | rejected → accepted |
| "Indonesia's capital is going to move to Borneo." | `destination="Borneo"` | `recipient="Borneo"` | accepted → rejected: the person kind (see below) |
| "the swelling that comes with rheumatoid arthritis" | `instrument=` arthritis | `accompanier=` arthritis | accepted → rejected: the person kind |
| "making the page for user to check …" | `beneficiary="user"` | `cause="user"` | accepted → rejected |
| "In this case, we have a project manager …" | `location=` case | `time=` case | accepted → rejected: "in this case" is a discourse phrase, neither |
| "I am working on a creative writing project" | `location=` project | `topic=` project | accepted on both sides (the goal that lost is a long goal whose own wires did not change: the judge read different linked goals) |

**A mapping error: the class `person`.** The head learned `person` from slot spans labelled accompanier, recipient,
beneficiary or agent. After "with" and "to" it says person for any thing ("with arthritis", "to Borneo"), so it moved
roles the rules had right. Since d7239f6 the rules decide those roles from the noun kind head (living or thing), which
is the better judge of "is this a person". `SOP_GOAL_ROLEHINT_PERSON=off` stops the role head from choosing a role it
supports only by `person`; it removed both "person" losses (and one gain: "laughing with John Cena", instrument →
accompanier, a name the noun kind head does not read).

**Does the head still add anything after the linking-word fixes?** Yes, a little, and of one kind: time. The fixes
decide "in", "on", "for", "with", "between", "by" when the verb or the noun kind settles it; the head is still asked
about 280 open choices a draw, mostly "in", "on", "at", "through" before a thing, and changes 16-27 of them, most
location → time or location → topic. The topic changes ("an essay on X", "a model focused on building") were judged
the same on both sides in most rows.

### The first measurement was stale

The first judged comparison (job `job-da17b682226e`, seed 255712621) read both sides while the linking-word fixes were
being written in the same checkout: its "without" side differs from a reading with the committed rules in 6 of 300
rows. Its result (accepted only without the head 5, only with it 9; rows 5 better, 1 worse; p = 0.22; judge engine
devin-swe2) is kept here for the record only; the tables above replace it.

## Files

| File | Content |
| --- | --- |
| `strategies/goal-rules/rolehint.mjs` | the use in the rules; `SOP_GOAL_ROLEHINT=on`, `SOP_GOAL_ROLEHINT_PARTS`, `SOP_GOAL_ROLEHINT_PERSON=off` |
| `strategies/syntactic-segmenter/rolehint.py`, `rolehint-data.mjs` | the head and its labels |
| `local-data/soplang-nlu/syntactic-segmenter/rolehint/r1/measure-*.json` | the head's measurements |
| `$SOP_NLU_RUNS/2026-12-08-rh2-{off,on}-…-s205601007`, `2026-12-08-rh3-{off,on}-…-s255712621`, `2026-12-08-rhp-on-…-s{205601007,255712621}`, `2026-12-08-rh4-{off,onp}-…-s119504890` | the readings |
| `local-data/soplang-nlu/semantic-goal/official/{rh2,rh3,rh4,rhp2,rhp3}-judge/` (and `rolehint-judge/`, the stale first run) | judge requests, answers, verdict stores |
