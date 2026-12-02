#!/usr/bin/env bash
# Capacity experiment: two attention passes, five epochs from scratch, then official greedy and beam readings.
set -euo pipefail
cd /home/salboaie/work/sopworlds/soplang-nlu
E=.local-data/brainvss/e1
revision=${CHAIN23_COMMIT:-$(git log -1 --format=%h -- strategies/brainvss/e1/train.py)}
export SNAP="$PWD/$E/snap-$revision"
if [[ ! -e "$SNAP/strategies/brainvss/e1/train.py" ]]; then
  mkdir -p "$SNAP"
  git archive "$revision" lib strategies/brainvss strategies/rvss tests/benchmark/syntax schemas package.json | tar -x -C "$SNAP"
fi
export PYTHONPATH="$SNAP/strategies/rvss/model"
S=$SNAP/strategies/brainvss/e1
O=.local-data/official/2026-11-30-official-1
PY=/home/salboaie/nlp-venv/bin/python
run=v10-ka2-k5
init=
dir=$E/runs/$run
tag=$run-n
nb=v10ka2k5nb
# Preload the snapshot's core before prep.py inserts the historical live checkout path.
python=("$PY" -c 'import core, runpy, sys; del sys.argv[0]; runpy.run_path(sys.argv[0], run_name="__main__")')
arch=(--train "$E/v10/train" --eval "$E/v10/dev" --holder --stack --rp --mwire --tf-dev-only --fast-real --fast-votes --valid-rules 1 --kind-lex 5 --lex 5 --seed 1 --bs 128 --loss-share --kind-attn 4 --kind-attn-passes 2)
rates=(--lr 0.005 --lr-phase 0.005 --lr-scalar 0.002 --pct-start 0.05)

train_stage() {
  local name=$1 base=$2 epochs=$3
  local target=$E/runs/$name
  mkdir -p "$target"
  [[ ! -e "$target/model.pt" ]] || { echo "Checkpoint already exists in $target" >&2; return 1; }
  local lr=("${rates[@]}") start=()
  if [[ -z "$base" ]]; then
    lr=(--lr 0.01 --lr-phase 0.02 --lr-scalar 0.005 --pct-start 0.05)
    start=(--epoch-checkpoints)
  else
    start=(--init "$E/runs/$base")
  fi
  local cmd=(tools/gpu-run.sh "${python[@]}" "$S/rootcause/tfeval.py" "$S" "${arch[@]}"
             --out "$target" --epochs "$epochs" "${lr[@]}" "${start[@]}")
  "$PY" - "$target/manifest.json" "$revision" "$name" "$base" "$epochs" "${cmd[@]}" <<'PYMAN'
import datetime, json, shlex, sys
path, commit, run, base, epochs = sys.argv[1:6]
with open(path, 'w') as f:
    json.dump(dict(run=run, records='v10', commit=commit, init=base or None, seed=1,
                   differs='--kind-attn-passes 2 (c6: 1)', budget=epochs + ' epochs of v10',
                   command=shlex.join(sys.argv[6:]), date=datetime.datetime.now().isoformat(timespec='seconds')), f, indent=2)
    f.write('\n')
PYMAN
  echo "$(date +%FT%T) start $name from ${base:-scratch}"
  "${cmd[@]}" > "$target.log" 2>&1
  cp "$target/result.json" "$target/tf-dev.json"
  if [[ -e "$target/epoch-1/result.json" ]]; then
    "$PY" - "$target" <<'PYMAN'
import json, sys
from pathlib import Path
p=Path(sys.argv[1]); m=json.loads((p/'manifest.json').read_text())
m.update(run=m['run']+'/epoch-1', budget='first epoch of the uninterrupted two-epoch initial schedule')
(p/'epoch-1/manifest.json').write_text(json.dumps(m, indent=2)+'\n')
PYMAN
    CUDA_VISIBLE_DEVICES= "$PY" "$S/rootcause/tftable.py" "$target/epoch-1" | tee -a "$E/e2/chain23-dev.md"
  fi
  CUDA_VISIBLE_DEVICES= "$PY" "$S/rootcause/tftable.py" "$target" | tee -a "$E/e2/chain23-dev.md"
  df -h .
  free -h
}
train_all() {
  [[ -z "$(git status --short strategies/brainvss/e1 strategies/rvss/model)" ]]
  train_stage v10-ka2-k2 "" 2
  train_stage v10-ka2-k3 v10-ka2-k2 1
  train_stage v10-ka2-k4 v10-ka2-k3 1
  train_stage v10-ka2-k5 v10-ka2-k4 1
}

