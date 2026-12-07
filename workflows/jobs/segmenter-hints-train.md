# segmenter-hints-train

Trains the semantic-goal hint heads of syntacticSegmenter (`strategies/syntactic-segmenter/hints.py`: act type,
reference, person or group) with `strategies/syntactic-segmenter/train-hints.sh`, on the CPU: the trunk (the segmenter
inside brainVSS's model.pt) is frozen and its encoder states are computed once, so the small heads train in minutes and
the GPU stays with the Qwen server. Progress lines: "ep 3 step 150/2000 ...".

## parameters

```json
{
  "out": {"type": "path", "default": ".local-data/syntactic-segmenter/hints/h1", "doc": "the output folder"},
  "layers": {"type": "int", "default": 1, "doc": "transformer layers of the heads' own"},
  "epochs": {"type": "int", "default": 40}
}
```

## command

```bash
bash strategies/syntactic-segmenter/train-hints.sh ${out} ${layers} ${epochs}
```

## inputs

```json
{"trunk": ".local-data/brainvss/model/combvss-current/model.pt"}
```

## resources

```json
{"mode": "cpu", "memGiB": 6, "progress": "step (\\d+)/(\\d+)", "progressFile": "${out}/train.log", "stallMinutes": 30,
 "priority": "normal", "cwd": "/home/salboaie/work/sopworlds/soplang-nlu"}
```

## outputs

```json
["${out}/hints.pt", "${out}/measure.json", "${out}/parity.json"]
```

## checks

```json
[{"type": "nonempty", "path": "${out}/hints.pt"}, {"type": "nonempty", "path": "${out}/parity.json"}]
```
