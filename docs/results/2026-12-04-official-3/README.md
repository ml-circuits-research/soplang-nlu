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

## c13 (v14), installed 2026-12-04 21:30 to 2026-12-05 00:29

`v14-ka-c13-slim`: c9 plus one epoch with the real-segment labels at webmeet-dataset `7b9935ccd` (33,443 rows, 5,411 of them
written by Codex and judged by a separate Codex call, mostly 21-40 words), K = 3. Read with library 845700d.

| Measure | c11 | c13 |
| --- | ---: | ---: |
| NLU messages | 90.2% | 90.8% |
| Real pieces | 65.9% | 67.1% |
| 1-5 / 6-10 / 11-20 words | 85.4 / 75.4 / 64.2% | 86.1 / 79.3 / 63.0% |
| 21-40 words | 32.8% | 35.5% |
| 41+ words | 9.7% | 14.0% |
| Real turns, every piece accepted | 41.2% | 42.2% |

Tables: `results-brainvss-c13-rvss-lab-spacy-lab.md`.

## c14 (v14, second epoch), installed 2026-12-05 00:29

`v14-ka-c14-slim` (26.3 MB): c13 plus a second epoch on the same v14 records (`$SOP_NLU_LOCAL_DATA/brainvss/e1/v14/train-c14.sh`).
New circuits judged by DeepSeek Flash through Vibe (packets r7). Installed because it gains 100 real pieces while losing
5 NLU messages (net +95 accepted of 6,850).

| Measure | c13 | c14 |
| --- | ---: | ---: |
| NLU messages | 90.8% | 90.5% |
| Real pieces | 67.1% | 69.0% |
| 1-5 / 6-10 / 11-20 words | 86.1 / 79.3 / 63.0% | 86.5 / 80.2 / 65.8% |
| 21-40 words | 35.5% | 38.7% |
| 41+ words | 14.0% | 14.0% |
| Real turns, every piece accepted | 42.2% | 43.8% |
| Rejected pieces L1 / L3 / L5 | 503 / 980 / 142 | 484 / 904 / 167 |

Tables: `results-brainvss-c14-rvss-lab-spacy-lab.md`.

## c15 (v15), not installed

`v15-ka-c15`: c14 plus one epoch on the v15 records (v14 plus 4,356 Codex-written labels judged by DeepSeek Flash: long
pieces, long lists and the constructions c13 got wrong; `docs/results/2026-12-05-long-labels/README.md`).

| Measure | c14 | c15 |
| --- | ---: | ---: |
| NLU messages | 90.5% | 90.5% |
| Real pieces | 69.0% | 68.2% |
| 1-5 / 6-10 / 11-20 words | 86.5 / 80.2 / 65.8% | 85.1 / 78.1 / 65.5% |
| 21-40 words | 38.7% | 40.6% |
| 41+ words | 14.0% | 9.7% |
| Rejected pieces L1 / L3 / L5 | 484 / 904 / 167 | 517 / 936 / 138 |

It gains on 21-40 words and loses on short pieces, so c14 stays installed. Next: a second epoch of v15 (c16), as c14 was for v14.
Tables: `results-brainvss-c15-rvss-lab-spacy-lab.md`.

## c16 (v15, second epoch), not installed

`v15-ka-c16`: c15 plus a second epoch on the v15 records.

| Measure | c14 | c16 |
| --- | ---: | ---: |
| NLU messages | 90.5% | 90.1% |
| Real pieces | 69.0% | 68.8% |
| 1-5 / 6-10 / 11-20 words | 86.5 / 80.2 / 65.8% | 84.4 / 78.1 / 66.9% |
| 21-40 words | 38.7% | 41.3% |
| 41+ words | 14.0% | 15.1% |
| Real turns, every piece accepted | 43.8% | 45.3% |
| Rejected pieces L1 / L3 / L5 | 484 / 904 / 167 | 490 / 921 / 152 |

Better on long pieces and whole turns, worse on short pieces and NLU (net 17 fewer accepted of 6,850), so c14 stays
installed. More epochs on labels of this kind no longer move the total.
Tables: `results-brainvss-c16-rvss-lab-spacy-lab.md`.


