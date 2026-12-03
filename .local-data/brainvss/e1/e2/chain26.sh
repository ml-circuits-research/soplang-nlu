#!/usr/bin/env bash
# Continue the official chain25 winner on v11. Use the internal v11 dev split throughout.
set -euo pipefail
cd "$(git -C "$(dirname "$0")" rev-parse --show-toplevel)"
E=.local-data/brainvss/e1
C=$E/chain26
O=.local-data/official/2026-11-30-official-1
base=v10-ka-c7
commit=f634bbd274f7774aef32d38696d297c056a7792e
export SNAP="$PWD/$E/snap-${commit:0:7}" PYTHONUNBUFFERED=1
export PYTHONPATH="$SNAP/strategies/rvss/model"
S=$SNAP/strategies/brainvss/e1
PY=/home/salboaie/nlp-venv/bin/python
mkdir -p "$C"
# Load core from the snapshot before prep.py inserts its historical checkout path.
python=("$PY" -c 'import core, runpy, sys; del sys.argv[0]; runpy.run_path(sys.argv[0], run_name="__main__")')
args=("${python[@]}" "$S/rootcause/tfeval.py" "$S" --train "$E/v11/train" --eval "$E/v11/dev"
      --holder --stack --rp --mwire --tf-dev-only --fast-real --fast-votes --valid-rules 1
      --kind-lex 5 --lex 5 --seed 1 --bs 128 --loss-share --kind-attn 4
      --lr 0.005 --lr-phase 0.005 --lr-scalar 0.002 --pct-start 0.05 --epochs 1)
source "$E/e2/free-readings.sh"

# Run the compute-process and disk checks inside the GPU lock, immediately before use.
gpu=(tools/gpu-run.sh bash -ec '
  active=$(nvidia-smi --query-compute-apps=pid --format=csv,noheader)
  [[ -z "$active" ]] || { echo "GPU compute PIDs already active: $active" >&2; exit 1; }
  destination=$1
  shift
  df -h "$destination"
  available=$(df -B1 --output=avail "$destination" | tail -1)
  (( available >= 15 * 1024**3 )) || { echo "Below 15 GiB free" >&2; exit 15; }
  if [[ -f "$destination/manifest.json" ]]; then
    jq --argjson bytes "$available" ".available_bytes_before_epoch = \$bytes" \
      "$destination/manifest.json" > "$destination/manifest.tmp"
    mv "$destination/manifest.tmp" "$destination/manifest.json"
  fi
  exec "$@"
' chain26)

train_all() {
  if [[ ! -s "$C/init/result.json" ]]; then
    mkdir -p "$C/init"
    "${gpu[@]}" "$C/init" "${args[@]}" --eval-only --init "$E/runs/$base" --out "$C/init" > "$C/init.log" 2>&1
  fi
  local epoch run dir prior=$base
  for epoch in 9 10; do
    run=v11-ka-c$epoch
    dir=$E/runs/$run
    # Results are in git, weights are local. A fresh checkout still needs to train.
    if [[ ! -s "$dir/result.json" || ! -s "$dir/model.pt" ]]; then
      mkdir -p "$dir"
      [[ ! -e "$dir/model.pt" ]] || { echo "Incomplete run with existing checkpoint: $dir" >&2; return 1; }
      local cmd=("${gpu[@]}" "$dir" "${args[@]}" --init "$E/runs/$prior" --out "$dir")
      "$PY" - "$dir/manifest.json" "$run" "$prior" "$commit" "${cmd[@]}" <<'PYMAN'
import datetime, json, shlex, sys
from pathlib import Path
path, run, init, commit, *cmd = sys.argv[1:]
Path(path).write_text(json.dumps(dict(run=run, records='v11', init=init, commit=commit,
    budget='1 epoch of v11', command=shlex.join(cmd), date=datetime.datetime.now().isoformat(timespec='seconds')), indent=2) + '\n')
PYMAN
      "${cmd[@]}" > "$dir.log" 2>&1
    fi
    "$PY" - "$C" "$base" "$epoch" <<'PYDEV'
import json, sys
from pathlib import Path
folder, base, epoch = Path(sys.argv[1]), sys.argv[2], int(sys.argv[3])
def counts(path):
    dev = json.loads((path / 'result.json').read_text())['dev split (teacher forcing)']
    measure = dev['messages with every move right']
    assert measure['n'] == 5796 and dev['loss']['finite']
    return measure['right']
baseline = counts(folder / 'init')
prior = baseline
rows = []
for i in range(9, epoch + 1):
    run = f'v11-ka-c{i}'
    current = counts(folder.parent / 'runs' / run)
    gain = current - prior
    rows.append(dict(run=run, right=current, messages=5796, gain_pp=100 * gain / 5796))
    prior = current
best = max(rows, key=lambda row: row['right'])['run']
reason = 'Completed c10' if epoch == 10 else 'Dev gain below 0.2 pp' if 500 * gain < 5796 else None
state = dict(baseline=dict(run=base, right=baseline, messages=5796), epochs=rows,
             best=best, last=run, stop_reason=reason)
tmp = folder / 'state.tmp'
tmp.write_text(json.dumps(state, indent=2) + '\n')
tmp.replace(folder / 'state.json')
print(state)
if best == run == 'v11-ka-c10':
    (folder.parent / 'runs/v11-ka-c9/model.pt').unlink(missing_ok=True)
PYDEV
    if [[ $(node -pe "require('./$C/state.json').stop_reason ?? ''") ]]; then break; fi
    prior=$run
  done
}

select_reader() {
  run=$(node -pe "require('./$C/state.json').best")
  dir=$E/runs/$run
  tag=$run-n
  reader=${run//-/}
  nb=${reader}nb
}
evaluate() {
  # The installed c7 reader was judged with the chain22 rubric.
  node "$E/chain24/evaluate.mjs" "$C" "$E/snap-1f0a0b3/tests/benchmark/syntax/rules.md" "$base" "$E/chain25/scores.json" < /dev/null
}
case "${1:-all}" in
  all) train_all; select_reader; readfree; evaluate ;;
  train) train_all ;;
  readfree) select_reader; readfree ;;
  evaluate) evaluate ;;
  *) exit 2 ;;
esac
