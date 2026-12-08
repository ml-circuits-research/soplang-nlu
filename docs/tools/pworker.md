[Home](../README.md) › [Reference](../reference/README.md) › pworker in this project

# pworker in this project

This page: only what is specific to soplang-nlu. Kind: Reference. How to use pworker (workflow jobs, batched model
phases, jobs, priorities, GPU jobs): **[Ploinky-Worker: Using pworker as a workflow engine](../../../external/Ploinky-Worker/docs/workflows.md)**
and its [README](../../../external/Ploinky-Worker/README.md).

LLM data processes run as pworker workflow jobs with batched model phases, never as scripts that send single requests.

## Where things are

| What | Where |
| --- | --- |
| pworker | `external/Ploinky-Worker`; `node external/Ploinky-Worker/bin/pworker.mjs` |
| Home (configuration, jobs, logs) | `PWORKER_HOME=/home/salboaie/work/sopworlds/.pworker-home`, outside the repositories |
| Purposes and priorities | [workflows/priorities.md](../../workflows/priorities.md) |
| Clients through the proxy | `SOP_LLM_URL=http://127.0.0.1:18080/u/qwen`, `SOP_LLM_PURPOSE`, `SOP_LLM_JOB` (`tests/benchmark/local-llm-endpoint.mjs`) |

## Our workflow files

| File | What it is |
| --- | --- |
| [pipeline.mjs](../../tests/benchmark/semantic-goal/pipeline.mjs) + [pworker/sg-goal.md](../../workflows/pworker/sg-goal.md) | The semantic-goal data pipeline: read, check, judge, repair wrong wires (fork/join), hard-case judge, store; `pipeline.mjs submit --rows N --source train\|fresh` |
| [syntax-judge.md](../../workflows/syntax-judge.md) | The judging scheme for syntax circuits as one task |
| [evaluate-brainvss.md](../../workflows/evaluate-brainvss.md) | A GPU workflow: evaluates a trained brainVSS run against the earlier one |
| [pworker/sg-goal.md](../../workflows/pworker/sg-goal.md) | Semantic-goal training: one row's goal circuits, judged and rewritten |
| [pworker/sg-reference.md](../../workflows/pworker/sg-reference.md) | Semantic-goal training: one reference decision |
| [pworker/sg-ask.md](../../workflows/pworker/sg-ask.md) | Semantic-goal training: the asking route for what the rules left open |
| [scripts/](../../workflows/scripts/) | Drivers: `background-v4-loop.sh` (background judging of fresh draws when nothing trains, a `cpu-command` job at background priority), `semantic-train-loop.sh` (runs `train-flow.mjs`, which uses the `sg-*` workflows) |
| [jobs/](../../workflows/jobs/) | GPU and CPU job kinds: brainVSS train and export, selector and chooser fits, segmenter training, official read, hybrid judge, `cpu-command` |

## Virtual models we use

| Model | Use |
| --- | --- |
| `judge` | One verdict, final; a rejected goal goes to the rewrite queue, never dropped |
| `writer` | Writes and fixes circuits |
| `writer-strong` | The retry after a written answer fails the checks |
| `fast` | Short answers (questions, yes/no pre-checks) |
| `prefilter` | Copilot code completion (free); flags likely-wrong items to order work, never accepts |

The engines behind each model are in the home's `config.json`; `pworker status` shows them.

## Safety rules of this machine

- **pworker never starts Qwen** (`neverStartModels: true`). Only `tools/local-llm.sh` starts or stops it, holding the
  GPU lock through `tools/gpu-run.sh`, inside a GPU window or by a safety rule. No signals to llama-server.
- **GPU jobs** only through pworker (or `tools/gpu-run.sh`), one at a time; nothing durable in `/tmp`.
- **Devin** runs in permission mode `normal` (warm ACP processes: every permission request refused), with no tools
  asked for. **Copilot** runs with every tool off and never with `--allow-all*`; Copilot chat is a late fallback
  capped at 100 calls a day (premium requests); Copilot completion is free.
- **DeepSeek** (through vibe) is a late fallback only; the host operation `deepseek-judge` stays disabled. Qwen is
  not an engine of the virtual models.

---

Next: [Priorities of local-LLM and GPU work](../../workflows/priorities.md) · Up: [Reference](../reference/README.md)