## c17ns (v16ns: v15 plus pieces cut without a style token), installed 2026-12-05 17:36

`v16ns-ka-c17ns` (run renamed from `v16-ka-c17`): c14 plus one epoch on v15's records plus 27,804 clause pieces whose
circuits are derived from the judged real-segment labels (webmeet-dataset `03279b3d6`). The tiny cutter cut them
without its style token by mistake (a mode it never saw in training, coarser cuts); `c17` below is the same recipe
with the cutter's DeepSeek style token. Details: `../2026-12-05-pieces-c17/README.md`. Packet r10, 703 circuits judged by
DeepSeek (about $0.53).

| Measure | c14 | c17ns |
| --- | ---: | ---: |
| NLU messages | 90.5% | **91.0%** |
| Real pieces | 69.0% | **70.6%** |
| 1-5 / 6-10 / 11-20 words | 86.5 / 80.2 / 65.8% | 84.8 / 82.6 / 67.7% |
| 21-40 words | 38.7% | 42.0% |
| 41+ words | 14.0% | 14.0% |
| Real turns, every piece accepted | 43.8% | 46.1% |
| Rejected pieces L1 / L3 / L5 | 484 / 904 / 167 | 467 / 849 / 157 |

The first model since c14 that is better on both parts (NLU +8 messages, real pieces +86 occurrences); only 1-5 word
pieces lose (-14). Tables: `results-brainvss-c17ns-rvss-lab-spacy-lab.md`.

## c17 (v16: v15 plus pieces cut with the DeepSeek style token), not installed

`v16-ka-c17`: c14 plus one epoch on v15's records plus 47,793 clause pieces whose circuits are derived from the judged
real-segment labels (webmeet-dataset `6f59ebf`, 48,306 rows; the cutter run as in its own measures, with the DeepSeek
style token). Same recipe as c17ns, only the cut of the piece rows differs (finer, 83% of pieces derived cleanly
against 73%). Details: `../2026-12-05-pieces-c17/README.md`. Packet r11, 623 circuits judged by DeepSeek (about $0.51).

| Measure | c14 | c17ns (installed) | c17 |
| --- | ---: | ---: | ---: |
| NLU messages | 90.5% (1,448) | **91.0% (1,456)** | 90.6% (1,449) |
| Real pieces | 69.0% (3,621) | **70.6% (3,707)** | 70.1% (3,680) |
| 1-5 / 6-10 / 11-20 words | 86.5 / 80.2 / 65.8% | 84.8 / 82.6 / 67.7% | 86.8 / 80.3 / 67.4% |
| 21-40 words | 38.7% | 42.0% | 42.1% |
| 41+ words | 14.0% | 14.0% | 11.8% |
| Real turns, every piece accepted | 43.8% | 46.1% | 46.4% |
| Rejected pieces L1 / L3 / L5 | 484 / 904 / 167 | 467 / 849 / 157 | 454 / 854 / 173 |

c17 beats c14 on both parts, but stays below c17ns on both (NLU -7 messages, real pieces -27); it is better on 1-5 word
pieces (+17) and whole turns (+5), worse on 6-10 words (-37). Tables: `results-brainvss-c17-rvss-lab-spacy-lab.md`.

## c18 (v17: v15 plus pieces cut by code from the gold circuits), not installed

`v17-ka-c18`: c14 plus one epoch on v15's records plus about 21,500 clause pieces. Code computes them at build time from
the judged real-segment circuits (webmeet-dataset `8c5045a4d`): the circuit cut of `strategies/cutter/cut-from-circuit.mjs`,
merged back to 20 words, with each piece's circuit derived from gold (`strategies/cutter/circuit-pieces.mjs`, 22,038
rows after the text checks; not stored in webmeet-dataset). Same recipe as c17ns, only the source of the pieces
differs. Details: `../2026-12-05-c18/README.md`. Packet r12, 583 circuits judged by DeepSeek (about $0.45).

