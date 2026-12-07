#!/bin/bash
# Bulk labelling: keeps the chunk pipeline moving while the readers run. Every 10 minutes: join the chunks whose spaCy
# and rVSS circuits are complete, score them on the GPU (one tools/gpu-run.sh job, which waits for the GPU lock),
# join the scores, and route the scored chunks by the rule (once $SOP_NLU_RUNS/2026-11-29-bulk-general/rule.json exists).
# Ends when every chunk is routed. Labels are written separately (route.mjs apply), at the Codex step boundaries.
#   tests/benchmark/syntax/bulk/drive.sh
. "$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)/../../../../tools/local-paths.sh"   # SOP_NLU_LOCAL_DATA, SOP_NLU_RUNS
R=/home/salboaie/work/sopworlds/soplang-nlu; D=$SOP_NLU_LOCAL_DATA/bulk-general; B=$R/tests/benchmark/syntax/bulk
cd $R
n=$(ls $D/rvss/inputs-*.jsonl | wc -l)
while true; do
  echo "$(date +%T) circuits $(node --max-old-space-size=16000 $B/join.mjs circuits)" >> $D/drive.log
  waiting=0; for f in $D/chunks/score-in-*.jsonl; do x=${f##*/score-in-}; [ -s $D/chunks/scored-$x ] || waiting=1; done
  [ $waiting = 1 ] && $B/score-chunks.sh >> $D/drive.log 2>&1
  echo "$(date +%T) scores $(node $B/join.mjs scores)" >> $D/drive.log
  [ -e $SOP_NLU_RUNS/2026-11-29-bulk-general/rule.json ] && echo "$(date +%T) route $(node $B/route.mjs route)" >> $D/drive.log
  [ $(ls $D/routed/codex-*.jsonl 2>/dev/null | wc -l) -ge $n ] && { echo "$(date +%T) all chunks routed" >> $D/drive.log; break; }
  sleep 600
done
