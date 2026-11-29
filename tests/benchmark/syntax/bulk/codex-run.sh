#!/bin/bash
# Bulk labelling, step 5c: Codex (judge-batch.mjs --mode full --rows 150) judges every packet of a step folder, at
# most <parallel> (default 6) at a time. Resumable (judge-batch skips rows with a verdict). When a call reports the
# usage limit (a call that fails with "You've hit your usage limit"), <folder>/STOP is written with the message and no further packet starts.
#   tests/benchmark/syntax/bulk/codex-run.sh <step folder> [parallel]
R=/home/salboaie/work/sopworlds/soplang-nlu; F=$1; j=${2:-6}
cd $R
echo "start $(date +%FT%T)" >> $F/run.log
ls $F/packet-*.csv $F/rvss/packet-*.csv 2>/dev/null | xargs -P $j -I{} sh -c '
  F="$1"; p="$2"
  [ -e "$F/STOP" ] && exit 0
  node tests/benchmark/syntax/codex/judge-batch.mjs "$p" --mode full --rows 150 > "${p%.csv}.out" 2>&1
  node -e "const fs=require(\"fs\");const f=process.argv[1];if(!fs.existsSync(f))process.exit(0);for(const l of fs.readFileSync(f,\"utf8\").split(\"\n\")){if(!l)continue;const o=JSON.parse(l);const m=/hit your usage limit[^\\n]*/i.exec(o.stderrTail||\"\");if(o.status!==0&&m){fs.writeFileSync(process.argv[2],m[0]+\"\n\");break}}" "${p%.csv}.verdicts.log" "$F/STOP"
' _ $F {}
echo "end $(date +%FT%T) verdicts $(cat $F/packet-*.verdicts.jsonl $F/rvss/packet-*.verdicts.jsonl 2>/dev/null | wc -l)" >> $F/run.log
