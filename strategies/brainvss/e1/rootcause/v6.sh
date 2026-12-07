#!/usr/bin/env bash
# brainVSS E1: records v6 (prep.py --live --rp --mwire --parity2) written from a committed snapshot, with a manifest
# (RUN-PROTOCOL.md). Fresh f (held out: final measures only), the dev split's messages (dev.jsonl, for teacher-forced
# tables), then the training set (its dev split marked as in v4/v5). CPU, one worker; peak about 9 GB for the training set.
#   rootcause/v6.sh <commit>        (the snapshot $SOP_NLU_LOCAL_DATA/brainvss/e1/snap-<commit> is made when missing)
set -euo pipefail
. "$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)/../../../../tools/local-paths.sh"   # SOP_NLU_LOCAL_DATA, SOP_NLU_RUNS
cd /home/salboaie/work/sopworlds/soplang-nlu
H=$1; E=$SOP_NLU_LOCAL_DATA/brainvss/e1; R=$SOP_NLU_LOCAL_DATA/rvss/model; PY=/home/salboaie/nlp-venv/bin/python; SN=$E/snap-$H; O=$E/v6
ST=$R/stations.jsonl,$R/stations-fresh-f.jsonl; FL="--live --rp --mwire --parity2"
[ -d $SN ] || { mkdir -p $SN; git archive $H strategies/brainvss/e1 strategies/brainvss/b1 strategies/brainvss/stars.py strategies/rvss/model | tar -x -C $SN; }
mkdir -p $O
P=$SN/strategies/brainvss/e1/prep.py
run() { echo "$(date +%FT%T) $*" >> $O/commands.log; CUDA_VISIBLE_DEVICES= /usr/bin/time -f 'peak %M KB, %e s' "$@"; }
run $PY $P eval $SOP_NLU_LOCAL_DATA/brainvss/b1/fresh-f.jsonl $ST $O/fresh-f --workers 1 $FL > $O/prep-fresh-f.log 2>&1
run $PY $P eval $E/dev.jsonl $ST $O/dev --workers 1 $FL > $O/prep-dev.log 2>&1
run $PY $P train $R/distill19s.jsonl $ST $O/train --exclude $R/fresh-f-inputs.jsonl --workers 1 $FL > $O/prep-train.log 2>&1
$PY - <<PYEOF
import json, datetime
json.dump({'records': 'v6', 'commit': '$H', 'snapshot': '$SN', 'flags': '$FL', 'prep': '$P', 'stations': '$ST',
           'sets': {'fresh-f': '$SOP_NLU_LOCAL_DATA/brainvss/b1/fresh-f.jsonl (held out: final measures only)', 'dev': '$E/dev.jsonl (the training set\'s dev split)',
                    'train': '$R/distill19s.jsonl --exclude $R/fresh-f-inputs.jsonl (dev split marked, msgs column 8)'},
           'commands': open('$O/commands.log').read().splitlines(), 'date': datetime.datetime.now().isoformat(timespec='seconds')},
          open('$O/manifest.json', 'w'), indent=1)
PYEOF
echo done
