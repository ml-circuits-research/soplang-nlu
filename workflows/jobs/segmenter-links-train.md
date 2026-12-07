# segmenter-links-train

Trains the links heads of syntacticSegmenter (`segmenter.py train-links`) with the run's script, for example
`run-scripts/2026-12-06-noise-revisit/train-links.sh`: it runs `tools/gpu-run.sh` itself, refuses to start beside another GPU
program, caps itself at 60 GiB with systemd-run, and writes its progress lines ("ep 1 step 200/4000 ...") to the output's train.log.

## parameters

```json
{
  "script": {"type": "path", "doc": "the training script, relative to soplang-nlu"},
  "snapshot": {"type": "name", "doc": "the commit of the code snapshot (SNAPC)"},
  "out": {"type": "path", "default": "../local-data/soplang-nlu/syntactic-segmenter/links/p0-links", "doc": "the output folder the script writes"},
  "localData": {"type": "path", "default": "../local-data/soplang-nlu", "doc": "the local data folder, SOP_NLU_LOCAL_DATA (this default is the one of lib/local-paths.mjs, relative to the repository root)"}
}
```

## command

```bash
SNAPC=${snapshot} bash ${script}
```

## inputs

```json
{"links": "${localData}/syntactic-segmenter/links/data.jsonl", "data": "${localData}/syntactic-segmenter/data.jsonl", "init": "${localData}/segmenter-pretrain/p0"}
```

## resources

```json
{"mode": "exclusive", "memGiB": 60, "progress": "step (\\d+)/(\\d+)", "progressFile": "${out}/train.log", "stallTimeoutMs": 1800000,
 "priority": "normal", "cwd": "/home/salboaie/work/sopworlds/soplang-nlu", "launcher": false}
```

## outputs

```json
["${out}/tagger.pt", "${out}/train.log"]
```

## checks

```json
[{"type": "nonempty", "path": "${out}/tagger.pt"}]
```
