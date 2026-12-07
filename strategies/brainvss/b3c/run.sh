#!/usr/bin/env bash
# brainVSS B3c, every step: export (CPU), groups (3 CPU processes), critic training (one GPU job through
# tools/gpu-run.sh; the Python process exits when it is done), grouping search (CPU).
#   strategies/brainvss/b3c/run.sh [export] [groups] [critic] [search] [v2]      (default: the first four; v2 = B3c v2)
set -euo pipefail
. "$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)/../../../tools/local-paths.sh"   # SOP_NLU_LOCAL_DATA, SOP_NLU_RUNS
cd /home/salboaie/work/sopworlds/soplang-nlu
B=$SOP_NLU_LOCAL_DATA/brainvss/b3c; PY=/home/salboaie/nlp-venv/bin/python; H=strategies/brainvss/b3c
export OMP_NUM_THREADS=1 OPENBLAS_NUM_THREADS=1
steps=("$@"); [ ${#steps[@]} -eq 0 ] && steps=(export groups critic search)
for s in "${steps[@]}"; do case $s in
  export) node --max-old-space-size=12000 $H/export.mjs $B/messages.jsonl ;;
  groups) for i in 0 1 2; do $PY $H/groups.py $B/messages.jsonl $B/groups --shard $i --shards 3 > $B/groups-$i.log 2>&1 & done; wait ;;
  critic) tools/gpu-run.sh $PY $H/critic.py $B/groups $B/runs --variants vsa-mlp,bow-mlp --seeds 1,2,3 > $B/critic-mlp.log 2>&1
          tools/gpu-run.sh $PY $H/critic.py $B/groups $B/runs --variants size-mlp,vsa-lr,bow-lr --seeds 1 > $B/critic-other.log 2>&1 ;;
  search) for v in vsa-mlp-s1 bow-mlp-s1 size-mlp-s1; do $PY $H/search.py $B/messages.jsonl $B/runs/$v $B/search-$v.json --threads 1 > $B/search-$v.log 2>&1 & done; wait ;;
  v2)     # B3c v2: every run of the README, in the order they were made (one GPU job at a time)
          node $H/accepted-by.mjs $B/v2/accepted-by.json
          $PY $H/prep2.py $B/messages.jsonl $B/v2/data; $PY $H/prep2.py $B/messages.jsonl $B/v2/data-w
          R=$B/v2/runs; V1=v1:$B/runs/vsa-mlp-s1; G="tools/gpu-run.sh $PY"
          $G $H/train2.py $B/v2/data $R --runs "bce:loss=bce,epochs=3;hinge:loss=hinge,epochs=4;hinge-aux:loss=hinge,aux=1,epochs=4;hinge-aux-v1init:loss=hinge,aux=1,epochs=4,init=$V1;hinge-aux-bceinit:loss=hinge,aux=1,epochs=3,init=$R/bce" > $B/v2/train-1.log 2>&1
          $G $H/train2.py $B/v2/data $R --runs "vsa2-hinge-aux:feat=vsa2,loss=hinge,aux=1,epochs=8,hidden=512;vsa2-bce:feat=vsa2,loss=bce,epochs=8,hidden=512;bow-hinge-aux:feat=bow,loss=hinge,aux=1,epochs=8,hidden=512" > $B/v2/train-2.log 2>&1
          $G $H/train3.py $B/v2/data $R --runs "v2s-hinge:init=$V1,epochs=4,limit=40000,lr=1e-4;v2s-hinge-lr3:init=$V1,epochs=4,limit=40000,lr=3e-4" > $B/v2/train-3.log 2>&1
          $G $H/train2.py $B/v2/data-w $R --runs "vsa2-jw3:feat=vsa2,loss=hinge,aux=1,jw=3,epochs=14,hidden=512;vsa2-jw1-e14:feat=vsa2,loss=hinge,aux=1,jw=1,epochs=14,hidden=512;bow-jw3:feat=bow,loss=hinge,aux=1,jw=3,epochs=14,hidden=512" > $B/v2/train-4.log 2>&1
          $G $H/train3.py $B/v2/data-w $R --runs "v2s-K4-jw3-s1:init=$V1,jw=3,lr=3e-4,K=4,epochs=6,limit=48000,seed=1;v2s-K1-jw3-s1:init=$V1,jw=3,lr=3e-4,K=1,epochs=6,limit=48000,seed=1" > $B/v2/train-5.log 2>&1
          $G $H/train3.py $B/v2/data-w $R --runs "v2s-K4-jw3-s2:init=$V1,jw=3,lr=3e-4,K=4,epochs=6,limit=48000,seed=2;v2s-K4-jw3-s3:init=$V1,jw=3,lr=3e-4,K=4,epochs=6,limit=48000,seed=3" > $B/v2/train-7.log 2>&1
          # not run (dropped, GPU queue): seeds 2 and 3 of the flat setting
          # $G $H/train2.py $B/v2/data-w $R --runs "vsa2-jw3-s2:feat=vsa2,loss=hinge,aux=1,jw=3,epochs=14,hidden=512,seed=2;vsa2-jw3-s3:feat=vsa2,loss=hinge,aux=1,jw=3,epochs=14,hidden=512,seed=3" > $B/v2/train-6.log 2>&1
          # measured again with other K (CPU): v2s-hinge-lr3 at K = 1, 2, 4; v2s-K4-jw3-s1 at K = 8
          CUDA_VISIBLE_DEVICES= $PY $H/train3.py $B/v2/data $R --runs x --evaluate v2s-hinge-lr3 --K 1,2,4 --cpu
          CUDA_VISIBLE_DEVICES= $PY $H/train3.py $B/v2/data-w $R --runs x --evaluate v2s-K4-jw3-s1 --K 8 --cpu
          $PY $H/summarize2.py $B bce hinge vsa2-bce vsa2-hinge-aux vsa2-jw1-e14 vsa2-jw3 bow-jw3 v2s-hinge-lr3 v2s-K1-jw3-s1 v2s-K4-jw3-s1 > $B/v2/summary.md ;;
esac; done
