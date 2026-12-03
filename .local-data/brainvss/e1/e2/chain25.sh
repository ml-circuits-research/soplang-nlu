#!/usr/bin/env bash
# Continue c6 for at most two epochs, then evaluate the best new dev checkpoint.
set -euo pipefail
cd /home/salboaie/work/sopworlds/soplang-nlu
E=.local-data/brainvss/e1
export SNAP="$PWD/$E/snap-1f0a0b3"
export PYTHONPATH="$SNAP/strategies/rvss/model"
S=$SNAP/strategies/brainvss/e1
O=.local-data/official/2026-11-30-official-1
PY=/home/salboaie/nlp-venv/bin/python
C=$E/chain25
mkdir -p "$C"
# Preload the snapshot's core before prep.py inserts the historical live checkout path.
python=("$PY" -c 'import core, runpy, sys; del sys.argv[0]; runpy.run_path(sys.argv[0], run_name="__main__")')
arch=(--train "$E/v10/train" --eval "$E/v10/dev" --holder --stack --rp --mwire --tf-dev-only --fast-real --fast-votes --valid-rules 1 --kind-lex 5 --lex 5 --seed 1 --bs 128 --loss-share --kind-attn 4)
rates=(--lr 0.005 --lr-phase 0.005 --lr-scalar 0.002 --pct-start 0.05)

train1() {
  mkdir "$dir"
  [[ ! -e "$dir/model.pt" ]] || { echo "Checkpoint already exists in $dir" >&2; return 1; }
  df -h "$dir"
  local available
  available=$(df -B1 --output=avail "$dir" | tail -1)
  if (( available < 15 * 1024**3 )); then
    echo "Stopping before $run with $available bytes available" >&2
    rmdir "$dir"
    return 15
  fi
  local args=("${python[@]}" "$S/rootcause/tfeval.py" "$S" "${arch[@]}" --out "$dir" --epochs 1 "${rates[@]}" --init "$init")
  CUDA_VISIBLE_DEVICES= "${args[@]}" --cpu --eval-only --eval-limit 1 --out "$dir/preflight" > "$dir/preflight.log" 2>&1
  grep -E '^init: (TL|TK) rows carried over|^init from ' "$dir/preflight.log"
  local cmd=(tools/gpu-run.sh "${args[@]}")
  "$PY" - "$dir/manifest.json" "$run" "${init##*/}" "$available" "${cmd[@]}" <<'PY'
import datetime, json, shlex, sys
with open(sys.argv[1], 'w') as f:
    json.dump(dict(run=sys.argv[2], records='v10', commit='1f0a0b3', init=sys.argv[3], available_bytes_before_epoch=int(sys.argv[4]),
                   budget='1 epoch of v10', command=shlex.join(sys.argv[5:]),
                   date=datetime.datetime.now().isoformat(timespec='seconds')), f, indent=2)
    f.write('\n')
PY
  "${cmd[@]}" > "$dir.log" 2>&1
  cp "$dir/result.json" "$dir/tf-dev.json"
  CUDA_VISIBLE_DEVICES= "$PY" "$S/rootcause/tftable.py" "$dir" >> "$C/dev-table.md"
}

train_all() {
  local epoch
  for epoch in 7 8; do
    run=v10-ka-c$epoch
    dir=$E/runs/$run
    init=$E/runs/v10-ka-c$((epoch-1))
    train1
    "$PY" - "$C" "$dir" "$init" <<'PYDEV'
import json, sys
from pathlib import Path
folder, current, previous = map(Path, sys.argv[1:])
state_file = folder / 'state.json'
state = json.loads(state_file.read_text()) if state_file.exists() else dict(epochs=[])
def counts(directory):
    dev = json.loads((directory / 'result.json').read_text())['dev split (teacher forcing)']
    return dev['messages with every move right']
new, old = counts(current), counts(previous)
assert new['n'] == old['n'] == 5796
gain = new['right'] - old['right']
state['epochs'].append(dict(run=current.name, right=new['right'], messages=new['n'],
                            gain_pp=100 * gain / new['n']))
state['best'] = max(state['epochs'], key=lambda row: row['right'])['run']
state['last'] = current.name
state['stop_reason'] = ('Completed c8' if current.name == 'v10-ka-c8' else
                        'Dev gain below 0.2 pp' if 500 * gain < new['n'] else None)
state_file.write_text(json.dumps(state, indent=2) + '\n')
print(state, flush=True)
# Only c7 can be superseded by a new best in this two-epoch chain.
if state['best'] == state['last'] == 'v10-ka-c8':
    assert previous.name == 'v10-ka-c7' and state['epochs'][0]['run'] == previous.name
    (previous / 'model.pt').unlink()
PYDEV
    if [[ $(node -pe "require('./$C/state.json').stop_reason ?? ''") ]]; then break; fi
  done
}

select_reader() {
  run=$(node -pe "require('./$C/state.json').best")
  dir=$E/runs/$run
  tag=$run-n
  reader=${run//-/}
  nb=${reader}nb
}

source "$E/e2/free-readings.sh"
evaluate() {
  node "$E/chain24/evaluate.mjs" "$C" "$SNAP/tests/benchmark/syntax/rules.md" < /dev/null
}

case "${1:-all}" in
  all) train_all; select_reader; readfree; evaluate ;;
  train) train_all ;;
  readfree) select_reader; readfree ;;
  evaluate) evaluate ;;
  *) exit 2 ;;
esac
