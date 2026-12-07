# Speed of brainVSS and combVSS (plan step 11), 2026-12-06/07

Plan step 11 asks for brainVSS and combVSS to run at least 4 times faster, with the same output. It also suggests
profiling the brainVSS worker first. This page reports that profile, the changes made, the parity check and the speed
before and after. It is a Reference page (a measurement log).

**Result in one line:** the output stays the same (1,120 of 1,120 texts give the same circuits for both readers, and 400
of 400 worker answers are equal bit for bit). The cost of the greedy reading is almost gone (a reading kept as the first
choice when no beam is used; worker time per text: 993 → 137 ms mean). The whole reply is only **1.1-1.2 times faster**,
because 99% of the time now goes to the beam decode (the search that keeps 8 candidate readings). **The 4x target is not
reached with identical output.** The opt-in shortcut (lazyBeam) halves the median time, but it changes 19 of the 1,120
readings and loses 2 known-accepted ones, so it stays off.

## Short names

| Name | Meaning |
| --- | --- |
| brainVSS | the neural reader (E1 model c22, the installed version) with the first-reading selector, the model that ranks the candidate readings |
| combVSS | brainVSS plus rVSS (the second reader) and the ensemble chooser, the model that picks one reading from both pools |
| greedy | the reading built with one candidate at a time (beam 1, branch 3) |
| beam | the search that keeps 8 candidate readings (n-best 8, branch 4) |
| model call | one `Reader.run()`: one pass of the E1 network over a batch of contexts (one context per decision being scored) |
| context | everything one decision of the reader looks at, as a set of tensors |
| parity | identical circuits on the same texts, text by text |

## Conditions

| Item | Value |
| --- | --- |
| Machine | 20 ARM cores (10 Cortex-X925 + 10 Cortex-A725), shared with an overnight evaluation and a 10-shard scorer. Load average 28-54 throughout, so the machine was 1.5-2.7 times oversubscribed |
| Threads | one per worker (`OMP_NUM_THREADS=1`), CPU only; at most 4 cores used for these measurements |
| Models | pinned (read-only) from the main checkout: brainVSS `v20-ka-c22-slim`, rVSS `vsa2k2hmm-d22seg-e1` (`env.sh`) |
| Texts (`texts.mjs` → `texts.jsonl`) | 120 texts of the speed set (every 50th official v3 text, as eval-results/2026-12-06-ensemble-c22), 500 NLU-like dev texts (reranker dev split, every 4th), 500 real-segment dev pieces (eval-results/2026-12-04-real-segments-dev); no evaluation texts |
| Path | `lib/reader.mjs` createReader, as in the official benchmark (long and short piece cuts on), one reading |

Because of the load, absolute times are about 2 to 2.5 times the official v4 figures (brainVSS 725 ms, combVSS 792 ms
median). Runs made at different moments are not comparable: the load changed a lot during the night. The fair
comparison is the **worker replay**. It sends the same recorded requests through the old and the new worker, both
running at the same moment (`replay.py`).

## Profile before (where the time goes)

The profile is cProfile over 150 recorded worker requests (55 texts of the speed set, 148.6 s in total), plus the
model-call counts from `scratch/variants.py` and `scratch/rows.py`.

