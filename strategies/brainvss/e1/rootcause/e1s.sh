#!/usr/bin/env bash
# brainVSS E1S: a sequence of screens (E1S.md). Each item "run:steps:train args" fine-tunes from e1l-k3 (screen.sh train,
# GPU) and is decoded greedy on dev500 (screen.sh decode, CPU) while the next one trains. One decode at a time.
#   [WAITFOR="files"] strategies/brainvss/e1/rootcause/e1s.sh "e1s-base:470:" "e1s-star4:470:--starread 4" ...
. "$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)/../../../../tools/local-paths.sh"   # SOP_NLU_LOCAL_DATA, SOP_NLU_RUNS
cd /home/salboaie/work/sopworlds/soplang-nlu
S=strategies/brainvss/e1/rootcause; E=$SOP_NLU_LOCAL_DATA/brainvss/e1; LOG=$E/screens/e1s.log; mkdir -p $E/screens
say() { echo "$(date +%FT%T) $*" | tee -a $LOG; }
dpid=
for item in "$@"; do
  run=${item%%:*}; rest=${item#*:}; steps=${rest%%:*}; args=${rest#*:}
  if [ ! -f $E/runs/$run/model.pt ]; then
    say "train $run ($steps steps) $args"
    STEPS=$steps $S/screen.sh train $run $args
    say "end train $run: $( [ -f $E/runs/$run/model.pt ] && echo ok || echo FAILED )"
    [ -f $E/runs/$run/model.pt ] || continue
  fi
  [ -n "$dpid" ] && wait $dpid
  for f in ${WAITFOR:-}; do while [ ! -f $f ]; do sleep 30; done; done      # e.g. another job's decode measure file (CPU budget)
  ( $S/screen.sh decode $run b1 >> $LOG 2>&1 ) & dpid=$!
done
[ -n "$dpid" ] && wait $dpid
say "done"
