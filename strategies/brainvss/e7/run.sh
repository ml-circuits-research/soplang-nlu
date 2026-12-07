#!/usr/bin/env bash
# brainVSS E7: every step, with the exact commands (large files under $SOP_NLU_LOCAL_DATA/brainvss/e7/, git-ignored).
# At most 3 CPU processes at a time; GPU jobs only through tools/gpu-run.sh, one at a time.
#   run.sh groups            the registry's groups (accepted readings, judged rejections, one-edit variants), 3 shards
#   run.sh gap               step 1: the gap test of the fixed circuit stars
#   run.sh inputs            reader inputs: training/dev messages (with the forced accepted history), fresh f, nlu; stations
#   run.sh decode <model> <inputs> <tag>     the reader's beam (8) and n-best (8), CPU, 3 processes
#   run.sh inst <inputs> <decoded> <prefix> [--no-gold]   histories as E1 records
#   run.sh targets <inputs> <out.npz>        S* of every candidate of the training/dev groups
#   run.sh train <run> [train.py args]       GPU
#   run.sh pool <fresh-f|nlu>                locked pools (spaCy, held-out rVSS, their one-edit variants) and their S*
set -euo pipefail
. "$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)/../../../tools/local-paths.sh"   # SOP_NLU_LOCAL_DATA, SOP_NLU_RUNS
cd /home/salboaie/work/sopworlds/soplang-nlu
E=$SOP_NLU_LOCAL_DATA/brainvss/e7; PY=/home/salboaie/nlp-venv/bin/python; S=strategies/brainvss/e7
G=$E/groups-reg.part0.jsonl,$E/groups-reg.part1.jsonl,$E/groups-reg.part2.jsonl
ST=$E/stations-e7.jsonl
case "$1" in
groups)
  for i in 0 1 2; do node --max-old-space-size=24000 $S/groups.mjs $E/groups-reg.part$i.jsonl --shard $i/3 > $E/groups-reg.part$i.log 2>&1 & done; wait ;;
gap)
  $PY $S/gap.py $G $E/gap.json --workers 3 > $E/gap.log 2>&1 ;;
inputs)
  node --max-old-space-size=16000 $S/inputs.mjs groups $G $E/inputs-trdev.jsonl --other 3000
  node $S/inputs.mjs fresh-f $E/inputs-fresh-f.jsonl
  node --max-old-space-size=8000 $S/inputs.mjs nlu $E/inputs-nlu.jsonl
  # round 1: every dev message, 14,000 training messages with a judged rejection, 2,000 without (random, seed 5)
  $PY -c "
import json, random
L=[json.loads(l) for l in open('$E/inputs-trdev.jsonl')]; random.seed(5)
dev=[o for o in L if o['set']=='dev']; j=[o for o in L if o['set']=='train' and o['judged']]; oth=[o for o in L if o['set']=='train' and not o['judged']]
random.shuffle(j); random.shuffle(oth); sel=sorted(dev+j[:14000]+oth[:2000], key=lambda o:o['mid'])
open('$E/inputs-r1.jsonl','w').write(''.join(json.dumps(o)+'\n' for o in sel))"
  node --max-old-space-size=8000 strategies/rvss/data/stations.mjs $ST $E/inputs-r1.jsonl $E/inputs-fresh-f.jsonl $E/inputs-nlu.jsonl ;;
decode)
  model=$2; in=$3; tag=$4; shift 4; mkdir -p $E/decode
  for i in 0 1 2; do CUDA_VISIBLE_DEVICES= $PY strategies/brainvss/e1/decode.py $model $in $ST $E/decode/$tag.part$i --shard $i/3 --beam 8 --nbest 8 --branch 4 "$@" > $E/decode/$tag.part$i.log 2>&1 & done
  wait; cat $E/decode/$tag.part0 $E/decode/$tag.part1 $E/decode/$tag.part2 > $E/decode/$tag.jsonl ;;
inst)
  in=$2; dec=$3; out=$4; shift 4
  CUDA_VISIBLE_DEVICES= $PY $S/prep_inst.py $in $dec $ST $out --workers 3 "$@" ;;
targets)
  $PY $S/targets.py groups $2 $G $3 --workers 3 ;;
train)
  run=$2; shift 2; mkdir -p $E/runs
  tools/gpu-run.sh $PY $S/train.py --out $E/runs/$run "$@" > $E/runs/$run.log 2>&1 ;;
pool)
  set_=$2
  node --max-old-space-size=24000 $S/pool.mjs $set_ $E/inputs-$set_.jsonl $E/pool-$set_.jsonl $E/pool-$set_-circuits.jsonl
  $PY $S/targets.py pool $E/inputs-$set_.jsonl $E/pool-$set_.jsonl $E/pool-$set_-targets.npz --workers 3 ;;
*) echo "usage: see the header"; exit 1 ;;
esac
