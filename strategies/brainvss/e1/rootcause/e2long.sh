#!/usr/bin/env bash
# brainVSS E1v2 step 3 (E1V2.md): the base alone continued from e1l-k4 on records v6, one full epoch at a time
# (OneCycle, peak lr 0.005, seed 1: the schedule of rootcause/matched.sh and of each stage of the held-out rVSS), up to
# e2-k<last> (default 8 = 8 epochs with the stack parts, the held-out rVSS's budget).
# After every epoch: the dev table (train.py's, with the loss) and the close groups (GPU), then a greedy dev500 decode and
# the paired comparison with the previous epoch (CPU, while the next epoch trains); full dev decode at k6 and k8.
# Stop rule: train.py's "messages with every move right" on dev has not improved for two epochs.
#   SNAP=$SOP_NLU_LOCAL_DATA/brainvss/e1/snap-<hash> [TRAIN_ARGS="--fast-real --fast-votes"] e2long.sh [first k, default 5] [last k, default 8]
# TRAIN_ARGS (env, optional) is passed by e2.sh train to every train.py run and recorded in each run's manifest.
set -uo pipefail
. "$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)/../../../../tools/local-paths.sh"   # SOP_NLU_LOCAL_DATA, SOP_NLU_RUNS
cd /home/salboaie/work/sopworlds/soplang-nlu
: "${SNAP:?set SNAP}"; export SNAP; export TRAIN_ARGS="${TRAIN_ARGS:-}"
E=$SOP_NLU_LOCAL_DATA/brainvss/e1; R=$E/runs; D=$SNAP/strategies/brainvss/e1/rootcause/e2.sh; first=${1:-5}; last=${2:-8}
LOG=$E/e2/long.log; mkdir -p $E/e2
say() { echo "$(date +%FT%T) $*" | tee -a $LOG; }
name() { if [ "$1" = 4 ]; then echo e1l-k4; else echo e2-k$1; fi; }
emr() { python3 -c "import json,sys; print(json.load(open(sys.argv[1]))['dev split (teacher forcing)']['messages with every move right']['right'])" $R/$1/tf-dev.json 2>/dev/null; }
decodes() {     # <run> <prev run> <k>
  local run=$1 prev=$2 k=$3
  [ -f $E/e2/decode/$prev-dev500-measure.json ] || $D decode $prev dev500 >> $LOG 2>&1
  $D decode $run dev500 >> $LOG 2>&1
  $D paired dev500 $prev $run >> $LOG 2>&1
  if [ "$k" = 6 ] || [ "$k" = 8 ]; then $D decode $run dev >> $LOG 2>&1; fi
}
dpid=; best=-1; bestk=0
say "chain k$first..k$last, snapshot $SNAP, TRAIN_ARGS='$TRAIN_ARGS'"
for k in $(seq $first $last); do
  run=$(name $k); prev=$(name $((k - 1)))
  if [ ! -f $R/$run/model.pt ]; then
    say "train $run from $prev (one epoch)"
    $D train $run $prev epoch >> $LOG 2>&1
    [ -f $R/$run/model.pt ] || { say "train $run FAILED"; break; }
  fi
  [ -f $R/$run/closegroups.json ] || $D cg $run $R/$run >> $LOG 2>&1
  m=$(emr $run); say "$run every move right on dev: $m"
  [ -n "$dpid" ] && wait $dpid
  ( decodes $run $prev $k ) & dpid=$!
  if [ -n "$m" ] && [ "$m" -gt "$best" ]; then best=$m; bestk=$k; fi
  if [ $((k - bestk)) -ge 2 ]; then say "stop after $run: best every-move-right $best at k$bestk, no gain for 2 epochs"; break; fi
done
[ -n "$dpid" ] && wait $dpid
say "done (best every-move-right $best at k$bestk)"
