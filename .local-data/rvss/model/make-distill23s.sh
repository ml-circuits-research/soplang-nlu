#!/usr/bin/env bash
# Rebuild the E1 distillation export from pinned syntactic labels. Run from anywhere.
set -euo pipefail
cd /home/salboaie/work/sopworlds/soplang-nlu
export CUDA_VISIBLE_DEVICES= SOP_STATIONS=webmeet-2026-11-27
code=1f0a0b3d3e79519b5983eab7f3f1b1571eef9a00
data=d74e41e6b6e067a1c51916d797656e9768f2831c
E=$PWD/.local-data/brainvss/e1
M=$PWD/.local-data/rvss/model
W=$PWD/.local-data/rvss/at-d23
export SNAP="$E/snap-${code:0:7}"
mkdir -p "$W" "$SNAP" "$E/v10"
if [[ ! -f "$SNAP/strategies/brainvss/e1/prep.py" ]]; then
    git archive "$code" | tar -x -C "$SNAP"
fi
# build-d20 expects the fixed E1 dev list relative to its source tree.
mkdir -p "$SNAP/.local-data/brainvss/e1"
ln -sf "$E/dev.jsonl" "$SNAP/.local-data/brainvss/e1/dev.jsonl"
if [[ ! -d "$W/dataset/.git" ]]; then
    git clone --local --no-checkout ../webmeet-dataset "$W/dataset"
    git -C "$W/dataset" sparse-checkout set syntactic nlu
    git -C "$W/dataset" checkout --detach "$data"
fi
[[ $(git -C "$W/dataset" rev-parse HEAD) == "$data" ]]
[[ -z $(git -C "$W/dataset" status --porcelain -- syntactic nlu) ]]
# The oracle and export import two modules by absolute checkout path. Resolve both
# from the archive, including in moves.mjs workers. Output paths still point to M.
cat > "$W/frozen-imports.mjs" <<'JS'
import {registerHooks} from 'node:module'
import {join} from 'node:path'
const root = process.cwd()
const imports = new Map(['lib/syntax.mjs', 'tests/benchmark/syntax/lib.mjs', 'strategies/rvss/hierarchy-checks/v2/oracle2.mjs']
    .map(file => [join(root, file), join(process.env.SNAP, file)]))
registerHooks({resolve(specifier, context, next) {
    return next(imports.get(specifier) ?? specifier, context)
}})
JS
export NODE_OPTIONS="--import=$W/frozen-imports.mjs"
select_rows() {
    date -Is > "$W/start"
    free -g > "$W/ram-start.log"
    /usr/bin/time -v -o "$W/select.time" node --max-old-space-size=12000 "$SNAP/strategies/rvss/data/build-d20.mjs" \
        --out "$W" --dataset "$W/dataset" > "$W/select.log"
}
export_parts() {
    # q is entirely outside the pick sample. f is the held-out fresh-f partition.
    for part in a b c p e; do
        free -g >> "$W/ram-parts.log"
        /usr/bin/time -v -o "$W/$part/moves.time" node --max-old-space-size=24000 \
            "$SNAP/strategies/rvss/data/moves.mjs" --in "$W/$part" --threads 4 \
            > "$W/$part/moves.log" 2> "$W/$part/moves.err"
        node "$SNAP/strategies/rvss/model/export.mjs" --in "at-d23/$part" --name "distill23-$part" \
            --no-labels > "$W/$part/export.log"
        mv "$M/distill23-$part.jsonl" "$W/$part/export.jsonl"
    done
}
finish() {
    node "$M/make-distill23s.mjs" join > "$W/join.log"
    node "$M/make-distill23s.mjs" stations > "$W/stations-select.log"
    node "$SNAP/lib/stations.mjs" --model "$SOP_STATIONS" "$W/stations-d23.jsonl" "$W/station-inputs.jsonl" > "$W/stations.log"
    mv "$W/stations-d23.jsonl" "$M/stations-d23.jsonl"
    node "$M/make-distill23s.mjs" changes > "$W/changes.log"
    node "$M/make-distill23s.mjs" eval > "$W/eval-inputs.log"
    date -Is > "$W/finished"
}
case ${1:-all} in
    select) select_rows ;;
    export) export_parts ;;
    finish) finish ;;
    all) select_rows; export_parts; finish ;;
    *) echo "Usage: $0 [all|select|export|finish]" >&2; exit 2 ;;
esac
