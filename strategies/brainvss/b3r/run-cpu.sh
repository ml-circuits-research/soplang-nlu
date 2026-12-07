#!/usr/bin/env bash
# brainVSS B3r: every CPU step, in order (at most 3 CPU processes at a time; the GPU steps are run-gpu.sh).
set -euo pipefail
. "$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)/../../../tools/local-paths.sh"   # SOP_NLU_LOCAL_DATA, SOP_NLU_RUNS
cd /home/salboaie/work/sopworlds/soplang-nlu
O=$SOP_NLU_LOCAL_DATA/brainvss/b3r; R=$SOP_NLU_LOCAL_DATA/rvss/model; B2=$SOP_NLU_LOCAL_DATA/brainvss/b2; PY=/home/salboaie/nlp-venv/bin/python
ST=$R/stations.jsonl,$R/stations-fresh-f.jsonl; STB=$ST,$B2/stations-b2.jsonl
FE=$SOP_NLU_RUNS/2026-11-28-syntax-benchmark-fresh-e; FF=$SOP_NLU_RUNS/2026-11-28-syntax-benchmark-fresh-f
export CUDA_VISIBLE_DEVICES=""
step() { [ -s "$1" ] && return 1 || return 0; }      # skip a step whose output exists
mkdir -p $O/fresh-e $O/feat
# 1. rVSS a19b n-best (beam 10) and a19b's own reading (beam 4) where no published a19b output exists (fresh e)
step $O/nbest10-fresh-f.jsonl && $PY strategies/brainvss/b3r/nbest.py $R/vsa2k2hmm-a19b $SOP_NLU_LOCAL_DATA/rvss/runs/fresh-f/inputs.jsonl $O/nbest10-fresh-f.jsonl --beam 10 --workers 3 --stations $ST
step $O/fresh-e/inputs.jsonl && node strategies/brainvss/b3r/inputs.mjs $FE $O/fresh-e/inputs.jsonl
step $O/fresh-e/nbest10.jsonl && $PY strategies/brainvss/b3r/nbest.py $R/vsa2k2hmm-a19b $O/fresh-e/inputs.jsonl $O/fresh-e/nbest10.jsonl --beam 10 --workers 2 --stations $ST
step $O/fresh-e/nbest4.jsonl && $PY strategies/brainvss/b3r/nbest.py $R/vsa2k2hmm-a19b $O/fresh-e/inputs.jsonl $O/fresh-e/nbest4.jsonl --beam 4 --workers 2 --stations $ST
step $O/nbest4-fresh-f.jsonl && $PY strategies/brainvss/b3r/nbest.py $R/vsa2k2hmm-a19b $SOP_NLU_LOCAL_DATA/rvss/runs/fresh-f/inputs.jsonl $O/nbest4-fresh-f.jsonl --beam 4 --workers 2 --stations $ST
# 2. candidate pools (fresh f: test; fresh e: dev split of the operating points) and the reranker's registry groups
step $O/pool-fresh-f.jsonl && node --max-old-space-size=8000 strategies/brainvss/b3r/candidates.mjs $FF $O/nbest10-fresh-f.jsonl $FF/rvss.jsonl $O/pool-fresh-f.jsonl $O/pool-fresh-f-circuits.jsonl
step $O/pool-fresh-e.jsonl && node --max-old-space-size=8000 strategies/brainvss/b3r/candidates.mjs $FE $O/fresh-e/nbest10.jsonl $O/fresh-e/nbest4.jsonl $O/pool-fresh-e.jsonl $O/pool-fresh-e-circuits.jsonl
step $O/regpool.jsonl && node --max-old-space-size=8000 strategies/brainvss/b3r/regpool.mjs $O/regpool.jsonl $O/regpool-circuits.jsonl
ln -sf regpool.jsonl $O/pool-regA.jsonl
step $O/fresh-e-texts.jsonl && zcat $FE/sample.json.gz | $PY -c "import json,sys; [print(json.dumps({'text':r['text']})) for r in json.load(sys.stdin)]" > $O/fresh-e-texts.jsonl
step $O/mb-noA-data/train.jsonl && node --max-old-space-size=8000 strategies/brainvss/b3r/mb-data.mjs $O/mb-noA-data fresh=$O/pool-fresh-f-circuits.jsonl regA=$O/regpool-circuits.jsonl
# 3. B2's guided-score features of every candidate (rb-noA route book), one process, 2 threads each
for s in fresh-f fresh-e regA; do
  c=$O/pool-$s-circuits.jsonl; [ $s = regA ] && c=$O/regpool-circuits.jsonl
  step $O/pool-$s-moves.jsonl && node --max-old-space-size=8000 strategies/brainvss/b2/to-moves.mjs $c $O/pool-$s-moves.jsonl
  step $O/feat/$s.jsonl && $PY strategies/brainvss/b2/features.py $B2/runs/rb-noA $O/pool-$s-moves.jsonl $STB $O/feat/$s.jsonl --threads 2 > $O/feat/$s.log 2>&1
done
echo done
