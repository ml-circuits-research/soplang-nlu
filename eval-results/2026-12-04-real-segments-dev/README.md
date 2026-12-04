# Dev set of real segments (2026-12-04)

A small fixed set that measures a syntax reader on **real user text** quickly: 677 segments (sentences, list items and similar pieces) cut from real user turns of WildChat, OpenAssistant oasst2 and GSM8K (training split of the real-turn pool of webmeet-dataset). It is the calibration sample of webmeet-dataset `tools/real-turns/route-segments.mjs sample`, frozen: these texts are left out of the training export `syntactic/general/real-segments/`.

## Classes

Each segment has a class from comparing the circuits of two readers, spaCy and rVSS, by their core (the form the benchmark compares, `coreOf` of `lib/syntax.mjs`).

| Class | Meaning, and segments here |
| --- | --- |
| agree | Both readers wrote a valid circuit with the same core. 100 per source. |
| differ | Both valid, different cores. 100 per source. |
| one | Only one reader wrote a valid circuit. 37 gsm8k, 20 oasst2, 20 wildchat. |

The classes are drawn evenly, not in their pool shares, so the plain share of accepted segments here is not the reader's rate on real text. `score.mjs` weights each class by its share per source in the pool ([weights.json](weights.json), from `route-segments.mjs stats` over the pool files read so far: 34,535 segments, of which 35% agree, 64% differ, 1% one) and the sources by their pool size. Refresh the weights with `node score.mjs weights` when more of the pool is read.

## Files

| File | Contents |
| --- | --- |
| `segments.csv` | n, text, source, class |
| `verdicts.jsonl` | Every judged circuit: text, core, sop, grade, note, which reader wrote it, judge and batch. Keyed by text and core, never by file and row. |
| `readings/<reader>.jsonl` | Each reader's circuit of every segment (`{text, sop}`; brainVSS also `n`, `error`). |
| `results-<reader>.json` | The table and estimate of the last scoring. |
| `score.mjs` | Scores readings, writes the circuits not judged yet as a packet, merges the judge's verdicts. |
| `build.mjs` | Made `segments.csv`, `verdicts.jsonl` and the spaCy and rVSS readings from the calibration packets (run once). |

Grades: L8, L9 and L10 accept a circuit; L1 to L6 reject it with the kind of error. The judge is Codex `gpt-6.2-sol`, medium effort, in the verdict mode of `tests/benchmark/syntax/codex/judge-batch.mjs` (the rules of `tests/benchmark/syntax/rules.md`). A reading that is missing or fails `validateSyntax` counts as rejected.

## Score a reader

From the webmeet-dataset checkout (the reading uses the CPU; use at most 2 processes on a loaded machine):

```sh
D=../soplang-nlu/eval-results/2026-12-04-real-segments-dev
for i in 0 1; do node tools/real-turns/read-segments.mjs brainvss $i/2 $D/segments.csv $D/readings/new.jsonl & done; wait
cat $D/readings/new.*-of-2.jsonl > $D/readings/new.jsonl    # order does not matter: keyed by text
node $D/score.mjs $D/readings/new.jsonl --packet imported/_work/real-segments-v1/dev-new
sh tools/real-turns/judge-labels.sh 3 imported/_work/real-segments-v1/dev-new
node $D/score.mjs merge imported/_work/real-segments-v1/dev-new --name new
node $D/score.mjs $D/readings/new.jsonl --out $D/results-new.json
```

`SOP_NLU_BRAINVSS_MODEL` chooses another brainVSS model. Only circuits with a new core need the judge; a reader close to the others needs few verdicts.

## Results

brainVSS: the installed model `v11-ka-c9-slim`, one reading, on the CPU; its 314 circuits with a core not judged before were judged on 2026-12-04 (64 accepted). spaCy and rVSS: their readings in the pool, judged in the calibration.

| Reader | Accepted segments, weighted estimate over the pool (plain share of the 677) |
| --- | --- |
| spaCy | 75.8% (537 of 677) |
| brainVSS v11-ka-c9-slim | 52.5% (390 of 677) |
| rVSS | 49.5% (377 of 677) |

Per source, weighted by class shares (brainVSS / spaCy / rVSS):

| Source | brainVSS / spaCy / rVSS |
| --- | --- |
| gsm8k | 57.0% / 83.9% / 54.8% |
| oasst2 | 67.3% / 82.2% / 68.6% |
| wildchat | 45.8% / 68.4% / 41.3% |

Per class, all sources (brainVSS / spaCy / rVSS):

| Class | brainVSS / spaCy / rVSS |
| --- | --- |
| agree (300) | 246 / 285 / 285 |
| differ (300) | 125 / 205 / 92 |
| one (77) | 19 / 47 / 0 |

brainVSS loses most on the segments where spaCy and rVSS agree (82% against their 95%): those are the labels the training export gives by agreement. WildChat is the hardest source for every reader. The weighted total leans on GSM8K, which is 38% of the segments read so far; it moves when the whole pool is read and the weights are refreshed.
