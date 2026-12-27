# syntactic-chunk-train

Trains syntacticChunker, the small model that writes the `syntactic-chunk` wires of a message from its words (`strategies/syntactic-chunk/model.py`),
from the encoder of a syntacticSegmenter checkpoint, on packs of rows made by `model-data.mjs` and `model.py pack`.
Progress lines: `{'step': 500, 'of': 9000, ...}`.

## parameters

```json
{
  "out": {"type": "path", "doc": "the output folder"},
  "start": {"type": "path", "default": "../local-data/soplang-nlu/syntactic-segmenter/f0", "doc": "the folder of the segmenter to begin from"},
  "list": {"type": "path", "doc": "a file that names the packs, one a line"},
  "passes": {"type": "int", "default": 4, "doc": "passes over the rows"},
  "steps": {"type": "int", "default": 0, "doc": "a trial of so many steps, 0 for the whole"},
  "seed": {"type": "int", "default": 1}
}
```

## command

```bash
bash -c '~/nlp-venv/bin/python -u strategies/syntactic-chunk/model.py train ${out} ${start} $(cat ${list}) --passes ${passes} --steps ${steps} --seed ${seed}'
```

## inputs

```json
{"code": "strategies/syntactic-chunk/model.py"}
```

## resources

```json
{"mode": "shared", "memGiB": 24, "cwd": "/home/salboaie/work/sopworlds/soplang-nlu", "env": {"SOP_GPU_MEM_FRACTION": "0.2", "OMP_NUM_THREADS": "2"}, "stallTimeoutMs": 1800000, "progress": "'step': (\\d+)"}
```
