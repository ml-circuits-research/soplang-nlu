# chooser-fit

Fits the ensemble chooser (`eval-results/2026-12-06-ensemble-chooser/fit-ens.py <scored> <verdicts,...> <out> ens-noforce <seg weight>`)
with the model's installed selector, and writes it into the model folder as `first-reading-ens.json`, as evaluate-c24.sh step 3. CPU only.

## parameters

```json
{
  "scored": {"type": "path", "doc": "the scored ensemble features"},
  "verdictsList": {"type": "path", "doc": "a file holding the comma-separated list of verdict files"},
  "out": {"type": "path", "doc": "the fit report (fit-ens-<run>.json)"},
  "model": {"type": "path", "doc": "the slim model folder (has first-reading.json)"},
  "weight": {"type": "number", "default": 2, "doc": "the segmenter weight"},
  "log": {"type": "path"}
}
```

## command

```bash
INSTALLED_SELECTOR=${model}/first-reading.json /home/salboaie/nlp-venv/bin/python eval-results/2026-12-06-ensemble-chooser/fit-ens.py ${scored} "$(cat ${verdictsList})" ${out} ens-noforce ${weight} > ${log} 2>&1
/home/salboaie/nlp-venv/bin/python -c "import json,sys; r=json.load(open(sys.argv[1])); c=r.get('chooser') or r.get('selector'); assert c, list(r); json.dump(c, open(sys.argv[2]+'/first-reading-ens.json','w'), indent=2)" ${out} ${model}
```

## inputs

```json
{"scored": "${scored}", "selector": "${model}/first-reading.json", "verdictsList": "${verdictsList}"}
```

## resources

```json
{"mode": "cpu", "memGiB": 8, "stallTimeoutMs": 3600000, "priority": "normal", "cwd": "/home/salboaie/work/sopworlds/soplang-nlu", "env": {"CUDA_VISIBLE_DEVICES": ""}}
```

## outputs

```json
["${out}", "${model}/first-reading-ens.json"]
```

## checks

```json
[{"type": "json", "path": "${model}/first-reading-ens.json"}]
```
