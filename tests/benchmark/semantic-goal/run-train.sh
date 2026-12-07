#!/bin/sh
# Drive the training route of the semantic-goal layer in a run folder, with at most 3 Codex jobs at a time:
# judge the sentence stream, write and judge the training rows not judged yet (empty accepted_by; short and medium rows
# first, rows over 300 words last: the order of select-pending.mjs), then store the accepted rows in
# webmeet-dataset/semantic-goal/train/ (append-train.mjs: a waiting row is filled in place).
# Every step is resumable (written rows and verdicts are keyed by text). A step that reports a Codex usage limit
# (exit code 3) stops the run; start it again later.
#   sh tests/benchmark/semantic-goal/run-train.sh <run folder>   (run with < /dev/null)
set -u
here=$(cd "$(dirname "$0")" && pwd)
cd "$1" || exit 2
three() {   # three() <script> <in> <out-prefix> [args]: three parts in parallel; stops on a usage limit
  script=$1 in=$2 prefix=$3; shift 3
  for p in 0 1 2; do node "$here/$script" "$in" "$prefix-$p.jsonl" --part $p/3 "$@" < /dev/null > "$prefix-$p.out" 2>&1 & done
  wait
  if grep -q "usage limit" "$prefix"-[012].out; then echo "usage limit in $prefix: stopped"; exit 3; fi
}
cat sentences-written-[012].jsonl > sentences-written.all.jsonl
three judge.mjs sentences-written.all.jsonl sentences-verdicts --rows 20
node "$here/select-pending.mjs" pending-rest.jsonl --skip pilot-pending.jsonl < /dev/null
three write-goals.mjs pending-rest.jsonl pending-written
cat pending-written-[012].jsonl > pending-written.all.jsonl
three judge.mjs pending-written.all.jsonl pending-verdicts
for f in sentences pending; do
  node "$here/append-train.mjs" $f-written.all.jsonl --written-by codex-gpt-6.2-sol --accepted-by codex-gpt-6.2-sol \
    --verdicts $f-verdicts-0.jsonl $f-verdicts-1.jsonl $f-verdicts-2.jsonl < /dev/null
done
node "$here/linking-roles.mjs" sentences-1.jsonl sentences-written.all.jsonl sentences-verdicts-[012].jsonl > linking-roles.md
echo "run finished"
