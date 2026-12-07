# brainvss-export-slim

Exports the slim inference copy of a trained brainVSS run (`strategies/brainvss/export-slim.py <run folder> <model folder>`).
It loads the checkpoint on the CPU, so it needs no GPU window. Nothing is installed: `current` is not touched. It also
refreshes the installed lexicon from webmeet-dataset/lexicon (`npm run lexicon:sync`), so a model is always installed
with the current word tables.

## parameters

```json
{
  "run": {"type": "name", "doc": "the run name, e.g. v24-ka-c24"},
  "localData": {"type": "path", "default": "../local-data/soplang-nlu", "doc": "the local data folder, SOP_NLU_LOCAL_DATA (this default is the one of lib/local-paths.mjs, relative to the repository root)"},
  "runs": {"type": "path", "default": "../runs/soplang-nlu/eval-results", "doc": "the runs folder, SOP_NLU_RUNS (this default is the one of lib/local-paths.mjs, relative to the repository root)"}
}
```

## command

```bash
export SOP_NLU_LOCAL_DATA="$(realpath -m ${localData})" SOP_NLU_RUNS="$(realpath -m ${runs})"
/home/salboaie/nlp-venv/bin/python strategies/brainvss/export-slim.py $SOP_NLU_LOCAL_DATA/brainvss/e1/runs/${run} $SOP_NLU_LOCAL_DATA/brainvss/model/${run}-slim
node tools/lexicon-sync.mjs   # the lexicon installed beside the models (docs/models/README.md)
```

## inputs

```json
{"run": "${localData}/brainvss/e1/runs/${run}/model.pt"}
```

## resources

```json
{"mode": "cpu", "memGiB": 8, "stallTimeoutMs": 1200000, "priority": "normal", "cwd": "/home/salboaie/work/sopworlds/soplang-nlu", "env": {"CUDA_VISIBLE_DEVICES": ""}}
```

## outputs

```json
["${localData}/brainvss/model/${run}-slim/model.pt"]
```

## checks

```json
[{"type": "nonempty", "path": "${localData}/brainvss/model/${run}-slim/model.pt"}]
```
