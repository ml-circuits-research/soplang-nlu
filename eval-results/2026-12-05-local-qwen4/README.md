# Local Qwen4-35B-A3B as a free syntax judge (2026-12-05)

The question: can a local model judge or write training data with no usage limit? The model is Qwen4-35B-A3B,
a 35B mixture-of-experts model with 3B parameters active per token. It is the 4-bit Q4_K_M quantization and runs under
llama.cpp on the GB10. The owner approved the download on 2026-12-05, on one condition: memory use must stay fixed.

**Result.** Memory stays fixed: 35 GB while the server runs, and all of it comes back when the server stops. The
model is fast with thinking off: 50 circuits in about 25 s with the holistic judge (one verdict per circuit). It is
a weak judge, though. With the holistic prompt, Codex and Qwen4 agree on 57 of 100 written circuits and on 70 of
100 spaCy circuits. In the hand-held method (seven narrow questions, then the union of their flags), Qwen4 catches
almost every Codex rejection (48/50, 47/50). But it also rejects 36 of 50 circuits that Codex accepts. Thinking
mode costs about 70 times the time for +2 agreement.

## Setup

| What | Where |
| --- | --- |
| llama.cpp v1.1.1 (tag of 2026-12-04, commit 1579b02), CUDA 13.0 build for compute 12.1 | `~/work/sopworlds/local-llm/llama.cpp/` (outside the repos, owner instruction) |
| Weights: `ggml-org/Qwen4-35B-A3B-GGUF` Q4_K_M, 3 shards, 32.9 GB, Apache-2.0 | `~/work/sopworlds/local-llm/models/qwen4-35b-a3b/` (SHA-256 checked) |
| MTP head (multi-token prediction) for speculative decoding: `mtp-Qwen4-35B-A3B-Q4_0.gguf`, 1.1 GB | same folder |
| Start, stop, status | `tools/local-llm.sh` (documented in `tools/README.md`) |
| Calling the server from scripts | route `local:qwen4-35b-a3b` of `tests/benchmark/llm-call.mjs` |

Why this repo: `ggml-org/Qwen4-35B-A3B-GGUF` is the current conversion; `-GGUF-old` is the earlier one. ollama
0.24.0 had no Qwen4 model, so it was not used and its server was stopped.

Server settings: listens on 127.0.0.1:8090 only, context 32,768 tokens, one slot, all layers on the GPU,
flash attention. The host prompt cache is off (`--cache-ram 0`). Context checkpoints are capped at 8
(`--ctx-checkpoints 8`); they save the state of the recurrent layers, the 3 of every 4 layers that are not
attention. MTP speculative decoding is on, with up to 3 drafted tokens. The 20B per-layer n-gram table is read
from disk on demand (`--lazy-mode auto`), so it shows up as page cache. The server runs under `tools/gpu-run.sh`, so
it holds the GPU lock while it runs and the memory watchdog can stop it.

## Memory (`results/memory.tsv`, one sample every 5 s)

| Moment | Server RSS (MB) | GPU memory of the server (MB) | System "used" (MB) |
| --- | --- | --- | --- |
| Before start | - | - | 6,352 |
| Just loaded (load takes 23 s) | 12,444 | 22,072 | 41,268 |
| After the 200-request load test | 13,049 | 22,178 | 42,167 |
| After 2.5 h of judging (16k-token prompts, thinking runs filling the full 32k) | 13,066 to 13,205, changing with each request | 22,211 | 40,513 |
| After stop | - | - | 5,981 |

The memory is flat. GPU memory stays at 22.2 GB. After warm-up, the server's RSS (its resident host memory) moves
between 13.07 and 13.21 GB within each request: a checkpoint is made, then freed. It does not climb over time.
Stopping the server gives all the memory back: `MemAvailable` (memory the system can still give out) was 116.1 GB
before start and 116.5 GB after stop.

Load test: 200 requests one after another, thinking off, about 100 output tokens each. All 200 succeeded, in 357 s.
Median generation speed was 62 tokens/s. The MTP head's drafted tokens were accepted 31% of the time.

## Speed

