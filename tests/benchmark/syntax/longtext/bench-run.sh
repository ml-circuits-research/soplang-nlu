#!/bin/bash
# Long-text benchmark by concatenation on a benchmark run's fresh random sample (owner, 2026-11-29): the sample's
# messages in a random order, 40 to 60 per text (a final mark added where a message has none), read by the streaming
# reader; checked against (a) the same reader's per-message circuits concatenated (stability) and (b) the labels
# concatenated; junction merges (a wire spanning two joined messages) counted apart.
#   bash tests/benchmark/syntax/longtext/bench-run.sh <run folder> [out prefix] [configs]
# Defaults: out prefix <run folder>/longtext; configs: the one chosen on the dev half of the file-consecutive texts
# ($SOP_NLU_RUNS/2026-11-29-longtext-cuts/README.md). Data in $SOP_NLU_LOCAL_DATA/longtext/sample-<run name>/.
# CPU only, 3 processes.
set -e
. "$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)/../../../../tools/local-paths.sh"   # SOP_NLU_LOCAL_DATA, SOP_NLU_RUNS
R=/home/salboaie/work/sopworlds/soplang-nlu; PY=/home/salboaie/nlp-venv/bin/python
RUN=$(cd "$1" && pwd); NAME=$(basename "$RUN")
OUT=${2:-$RUN/longtext}
CFG=${3:-"k=2,m=0;k=2,m=0,alone=1"}
D=$SOP_NLU_LOCAL_DATA/longtext/sample-$NAME; mkdir -p "$D"
export CUDA_VISIBLE_DEVICES=""
[ -s "$D/texts.jsonl" ] || node --max-old-space-size=24000 $R/tests/benchmark/syntax/longtext/make-texts.mjs sample "$D/texts.jsonl" --run "$RUN"
for i in 0 1 2; do
  ( $PY $R/tests/benchmark/syntax/longtext/stream.py "$D/texts.jsonl" "$D/stream-$i.jsonl" --shard $i/3 --configs "$CFG" > "$D/stream-$i.log" 2>&1
    $PY $R/tests/benchmark/syntax/longtext/stream.py "$D/texts.jsonl" "$D/separate-$i.jsonl" --shard $i/3 --mode separate > "$D/separate-$i.log" 2>&1 ) &
done
wait
cat "$D"/separate-[012].jsonl > "$D/separate.jsonl"
node --max-old-space-size=24000 $R/tests/benchmark/syntax/longtext/measure.mjs --texts "$D/texts.jsonl" --separate "$D/separate.jsonl" \
  --runs "$D/stream-0.jsonl,$D/stream-1.jsonl,$D/stream-2.jsonl" --out "$OUT" --title "Long-text benchmark by concatenation: $NAME"
