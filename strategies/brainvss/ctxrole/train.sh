#!/usr/bin/env bash
# Trains one fold of the contextual word-role tagger beside a running GPU job (the owner's exception for tiny jobs, as
# strategies/cutter/train.sh): no GPU lock; a cgroup memory cap (systemd-run scope, MemoryMax, default 60G), the job
# registered for tools/memory-watchdog.sh (it stops the newest registered job when memory runs low), and tagger.py stops
# itself when MemAvailable drops below 10 GB. Larger jobs go through tools/gpu-run.sh.
#   strategies/brainvss/ctxrole/train.sh <data.jsonl> <fold> <out dir> [tagger.py options]
set -euo pipefail
root="$(cd "$(dirname "$0")/../../.." && pwd)"
data="$1"; fold="$2"; out="$3"; shift 3
jobs="${SOP_GPU_JOBS:-/tmp/soplang-gpu-jobs}"; mkdir -p "$jobs"
echo "$$ $(date +%FT%T) ctx-role tagger fold $fold $out" > "$jobs/$$"
trap 'rm -f "$jobs/$$"' EXIT
mkdir -p "$out"
PYTORCH_CUDA_ALLOC_CONF="per_process_memory_fraction:0.2" systemd-run --user --scope -q -p MemoryMax="${TAGGER_MEM_MAX:-60G}" \
  "$HOME/nlp-venv/bin/python" "$root/strategies/brainvss/ctxrole/tagger.py" train --data "$data" --fold "$fold" --out "$out" "$@" 2>&1 | tee "$out/train.log"
