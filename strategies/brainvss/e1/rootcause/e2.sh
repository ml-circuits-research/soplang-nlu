#!/usr/bin/env bash
# brainVSS E1v2 (E1V2.md): the repaired base on records v6, run under RUN-PROTOCOL.md. Every command uses the code of a
# snapshot (SNAP, default the one named below), never the working tree, and every run folder gets a manifest.json.
#   e2.sh tf <run> <model dir> [train.py args]                     the teacher-forced dev table + dev loss of a model, no training
#   e2.sh train <run> <init run> <steps|epoch> [train.py args]     fine-tune from <init run> on v6 (GPU queue), then its dev table + loss;
#                                                                  TRAIN_ARGS (env) adds train.py flags to every train, e.g. "--fast-real --fast-votes" (SPEED.md)
#   e2.sh decode <run> <dev300|dev500|dev|fresh-f> [decode.py args]  greedy decode (beam 1), 2 CPU processes, circuits, measures, invalid
#                                                                  circuits by validateSyntax code (dev300 = the first 300 of dev500: the standing number)
#   [RECS=v4] e2.sh cg <run> <model dir> [train.py args]       close errors in three groups + every-decision-right on a v4/v6 common footing (closegroups.py)
#   e2.sh paired <set> <run A> <run B>                             messages fixed and broken between two decodes of a set
#   e2.sh table <run> ...                                           the dev tables side by side
# Base flags (E1V2.md): train --holder --stack --rp --mwire on v6 (parity2 is detected from the records); decode --end-open (reopen/point from the model's args).
set -uo pipefail
. "$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)/../../../../tools/local-paths.sh"   # SOP_NLU_LOCAL_DATA, SOP_NLU_RUNS
cd /home/salboaie/work/sopworlds/soplang-nlu
E=$SOP_NLU_LOCAL_DATA/brainvss/e1; R=$SOP_NLU_LOCAL_DATA/rvss/model; PY=/home/salboaie/nlp-venv/bin/python
SNAP=${SNAP:?set SNAP=$SOP_NLU_LOCAL_DATA/brainvss/e1/snap-<hash>}; S=$SNAP/strategies/brainvss/e1; HASH=${SNAP##*snap-}
O=$E/e2/decode; ST=$R/stations.jsonl,$R/stations-fresh-f.jsonl
BASE="--train $E/v6/train --eval $E/v6/dev --holder --stack --rp --mwire --tf-dev-only"
[ -d $S ] || { echo "no snapshot $S"; exit 1; }
manifest() {    # <run dir> <kind> <init> <budget> <command...>
  d=$1; k=$2; i=$3; b=$4; shift 4
  $PY - "$d" "$k" "$i" "$b" "$HASH" "$SNAP" "$*" <<'EOF'
import json, sys, datetime, os
d, k, i, b, h, snap, cmd = sys.argv[1:]
m = {'run': os.path.basename(d), 'kind': k, 'commit': h, 'snapshot': snap, 'records': 'v6', 'init': i, 'seed': 1, 'budget': b,
     'command': cmd, 'train_args': os.environ.get('TRAIN_ARGS', ''), 'date': datetime.datetime.now().isoformat(timespec='seconds')}
f = os.path.join(d, 'manifest.json')
old = json.load(open(f)) if os.path.exists(f) else {}
old.setdefault('steps', []).append(m)
old.update({x: m[x] for x in ('run', 'commit', 'snapshot', 'records', 'init', 'seed') if k == 'train' or x not in old})
if k == 'train': old['budget'] = b; old['command'] = cmd; old['train_args'] = m['train_args']
json.dump(old, open(f, 'w'), indent=1)
EOF
}
case "$1" in
tf)
  run=$2; model=$3; shift 3; mkdir -p $E/runs/$run
  cmd="tools/gpu-run.sh $PY $S/rootcause/tfeval.py $S $BASE --out $E/runs/$run --eval-only --result-name tf-dev.json --init $model $*"
  manifest $E/runs/$run tf "$model" "none (evaluation only)" "$cmd"
  $cmd > $E/runs/$run.tf-dev.log 2>&1
  $PY $S/rootcause/tftable.py $E/runs/$run ;;
