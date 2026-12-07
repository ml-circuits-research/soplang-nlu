# selector-fit

Fits brainVSS's first-reading selector on scored candidate features and the judged verdicts
(`eval-results/2026-12-06-reranker/fit.py <scored> <verdicts> <fit.json> all`), then writes the selector into the model folder
as `first-reading.json` (segmenter `.`), as evaluate-c24.sh step 2 does. CPU only.

## parameters

```json
{
  "scored": {"type": "path", "doc": "the scored features (segscore.py output)"},
  "verdicts": {"type": "path", "doc": "the verdicts of the seg-dev candidates"},
  "fit": {"type": "path", "doc": "where fit.json is written"},
  "model": {"type": "path", "doc": "the slim model folder that receives first-reading.json"},
  "log": {"type": "path", "doc": "the fit log"}
}
```

## command

```bash
/home/salboaie/nlp-venv/bin/python eval-results/2026-12-06-reranker/fit.py ${scored} ${verdicts} ${fit} all > ${log} 2>&1
/home/salboaie/nlp-venv/bin/python -c "import json,sys; r=json.load(open(sys.argv[1])); s=r['selector']; s['segmenter']='.'; json.dump(s, open(sys.argv[2]+'/first-reading.json','w'), indent=2)" ${fit} ${model}
```

## inputs

```json
{"scored": "${scored}", "verdicts": "${verdicts}"}
```

## resources

```json
{"mode": "cpu", "memGiB": 8, "stallTimeoutMs": 3600000, "priority": "normal", "cwd": "/home/salboaie/work/sopworlds/soplang-nlu", "env": {"CUDA_VISIBLE_DEVICES": ""}}
```

## outputs

```json
["${fit}", "${model}/first-reading.json"]
```

## checks

```json
[{"type": "json", "path": "${fit}"}, {"type": "json", "path": "${model}/first-reading.json"}]
```
