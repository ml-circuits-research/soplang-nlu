#!/usr/bin/env bash
# Prepare the train and locked eval arrays with v10 flags and the v11 reader inputs.
set -euo pipefail
cd /home/salboaie/work/sopworlds/soplang-nlu
E=$PWD/.local-data/brainvss/e1
R=$PWD/.local-data/rvss/model
O=$E/v11
SNAP=$E/snap-f634bbd
PY=/home/salboaie/nlp-venv/bin/python
export CUDA_VISIBLE_DEVICES=
export PYTHONPATH="$SNAP/strategies/rvss/model"
ST="$R/stations.jsonl,$R/stations-fresh-f.jsonl,$R/stations-d20.jsonl,$R/stations-d21.jsonl,$R/stations-d22.jsonl,$R/stations-d23.jsonl,$R/stations-d24.jsonl"
flags=(--live --rp --mwire --parity2 --valid-rules 1 --held-conjuncts)
# Preload the archived core.py before prep.py inserts its historical absolute path.
prep=("$PY" -c 'import core, runpy, sys; del sys.argv[0]; runpy.run_path(sys.argv[0], run_name="__main__")' "$SNAP/strategies/brainvss/e1/prep.py")
for split in fresh-f dev train; do
    src="$O/$split.inputs.jsonl"
    args=(--workers 1)
    kind=eval
    if [[ $split == train ]]; then
        src="$R/distill24s.jsonl"
        args=(--exclude "$R/fresh-f-inputs.jsonl" --workers 2)
        kind=train
    fi
    echo "$(date -Is) ${prep[*]} $kind $src $ST $O/$split ${args[*]} ${flags[*]}" >> "$O/commands.log"
    free -g >> "$O/ram.log"
    /usr/bin/time -v -o "$O/$split.time" "${prep[@]}" "$kind" "$src" "$ST" "$O/$split" "${args[@]}" "${flags[@]}" > "$O/prep-$split.log" 2>&1
done
echo "$(date -Is) done" >> "$O/commands.log"
