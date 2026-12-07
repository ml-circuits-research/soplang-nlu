#!/usr/bin/env bash
# brainVSS E1: every step, with the exact commands. Large files under $SOP_NLU_LOCAL_DATA/brainvss/e1/ (git-ignored).
#   run.sh prep                       the decision records of the training set (dev split marked) and of fresh f; the dev inputs
#   run.sh smoke                      CPU smoke test: 2,000 messages, 320 steps, then decode 40 dev messages
#   run.sh train <run> [args...]      GPU training through tools/gpu-run.sh (one GPU job at a time), 2 epochs
#   run.sh decode <run> <dev|fresh-f> <tag> [decode.py args]   free-running decode on the CPU, 3 processes; circuits; measures;
#                                     with --nbest, the 1-3 readings per delta (readings.mjs)
set -euo pipefail
. "$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)/../../../tools/local-paths.sh"   # SOP_NLU_LOCAL_DATA, SOP_NLU_RUNS
cd /home/salboaie/work/sopworlds/soplang-nlu
E=$SOP_NLU_LOCAL_DATA/brainvss/e1; R=$SOP_NLU_LOCAL_DATA/rvss/model; PY=/home/salboaie/nlp-venv/bin/python; S=strategies/brainvss/e1
ST=$R/stations.jsonl,$R/stations-fresh-f.jsonl
case "$1" in
prep)
  CUDA_VISIBLE_DEVICES= $PY $S/prep.py eval $SOP_NLU_LOCAL_DATA/brainvss/b1/fresh-f.jsonl $ST $E/fresh-f --workers 2
  CUDA_VISIBLE_DEVICES= $PY $S/prep.py train $R/distill19s.jsonl $ST $E/train --exclude $R/fresh-f-inputs.jsonl --workers 2
  $PY $S/devset.py $R/distill19s.jsonl $R/fresh-f-inputs.jsonl $E/dev.jsonl ;;
smoke)
  mkdir -p $E/smoke
  CUDA_VISIBLE_DEVICES= $PY $S/train.py --train $E/train --eval $E/fresh-f --out $E/smoke/s1 --cpu --threads 3 --limit 2000 --bs 64 --epochs 10 --eval-limit 512
  CUDA_VISIBLE_DEVICES= $PY $S/decode.py $E/smoke/s1 $E/dev.jsonl $ST $E/smoke/dev-decoded.jsonl --limit 40 --beam 4
  node $S/write.mjs $E/smoke/dev-decoded.jsonl $E/smoke/dev-outputs.jsonl --gold $E/dev.jsonl
  $PY $S/measure.py $E/smoke/dev-decoded.jsonl $E/smoke/dev-outputs.jsonl $E/dev.jsonl $E/smoke/dev-measure.json ;;
train)
  run=$2; shift 2; mkdir -p $E/runs
  DD=${E1_DATA:-$E}   # E1_DATA=$E/v2: the records with the holder code in the close-atom records (e1b)
  tools/gpu-run.sh $PY $S/train.py --train $DD/train --eval $DD/fresh-f --out $E/runs/$run "$@" > $E/runs/$run.log 2>&1 ;;
decode)
  run=$2; set_=$3; tag=$4; shift 4; out=$E/decode/$run-$set_-$tag; mkdir -p $E/decode
  if [ "$set_" = dev ]; then IN=$E/dev.jsonl; GOLD=$E/dev.jsonl; G="--gold $GOLD"; else IN=$R/fresh-f-inputs.jsonl; GOLD=$SOP_NLU_LOCAL_DATA/brainvss/b1/fresh-f.jsonl; G=; fi
  for i in 0 1 2; do CUDA_VISIBLE_DEVICES= $PY $S/decode.py $E/runs/$run $IN $ST $out.part$i --shard $i/3 "$@" > $out.part$i.log 2>&1 & done
  wait
  cat $out.part0 $out.part1 $out.part2 > $out-decoded.jsonl; rm -f $out.part0 $out.part1 $out.part2
  node --max-old-space-size=10000 $S/write.mjs $out-decoded.jsonl $out-outputs.jsonl $G > $out-write.json
  if [ "$set_" != dev ]; then node --max-old-space-size=6000 strategies/brainvss/b3/two-readings.mjs $out-outputs.jsonl $out-two-readings.json > /dev/null; fi
  $PY $S/measure.py $out-decoded.jsonl $out-outputs.jsonl $GOLD $out-measure.json $( [ "$set_" = dev ] || echo --two-readings $out-two-readings.json ) > /dev/null
  if grep -q nbest $out-decoded.jsonl; then node --max-old-space-size=10000 $S/readings.mjs $out-decoded.jsonl $out-readings.json $G > /dev/null; fi ;;
*) echo "usage: run.sh prep|smoke|train <run> [args]|decode <run> <dev|fresh-f> <tag> [decode args]"; exit 1 ;;
esac
