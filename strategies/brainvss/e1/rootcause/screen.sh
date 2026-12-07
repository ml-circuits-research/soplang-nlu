#!/usr/bin/env bash
# brainVSS E1S: fast screens of gate changes (E1S.md). A candidate fine-tunes from e1l-k3 for a quarter of an epoch
# (470 steps at batch 128, OneCycle max lr 0.005, records v4) and is decoded greedy on a fixed random 500-message subset
# of the dev split ($SOP_NLU_LOCAL_DATA/brainvss/e1/dev500.jsonl, made once with random.Random(20261130), never changed).
# The baseline is the same quarter-epoch continuation with nothing new (run e1s-base).
#   screen.sh train <run> [train.py args]            GPU through tools/gpu-run.sh (it queues); teacher-forced table on the whole dev split
#   screen.sh tf <run> [train.py args of the run]     the teacher-forced dev table of a trained run again (tf-dev.json in the run)
#   screen.sh table <run> [run ...]                   close / open / key errors and messages with every move right, from the dev tables
#   screen.sh decode <run> <tag> [decode.py args]   greedy (beam 1, branching 3 nats) on dev500, 2 CPU processes; prints the measures
set -uo pipefail
. "$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)/../../../../tools/local-paths.sh"   # SOP_NLU_LOCAL_DATA, SOP_NLU_RUNS
cd /home/salboaie/work/sopworlds/soplang-nlu
E=$SOP_NLU_LOCAL_DATA/brainvss/e1; R=$SOP_NLU_LOCAL_DATA/rvss/model; PY=/home/salboaie/nlp-venv/bin/python; S=strategies/brainvss/e1
O=$SOP_NLU_LOCAL_DATA/brainvss/e1/screens; ST=$R/stations.jsonl,$R/stations-fresh-f.jsonl; INIT=${INIT:-$E/runs/e1l-k3}; STEPS=${STEPS:-470}
mkdir -p $O
case "$1" in
train)
  run=$2; shift 2; mkdir -p $E/runs/$run
  tools/gpu-run.sh $PY $S/train.py --train $E/v4/train --eval $E/v4/fresh-f --out $E/runs/$run --epochs 1 --max-steps $STEPS --seed 1 --bs 128 --lr 0.005 \
    --holder --stack --init $INIT --tf-dev-only "$@" > $E/runs/$run.log 2>&1 ;;
tf)
  run=$2; shift 2
  tools/gpu-run.sh $PY $S/train.py --train $E/v4/train --eval $E/v4/fresh-f --out $E/runs/$run --eval-only --tf-dev-only --result-name tf-dev.json \
    --holder --stack --init $E/runs/$run "$@" > $E/runs/$run.tf-dev.log 2>&1 ;;
table)
  shift; $PY $S/rootcause/tftable.py "$@" ;;
decode)
  run=$2; tag=$3; shift 3; out=$O/$run-dev500-$tag; IN=$E/dev500.jsonl
  for i in 0 1; do CUDA_VISIBLE_DEVICES= $PY $S/decode.py $E/runs/$run $IN $ST $out.part$i --shard $i/2 --beam 1 "$@" > $out.part$i.log 2>&1 & done
  wait
  cat $out.part0 $out.part1 > $out-decoded.jsonl; rm -f $out.part0 $out.part1
  node --max-old-space-size=8000 $S/write.mjs $out-decoded.jsonl $out-outputs.jsonl --gold $IN > $out-write.json
  CUDA_VISIBLE_DEVICES= $PY $S/measure.py $out-decoded.jsonl $out-outputs.jsonl $IN $out-measure.json > /dev/null
  $PY -c "import json; d=json.load(open('$out-measure.json'))['all']; print('$run dev500 $tag', {k: d[k] for k in ('valid %', 'exact % (of decoded messages)', 'grouping exact %', 'label coordinations found exactly (conjuncts and holder) %')})" ;;
*) echo "usage: screen.sh train <run> [args] | tf <run> [args] | table <run dir> ... | decode <run> <tag> [args]"; exit 1 ;;
esac