| Measure | c14 | c17ns (installed) | c18 |
| --- | ---: | ---: | ---: |
| NLU messages | 90.5% (1,448) | **91.0% (1,456)** | 90.6% (1,450) |
| Real pieces | 69.0% (3,621) | **70.6% (3,707)** | 70.3% (3,692) |
| Normal-text pieces (prose filter) | 69.8% (3,484) | 71.2% (3,556) | **71.4% (3,563)** |
| 1-5 / 6-10 / 11-20 words | 86.5 / 80.2 / 65.8% | 84.8 / 82.6 / 67.7% | 86.5 / 79.2 / 69.6% |
| 21-40 words | 38.7% | **42.0%** | 40.3% |
| 41+ words | 14.0% | 14.0% | 12.9% |
| Real turns, every piece accepted | 43.8% | 46.1% | **46.4%** |
| Rejected pieces L1 / L3 / L5 | 484 / 904 / 167 | 467 / 849 / 157 | 447 / 876 / 156 |

c18 is level with c17ns. NLU is -6 messages and real pieces -15, but normal text is +7 and whole turns +4. It is better
on 11-20 words (+38) and worse on 6-10 (-54). The c14 and c17ns normal-text lines come from re-scoring their unchanged
verdicts with the current `score-v3.mjs`. Tables: `results-brainvss-c18-rvss-lab-spacy-lab.md`.


## c19 (v16ns plus a contextual word-role channel), installed 2026-12-05 23:58

`v16ns-ka-c19`: the c17ns recipe (v16ns records, from c14, one epoch) with one difference, `--ctx-role`. A small
tagger (`strategies/brainvss/ctxrole/`, 8.7M parameters) reads the whole message and gives each word its role in the
circuit (wire type and key, a verb's clause form). This channel is added to the word kinds and to the word-key logits,
beside the static per-word tables. Details: `../2026-12-05-c19-ctx-role/README.md`. Packet r13, 518 circuits judged by
DeepSeek (about $0.40). The real-piece table has two new lines, normal text and non-prose (`prose-filter.mjs`).

| Measure | c14 | c17ns (installed) | c19 | spaCy |
| --- | ---: | ---: | ---: | ---: |
| NLU messages | 90.5% (1,448) | 91.0% (1,456) | **91.6% (1,465)** | 89.1% |
| Real pieces | 69.0% (3,621) | 70.6% (3,707) | **73.1% (3,839)** | 82.3% |
| Real pieces, normal text (4,991) | 69.8% | 71.2% | **74.7%** | 83.6% |
| Real pieces, non-prose (259) | 52.9% | 58.3% | 43.6% | 57.1% |
| 1-5 / 6-10 / 11-20 words | 86.5 / 80.2 / 65.8% | 84.8 / 82.6 / 67.7% | 90.2 / 81.1 / 71.7% | 88.2 / 85.5 / 84.5% |
| 21-40 / 41+ words | 38.7 / 14.0% | 42.0 / 14.0% | 46.0 / 15.1% | 67.7 / 35.5% |
| Real turns, every piece accepted | 43.8% | 46.1% | **50.6%** | 64.5% |
| Rejected pieces L1 / L3 / L5 / L6 | 484 / 904 / 167 / 18 | 467 / 849 / 157 / 18 | 326 / 855 / 150 / 45 | |

c19 is better than c17ns on both parts: +9 NLU messages, +132 real-piece occurrences, and +3.5 points on normal text.
Most of the gain is in clause errors (L1 -141). It loses on non-prose (-38) and on 6-10 word pieces (-24), and L6 grows
(+27). Tables: `results-brainvss-c14-brainvss-c17ns-brainvss-c19-spacy-lab.md`, `results-brainvss-c19-rvss-lab-spacy-lab.md`.

## One-judge protocol (2026-12-05)

All verdicts above mix judges (frozen labels, cached Codex verdicts, DeepSeek). `../2026-12-05-one-judge/` re-judges
every circuit of c14, c17ns, c19 and spaCy with DeepSeek alone and the rubric with six label-majority conventions
(`score-v3.mjs --verdicts $SOP_NLU_RUNS/2026-12-05-one-judge/verdicts.jsonl`). One judge: NLU c17ns 94.9%, c19 95.1%,
spaCy 92.1%; real pieces c17ns 74.9%, c19 76.9%, spaCy 85.7%. The order of readers is unchanged; compare readers only
within one protocol.
