# Official raw greedy and greedy-first beam outputs for the selected E1 reader.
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
  cp "$O/$nb-outputs.jsonl" eval-results/2026-11-30-official-1/readers/brainvss-${reader}gb.sample.jsonl
}
