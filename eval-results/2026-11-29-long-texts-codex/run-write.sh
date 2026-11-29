#!/usr/bin/env bash
# Writes the circuits of the long texts with Codex: write-batch.mjs on every part file of run/parts (held-out files
# first). At most $P (default 4) write processes run at once (counted with pgrep, so processes of an earlier runner
# count too); a file that has its .out is started already and is skipped. A usage or rate limit (exit code 3) writes
# run/STOP and no new file is started.
cd "$(dirname "$0")/../.." || exit 1
W=eval-results/2026-11-29-long-texts-codex/run
ROWS=${ROWS:-40}; P=${P:-4}
for p in $(ls $W/parts/nlu_*-[0-9][0-9].csv $W/parts/syntactic_*-[0-9][0-9].csv 2>/dev/null); do
  [ -e "${p%.csv}.out" ] && continue
  while [ "$(pgrep -fc 'write-batch.mjs eval-results/2026-11-29-long-texts-codex/ru[n]')" -ge "$P" ]; do sleep 30; done
  [ -e "$W/STOP" ] && break
  ( node tests/benchmark/syntax/codex/write-batch.mjs "$p" --rows "$ROWS" > "${p%.csv}.out" 2>&1; [ $? -eq 3 ] && echo "usage limit in $p" > "$W/STOP" ) &
  sleep 5
done
wait
while [ "$(pgrep -fc 'write-batch.mjs eval-results/2026-11-29-long-texts-codex/ru[n]')" -gt 0 ]; do sleep 30; done
echo WRITE-DONE