| Part | Share of the time |
| --- | ---: |
| Decode (greedy + beam readings) | 95.4% |
| — model calls (`Reader.run`: E1's route book, gate memories, stack gates) | 69.6% |
| — of which the key-value memory lookups (numpy products against 2,048 × 256 tables) | 28.9% |
| — building contexts (`ctx`) | 7.3% |
| — hashing contexts for the message cache (`ctx_key`) | 6.4% |
| — the rest of the search loop in Python (hypothesis copies, closes, opens) | about 12% |
| — per-message tables (`prepare`: word stars, kinds, word-role channel) | 1.5% |
| Selector extras: syntacticSegmenter scores, star cosines, their lazy loading | 4.6% |
| Node side (replay of moves to circuits, checks), inter-process messages, JSON | under 1% (not visible next to the worker) |

The model-call counts explain the cost:

| Measure | Value |
| --- | ---: |
| Model calls per text (greedy + beam) | 118 |
| Contexts scored per text | 246 |
| Calls with a single context | 68% of all calls, 7-13 ms each |
| Cost of one call with one context, when repeated with the tables already in cache | 10-13 ms (so the cost is a fixed cost per call, about 300 small tensor operations on 1,024-wide complex vectors, not memory traffic) |
| Greedy contexts that the beam also scores | 442 of 442 (all of them) |

The search is sequential: each decision needs the previous one's result. The beam already puts the requests of its 8
candidates into one call per round (decode.py `--fast`). So the number of calls per text is set by the length of the
chain of decisions, not by the number of candidates.

## What changed (default, output identical)

| Change | Where | Effect |
| --- | --- | --- |
| The worker decodes the beam first, then greedy from the beam's cache of scored contexts and the same per-message tables (`Reader.read(reuse=True)`). Greedy's contexts are all among the beam's, so greedy needs almost no model calls | `strategies/brainvss/worker.py`, `e1/decode.py` | greedy 993 → 137 ms mean, 594 → 57 ms median per text (worker, same load); model calls per text 118 → 79 |
| The selector's syntacticSegmenter is the reader's own copy when the selector's folder is the model's folder (segmenter "."): `model.pt` is not loaded a second time | `worker.py` | one copy in memory (about 19 MB less), no second 48 MB load at the first text |
| The worker loads the segmenter and the star space at start (`--preload`, sent by `index.mjs`), not at the first text | `worker.py`, `index.mjs` | first text after start 896 → 462 ms (brainVSS) |
| A failed reading retried with `--end-gather` keeps the message's cache | `worker.py` | small |

The cache change only moves where a context is scored (inside a beam call instead of a greedy call). The rules for a
decision do not change. In principle this can change float rounding, but here every answer stayed equal bit for bit
(below).

### Tried and dropped

| Idea | Result |
| --- | --- |
| Prefetch: while one hypothesis waits for the model, also score the open-gate contexts of the hypotheses still queued in its step | calls per text 118 → 117: the queue is almost never non-empty at a model call; code removed |
| Per-row matrix-vector products instead of small matrix products in the memories | the memories are not the fixed cost (see the cost of a call with the tables in cache); not kept |
| Plan item (c), one syntacticSegmenter shared across processes for rVSS and brainVSS | inside the brainVSS worker it is now one copy (above). rVSS's own copy is in another process, and it is a different checkpoint (d22seg); sharing it would need one process for both readers, not done |

## Opt-in shortcut (behaviour-changing, off by default)

`SOP_NLU_BRAINVSS_LAZY_BEAM=1` (combVSS only; plan item a, "beam only when needed"): brainVSS first decodes greedy only.
If rVSS's first reading has the same core (the same circuit without wire names), that reading is the answer and the beam
is skipped. Otherwise the beam is decoded from the same worker cache.

| Measure (1,120 texts) | Value |
| --- | ---: |
| Readings that change against default combVSS | 19 (1.7%) |
| Changed readings with earlier verdicts for both versions (by text and core) | 6: 4 keep their grade, 2 go from accepted (L8) to rejected (L3, L4), 0 improve |
| Median time per text, at the time of the run | 961 ms against 1,906 ms for default combVSS (2.0 times faster; long texts gain nothing) |

Verdict: it loses known-accepted readings and gains none, so it stays off. The beam often finds a better reading
even when both readers' first readings agree.

## Speed after

**Worker replay, same moment, same requests** (the first 400 recorded worker requests of each reader, about 130 texts of
the speed set; `runs/replay-*.txt`). This is the fair comparison:

| Reader | Part | Before mean / median ms | After mean / median ms |
| --- | --- | ---: | ---: |
| brainVSS | greedy + beam, per text | 5,010 / 2,752 | 4,501 / 2,275 (1.11 / 1.21x) |
| brainVSS | of which greedy | 993 / 594 | 137 / 57 |
| brainVSS | of which beam | 4,016 / 2,134 | 4,362 / 2,206 (same work; the difference is the load) |
| combVSS (its brainVSS worker) | greedy + beam, per text | 5,374 / 3,171 | 4,652 / 2,566 (1.16 / 1.24x) |
| both | segmenter scores, star cosines | 14-24 / 8-19 | the same |

**End to end on the 1,120 texts** (`bench.mjs`, `compare.mjs`; the runs before and after were made at different
moments of the night, so the load differed; the speed set's combVSS row was slower only because of that):

| Reader | Texts | Before median / mean / p90 ms | After median / mean / p90 ms |
| --- | --- | ---: | ---: |
| brainVSS | all 1,120 | 1,754 / 3,621 / 8,438 | 1,428 / 3,298 / 8,071 |
| brainVSS | short (20 words or fewer, 956) | 1,370 / 2,356 / 5,508 | 1,122 / 2,075 / 5,295 |
| brainVSS | long (over 20 words, 164) | 7,925 / 10,995 / 20,482 | 7,299 / 10,429 / 20,288 |
| combVSS | all 1,120 | 1,981 / 3,888 / 8,715 | 1,906 / 4,039 / 9,120 |
| combVSS | short (956) | 1,525 / 2,553 / 5,746 | 1,389 / 2,569 / 6,226 |
| combVSS | long (164) | 8,154 / 11,671 / 22,676 | 8,757 / 12,605 / 24,575 |

**Cold start** (`bench.mjs`: opening the reader, then the first text):

| Reader | Before: open / first text ms | After: open / first text ms |
| --- | ---: | ---: |
| brainVSS | 2,377 / 896 | 1,573 / 462 |
| combVSS | 5,072 / 1,472 | 10,579 / 2,456 (another moment, with the load average above 50; the worker load itself is about 0.4 s in both, `ms_load_worker`) |

## Parity

| Check | Result |
| --- | --- |
| brainVSS, circuits of 1,120 texts (120 speed + 500 NLU-like + 500 real pieces) | 1,120 of 1,120 the same |
| combVSS, circuits of the same 1,120 texts | 1,120 of 1,120 the same |
| Spot-check on c23 (installed 2026-12-07, `v20-ka-c23-slim`): combVSS, 240 NLU-like dev texts, old and new code at the same moment (`runs/c23-*`) | 240 of 240 the same |
| Worker answers (moves, log probabilities, selector scores) for 400 + 400 recorded requests | 400 of 400 and 400 of 400 equal bit for bit |

## Why 4x was not reached, and what would

The beam decode is 99% of the worker time. Its cost is about 79 model calls per text, at a fixed cost of 7-13 ms each on
this loaded machine. The calls cannot be merged without changing the search, because each decision waits for the one
before it. A call is slow because of about 300 small tensor operations, each with its own overhead. Options, none of
which keeps the output identical by construction:

| Option | Expected | Cost to output |
| --- | --- | --- |
| Fuse a call's operations (a hand-written or compiled kernel for `E1.core` at reading time, real arithmetic in place of complex) | 3-5x on the fixed cost of a call | float rounding only; parity to be checked as here |
| Smaller beam or branch (for example beam 4) for short replies | about 2x | changes readings: measure with verdicts |
| Run the reader on the GPU (plan item e) | large | none in principle; not now (owner) |
| lazyBeam (above) | 2x median | loses accepted readings: off |

The next exact step is the first one: rewrite `E1.core` for reading as a few large real-valued products with the tables
pre-arranged, and check it against this parity set.

## Files

| File | What |
| --- | --- |
| `texts.mjs`, `texts.jsonl` | the 1,120 fixed texts |
| `bench.mjs` | time and circuits per text through createReader |
| `compare.mjs` | parity and speed tables of two bench outputs |
| `replay.py` | recorded worker requests through a worker, timed by type, answers saved |
| `lazy-verdicts.mjs` | earlier verdicts of the readings that lazyBeam changes |
| `env.sh` | the pinned model folders |
| `runs/` | the bench outputs and logs (base, after, lazy) and the replay results |
| `scratch/` | profiling scripts (`variants.py`, `rows.py`, `oneprof.py`, `hot.py`, `batchinv.py`) |

## Cold start re-measured on a quiet machine (2026-12-07 07:55, load average 1.1, model c23)

The night's combVSS cold start (10,579 ms open) was measured under a load average above 50. Re-measured with no other
CPU work, two runs each (`open()`, then two short texts):

| Reader | Open / first text / second text (ms) |
| --- | --- |
| brainVSS | 1,027 / 626 / 307 and 1,094 / 590 / 291 |
| combVSS | 2,294 / 732 / 317 and 2,203 / 677 / 327 |

combVSS opens in about 2.2 s (5.1 s before the change, under load), so the night's figure was the load, not a
regression. A short text takes about 0.3 s once the reader is warm.
