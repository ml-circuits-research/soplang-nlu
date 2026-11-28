#!/usr/bin/env bash
# brainVSS B3c, every step: export (CPU), groups (3 CPU processes), critic training (one GPU job through
# tools/gpu-run.sh; the Python process exits when it is done), grouping search (CPU).
#   strategies/brainvss/b3c/run.sh [export] [groups] [critic] [search]      (default: all four)
set -euo pipefail
cd /home/salboaie/work/sopworlds/soplang-nlu
B=.local-data/brainvss/b3c; PY=/home/salboaie/nlp-venv/bin/python; H=strategies/brainvss/b3c
export OMP_NUM_THREADS=1 OPENBLAS_NUM_THREADS=1
steps=("$@"); [ ${#steps[@]} -eq 0 ] && steps=(export groups critic search)
for s in "${steps[@]}"; do case $s in
  export) node --max-old-space-size=12000 $H/export.mjs $B/messages.jsonl ;;
  groups) for i in 0 1 2; do $PY $H/groups.py $B/messages.jsonl $B/groups --shard $i --shards 3 > $B/groups-$i.log 2>&1 & done; wait ;;
  critic) tools/gpu-run.sh $PY $H/critic.py $B/groups $B/runs --variants vsa-mlp,bow-mlp --seeds 1,2,3 > $B/critic-mlp.log 2>&1
          tools/gpu-run.sh $PY $H/critic.py $B/groups $B/runs --variants size-mlp,vsa-lr,bow-lr --seeds 1 > $B/critic-other.log 2>&1 ;;
  search) for v in vsa-mlp-s1 bow-mlp-s1 size-mlp-s1; do $PY $H/search.py $B/messages.jsonl $B/runs/$v $B/search-$v.json --threads 1 > $B/search-$v.log 2>&1 & done; wait ;;
esac; done
