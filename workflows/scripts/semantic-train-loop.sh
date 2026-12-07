#!/usr/bin/env bash
# Training data for the semantic-goal heads of syntacticSegmenter by judging our own outputs (owner 2026-12-07):
# batches of tests/benchmark/semantic-goal/train-by-judging.mjs until every rare goal type has its target of accepted
# goals and the reference decisions theirs, until the pool is used up, or until the file STOP appears in
# $SOP_NLU_LOCAL_DATA/semantic-goal/train-by-judging/. Each batch: brainVSS reading (CPU, at most 6 shards), the rules, the local
# Qwen judge through pworker at low priority (40: normal-priority evaluation work goes first), DeepSeek once for
# Qwen's rejections (cap per batch; none when the cap is 0), then the corrections of fix-rejected.mjs (a rejected
# reference gets a choice confirmed by Qwen twice in two orders; a rejected or incomplete goal a rewrite checked by the
# schema, form and completeness checks and accepted wire by wire by Qwen), accepted goals, rewrites and reference
# decisions as training rows. After each batch its own
# paths are committed (no push; the coordinator pushes). A batch stopped half way is continued (it is resumable).
# DeepSeek spend over all batches is capped (maxUsdTotal, default $20, summed from the batch reports): the loop stops
# before a batch when the total spent so far plus one batch's cap would pass it. Owner 2026-12-07 night: local Qwen
# only, so both caps default to 0 (no DeepSeek call can start).
# Usage: semantic-train-loop.sh [maxBatches=200] [size=200] [shards=6] [maxUsdPerBatch=0] [maxUsdTotal=0]
set -euo pipefail
. "$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)/../../tools/local-paths.sh"   # SOP_NLU_LOCAL_DATA, SOP_NLU_RUNS
cd /home/salboaie/work/sopworlds/soplang-nlu
maxBatches=${1:-200}; size=${2:-200}; shards=${3:-6}; maxUsd=${4:-0}; maxUsdTotal=${5:-0}
export SOP_LLM_URL=http://127.0.0.1:18080/u/qwen SOP_LLM_PURPOSE=sop:semantic-train-judge SOP_LLM_PRIORITY=low
work=$SOP_NLU_LOCAL_DATA/semantic-goal/train-by-judging
trailer=$'\n\nCo-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>\nClaude-Session: https://claude.ai/code/session_01VCvMG5a8E7rQ8Xiby4yw2k'
tool=tests/benchmark/semantic-goal/train-by-judging.mjs
node "$tool" pool
for ((k = 0; k < maxBatches; k++)); do
  [ -e "$work/STOP" ] && { echo "STOP file found ($(date -Is))"; break; }
  node "$tool" status > /dev/null && status=0 || status=$?
  [ "$status" = 3 ] && { echo "targets reached or pool used up ($(date -Is))"; break; }
  spent=$(node -e 'const fs=require("fs"),d=process.argv[1];let t=0;if(fs.existsSync(d))for(const f of fs.readdirSync(d))if(/^b\d+\.json$/.test(f)){const m=fs.readFileSync(d+"/"+f,"utf8").match(/"usdTotal":\s*([0-9.]+)/);if(m)t+=+m[1]}console.log(t.toFixed(2))' "$SOP_NLU_RUNS/2026-12-07-train-by-judging/batches")
  if [ "$maxUsd" != 0 ] && node -e 'process.exit(+process.argv[1] + +process.argv[2] > +process.argv[3] ? 0 : 1)' "$spent" "$maxUsd" "$maxUsdTotal"; then
    echo "DeepSeek total \$$spent + one batch \$$maxUsd would pass the cap \$$maxUsdTotal ($(date -Is))"; break
  fi
  # the next batch: the first one without a report (a batch stopped half way is continued)
  n=1; while [ -e "$SOP_NLU_RUNS/2026-12-07-train-by-judging/batches/b$(printf %04d "$n").json" ]; do n=$((n + 1)); done
  name=b$(printf %04d "$n")
  echo "batch $name ($(date -Is))"
  if ! node --max-old-space-size=8000 "$tool" batch "$n" --size "$size" --shards "$shards" --max-usd "$maxUsd"; then
    fails=$((${fails:-0} + 1)); echo "batch $name failed ($fails in a row; $(date -Is))"
    [ "$fails" -ge 3 ] && exit 1
    continue
  fi
  fails=0
  # the run folder is outside the repository: its light record (results.json) is copied to docs/results/ and committed
  node tools/results-record.mjs 2026-12-07-train-by-judging > /dev/null
  git add docs/results/2026-12-07-train-by-judging
  git commit -q -m "Semantic-goal training by judging, batch $name: counts and progress$trailer" -- docs/results/2026-12-07-train-by-judging || true
  (cd ../webmeet-dataset && git add semantic-goal/train semantic-goal/verdicts 2>/dev/null || true
   git commit -q -m "Semantic-goal training rows by judging, batch $name: accepted goals, checked rewrites and corrected reference decisions; verdicts in the store$trailer" -- semantic-goal/train semantic-goal/verdicts || true)
done
echo "done ($(date -Is))"
