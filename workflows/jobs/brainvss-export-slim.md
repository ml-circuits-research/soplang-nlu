# brainvss-export-slim

Exports the slim inference copy of a trained brainVSS run (`strategies/brainvss/export-slim.py <run folder> <model folder>`).
It loads the checkpoint on the CPU, so it needs no GPU window. Nothing is installed: `current` is not touched.

## parameters

```json
{"run": {"type": "name", "doc": "the run name, e.g. v24-ka-c24"}}
```

## command

```bash
/home/salboaie/nlp-venv/bin/python strategies/brainvss/export-slim.py .local-data/brainvss/e1/runs/${run} .local-data/brainvss/model/${run}-slim
```

## inputs

```json
{"run": ".local-data/brainvss/e1/runs/${run}/model.pt"}
```

## resources

```json
{"mode": "cpu", "memGiB": 8, "stallTimeoutMs": 1200000, "priority": "normal", "cwd": "/home/salboaie/work/sopworlds/soplang-nlu", "env": {"CUDA_VISIBLE_DEVICES": ""}}
```

## outputs

```json
[".local-data/brainvss/model/${run}-slim/model.pt"]
```

## checks

```json
[{"type": "nonempty", "path": ".local-data/brainvss/model/${run}-slim/model.pt"}]
```