train)
  run=$2; init=$3; budget=$4; shift 4; mkdir -p $E/runs/$run
  if [ "$budget" = epoch ]; then lim=""; else lim="--max-steps $budget"; fi
  cmd="tools/gpu-run.sh $PY $S/rootcause/tfeval.py $S $BASE --out $E/runs/$run --epochs 1 $lim --seed 1 --bs 128 --lr 0.005 --init $E/runs/$init ${TRAIN_ARGS:-} $*"
  manifest $E/runs/$run train "$E/runs/$init" "$budget" "$cmd"
  $cmd > $E/runs/$run.log 2>&1
  [ -f $E/runs/$run/model.pt ] && cp $E/runs/$run/result.json $E/runs/$run/tf-dev.json
  $PY $S/rootcause/tftable.py $E/runs/$run ;;
decode)
  run=$2; set_=$3; shift 3; out=$O/$run-$set_; mkdir -p $O
  case $set_ in
    dev300) IN=$E/dev300.jsonl; GOLD=$IN ;;
    dev500) IN=$E/dev500.jsonl; GOLD=$IN ;;
    dev) IN=$E/dev.jsonl; GOLD=$IN ;;
    fresh-f) IN=$R/fresh-f-inputs.jsonl; GOLD=$SOP_NLU_LOCAL_DATA/brainvss/b1/fresh-f.jsonl ;;
  esac
  args="--beam 1 --end-open $*"     # the reopen/point moves come from the model's own args (--rp); parity2 from records v6
  manifest $E/runs/$run decode "" "-" "decode.py $E/runs/$run $IN $ST $out.part{0,1} --shard i/2 $args"
  for i in 0 1; do CUDA_VISIBLE_DEVICES= $PY $S/decode.py $E/runs/$run $IN $ST $out.part$i --shard $i/2 $args > $out.part$i.log 2>&1 & done
  wait
  cat $out.part0 $out.part1 > $out-decoded.jsonl; rm -f $out.part0 $out.part1
  node --max-old-space-size=8000 $S/write.mjs $out-decoded.jsonl $out-outputs.jsonl --gold $GOLD > $out-write.json
  CUDA_VISIBLE_DEVICES= $PY $S/measure.py $out-decoded.jsonl $out-outputs.jsonl $GOLD $out-measure.json > /dev/null
  $PY -c "import json; d=json.load(open('$out-measure.json'))['all']; print('$run $set_', {k: d[k] for k in ('valid %', 'exact % (of decoded messages)', 'grouping exact %', 'label coordinations found exactly (conjuncts and holder) %')})"
  [ -f $S/rootcause/invalid.mjs ] && node $S/rootcause/invalid.mjs $out-decoded.jsonl $out-invalid.json | $PY -c "import json,sys; d=json.load(sys.stdin); print('$run $set_ invalid', d['invalid'], 'no circuit', d['no circuit'], d['by code, wire type and key'])" ;;
cg)
  run=$2; model=$3; shift 3; mkdir -p $E/runs/$run
  if [ "${RECS:-v6}" = v4 ]; then B="--train $E/v4/train --eval $E/v4/fresh-f --holder --stack --tf-dev-only"; else B=$BASE; fi
  cmd="tools/gpu-run.sh $PY $S/rootcause/closegroups.py $S $B --out $E/runs/$run --eval-only --result-name cg-result.json --init $model $*"
  manifest $E/runs/$run closegroups "$model" "none (evaluation only), records ${RECS:-v6}" "$cmd"
  $cmd > $E/runs/$run.cg.log 2>&1
  $PY -c "import json; d=json.load(open('$E/runs/$run/closegroups.json')); print('$run', json.dumps(d))" ;;
paired)
  set_=$2; a=$3; b=$4
  case $set_ in dev300) GOLD=$E/dev300.jsonl ;; dev500) GOLD=$E/dev500.jsonl ;; dev) GOLD=$E/dev.jsonl ;; fresh-f) GOLD=$SOP_NLU_LOCAL_DATA/brainvss/b1/fresh-f.jsonl ;; esac
  CUDA_VISIBLE_DEVICES= $PY $S/rootcause/paired.py $GOLD $O/$a-$set_ $O/$b-$set_ ;;
table)
  shift; $PY $S/rootcause/tftable.py $(for r in "$@"; do echo $E/runs/$r; done) ;;
*) echo "usage: e2.sh tf|train|decode|paired|table ..."; exit 1 ;;
esac
