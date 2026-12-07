# brainvss-train

Trains one brainVSS model with the run's own training script (for example `eval-results/2026-12-07-c24/train-c24.sh`, which
runs `tools/gpu-run.sh` itself and writes its progress to `.local-data/brainvss/e1/runs/<run>.log`). The script refuses to
start while another program computes on the GPU, so this kind is exclusive: the scheduler runs it in a GPU window (the local
Qwen server stopped). PyTorch is capped at 0.4 of the device by gpu-run.sh (about 48 GiB on this machine).

## parameters

```json
{
  "script": {"type": "path", "doc": "the run's training script, relative to soplang-nlu"},
  "run": {"type": "name", "doc": "the run name, e.g. v24-ka-c24 (its folder under .local-data/brainvss/e1/runs)"},
  "snapshot": {"type": "name", "doc": "the commit whose code snapshot trains (SNAPC)"}
}
```

## command

```bash
SNAPC=${snapshot} bash ${script}
```

## inputs

```json
{"records": ".local-data/brainvss/e1 (the records the script names)", "snapshot": ".local-data/brainvss/e1/snap-${snapshot}", "script": "${script}"}
```

## resources

```json
{"mode": "exclusive", "memGiB": 50, "progress": "^step (\\d+)/(\\d+)", "progressFile": ".local-data/brainvss/e1/runs/${run}.log",
 "stallTimeoutMs": 1800000, "priority": "normal", "cwd": "/home/salboaie/work/sopworlds/soplang-nlu", "launcher": false}
```

## outputs

```json
[".local-data/brainvss/e1/runs/${run}/model.pt", ".local-data/brainvss/e1/runs/${run}/manifest.json", ".local-data/brainvss/e1/runs/${run}.log"]
```

## checks

```json
[{"type": "nonempty", "path": ".local-data/brainvss/e1/runs/${run}/model.pt"}, {"type": "json", "path": ".local-data/brainvss/e1/runs/${run}/manifest.json"}]
```
