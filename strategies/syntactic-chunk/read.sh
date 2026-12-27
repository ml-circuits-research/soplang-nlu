#!/bin/bash
# read.sh READER MESSAGES.jsonl OUT-PREFIX LANES [ONLY.json]: read.mjs in LANES processes of one thread each, at the lowest
# priority. Ends with a line in OUT-PREFIX.done; a second run goes on where the first one stopped.
cd "$(dirname "$0")/../.."; . "$HOME/models/sop-nlu-trf/env.sh"
export SOP_NLU_RVSS_PYTHON=$HOME/nlp-venv/bin/python SOP_NLU_BRAINVSS_PYTHON=$HOME/nlp-venv/bin/python OMP_NUM_THREADS=1 MKL_NUM_THREADS=1
rm -f "$3.done"; pids=()
for l in $(seq 0 $(($4-1))); do nice -n 19 node strategies/syntactic-chunk/read.mjs "$1" "$2" "$3" $l $4 $5 < /dev/null > "$3-$l.log" 2>&1 & pids+=($!); done
bad=0; for p in "${pids[@]}"; do wait $p || bad=$((bad+1)); done
echo "$(date +%H:%M) lanes $4 failed $bad" > "$3.done"; cat "$3.done"
