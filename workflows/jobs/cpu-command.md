# cpu-command

A command of the owner's tools on the CPU, for the glue between the steps of a workflow (decoding pools, joining verdict files,
scoring). The command text is given whole by the workflow; it is run by bash in soplang-nlu.

## parameters

```json
{"command": {"type": "text", "doc": "the shell command (SOP_NLU_LOCAL_DATA and SOP_NLU_RUNS are set)"}, "memGiB": {"type": "number", "default": 8}, "stallMinutes": {"type": "int", "default": 120},
  "localData": {"type": "path", "default": "../local-data/soplang-nlu", "doc": "the local data folder, SOP_NLU_LOCAL_DATA (this default is the one of lib/local-paths.mjs, relative to the repository root)"},
  "runs": {"type": "path", "default": "../runs/soplang-nlu/eval-results", "doc": "the runs folder, SOP_NLU_RUNS (this default is the one of lib/local-paths.mjs, relative to the repository root)"}}
```

## command

```bash
export SOP_NLU_LOCAL_DATA="$(realpath -m ${localData})" SOP_NLU_RUNS="$(realpath -m ${runs})"
bash -ec ${command}
```

## resources

```json
{"mode": "cpu", "memGiB": "${memGiB}", "stallMinutes": "${stallMinutes}", "priority": "normal", "cwd": "/home/salboaie/work/sopworlds/soplang-nlu"}
```
