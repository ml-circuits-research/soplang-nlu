#!/usr/bin/env bash
# Codex writes the circuits of every part (at most 4 Codex processes at a time). Usage: run-write.sh [grep-pattern-to-skip]
cd "$(dirname "$0")/../.." || exit 1
skip="${1:-^$}"
ls eval-results/2026-11-29-nlu-codex/parts/*-[0-9][0-9].csv | grep -v -E "$skip" | xargs -P 4 -I{} node tests/benchmark/syntax/codex/write-batch.mjs {} --rows 125
