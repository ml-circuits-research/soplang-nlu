# official-v3-read

Reads the official v3 texts live with one brainVSS model folder, in 12 CPU shards (`run-scripts/2026-12-06-noise-revisit/read-full.mjs`),
as evaluate-c24.sh step 4: `alone` = brainVSS with its selector and the long-piece cut (short cuts off), `ens` = combVSS
(ensemble chooser and the short cuts paren and line). The shards are joined into the reader file of the official run.

## parameters

```json
{
  "model": {"type": "path", "doc": "the slim model folder (absolute)"},
  "variant": {"type": "enum:alone|ens"},
  "work": {"type": "path", "doc": "the folder of the shard files"},
  "reader": {"type": "path", "doc": "the joined reader file, e.g. $SOP_NLU_RUNS/2026-12-04-official-3/readers/brainvss-c24-cut.jsonl"},
  "rvss": {"type": "path", "default": "../local-data/soplang-nlu/rvss/model/vsa2k2hmm-d22seg-e1"},
  "localData": {"type": "path", "default": "../local-data/soplang-nlu", "doc": "the local data folder, SOP_NLU_LOCAL_DATA (this default is the one of lib/local-paths.mjs, relative to the repository root)"},
  "runs": {"type": "path", "default": "../runs/soplang-nlu/eval-results", "doc": "the runs folder, SOP_NLU_RUNS (this default is the one of lib/local-paths.mjs, relative to the repository root)"}
}
```

## command

```bash
export SOP_NLU_LOCAL_DATA="$(realpath -m ${localData})" SOP_NLU_RUNS="$(realpath -m ${runs})"
v=${variant}; if [ "$v" = alone ]; then ensv=0; cuts=0; else ensv=1; cuts=paren,line; fi
mkdir -p ${work}/logs
for i in $(seq 0 11); do
  ENSEMBLE=$ensv SOP_NLU_SHORT_CUTS=$cuts SOP_NLU_BRAINVSS_ENSEMBLE=0 SOP_NLU_BRAINVSS_MODEL=${model} SOP_NLU_RVSS_MODEL=${rvss} CUDA_VISIBLE_DEVICES= \
    node run-scripts/2026-12-06-noise-revisit/read-full.mjs $SOP_NLU_LOCAL_DATA/brainvss/reranker/official.texts.jsonl $i/12 ${work}/$v.$i.jsonl > ${work}/logs/$v.$i.log 2>&1 &
done
wait
echo "read 12/12"
cat ${work}/$v.[0-9]*.jsonl > ${reader}
```

## inputs

```json
{"texts": "${localData}/brainvss/reranker/official.texts.jsonl", "model": "${model}"}
```

## resources

```json
{"mode": "cpu", "memGiB": 24, "stallTimeoutMs": 10800000, "priority": "normal", "cwd": "/home/salboaie/work/sopworlds/soplang-nlu"}
```

## outputs

```json
["${reader}"]
```

## checks

```json
[{"type": "nonempty", "path": "${reader}"}]
```
