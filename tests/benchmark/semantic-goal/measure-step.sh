#!/bin/bash
# One measuring step of the rules baseline on benchmark 1 with the combVSS syntax already read (step 1 tools):
# the goals under the current rules, the reference probe and the wire judge (local Qwen; every known goal and prompt
# comes from the cache, so only what changed is judged), then the totals of every tag measured so far.
#   tests/benchmark/semantic-goal/measure-step.sh <out-dir> <tag> [tags for the report, comma-separated]
# SKIP_GOALS=1 judges a baseline.<tag>.jsonl written before (the rules of that moment).
# JUDGE_RULES=<file> judges the wires under another text of the judge's rules (local-wire-judge.mjs --rules).
set -euo pipefail
cd "$(dirname "$0")/../../.."
O=$1; T=$2; TAGS=${3:-$T}
S=eval-results/2026-12-04-semantic-goal-1/sample.jsonl
B=tests/benchmark/semantic-goal
rm -f "$O/refs.$T.jsonl" "$O/wires.$T.jsonl"
[ -n "${SKIP_GOALS:-}" ] || node $B/run-baseline.mjs goals $S "$O" --reader combvss --tag "$T"
node $B/local-wire-judge.mjs refs "$O/baseline.$T.jsonl" "$O/refs.$T.jsonl" < /dev/null
node $B/local-wire-judge.mjs wires "$O/baseline.$T.jsonl" "$O/wires.$T.jsonl" ${JUDGE_RULES:+--rules "$JUDGE_RULES"} < /dev/null
node $B/loss-report.mjs "$O" $S "$TAGS" > /dev/null
node $B/step-summary.mjs "$O" "$TAGS"
