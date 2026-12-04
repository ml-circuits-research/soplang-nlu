#!/bin/bash
# Second pass: the rows the crashed DeepSeek job 1 left (to-check-rest.jsonl), 3 jobs, then Codex on new completes.
cd "$(dirname "$0")"; NLU=/home/salboaie/work/sopworlds/soplang-nlu
for i in 0 1 2; do node $NLU/tests/benchmark/semantic-goal/judge-checklist.mjs to-check-rest.jsonl ds-verdicts-rest-$i.jsonl vibe:deepseek-v4-1-flash-1017 high 10 $i/3 < /dev/null > ds-rest-$i.out 2>&1 & done
wait
echo "deepseek rest done $(date)" >> select.out
node -e '
const fs=require("fs");const v=new Map();for(const f of fs.readdirSync(".").filter(f=>/^ds-verdicts.*\.jsonl$/.test(f)))for(const l of fs.readFileSync(f,"utf8").split("\n").filter(Boolean)){const x=JSON.parse(l);if(x.kind==="row")v.set(x.input,x.verdict)}
const r=fs.readFileSync("to-check.jsonl","utf8").split("\n").filter(Boolean).map(JSON.parse).filter(r=>v.get(r.input)==="complete");
fs.writeFileSync("to-codex.jsonl",r.map(x=>JSON.stringify(x)).join("\n")+"\n");console.log(r.length,"rows to codex (all)")' >> select.out
for i in 0 1; do node $NLU/tests/benchmark/semantic-goal/judge.mjs to-codex.jsonl codex-verdicts-$i.jsonl --rows 30 --part $i/2 < /dev/null > codex-rest-$i.out 2>&1 & done
wait
echo "codex rest done $(date)" >> select.out
