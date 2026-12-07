#!/usr/bin/env bash
# brainVSS E1, the matched training budget (ROOT-CAUSE.md section 9, first run): E1 with the stack parts on the live
# records (v4), continued from e1l-s1 one epoch at a time, as the held-out rVSS was trained (../../b3/heldout.sh: one
# fine-tune per epoch, OneCycle schedule with max lr 0.005; teacher forcing only, no roll-in).
# Names: e1l-k<k> = the E1 reader after k epochs with the stack parts (e1c-s1 = k1, on records v3; e1l-s1 = k2, the
# first on the live records v4). Each epoch is decoded greedy on the dev split (night.sh decode <run> dev b1) while the
# next one trains. Stop rule: dev grouping (whole skeleton right) has not improved for 2 epochs, or k = last (8).
#   strategies/brainvss/e1/rootcause/matched.sh [last k, default 8]
set -uo pipefail
. "$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)/../../../../tools/local-paths.sh"   # SOP_NLU_LOCAL_DATA, SOP_NLU_RUNS
cd /home/salboaie/work/sopworlds/soplang-nlu
E=$SOP_NLU_LOCAL_DATA/brainvss/e1; O=$SOP_NLU_LOCAL_DATA/brainvss/rootcause; S=strategies/brainvss/e1/rootcause; last=${1:-8}
LOG=$O/matched.log
grp() { python3 -c "import json,sys; print(json.load(open(sys.argv[1]))['all']['grouping exact %'])" "$O/decode/$1-dev-b1-measure.json" 2>/dev/null; }
name() { if [ "$1" = 1 ]; then echo e1c-s1; elif [ "$1" = 2 ]; then echo e1l-s1; else echo e1l-k$1; fi; }
say() { echo "$(date +%FT%T) $*" | tee -a $LOG; }
# e1l-s1 is trained and decoded by the chain the earlier agent queued; wait for its model
while [ ! -f $E/runs/e1l-s1/model.pt ]; do sleep 60; done
say "e1l-s1 ready"
dpid=
for k in $(seq 3 $last); do
  prev=$(name $((k - 1))); run=$(name $k)
  # stop rule on the dev decodes known now (up to k-2: k-1 is decoded while k trains)
  best=-1; bestk=0
  for j in $(seq 1 $((k - 2))); do
    g=$(grp $(name $j)); [ -z "$g" ] && continue
    if python3 -c "import sys; sys.exit(0 if float(sys.argv[1]) > float(sys.argv[2]) else 1)" "$g" "$best"; then best=$g; bestk=$j; fi
  done
  if [ $bestk -gt 0 ] && [ $((k - 2 - bestk)) -ge 2 ]; then say "stop before $run: best dev grouping $best at k$bestk, no gain for 2 epochs"; break; fi
  if [ ! -f $E/runs/$run/model.pt ]; then
    say "train $run from $prev"
    mkdir -p $E/runs/$run
    $S/night.sh train $run --init $E/runs/$prev
    say "end train $run: $( [ -f $E/runs/$run/model.pt ] && echo ok || echo FAILED )"
    [ -f $E/runs/$run/model.pt ] || break
  fi
  [ -n "$dpid" ] && wait $dpid
  if [ ! -f $O/decode/$run-dev-b1-measure.json ]; then
    ( $S/night.sh decode $run dev b1 >> $LOG 2>&1 ) & dpid=$!
  fi
done
[ -n "$dpid" ] && wait $dpid
for k in $(seq 1 $last); do g=$(grp $(name $k)); [ -n "$g" ] && say "dev grouping $(name $k) $g"; done
