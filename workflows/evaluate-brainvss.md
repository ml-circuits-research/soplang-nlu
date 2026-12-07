# evaluate-brainvss

Evaluates a trained brainVSS run against the earlier one, the way `$SOP_NLU_RUNS/2026-12-07-c24/evaluate-c24.sh` did
for c24 against c23. With the default parameters, this workflow is that script. pworker runs it as one chain of
steps. Each step comes from a job kind in [jobs/](jobs/). The CPU glue between the steps is
[scripts/brainvss-eval.sh](scripts/brainvss-eval.sh), which is the old script cut at its step boundaries.

The steps run in this order:

1. **Export** the slim model (CPU).
2. **Selector.**
   - Decode the fitting pools.
   - Judge the seg-dev pairs that have no verdict yet. The owner's judging scheme applies: local Qwen
     through pworker (priority from [priorities.md](priorities.md)); only Qwen's rejections go once to
     DeepSeek.
   - Score the features, then fit the first-reading selector.
3. **Chooser.**
   - Augment the pools with rVSS readings.
   - Judge the new ensemble pairs.
   - Fit the ensemble chooser.
4. **Official v3, read live twice:** brainVSS alone, then combVSS (`ens`).
5. **Verdicts and score.**
   - Judge the official pairs that have no verdict yet.
   - Run score-v3 and compare.mjs.
6. **Decision.** The new model is installed only if both of these hold for the combVSS reader:
   - on normal text (real prose), the accepted share is up by at least 0.5 points;
   - on NLU, the accepted share is not lower.

   If the rule does not hold, the chain ends at the decision and nothing is installed.
7. **Install:** point `current` and `combvss-current` at the new slim model.

To submit it (c25 against c24, for example):

```bash
pworker gpu-job plan   --workflow workflows/evaluate-brainvss.md --kinds workflows/jobs --name evaluate-c25 \
  --param tag=c25 --param prev=c24 --param run=v25-ka-c25 --param work=$SOP_NLU_RUNS/2026-12-08-c25 \
  --param trainTexts=$SOP_NLU_LOCAL_DATA/brainvss/e1/v25/train.texts.json --param baseVerdicts=$SOP_NLU_RUNS/2026-12-07-c24/scratch/verdicts-c24.jsonl
pworker gpu-job submit ...same parameters...
pworker wait gpu-...     # exits 0 when done, 1 failed, 2 cancelled, 3 stalled
```

## parameters

```json
{
  "tag": {"type": "name", "default": "c24"},
  "prev": {"type": "name", "default": "c23"},
  "run": {"type": "name", "default": "v24-ka-c24"},
  "work": {"type": "path", "default": "../runs/soplang-nlu/eval-results/2026-12-07-c24"},
  "trainTexts": {"type": "path", "default": "../local-data/soplang-nlu/brainvss/e1/v24/train.texts.json"},
  "baseVerdicts": {"type": "path", "default": "../runs/soplang-nlu/eval-results/2026-12-06-noise-revisit/scratch/verdicts-c23.jsonl"},
  "minGain": {"type": "number", "default": 0.005},
  "localData": {"type": "path", "default": "../local-data/soplang-nlu", "doc": "the local data folder, SOP_NLU_LOCAL_DATA (this default is the one of lib/local-paths.mjs, relative to the repository root)"},
  "runs": {"type": "path", "default": "../runs/soplang-nlu/eval-results", "doc": "the runs folder, SOP_NLU_RUNS (this default is the one of lib/local-paths.mjs, relative to the repository root)"}
}
```

## step export

```json
{"kind": "brainvss-export-slim", "params": {"run": "${run}"}}
```

## step selector-pools

```json
{"kind": "cpu-command", "params": {"command": "bash workflows/scripts/brainvss-eval.sh selector-pools ${tag} ${prev} ${run} ${work} ${trainTexts} ${baseVerdicts}", "memGiB": 24}}
```

## step judge-selector

```json
{"kind": "syntax-hybrid-judge", "params": {"todo": "${localData}/brainvss/reranker/${tag}/seg-todo.jsonl", "work": "${work}/judge/seg-sel", "log": "${work}/logs/judge-seg-sel.log"}}
```

## step selector-features

```json
{"kind": "cpu-command", "params": {"command": "bash workflows/scripts/brainvss-eval.sh selector-features ${tag} ${prev} ${run} ${work} ${trainTexts} ${baseVerdicts}", "memGiB": 8}}
```

## step selector-fit

