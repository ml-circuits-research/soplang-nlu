#!/usr/bin/env bash
# Trains one syntacticSegmenter model beside a running GPU job (the owner's exception for tiny jobs, as
# strategies/cutter/train.sh and strategies/brainvss/ctxrole/train.sh): no GPU lock; a cgroup memory cap (systemd-run
# scope, MemoryMax, default 60G), the job registered for tools/memory-watchdog.sh (it stops the newest registered job
# when memory runs low), and segmenter.py stops itself when MemAvailable drops below 10 GB. Larger jobs go through
# tools/gpu-run.sh.
#   strategies/syntactic-segmenter/train.sh <data.jsonl> <out dir> --fold 0 | --split train  [segmenter.py options]
set -euo pipefail
root="$(cd "$(dirname "$0")/../.." && pwd)"
data="$1"; out="$2"; shift 2
jobs="${SOP_GPU_JOBS:-/tmp/soplang-gpu-jobs}"; mkdir -p "$jobs"
echo "$$ $(date +%FT%T) syntacticSegmenter $out" > "$jobs/$$"
trap 'rm -f "$jobs/$$"' EXIT
mkdir -p "$out"
PYTORCH_CUDA_ALLOC_CONF="per_process_memory_fraction:0.2" systemd-run --user --scope -q -p MemoryMax="${SEGMENTER_MEM_MAX:-60G}" \
  "$HOME/nlp-venv/bin/python" "$root/strategies/syntactic-segmenter/segmenter.py" train --data "$data" --out "$out" "$@" 2>&1 | tee "$out/train.log"
