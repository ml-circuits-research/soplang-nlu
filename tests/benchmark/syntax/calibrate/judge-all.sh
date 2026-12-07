#!/bin/bash
# Calibration step 4: Codex judges every part of the sample in full mode (verdict + corrected circuit), at most
# 4 parts at a time. Resumable: judge-batch.mjs skips the rows of a part that already have a verdict.
#   tests/benchmark/syntax/calibrate/judge-all.sh [parts folder, default $SOP_NLU_RUNS/2026-11-28-calibration/parts] [parallel, default 4]
. "$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)/../../../../tools/local-paths.sh"   # SOP_NLU_LOCAL_DATA, SOP_NLU_RUNS
R=/home/salboaie/work/sopworlds/soplang-nlu; P=${1:-$SOP_NLU_RUNS/2026-11-28-calibration/parts}; j=${2:-4}
cd $R
ls $P/part-*.csv | xargs -P $j -I{} sh -c 'node tests/benchmark/syntax/codex/judge-batch.mjs {} --mode full --rows 150 > "${1%.csv}.out" 2>&1' _ {}
echo "judged $(cat $P/*.verdicts.jsonl | wc -l) rows $(date +%T)"
