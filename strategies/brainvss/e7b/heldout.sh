#!/usr/bin/env bash
# brainVSS E7b: one model's text stars on a held-out set read by a given beam, then E7's chooser/verifier comparison on
# the locked pools and the reader's own readings.
#   heldout.sh <fresh-f|nlu3k> <beam tag> <model tag> <model dir>
# needs $SOP_NLU_LOCAL_DATA/brainvss/e7b/inst-<set>-<beam tag>.npz (prep_inst.py --no-gold of decode/<set>-<beam tag>.jsonl)
set -euo pipefail
. "$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)/../../../tools/local-paths.sh"   # SOP_NLU_LOCAL_DATA, SOP_NLU_RUNS
cd /home/salboaie/work/sopworlds/soplang-nlu
E=$SOP_NLU_LOCAL_DATA/brainvss/e7; E2=$SOP_NLU_LOCAL_DATA/brainvss/e7b; PY=/home/salboaie/nlp-venv/bin/python
set_=$1; beam=$2; tag=$3; model=$4; run=$tag-on-$beam
if [ "$set_" = nlu3k ]; then pool=nlu; mode=nlu; J=$E/judged-nlu3k.jsonl; L=$E/labels-nlu.jsonl; MB=$E/mb-e5-nlu.jsonl; B2=$E/b2-nlu3k.jsonl; MIDS="--mids $E/inputs-nlu3k.jsonl"
else pool=fresh-f; mode=fresh-f; J=$E/judged-ff.jsonl; L=$E/labels-fresh-f.jsonl; MB=$E/mb-e5-fresh-f.jsonl; B2=$E/b2-fresh-f.jsonl; MIDS=""; fi
# Codex verdicts gathered by E7b (sample of unknown picks), when present
JX=$J; for f in $E2/judge/judged-$set_-*.jsonl; do [ -s "$f" ] && JX=$JX,$f; done
# SCORE_CPU=1: score on the CPU (2 threads) when the GPU is reserved for other jobs
if [ -n "${SCORE_CPU:-}" ]; then CUDA_VISIBLE_DEVICES= $PY strategies/brainvss/e7/score.py $model $E2/inst-$set_-$beam $E/pool-$pool-targets.npz $E2/$run-$set_-scores.jsonl --hist-out $E2/$run-$set_-hist.jsonl --cpu --threads 2
else tools/gpu-run.sh $PY strategies/brainvss/e7/score.py $model $E2/inst-$set_-$beam $E/pool-$pool-targets.npz $E2/$run-$set_-scores.jsonl --hist-out $E2/$run-$set_-hist.jsonl; fi
# compare.py takes one --judged file: concatenate
cat ${JX//,/ } > $E2/judged-all-$set_.jsonl
$PY strategies/brainvss/e7/compare.py $E/pool-$pool.jsonl $E2/$run-$set_-scores.jsonl $E2/cmp-$set_-$run.json $MIDS --judged $E2/judged-all-$set_.jsonl --labels $L --mb $MB --b2 $B2 --unknown-out $E2/unknown-$set_-$run.jsonl > /dev/null
node --max-old-space-size=10000 strategies/brainvss/e7b/readings.mjs $mode $E/inputs-$set_.jsonl $E2/decode/$set_-$beam.jsonl $E2/$run-$set_-hist.jsonl $E2/readings-$set_-$run.json --judged $E2/judged-all-$set_.jsonl --unknown-out $E2/unknown-readings-$set_-$run.jsonl > /dev/null
echo "done $set_ $run"