```json
{"kind": "selector-fit", "params": {"scored": "${localData}/brainvss/reranker/${tag}/derived/fit.scored.jsonl", "verdicts": "${localData}/brainvss/reranker/${tag}/seg-verdicts.jsonl",
  "fit": "${localData}/brainvss/reranker/${tag}/fit.json", "model": "${localData}/brainvss/model/${run}-slim", "log": "${work}/logs/fit-sel.log"}}
```

## step chooser-pools

```json
{"kind": "cpu-command", "params": {"command": "bash workflows/scripts/brainvss-eval.sh chooser-pools ${tag} ${prev} ${run} ${work} ${trainTexts} ${baseVerdicts}", "memGiB": 32}}
```

## step judge-chooser

```json
{"kind": "syntax-hybrid-judge", "params": {"todo": "${localData}/brainvss/ensemble-${tag}/seg-todo.jsonl", "work": "${work}/judge/seg-ens", "log": "${work}/logs/judge-seg-ens.log"}}
```

## step chooser-features

```json
{"kind": "cpu-command", "params": {"command": "bash workflows/scripts/brainvss-eval.sh chooser-features ${tag} ${prev} ${run} ${work} ${trainTexts} ${baseVerdicts}", "memGiB": 2}}
```

## step chooser-fit

```json
{"kind": "chooser-fit", "params": {"scored": "${localData}/brainvss/ensemble-${tag}/fit.scored.jsonl", "verdictsList": "${localData}/brainvss/ensemble-${tag}/chooser-verdicts.txt",
  "out": "${work}/fit-ens-${tag}.json", "model": "${localData}/brainvss/model/${run}-slim", "log": "${work}/logs/fit-ens.log"}}
```

## step read-alone

```json
{"kind": "official-v3-read", "params": {"model": "${localData}/brainvss/model/${run}-slim", "variant": "alone",
  "work": "${localData}/brainvss/${tag}-eval", "reader": "${runs}/2026-12-04-official-3/readers/brainvss-${tag}-cut.jsonl"}}
```

## step read-ens

```json
{"kind": "official-v3-read", "params": {"model": "${localData}/brainvss/model/${run}-slim", "variant": "ens",
  "work": "${localData}/brainvss/${tag}-eval", "reader": "${runs}/2026-12-04-official-3/readers/brainvss-${tag}-ens-paren-line.jsonl"}}
```

## step official-todo

```json
{"kind": "cpu-command", "params": {"command": "bash workflows/scripts/brainvss-eval.sh official-todo ${tag} ${prev} ${run} ${work} ${trainTexts} ${baseVerdicts}", "memGiB": 8}}
```

## step judge-official

```json
{"kind": "syntax-hybrid-judge", "params": {"todo": "${work}/scratch/off-${tag}-todo.jsonl", "work": "${work}/judge/off", "log": "${work}/logs/judge-off.log"}}
```

## step score

```json
{"kind": "cpu-command", "params": {"command": "bash workflows/scripts/brainvss-eval.sh score ${tag} ${prev} ${run} ${work} ${trainTexts} ${baseVerdicts}", "memGiB": 8}}
```

## step decide-install

```json
{"decision": {
  "rule": "newProseAcc / newProseN >= oldProseAcc / oldProseN + minGain && newNluAcc / newNluN >= oldNluAcc / oldNluN",
  "values": {
    "newProseAcc": "${work}/results-${tag}.json#readers.brainvss-${tag}-ens-paren-line.realProse.accepted",
    "newProseN": "${work}/results-${tag}.json#readers.brainvss-${tag}-ens-paren-line.realProse.n",
    "oldProseAcc": "${work}/results-${tag}.json#readers.brainvss-${prev}-ens-paren-line.realProse.accepted",
    "oldProseN": "${work}/results-${tag}.json#readers.brainvss-${prev}-ens-paren-line.realProse.n",
    "newNluAcc": "${work}/results-${tag}.json#readers.brainvss-${tag}-ens-paren-line.nlu.accepted",
    "newNluN": "${work}/results-${tag}.json#readers.brainvss-${tag}-ens-paren-line.nlu.n",
    "oldNluAcc": "${work}/results-${tag}.json#readers.brainvss-${prev}-ens-paren-line.nlu.accepted",
    "oldNluN": "${work}/results-${tag}.json#readers.brainvss-${prev}-ens-paren-line.nlu.n",
    "minGain": "${minGain}"
  }},
 "cwd": "/home/salboaie/work/sopworlds/soplang-nlu"}
```

## step install

```json
{"kind": "cpu-command", "params": {"command": "ln -sfn ${run}-slim ${localData}/brainvss/model/current && ln -sfn ${run}-slim ${localData}/brainvss/model/combvss-current", "memGiB": 1}}
```
