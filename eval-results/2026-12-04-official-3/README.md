# Official benchmark v3 · syntax judged per piece (2026-12-04)

Inputs: the 1,600 NLU messages of v2 (unit: message) and the 1,600 real turns of v2 cut into pieces (6,029 pieces,
at most 12 per turn: 5,250 piece occurrences, 4,752 distinct texts); `read.csv` holds the 6,352 texts read. Each
reader returns its default single reading. Judges: Codex `gpt-6.2-sol` (medium) and, for part of round 2 and rounds 3-4,
DeepSeek `deepseek-v4-1-flash-1017` through Mistral Vibe (agreed with Codex on 49 of 50 calibration circuits;
`../2026-12-04-semantic-goal-rules-and-deepseek/`). The whole-turn rate is derived: a turn passes when every piece passes.

## Results

| Measure | brainVSS c9 | brainVSS c11 | rVSS d20 | spaCy |
| --- | ---: | ---: | ---: | ---: |
| NLU messages (1,600) | 90.2% | 90.2% | 86.8% | 89.1% |
| Real pieces, library before 845700d | 52.9% | 59.5% | 53.2% | 76.7% |
| Real pieces, library 845700d (list labels tied) | 59.9% | **65.9%** | 60.1% | 82.3% |
| Real turns, every piece accepted (845700d) | 34.6% | 41.2% | 35.9% | 64.5% |
| Real pieces of 21-40 words (845700d) | 24.7% | 32.8% | 30.1% | 67.7% |
| Real pieces of 41+ words | 2.2% | 9.7% | 3.2% | 35.5% |

Library 845700d: a list label the cutter left as a part of its own ("A.", "1.") is tied to its item. The judge had
rejected about 430 such pieces as L6 (label tied to nothing) for every reader. The 478 texts that start with a label were
read again with that library (`labels.csv`, `labels.<reader>.jsonl`); the `<reader>-lab` readers are the first readings
with those texts replaced.

c9 is `v11-ka-c9-slim` with its first-reading ranker; c11 is `v12-ka-c11-slim`, greedy. c11 was installed after this
measure.

c12 (`v13-ka-c12-slim`: c9 plus one epoch with the real-segment labels including 7,043 judged ones, K = 3), read with
library 845700d: NLU 89.6% (1,433), real pieces 65.4% (3,436), 21-40 words 32.9%, 41+ 3.2%, turns 40.0%. It does not
beat c11 and is not installed. Tables: `results-brainvss-c12-rvss-lab-spacy-lab.md`. Detailed tables: `results-brainvss-lab-rvss-lab-spacy-lab.md` (c9), `results-brainvss-c11-lab-rvss-lab-spacy-lab.md`
(c11), `results.md` and `results-brainvss-c11-rvss-spacy.md` (before 845700d). Verdicts: `judging/verdicts.jsonl`.

## c13 (v14), installed 2026-12-04 21:30

`v14-ka-c13-slim`: c9 plus one epoch with the real-segment labels at webmeet-dataset `7b9935ccd` (33,443 rows, 5,411 of them
written by Codex and judged by a separate Codex call, mostly 21-40 words), K = 3. Read with library 845700d.

| Measure | c11 | c13 |
| --- | ---: | ---: |
| NLU messages | 90.2% | 90.8% |
| Real pieces | 65.9% | 67.1% |
| 1-5 / 6-10 / 11-20 words | 86.0 / 76.1 / 63.0% (c12 for reference: 86.1 / 75.9 / 62.6%) | 86.1 / 79.3 / 63.0% |
| 21-40 words | 32.8% | 35.5% |
| 41+ words | 9.7% | 14.0% |
| Real turns, every piece accepted | 41.2% | 42.2% |

Tables: `results-brainvss-c13-rvss-lab-spacy-lab.md`.
