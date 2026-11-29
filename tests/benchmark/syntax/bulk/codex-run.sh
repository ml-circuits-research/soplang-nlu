#!/bin/bash
# Bulk labelling, step 5c: Codex works through every packet of a step folder, at most <parallel> (default 6) at a time.
#   tests/benchmark/syntax/bulk/codex-run.sh <step folder> [parallel] [judge|write] [rows per call, default 200]
# judge: codex/judge-batch.mjs --mode full (verdict + correction) on packets n, text, sop, alt;
# write: codex/write-batch.mjs (Codex writes the circuit; only valid ones are kept) on packets n, text.
# Resumable (both skip rows already done). When a call fails reporting the usage limit ("You've hit your usage limit"),
# <folder>/STOP is written with the message and no further packet starts.
R=/home/salboaie/work/sopworlds/soplang-nlu; F=$1; j=${2:-6}; mode=${3:-judge}; rows=${4:-200}
cd $R
echo "start $(date +%FT%T) mode $mode parallel $j rows $rows" >> $F/run.log
ls $F/packet-*.csv $F/rvss/packet-*.csv 2>/dev/null | xargs -P $j -I{} sh -c '
  F="$1"; p="$2"; mode="$3"; rows="$4"
  [ -e "$F/STOP" ] && exit 0
  if [ "$mode" = write ]; then
    node tests/benchmark/syntax/codex/write-batch.mjs "$p" --rows "$rows" > "${p%.csv}.out" 2>&1; log="${p%.csv}.circuits.log"
  else
    node tests/benchmark/syntax/codex/judge-batch.mjs "$p" --mode full --rows "$rows" > "${p%.csv}.out" 2>&1; log="${p%.csv}.verdicts.log"
  fi
  node -e "const fs=require(\"fs\");const f=process.argv[1];if(!fs.existsSync(f))process.exit(0);for(const l of fs.readFileSync(f,\"utf8\").split(\"\n\")){if(!l)continue;const o=JSON.parse(l);const m=/hit your usage limit[^\\n]*/i.exec(o.stderrTail||\"\");if(o.status!==0&&m){fs.writeFileSync(process.argv[2],m[0]+\"\n\");break}}" "$log" "$F/STOP"
' _ $F {} $mode $rows
echo "end $(date +%FT%T) done $(cat $F/packet-*.verdicts.jsonl $F/rvss/packet-*.verdicts.jsonl $F/packet-*.circuits.jsonl 2>/dev/null | wc -l)" >> $F/run.log
