#!/bin/bash
# Judges every NNNN.csv of a packet folder with DeepSeek Flash through Vibe, at most 3 files at a time.
#   bash judge-dir.sh <packet dir>
dir=$(realpath "$1"); here=$(cd "$(dirname "$0")" && pwd); root=$(cd "$here/../.." && pwd)
ls "$dir"/[0-9][0-9][0-9][0-9].csv | xargs -P 3 -I{} sh -c "node '$root/tests/benchmark/syntax/codex/judge-batch.mjs' {} --mode verdict --engine vibe --model deepseek-v4-1-flash-1017 --effort low --rows 50 < /dev/null >> '$dir/judge.log' 2>&1"
echo DONE >> "$dir/judge.log"
