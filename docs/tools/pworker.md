[Home](../README.md) › [Reference](../reference/README.md) › pworker, the local work scheduler

# pworker, the local work scheduler

This page: how local-LLM work (generation, judging) and GPU work (training, export) is started, prioritised, paused, stopped and watched on this machine. Kind: Reference.

pworker is [Ploinky Workers](https://github.com/AssistOS-AI/Ploinky-Worker), kept in `external/Ploinky-Worker`
and run with its home at `/home/salboaie/work/sopworlds/.pworker-home`, outside the git repositories. It is a proxy
in front of the Qwen server, with a scheduler of its own. Clients and the coordinator do only two things:
submit work and ask for its status. Nobody pauses processes with signals, and no bash script chains GPU phases.

## Use it as a workflow engine, not as a request proxy

Any multi-step LLM process (write, check, judge, repair, store) is **one pworker workflow job**. Do not write a
script that sends single requests through the proxy and keeps its own state.

| Need | Workflow feature |
| --- | --- |
| Steps per input row | A phase map run once per row (`lib/workflow-jobs.mjs`, `lib/pworker/task.mjs`) |
| Model step | A phase with `tier` (a virtual model: `writer`, `judge`, …) and `template` |
| Program step (checks, parsing, storing) | A phase with `code`: JS statements; `await import("./soplang-nlu/lib/x.mjs")` from the working directory |
| Skip or go back | `this.next("phase")` in code, e.g. back to `write` with the judge's cause; `this.end(value)` |
| Bad model answer | `validate` and `onInvalid` (retry alone, mark unanswerable, or go to a repair phase) |
| Commands (git, dataset tools) | `host` phases |
| State, errors, resume | Per row in the job's `results.jsonl`; a restarted server resumes the open rows |
| Waiting | `pworker job wait ID`: the agent waits for the whole job, never for single requests |

**Batch items into one call.** A phase with `batch: true` and a template whose last part is the item
(`... ${item}`) lets pworker collect several rows that reach the phase together and send them as one array.
The model answers one result per item. Use about **8–10 items per call** (`batching.<tier>.maxItems`), not
hundreds, and let pworker run **4–8 such calls in parallel** per engine. This is the main speed lever: on
2026-12-08 a Devin call took about 11–17 s whatever its size, so one item per call wastes most of it.

If the workflow system lacks something a process needs, add it to Ploinky-Worker generically (with docs and a
test). Do not work around it with an outside script.

## What it never does

- **It never starts or loads a model by itself** (`neverStartModels: true`). The Qwen server belongs to
  `tools/local-llm.sh`, which holds the GPU lock through `tools/gpu-run.sh`; the memory watchdog depends on that
  lock.
- **It starts or stops Qwen only with `tools/local-llm.sh`**: inside a GPU window, or by an explicit safety rule
  (health, memory), with `LOCAL_LLM_PARALLEL=16 LOCAL_LLM_CTX=262144`. It never sends a signal to llama-server.
- **It does not use DeepSeek until the owner allows it.** The host operation `deepseek-judge` (Vibe,
  `< /dev/null`) is configured with `enabled: false`.
- **It keeps nothing durable in `/tmp`.** Jobs, decisions, events and logs are in `.pworker-home/control/` and
  `.pworker-home/logs/`.

## Start it and look at it

```sh
export PWORKER_HOME=/home/salboaie/work/sopworlds/.pworker-home
alias pworker="node /home/salboaie/work/sopworlds/external/Ploinky-Worker/bin/pworker.mjs"
pworker start            # the proxy on http://127.0.0.1:18080
pworker status           # queues, Qwen slots and speed, jobs, GPU scheduler, decisions
pworker events --since 2h
```

## Send a client through it

The local-LLM clients read their base URL from `SOP_LLM_URL`. If that is unset, they use `LOCAL_LLM_URL`, then
`http://127.0.0.1:8090`, so without the variable nothing changes. The shared helper is
`tests/benchmark/local-llm-endpoint.mjs`. It is used by these clients:

- `syntax/local-judge/judge.mjs`;
- `llm-call.mjs` (the `local:` route);
- `semantic-goal/convert-types.mjs`;
- `semantic-goal/local-wire-judge.mjs`.

| Variable | Meaning |
| --- | --- |
| `SOP_LLM_URL` | `http://127.0.0.1:18080/u/qwen` to go through pworker |
| `SOP_LLM_PURPOSE` | What the work is for, e.g. `sop:syntax-judge`; its priority comes from the priorities file |
| `SOP_LLM_PRIORITY` | 1-100 or a class; used only when the file names no priority for the purpose |
| `SOP_LLM_JOB` | A pworker job id: a pause of the job holds these requests; its progress counts them |
| `SOP_LLM_CACHE` | `use`, `strict`, `record` or `off`: pworker's response cache |

Example: a judging run through pworker, counted on a job that can be paused.

```sh
id=$(pworker job register --purpose sop:syntax-judge --name judge-c25 --upstream qwen | jq -r .id)
SOP_LLM_URL=http://127.0.0.1:18080/u/qwen SOP_LLM_PURPOSE=sop:syntax-judge SOP_LLM_JOB=$id \
  node tests/benchmark/syntax/local-judge/judge.mjs in.jsonl --out out.jsonl
pworker job pause $id     # new requests wait in pworker; requests already sent finish
pworker job resume $id
```

The request body passes through unchanged. `logprobs` and `top_logprobs` come back as the server sends them,
and a client's own prompt is never batched with another one.

## Virtual models: the cloud engines

The training loops and benchmarks reach the paid subscriptions (Devin Pro, GitHub Copilot, Google's agent CLI) through
pworker by **model name**: the request goes to the same URL (`SOP_LLM_URL`, e.g. `http://127.0.0.1:18080/u/qwen`) with
`"model": "judge"` and so on. Every answer names the engine(s) that answered in the header `x-pworker-upstream`; clients
record it as the writer or judge, so any engine's verdicts can be spot-checked later.

| Model | Engines in order, and what it does |
| --- | --- |
| `judge` | SWE-2 → Flash → Copilot chat → DeepSeek → Gemini 4 Hydrogen. The first available engine judges; the goals it accepts go to the next available one to confirm; accepted only when both accept. A rejection is final (rewrite queue, never dropped); a goal the second does not confirm is named in `x-pworker-split-items`. Hydrogen (through `agy`) answers only when no other engine can |
| `writer` | Flash → SWE-2 → Copilot chat → DeepSeek. Writes and fixes circuits |
| `writer-strong` | SWE-2 → Flash → Copilot chat → DeepSeek. The one retry after a written answer fails the checks |
| `fast` | Flash → SWE-2 → Copilot chat → DeepSeek. Short answers (questions, yes/no pre-checks) |
| `prefilter` | Copilot code completion (free). Flags likely-wrong goals to order work; never accepts |

How the engines are used:

- **Lanes:** each engine runs 4 requests at once (DeepSeek 2). In `writer`, `writer-strong` and `fast`, work spills from a busy
  Devin engine to the other Devin engine, so both work at once; in `judge` SWE-2 judges and Flash confirms at the same time.
- **Late fallbacks:** Copilot chat (model `mai-code-2-flash`, 1 premium request a call, daily cap 100), DeepSeek (through vibe,
  daily cap 50) and Hydrogen serve only when the engines before them failed or are off, never because those are busy.
- **Failures:** an error moves the request to the next engine; a rate limit or a used-up quota switches the engine off until
  its time is up, and a test call brings it back. A round in which every engine failed is tried again (3 rounds, 30 s apart).
- **Everything off:** after the retry rounds and at most 2 minutes waiting for an engine to return, the request fails with
  `all_engines_down` (naming each engine and why) and its whole job fails at once, so `pworker job wait` returns with exit 1.
  It never falls back to the local Qwen.

## Jobs: the unit agents wait on

A job is a batch of many requests of the same kind that must finish together (a loop, a rewrite queue, a judging batch).
Submit it as a job and wait for the job with one blocking command; never wait on single requests, never poll.

| Command | What it does |
| --- | --- |
| `pworker job run --purpose P [--name N] [--out FILE] -- node script.mjs ...` | Starts the script detached, with `SOP_LLM_JOB` set so its model requests count on the job; log in the job folder; stopped when the job fails |
| `pworker job batch --model judge --in REQ.jsonl --out ANS.jsonl --purpose P [--kind K] [--parallel N]` | pworker sends each request line to the virtual model and writes one answer line each (with the engine); 3 retries per item; resumes from the answers written |
| `pworker job wait ID [ID ...]` or `--all` `[--timeout S]` | Blocks until the jobs end, then prints state, rows done/failed of total, requests, engines used, cost, outputs and log. Exit 0 all completed, 1 a job failed or was cancelled, 4 timeout |
| `pworker job list`, `show ID`, `pause ID`, `resume ID`, `cancel ID` | Watch and steer; progress (done, failed, total) shows in `pworker status` |

Jobs of a few requests need none of this. Generic reference:
[Ploinky-Worker docs/jobs.md](../../../external/Ploinky-Worker/docs/jobs.md).

Each engine also has health checks, canaries (known-answer goal checks) and automatic switch-off on errors.
`pworker status` shows the lanes and the use of each virtual model per engine. Design and fields:
[Ploinky-Worker docs/cli-upstreams.md](../../../external/Ploinky-Worker/docs/cli-upstreams.md). Measurements:
[engine screen](../results/2026-12-08-engine-screen/README.md).

## Priorities

[workflows/priorities.md](../../workflows/priorities.md) is the one place that says what goes first. Every piece
of work has a priority from 1 to 100:

| Class | Priority |
| --- | --- |
| background | 20 |
| low | 40 |
| normal | 60 |
| high | 80 |
| interactive | 100 |

The file gives priorities per purpose (`sop:check*` interactive, judging 60, data generation background), per job
kind (training 50) and per workflow, with optional deadlines. The rules (base, deadline, aging, order, Qwen slot
caps, background, GPU window) are written in that file.

To change a priority now: `pworker priority job-… 70` or `pworker priority gpu-… high`. The change is logged with
who made it and when. Queued requests are re-ranked at once, and the next GPU decision uses the new value.

## GPU jobs and workflows

A job kind is a Markdown file in [workflows/jobs/](../../workflows/jobs/). It declares:

- the command and its typed parameters;
- the inputs;
- the resources: exclusive, shared or CPU, the memory need, the progress pattern and the stall timeout;
- the outputs and the end checks.

To add a kind, add a file. A workflow chains steps of these kinds with decision steps. The first one is
[workflows/evaluate-brainvss.md](../../workflows/evaluate-brainvss.md), which does what
`$SOP_NLU_RUNS/2026-12-07-c24/evaluate-c24.sh` did.

| Kind | What it runs |
| --- | --- |
| `brainvss-train` | A brainVSS training script (`train-c24.sh` style); exclusive, in a GPU window |
| `brainvss-export-slim` | `export-slim.py` (CPU) |
| `selector-fit`, `chooser-fit` | The first-reading selector and the ensemble chooser (CPU) |
| `segmenter-links-train` | `segmenter.py train-links` (GPU, exclusive) |
| `official-v3-read` | The official v3 read, 12 CPU shards |
| `syntax-hybrid-judge` | The owner's judging scheme (`hybrid-judge.sh`) through pworker |
| `cpu-command` | Glue between steps |

```sh
cd soplang-nlu
pworker gpu-job plan --workflow workflows/evaluate-brainvss.md --kinds workflows/jobs --name evaluate-c25 --param tag=c25 ...
pworker gpu-job submit ...same...
pworker wait gpu-…        # 0 done, 1 failed, 2 cancelled, 3 stalled, 4 timeout
```

`plan` is a dry run. For each step it prints the command, the memory need, the effective priority, and the rule
that would decide it now.

## The judging workflow

[workflows/syntax-judge.md](../../workflows/syntax-judge.md) is the owner's judging scheme as one pworker task:

1. A pair that equals a label or a variant, or that already has a verdict, needs no LLM.
2. Every other pair goes to the local Qwen judge. When Qwen accepts, the acceptance stands.
3. Only Qwen's rejections go once to DeepSeek; DeepSeek's acceptances become L10 variants.
4. The verdicts go to the verdict store, `webmeet-dataset/syntax/verdicts/`, through `verdicts.mjs`.
   `--dry-run` writes nothing.

## What the scheduler decides on its own

Every 15 s it measures MemAvailable, disk free, GPU use, and Qwen's `/health`, `/slots` and `/metrics`. Each
decision goes to `pworker gpu-job decisions`, with the rule that fired:

| Rule | Decision |
| --- | --- |
| memory.ladder | Under memory pressure, one rung per tick: pause background LLM jobs, halve concurrency, stop the lowest GPU job, and finally stop Qwen. `memory-watchdog.sh` stays the last guard. |
| qwen.health | Restart Qwen with `local-llm.sh` when its health has failed for a minute and no other GPU job holds the lock |
| concurrency | How many requests pworker sends to Qwen at once (1 to 16), learned from Qwen's own output in tokens/s. It tries levels up and down and keeps the lowest level that gives the most output. The table survives restarts (`pworker status` shows it) and starts again when Qwen's slots, context or model change. Low memory lowers it first. |
| concurrency.lowcap | Work below normal uses every slot that normal or higher work does not need, as long as that work's own measured speed (tokens/s per request, from each answer) stays at or above its target (half of the best learned speed). Below the target, work below normal gets 2 fewer slots per window; back at the target, it gets every slot the higher work does not need at once |
| concurrency.latency | When the low work is already at its minimum and high or interactive work is slow, the level drops by one |
| admit.* | Start a CPU or shared GPU step only when memory and disk leave the margin |
| window.* | Stop Qwen for an exclusive step only when the step outranks the pending LLM work (direct clients count as 60), or the LLM work was idle 20 minutes |
| step.stall | Stop a step with no progress within its stall timeout, and leave a notice |

---

Next: [Priorities of local-LLM and GPU work](../../workflows/priorities.md) · Up: [Reference](../reference/README.md)

## Background filler

When nothing trains, the machine judges our own readings at background priority (owner 2026-12-07):
`workflows/scripts/background-v4-loop.sh [passes] [shards]`, submitted as a `cpu-command` job with `--priority background`.
Each pass is one official v4 run on a fresh 10% draw (6 CPU shards so the CPU stays shared; local Qwen through pworker at
background priority; DeepSeek only for Qwen's rejections, at most $2), then its own paths are committed. Every pass adds
judged circuits to the dataset, so later runs need fewer LLM calls. Higher-priority work takes the Qwen slots first.

## Semantic-goal training workflows

The training rows of the semantic-goal heads (judging our own outputs, owner 2026-12-07) are made by
`tests/benchmark/semantic-goal/train-flow.mjs`, run by `workflows/scripts/semantic-train-loop.sh`. Its LLM part is two
pworker workflows, run in the pworker library inside the driver:

| Workflow | One task per | Phases |
| --- | --- | --- |
| [sg-goal.md](../../workflows/pworker/sg-goal.md) | row (its goal circuits) | judge, record, rewrite, check, rewrite again, check, judge the rewrite, record |
| [sg-reference.md](../../workflows/pworker/sg-reference.md) | reference decision | where, right, record, choose forward, choose reversed, agree |

- Model phases are batched phases with compact line answers (`calibrate` format `lines`): many requests in one call,
  one line each (`ok | wrong q1:reference`, `outside`, `yes`, `3`). pworker chooses the size of each phase itself.
- Each model phase has a `validate` block: a closed set of answers; an invalid answer is asked again, then alone.
- Host phases (`sg.*`) are the driver's own runner (flow/engine.mjs): verdicts to the store, our checkers.
- The instructions are included from `$SOP_NLU_LOCAL_DATA/semantic-goal/train-flow/prompts/<kind>.txt`, written by
  `flow/packs.mjs` from the judge rules and the form, so the workflows always use the current rules.
- Purposes `sop:semantic-train-goal` and `sop:semantic-train-ref` (fair share is per purpose), priority low.
- The brainVSS reading runs in chunks of 10 rows on 6 CPU processes; each chunk goes to the workflows when it is
  read, and the next batch is read while this one is judged.
- `flow/compare-flow.mjs` compares the flow with the earlier pipeline on rows it already judged (nothing written).
