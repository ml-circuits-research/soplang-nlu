# brainvss-train

Trains one brainVSS model with the run's own training script (for example `$SOP_NLU_RUNS/2026-12-07-c24/train-c24.sh`, which
runs `tools/gpu-run.sh` itself and writes its progress to `$SOP_NLU_LOCAL_DATA/brainvss/e1/runs/<run>.log`). The script refuses to
start while another program computes on the GPU, so this kind is exclusive: the scheduler runs it in a GPU window (the local
Qwen server stopped). PyTorch is capped at 0.4 of the device by gpu-run.sh (about 48 GiB on this machine).

## parameters

```json
{
  "script": {"type": "path", "doc": "the run's training script, relative to soplang-nlu"},
  "run": {"type": "name", "doc": "the run name, e.g. v24-ka-c24 (its folder under $SOP_NLU_LOCAL_DATA/brainvss/e1/runs)"},
  "snapshot": {"type": "name", "doc": "the commit whose code snapshot trains (SNAPC)"},
  "localData": {"type": "path", "default": "../local-data/soplang-nlu", "doc": "the local data folder, SOP_NLU_LOCAL_DATA (this default is the one of lib/local-paths.mjs, relative to the repository root)"}
}
```

## command

```bash
SNAPC=${snapshot} bash ${script}
```

## inputs

```json
{"records": "${localData}/brainvss/e1 (the records the script names)", "snapshot": "${localData}/brainvss/e1/snap-${snapshot}", "script": "${script}"}
```

## resources

```json
{"mode": "exclusive", "memGiB": 50, "progress": "^step (\\d+)/(\\d+)", "progressFile": "${localData}/brainvss/e1/runs/${run}.log",
 "stallTimeoutMs": 1800000, "priority": "normal", "cwd": "/home/salboaie/work/sopworlds/soplang-nlu", "launcher": false}
```

## outputs

```json
["${localData}/brainvss/e1/runs/${run}/model.pt", "${localData}/brainvss/e1/runs/${run}/manifest.json", "${localData}/brainvss/e1/runs/${run}.log"]
```

## checks

```json
[{"type": "nonempty", "path": "${localData}/brainvss/e1/runs/${run}/model.pt"}, {"type": "json", "path": "${localData}/brainvss/e1/runs/${run}/manifest.json"}]
```
