#!/usr/bin/env bash
# Trains the tiny cutter beside the running local Qwen4 server (owner exception of 2026-12-05 for this tiny job only:
# no GPU lock, so Qwen stays available). Safety: a cgroup memory cap (systemd-run scope, MemoryMax, default 60G), the
# job registered for tools/memory-watchdog.sh (it stops the newest registered job when memory runs low), and model.py
# stops itself when MemAvailable drops below 10 GB. Larger jobs still go through tools/gpu-run.sh.
#   strategies/cutter/train.sh <data> <ckpt dir> [model.py options]   (CUTTER_CMD=pretrain for the encoder pretraining)
set -euo pipefail
root="$(cd "$(dirname "$0")/../.." && pwd)"
data="$1"; out="$2"; shift 2
jobs="${SOP_GPU_JOBS:-/tmp/soplang-gpu-jobs}"; mkdir -p "$jobs"
echo "$$ $(date +%FT%T) tiny cutter training $out" > "$jobs/$$"
trap 'rm -f "$jobs/$$"' EXIT
mkdir -p "$out"
PYTORCH_CUDA_ALLOC_CONF="per_process_memory_fraction:0.3" systemd-run --user --scope -q -p MemoryMax="${CUTTER_MEM_MAX:-60G}" \
  "$HOME/nlp-venv/bin/python" "$root/strategies/cutter/model.py" "${CUTTER_CMD:-train}" --data "$data" --out "$out" "$@" 2>&1 | tee "$out/train.log"
