#!/bin/bash
# One measuring step of the rules baseline on benchmark 1 with the syntax already read (step 1 tools). READER names the
# syntax reader (default combvss: the steps measured so far read combVSS syntax; brainvss, the package's default reader
# since 2026-12-07, needs `run-baseline.mjs read <sample> <out-dir> --reader brainvss` first):
# the goals under the current rules, the reference probe and the wire judge (local Qwen; a goal or a reference
# decision already in the store of judged circuits is not judged again), then the totals of every tag measured so far.
#   tests/benchmark/semantic-goal/measure-step.sh <out-dir> <tag> [tags for the report, comma-separated]
# The verdicts go to webmeet-dataset/semantic-goal/verdicts/ (run <run>), run = RUN (default: the name of
# <out-dir>); the out-dir keeps the goals (baseline.<tag>.jsonl) and report.json only.
# SKIP_GOALS=1 judges a baseline.<tag>.jsonl written before (the rules of that moment).
# JUDGE_RULES=<file> judges the wires under another text of the judge's rules (local-wire-judge.mjs --rules).
set -euo pipefail
. "$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)/../../../tools/local-paths.sh"   # SOP_NLU_LOCAL_DATA, SOP_NLU_RUNS
cd "$(dirname "$0")/../../.."
O=$1; T=$2; TAGS=${3:-$T}
RUN=${RUN:-$(basename "$O")}
S=$SOP_NLU_RUNS/2026-12-04-semantic-goal-1/sample.jsonl
B=tests/benchmark/semantic-goal
COMMIT=$(git rev-parse --short HEAD)
READER=${READER:-combvss}
[ -n "${SKIP_GOALS:-}" ] || node $B/run-baseline.mjs goals $S "$O" --reader "$READER" --tag "$T"
node $B/local-wire-judge.mjs refs "$O/baseline.$T.jsonl" "$RUN" --source "goal-rules $T ($COMMIT)" < /dev/null
node $B/local-wire-judge.mjs wires "$O/baseline.$T.jsonl" "$RUN" --source "goal-rules $T ($COMMIT)" ${JUDGE_RULES:+--rules "$JUDGE_RULES"} < /dev/null
node $B/loss-report.mjs "$O" $S "$TAGS" ${JUDGE_RULES:+--rules "$JUDGE_RULES"} > /dev/null
node $B/step-summary.mjs "$O" "$TAGS"
