#!/usr/bin/env bash
# Starts, stops and checks the local LLM server: Qwen4-35B-A3B (Q4_K_M GGUF from ggml-org) under llama.cpp's
# llama-server, an OpenAI-compatible endpoint on 127.0.0.1 only, for slow but unlimited judging and writing of
# training data (route `local:<name>` of tests/benchmark/llm-call.mjs).
#
# Memory: the server is a fixed load. The context (64k tokens), the slots (4) and the weights are allocated once
# at start; the host prompt cache is capped (--cache-ram LOCAL_LLM_CACHE_RAM MiB, default 32768: owner 2026-12-07, the
# server only runs when no training holds the GPU, and judging resends long shared instruction prefixes) and context
# checkpoints of the recurrent layers are capped at 8 (--ctx-checkpoints 8), so nothing grows without bound. The 20B per-layer n-gram
# table stays on disk and is read on demand (llama.cpp --lazy-mode auto), so it shows as reclaimable page cache.
# Measured on 2026-12-05: see $SOP_NLU_RUNS/2026-12-05-local-qwen4/README.md.
#
# GPU lock: the server runs through tools/gpu-run.sh, so it HOLDS THE GPU LOCK FOR AS LONG AS IT RUNS and is
# registered for tools/memory-watchdog.sh. Stop it before any training: a training started with gpu-run.sh waits
# until the server is stopped.
#
# Usage:  tools/local-llm.sh start [--wait]   start; refuses if the GPU lock is taken (--wait queues for it)
#         tools/local-llm.sh stop             stop the exact server PID (SIGTERM, SIGKILL after 30 s)
#         tools/local-llm.sh status           running or not, PID, health, memory
# Files: weights, llama.cpp and the server log live outside the repos in ../local-llm/ (see its README.md).
# Settings: LOCAL_LLM_DIR (../local-llm), LOCAL_LLM_PORT (8090), LOCAL_LLM_PARALLEL (4 slots, requests served at once),
#           LOCAL_LLM_CTX (65536 in all, shared by the slots: 16k tokens each with 4), LOCAL_LLM_MTP (1 = MTP speculative decoding head on),
#           LOCAL_LLM_CACHE_RAM (32768 MiB host prompt cache; 0 = off)
set -euo pipefail
. "$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)/local-paths.sh"   # SOP_NLU_LOCAL_DATA, SOP_NLU_RUNS
root="$(cd "$(dirname "$0")/.." && pwd)"
llm="${LOCAL_LLM_DIR:-$(cd "$root/.." && pwd)/local-llm}"  # outside the git repos: weights and the llama.cpp build
bin="$llm/llama.cpp/build/bin/llama-server"
models="$llm/models/qwen4-35b-a3b"
model="$models/Qwen4-35B-A3B-Q4_K_M-00001-of-00003.gguf"
mtp="$models/mtp-Qwen4-35B-A3B-Q4_0.gguf"
state="$llm/run"
pidfile="$state/server.pid"
log="$state/server.log"
port="${LOCAL_LLM_PORT:-8090}"
ctx="${LOCAL_LLM_CTX:-65536}"
parallel="${LOCAL_LLM_PARALLEL:-4}"
lock="${SOP_GPU_LOCK:-/tmp/soplang-gpu.lock}"
mkdir -p "$state"

running() { [[ -f "$pidfile" ]] && kill -0 "$(cat "$pidfile")" 2>/dev/null && [[ "$(cat /proc/"$(cat "$pidfile")"/comm 2>/dev/null)" == llama-server ]]; }

start() {
  if running; then echo "local-llm: already running, PID $(cat "$pidfile")"; return 0; fi
  if [[ "${1:-}" != --wait ]] && ! flock -n "$lock" true; then
    echo "local-llm: the GPU lock is taken ($(cat "${SOP_GPU_JOBS:-/tmp/soplang-gpu-jobs}"/* 2>/dev/null | head -1)); not starting (use --wait to queue)" >&2
    return 1
  fi
  local args=(-m "$model" --host 127.0.0.1 --port "$port" --ctx-size "$ctx" --parallel "$parallel" --n-gpu-layers 999
    --flash-attn on --cache-ram "${LOCAL_LLM_CACHE_RAM:-32768}" --ctx-checkpoints 8 --metrics --no-webui --alias qwen4-35b-a3b --jinja)
  [[ "${LOCAL_LLM_MTP:-1}" == 1 && -f "$mtp" ]] && args+=(--model-draft "$mtp" --spec-type draft-mtp --spec-draft-n-max 3)
  echo "$(date +%FT%T) start: $bin ${args[*]}" >> "$log"
  setsid nohup "$root/tools/gpu-run.sh" "$bin" "${args[@]}" >> "$log" 2>&1 < /dev/null &
  local wrapper=$! pid=""
  for _ in $(seq 3600); do  # the wrapper may be queued for the lock (--wait); then the server loads
    pid=$(pgrep -P "$wrapper" -x llama-server || true)
    [[ -n "$pid" ]] && break
    kill -0 "$wrapper" 2>/dev/null || { echo "local-llm: launcher exited; see $log" >&2; return 1; }
    sleep 1
  done
  echo "$pid" > "$pidfile"
  for _ in $(seq 600); do
    if curl -sf "http://127.0.0.1:$port/health" > /dev/null; then echo "local-llm: ready on 127.0.0.1:$port, PID $pid"; return 0; fi
    kill -0 "$pid" 2>/dev/null || { echo "local-llm: server exited while loading; see $log" >&2; rm -f "$pidfile"; return 1; }
    sleep 1
  done
  echo "local-llm: not healthy after 600 s; stopping" >&2; stop; return 1
}

stop() {
  if ! running; then echo "local-llm: not running"; rm -f "$pidfile"; return 0; fi
  local pid; pid=$(cat "$pidfile")
  kill -TERM "$pid"
  for _ in $(seq 30); do kill -0 "$pid" 2>/dev/null || break; sleep 1; done
  kill -0 "$pid" 2>/dev/null && kill -KILL "$pid"
  rm -f "$pidfile"
  echo "$(date +%FT%T) stopped PID $pid" >> "$log"
  echo "local-llm: stopped PID $pid (the GPU lock is released with it)"
}

status() {
  if running; then
    local pid; pid=$(cat "$pidfile")
    echo "local-llm: running, PID $pid, port $port, health $(curl -s "http://127.0.0.1:$port/health" || echo none)"
    echo "  server RSS $(( $(awk '/^VmRSS:/{print $2}' /proc/"$pid"/status) / 1024 )) MB; MemAvailable $(( $(awk '/^MemAvailable:/{print $2}' /proc/meminfo) / 1024 )) MB"
  else
    echo "local-llm: not running"
  fi
}

case "${1:-}" in
  start) start "${2:-}" ;;
  stop) stop ;;
  status) status ;;
  *) sed -n '2,21p' "$0"; exit 2 ;;
esac
