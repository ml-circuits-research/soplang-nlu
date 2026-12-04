#!/bin/bash
# Route 2 driver: select and convert, DeepSeek checklist (3 jobs), Codex on what DeepSeek calls complete (2 jobs).
set -u
cd "$(dirname "$0")"; NLU=/home/salboaie/work/sopworlds/soplang-nlu
[ "$(wc -l < drawn.jsonl 2>/dev/null || echo 0)" -gt 100 ] || node --max-old-space-size=16000 select-and-convert.mjs drawn.jsonl > select.out 2>&1 < /dev/null
node -e 'const fs=require("fs");const r=fs.readFileSync("drawn.jsonl","utf8").split("\n").filter(Boolean).map(JSON.parse).filter(r=>r.goals.length&&!r.error);fs.writeFileSync("to-check.jsonl",r.map(x=>JSON.stringify(x)).join("\n")+"\n");console.log(r.length,"rows to check")' >> select.out
for i in 0 1 2; do
  node $NLU/tests/benchmark/semantic-goal/judge-checklist.mjs to-check.jsonl ds-verdicts-$i.jsonl vibe:deepseek-v4-1-flash-1017 high 10 $i/3 < /dev/null > ds-$i.out 2>&1 &
done
wait
echo "deepseek done $(date)" >> select.out
node -e '
const fs=require("fs");const v=new Map();for(const i of [0,1,2]){const f=`ds-verdicts-${i}.jsonl`;if(!fs.existsSync(f))continue;for(const l of fs.readFileSync(f,"utf8").split("\n").filter(Boolean)){const x=JSON.parse(l);if(x.kind==="row")v.set(x.input,x.verdict)}}
const r=fs.readFileSync("to-check.jsonl","utf8").split("\n").filter(Boolean).map(JSON.parse).filter(r=>v.get(r.input)==="complete");
fs.writeFileSync("to-codex.jsonl",r.map(x=>JSON.stringify(x)).join("\n")+"\n");console.log(r.length,"rows to codex")' >> select.out
for i in 0 1; do
  node $NLU/tests/benchmark/semantic-goal/judge.mjs to-codex.jsonl codex-verdicts-$i.jsonl --rows 30 --part $i/2 < /dev/null > codex-$i.out 2>&1 &
done
wait
echo "codex done $(date)" >> select.out
