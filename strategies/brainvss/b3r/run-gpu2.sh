#!/usr/bin/env bash
# brainVSS B3r: the GPU jobs for the dev split fresh e (after run-gpu.sh): ModernBERT holdout-e5 and mb-noA score
# every fresh-e candidate, one job at a time through tools/gpu-run.sh.
set -euo pipefail
. "$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)/../../../tools/local-paths.sh"   # SOP_NLU_LOCAL_DATA, SOP_NLU_RUNS
cd /home/salboaie/work/sopworlds/soplang-nlu
O=$SOP_NLU_LOCAL_DATA/brainvss/b3r; PY=/home/salboaie/nlp-venv/bin/python; V=$PWD/tests/benchmark/syntax/verifier
until grep -q '^done' $O/run-gpu.log 2>/dev/null; do sleep 30; done
[ -f $O/mb-e5-fresh-e.jsonl ] || tools/gpu-run.sh $PY $V/score.py --in $O/pool-fresh-e-circuits.jsonl --out $O/mb-e5-fresh-e.jsonl \
  --model $SOP_NLU_LOCAL_DATA/verifier/models/holdout-e5 --device cuda > $O/mb-e5-fresh-e.log 2>&1
[ -f $O/mb-noA-fresh-e.jsonl ] || tools/gpu-run.sh $PY $V/score.py --in $O/pool-fresh-e-circuits.jsonl --out $O/mb-noA-fresh-e.jsonl \
  --model $O/mb-noA --device cuda > $O/mb-noA-fresh-e.log 2>&1
echo done
