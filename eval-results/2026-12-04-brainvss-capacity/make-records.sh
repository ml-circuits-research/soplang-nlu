#!/usr/bin/env bash
# Capacity diagnosis: teacher-forcing records of the judged real pieces (accepted circuits), through the same oracle,
# export, station model and prep.py flags as brainVSS records v11-v14 (.local-data/brainvss/e1/v12/make.sh). CPU only.
set -euo pipefail
cd /home/salboaie/work/sopworlds/soplang-nlu
E=$PWD/.local-data/brainvss/e1; R=$PWD/.local-data/rvss/model; O=$E/capacity; P=$O/part; H=$PWD/eval-results/2026-12-04-brainvss-capacity
export SNAP=$E/snap-f634bbd SOP_STATIONS=webmeet-2026-11-27 CUDA_VISIBLE_DEVICES=
PY=/home/salboaie/nlp-venv/bin/python
frozen() { NODE_OPTIONS="--import=$PWD/.local-data/rvss/at-d24/frozen-imports.mjs" "$@"; }
mkdir -p "$P"
frozen node "$H/select.mjs" "$P" > "$O/select.log"
frozen node --max-old-space-size=8000 "$SNAP/strategies/rvss/data/moves.mjs" --in "$P" --threads 2 > "$P/moves.log" 2> "$P/moves.err"
name=capacity-export-$$
frozen node "$SNAP/strategies/rvss/model/export.mjs" --in "../brainvss/e1/capacity/part" --name "$name" --no-labels > "$P/export.log"
mv "$R/$name.jsonl" "$P/export.jsonl"
frozen node "$E/v12/join.mjs" "$P" "$P/export.jsonl" "$O/real.jsonl" > "$O/join.log"
node "$SNAP/lib/stations.mjs" --model "$SOP_STATIONS" "$O/stations.jsonl" "$O/real.jsonl" > "$O/stations.log"
ST="$O/stations.jsonl,$R/stations.jsonl,$R/stations-fresh-f.jsonl,$R/stations-d20.jsonl,$R/stations-d21.jsonl,$R/stations-d22.jsonl,$R/stations-d23.jsonl,$R/stations-d24.jsonl"
export PYTHONPATH="$SNAP/strategies/rvss/model"
"$PY" -c 'import core, runpy, sys; del sys.argv[0]; runpy.run_path(sys.argv[0], run_name="__main__")' "$SNAP/strategies/brainvss/e1/prep.py" \
    eval "$O/real.jsonl" "$ST" "$O/real" --workers 1 --live --rp --mwire --parity2 --valid-rules 1 --held-conjuncts > "$O/prep.log" 2>&1
echo done
