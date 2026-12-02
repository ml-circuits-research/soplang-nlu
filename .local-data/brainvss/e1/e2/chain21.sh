#!/usr/bin/env bash
# One epoch from c4. Both official decodes consume the snapshot reader's input.
set -euo pipefail
cd /home/salboaie/work/sopworlds/soplang-nlu
E=.local-data/brainvss/e1
S=$E/snap-6caec66/strategies/brainvss/e1
O=.local-data/official/2026-11-30-official-1
L=$E/e2/scratch.log
PY=/home/salboaie/nlp-venv/bin/python
run=v9-ka-c5
init=v8b-ka-c4
dir=$E/runs/$run
tag=$run-n
nb=v9kac5nb
review=.local-data/brainvss/v8als-review
B=(--train "$E/v9/train" --eval "$E/v9/dev" --holder --stack --rp --mwire --tf-dev-only --fast-real --fast-votes --valid-rules 1 --kind-lex 5 --lex 5 --seed 1 --bs 128 --loss-share --kind-attn 4)
LR=(--lr 0.005 --lr-phase 0.005 --lr-scalar 0.002 --pct-start 0.05)
say() { echo "$(date +%FT%T) $*" >> "$L"; }

train1() {
  mkdir "$dir"
  local args=("$PY" "$S/rootcause/tfeval.py" "$S" "${B[@]}" --out "$dir" --epochs 1 "${LR[@]}" --init "$E/runs/$init")
  # Exercise the snapshot's normal init path, including both per-word tables, on CPU.
  CUDA_VISIBLE_DEVICES= "${args[@]}" --cpu --eval-only --eval-limit 1 --out "$dir/preflight" > "$dir/preflight.log" 2>&1
  local expected
  expected=$(sed -n 's/^init from .* : //p' "$E/runs/$init.log")
  grep -Fx "init from $E/runs/$init : $expected" "$dir/preflight.log"
  grep -E '^init: (TL|TK) rows carried over' "$dir/preflight.log"
  local cmd=(tools/gpu-run.sh "${args[@]}")
  "$PY" - "$dir/manifest.json" "${cmd[@]}" <<'PY'
import datetime, json, shlex, sys
with open(sys.argv[1], 'w') as f:
    json.dump(dict(run='v9-ka-c5', records='v9', commit='6caec66', init='v8b-ka-c4',
                   budget='1 epoch of v9', differs='records v9', command=shlex.join(sys.argv[2:]),
                   date=datetime.datetime.now().isoformat(timespec='seconds')), f, indent=2)
    f.write('\n')
PY
  local active
  active=$(nvidia-smi --query-compute-apps=pid --format=csv,noheader)
  if [[ -n "$active" ]]; then echo "GPU in use by $active" >&2; return 1; fi
  say "train $run from $init, one epoch of records v9"
  "${cmd[@]}" > "$dir.log" 2>&1
  cp "$dir/result.json" "$dir/tf-dev.json"
  "$PY" "$S/rootcause/tftable.py" "$dir" >> "$L"
  say "end $run"
}

readfree() {
  node --input-type=module - "$O" "$run" <<'JS'
import fs from 'node:fs'
import {readerInput} from './.local-data/brainvss/e1/snap-6caec66/lib/syntax.mjs'
const [folder, run] = process.argv.slice(2)
const rows = fs.readFileSync(folder + '/inputs.jsonl', 'utf8').trimEnd().split('\n').map(JSON.parse)
const data = rows.map(row => {
  const input = readerInput(row.text)
  if (JSON.stringify(input.words) !== JSON.stringify(row.words)) throw Error('Station key changed for ' + row.id)
  return JSON.stringify({...row, ...input})
})
fs.writeFileSync(folder + '/' + run + '-inputs.jsonl', data.join('\n') + '\n')
JS
  # Make shard failures propagate instead of scoring a partial sample.
  local failfast='s/wait \$p; echo "pid \$p exit \$?"/wait "$p" || exit 1/g'
  sed -e "$failfast" -e "s#runs/v7c-k10#runs/$run#g; s#k10\.part#$tag.part#g; s#k10-decoded#$tag-decoded#g; s#snap-5fc3380#snap-6caec66#g; s#/inputs.jsonl#/$run-inputs.jsonl#g" "$O/decode-k10.sh" > "$O/decode-$tag.sh"
  sed -e "$failfast" -e "s#v8b-ka-c2#$run#g; s#kac2nb#$nb#g; s#snap-f556cec#snap-6caec66#g; s#/inputs.jsonl#/$run-inputs.jsonl#g" "$O/decode-kac2nb.sh" > "$O/decode-$nb.sh"
  sed -e '2i set -euo pipefail' -e "s#v8b-ka-c2#$run#g; s#kac2nb#$nb#g; s#kac2gb#v9kac5gb#g; s#extract-kac2#extract-$run#g" "$O/run-kac2nb.sh" > "$O/run-$nb.sh"
  sed -e "s#brainvss-kac2gb#brainvss-v9kac5gb#; s#kac2-all#$run-all#" "$review/extract-kac2.mjs" > "$review/extract-$run.mjs"
  chmod +x "$O/decode-$tag.sh" "$O/decode-$nb.sh" "$O/run-$nb.sh"
  "$O/decode-$tag.sh" > "$O/decode-$tag.out" 2>&1
  [[ $(wc -l < "$O/$tag-decoded.jsonl") -eq $(wc -l < "$O/inputs.jsonl") ]]
  node --max-old-space-size=24000 "$S/write.mjs" "$O/$tag-decoded.jsonl" "$O/$tag-outputs.jsonl" > "$O/$tag-write.json" 2> "$O/$tag-write.err"
  sed "s#k10-outputs.jsonl#$tag-outputs.jsonl#" "$O/k10-levels.mjs" > "$O/$tag-levels.mjs"
  node --max-old-space-size=24000 "$O/$tag-levels.mjs" > "$O/$tag-levels.json"
  say "free reading $tag (snapshot 6caec66): $(tr -d ' \n' < "$O/$tag-levels.json")"
  "$O/run-$nb.sh"
  cmp "$O/$nb-outputs.jsonl" "eval-results/2026-11-30-official-1/readers/brainvss-v9kac5gb.sample.jsonl"
  [[ $(wc -l < "$O/$nb-outputs.jsonl") -eq $(wc -l < "$O/inputs.jsonl") ]]
}

case "${1:-all}" in
  all) train1; readfree; say "chain21 done" ;;
  readfree) readfree ;;
  *) exit 2 ;;
esac
