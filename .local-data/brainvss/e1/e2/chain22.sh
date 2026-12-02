#!/usr/bin/env bash
# One epoch from c5 followed by the two chain21 official sample decodes.
set -euo pipefail
cd /home/salboaie/work/sopworlds/soplang-nlu
E=.local-data/brainvss/e1
export SNAP="$PWD/$E/snap-1f0a0b3"
export PYTHONPATH="$SNAP/strategies/rvss/model"
S=$SNAP/strategies/brainvss/e1
O=.local-data/official/2026-11-30-official-1
PY=/home/salboaie/nlp-venv/bin/python
run=v10-ka-c6
init=$E/runs/v9-ka-c5
dir=$E/runs/$run
tag=$run-n
nb=v10kac6nb
# Preload the snapshot's core before prep.py inserts the historical live checkout path.
python=("$PY" -c 'import core, runpy, sys; del sys.argv[0]; runpy.run_path(sys.argv[0], run_name="__main__")')
arch=(--train "$E/v10/train" --eval "$E/v10/dev" --holder --stack --rp --mwire --tf-dev-only --fast-real --fast-votes --valid-rules 1 --kind-lex 5 --lex 5 --seed 1 --bs 128 --loss-share --kind-attn 4)
rates=(--lr 0.005 --lr-phase 0.005 --lr-scalar 0.002 --pct-start 0.05)

train1() {
  mkdir -p "$dir"
  [[ ! -e "$dir/model.pt" ]] || { echo "Checkpoint already exists in $dir" >&2; return 1; }
  local args=("${python[@]}" "$S/rootcause/tfeval.py" "$S" "${arch[@]}" --out "$dir" --epochs 1 "${rates[@]}" --init "$init")
  CUDA_VISIBLE_DEVICES= "${args[@]}" --cpu --eval-only --eval-limit 1 --out "$dir/preflight" > "$dir/preflight.log" 2>&1
  grep -E '^init: (TL|TK) rows carried over|^init from ' "$dir/preflight.log"
  local cmd=(tools/gpu-run.sh "${args[@]}")
  "$PY" - "$dir/manifest.json" "${cmd[@]}" <<'PY'
import datetime, json, shlex, sys
with open(sys.argv[1], 'w') as f:
    json.dump(dict(run='v10-ka-c6', records='v10', commit='1f0a0b3', init='v9-ka-c5',
                   budget='1 epoch of v10', command=shlex.join(sys.argv[2:]),
                   date=datetime.datetime.now().isoformat(timespec='seconds')), f, indent=2)
    f.write('\n')
PY
  "${cmd[@]}" > "$dir.log" 2>&1
  cp "$dir/result.json" "$dir/tf-dev.json"
  CUDA_VISIBLE_DEVICES= "$PY" "$S/rootcause/tftable.py" "$dir" >> "$E/e2/scratch.log"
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
  cp "$O/$nb-outputs.jsonl" eval-results/2026-11-30-official-1/readers/brainvss-v10kac6gb.sample.jsonl
}
case "${1:-all}" in
  all) train1; readfree ;;
  train) train1 ;;
  readfree) readfree ;;
  *) exit 2 ;;
esac