decode() {
  local name=$1 shards=$2
  shift 2
  local i pid rss status=0
  local pids=() parts=() active=()
  for ((i=0; i<shards; i++)); do
    parts+=("$O/$name.part$i")
    CUDA_VISIBLE_DEVICES= "${python[@]}" "$S/decode.py" "$dir" "$O/$run-inputs.jsonl" \
      "$O/stations-fresh.jsonl" "$O/$name.part$i" --shard "$i/$shards" --end-open --valid-rules 1 "$@" \
      > "$O/$name.part$i.log" 2>&1 &
    pids+=("$!")
  done
  while true; do
    mapfile -t active < <(jobs -pr)
    (( ${#active[@]} )) || break
    for pid in "${active[@]}"; do
      rss=$(ps -o rss= -p "$pid" 2>/dev/null || true)
      if (( ${rss:-0} > 6291456 )); then
        kill "$pid" 2>/dev/null || true
        echo "Stopped decode worker $pid at $rss KiB" >&2
      fi
    done
    sleep 10
  done
  for pid in "${pids[@]}"; do wait "$pid" || status=1; done
  (( status == 0 )) || return 1
  cat "${parts[@]}" > "$O/$name-decoded.jsonl"
  [[ $(wc -l < "$O/$name-decoded.jsonl") -eq $(wc -l < "$O/inputs.jsonl") ]]
}

readfree() {
  node --input-type=module - "$O" "$run" <<'JS'
import fs from 'node:fs'
import assert from 'node:assert/strict'
const {readerInput} = await import(process.env.SNAP + '/lib/syntax.mjs')
const [folder, run] = process.argv.slice(2)
const rows = fs.readFileSync(folder + '/inputs.jsonl', 'utf8').trimEnd().split('\n').map(JSON.parse)
const data = rows.map(row => {
  const input = readerInput(row.text)
  assert.deepEqual(input.words, row.words, 'Official station key changed for ' + row.id)
  return JSON.stringify({...row, ...input})
})
fs.writeFileSync(folder + '/' + run + '-inputs.jsonl', data.join('\n') + '\n')
JS
  decode "$tag" 2 --beam 1
  local hook="$PWD/.local-data/rvss/at-d23/frozen-imports.mjs"
  node --import="$hook" --max-old-space-size=12000 "$S/write.mjs" "$O/$tag-decoded.jsonl" "$O/$tag-outputs.jsonl" > "$O/$tag-write.json"
  OMP_NUM_THREADS=2 decode "$nb" 4 --beam 8 --nbest 8 --branch 4 --fast
  node --import="$hook" "$O/nbest-readings.mjs" "$O/$nb-decoded.jsonl" "$O/$nb-outputs.jsonl" \
    --delta 1 --max 3 --greedy "$O/$tag-outputs.jsonl" > "$O/$nb-readings.json"
  # Compare the entire ID/text map before publishing the reader output.
  node --input-type=module - "$O" "$run" "$tag" "$nb" <<'JS'
import fs from 'node:fs'
import assert from 'node:assert/strict'
const [dir, run, tag, nb] = process.argv.slice(2)
const read = name => fs.readFileSync(dir + '/' + name + '.jsonl', 'utf8').trimEnd().split('\n').map(JSON.parse)
const keys = rows => rows.map(r => JSON.stringify([r.id,r.text])).sort()
const expected = keys(read(run + '-inputs'))
assert.deepEqual(keys(read(tag + '-outputs')), expected)
const out = read(nb + '-outputs')
assert.deepEqual(keys(out), expected)
assert(out.every(r => r.readings.length <= 3 && (r.readings[0] ?? null) === r.sop))
JS
  cp "$O/$nb-outputs.jsonl" eval-results/2026-11-30-official-1/readers/brainvss-v10ka2k5gb.sample.jsonl
}
case "${1:-all}" in
  all) train_all; readfree ;;
  train) train_all ;;
  readfree) readfree ;;
  *) exit 2 ;;
esac
