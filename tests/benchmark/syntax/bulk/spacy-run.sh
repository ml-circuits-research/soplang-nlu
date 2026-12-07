#!/bin/bash
# Bulk labelling, step 1: the spaCy strategy (writer code frozen at 3f13f69, the current one: no change to lib/ or
# strategies/spacy since) on every population message without a circuit yet, in population order, on the CPU
# (the parser worker has no GPU path). Resumable (run-spacy.mjs skips messages already in run.jsonl).
#   tests/benchmark/syntax/bulk/spacy-run.sh [workers, default 2]
. "$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)/../../../../tools/local-paths.sh"   # SOP_NLU_LOCAL_DATA, SOP_NLU_RUNS
R=/home/salboaie/work/sopworlds/soplang-nlu; D=$SOP_NLU_LOCAL_DATA/bulk-general
. ~/models/sop-nlu-trf/env.sh
cd $R
node --max-old-space-size=12000 strategies/rvss/data/run-spacy.mjs --code $SOP_NLU_LOCAL_DATA/rvss/code/spacy-3f13f69 --out $D/spacy-run --messages $D/spacy-messages.jsonl --workers ${1:-2} >> $D/spacy-run/progress.log 2>&1