| Mode | Prompt processing | Generation | Time per 50 circuits |
| --- | --- | --- | --- |
| Holistic, thinking off, 25 rows per call (about 16k prompt tokens) | 1,900 tokens/s | 60-65 tokens/s | about 25 s |
| Hand-held, thinking off, 7 questions | 1,900 tokens/s | 78-90 tokens/s | about 106 s (written), 115 s (spaCy) |
| Holistic, thinking low, 5 rows per call | 1,970 tokens/s | 63 tokens/s | about 28 min (about 10k thinking tokens per 5 rows) |
| Holistic, thinking high, 25 rows per call | - | 63-70 tokens/s | no answer: the thinking filled the 32k context in every call |

## Agreement with Codex (calibration sets of `../2026-12-05-deepseek-decomposed/`)

There are 100 circuits per set, 50 rejected by Codex and 50 accepted by Codex. "Catches" counts Codex rejections
that Qwen4 also rejects. "False rejects" counts Codex acceptances that Qwen4 rejects.

| Method | Written set: catches, false rejects, agreement | spaCy set: catches, false rejects, agreement |
| --- | --- | --- |
| Qwen4 holistic, thinking off | 16/50, 9/50, 57/100 | 26/50, 6/50, 70/100 |
| Qwen4 holistic, thinking low (5 rows per call) | 13/50, 4/50, 59/100 | not run (about 1 h) |
| Qwen4 hand-held, union of 7 questions, thinking off | 48/50, 36/50, 62/100 | 47/50, 36/50, 61/100 |
| For comparison, DeepSeek Flash holistic (`deepseek_grade`) | 6/50, 0/50, 56/100 | 36/50, 1/50, 85/100 |
| For comparison, DeepSeek Flash hand-held, union | 40/50, 22/50, 68/100 | 44/50, 18/50, 76/100 |

Agreement per hand-held question (written set; the spaCy set is similar). The best single questions are modwords
(65), coords (62) and ties (61), where Qwen4 matches or beats DeepSeek. heads and ties reject the most circuits
Codex accepts (15-16 of 50). Details: `node scripts/score.mjs <set> <result names> [--show]`.

**Format.** With thinking off, the holistic answers often leave out the `R` and give only the grade:
`<n>\tL3\t...`, or `<n>\tL8` for an accepted circuit. The original parser treated those rows as unanswered (11
of 100 written rows, 23 of 100 spaCy rows), and an unanswered row counts as accepted. `scripts/holistic.mjs` here
reads a bare L1-L7 as a rejection and a bare L8-L10 as an acceptance. The table above uses that reading.

## Files

| File | What |
| --- | --- |
| `scripts/lib.mjs`, `holistic.mjs`, `handheld.mjs`, `score.mjs` | copied from `../2026-12-05-deepseek-decomposed/scripts/`; changes: the `local:` route is allowed, the ledger keeps the server timings, and holistic reads bare grades |
| `scripts/loadtest.mjs`, `scripts/mem-sample.sh` | load test and memory sampler |
| `calib-written.jsonl`, `calib-spacy.jsonl` | copies of the calibration sets, with the Codex verdicts |
| `raw/<method>/batch-*.prompt.txt`, `.answer.txt`, `raw/ledger-other.jsonl` | every prompt and answer; tokens, seconds and server timings for each call |
| `results/*.json`, `results/loadtest-none.jsonl`, `results/memory.tsv` | verdicts per method, load test, memory samples |

## Problems and notes

- Thinking mode does not fit 25 rows in the fixed 32k context. Qwen4 thinks for 600-2,000 tokens per circuit.
  The two "high" runs (about 70 min) gave nothing, and their result files show 100 unanswered rows. Use thinking
  off, or 5 rows per call with effort `low`. Raising the context would change the fixed memory load.
- The server's CORS setting allows any origin. Any web page open on this machine could send requests to
  127.0.0.1:8090 while the server runs. No API key is set, because the server is reachable only from this machine.
- Another agent (qa-formaliser, commit 71a394c) used the server at about 07:30, while these tests ran. The
  per-call timings in the ledger come from the server itself, so they do not count time spent waiting in the queue.
- The memory watchdog (`soplang-memwatch`) was not running when this work started. It was started as
  `tools/README.md` describes.
