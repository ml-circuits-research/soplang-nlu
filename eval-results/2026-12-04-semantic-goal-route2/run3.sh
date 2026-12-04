#!/bin/bash
# Third pass: DeepSeek retries the rows it left without a valid answer; Codex (one job, one verdict file) judges the
# DeepSeek-complete rows with no Codex verdict yet. (judge.mjs --part reads only its own verdict file: a second run
# with a changed row list re-judged some rows and skipped others, see README.)
cd "$(dirname "$0")"; NLU=/home/salboaie/work/sopworlds/soplang-nlu
node -e '
const fs=require("fs");const L=f=>fs.existsSync(f)?fs.readFileSync(f,"utf8").split("\n").filter(Boolean).map(JSON.parse):[];
const ds=new Set(fs.readdirSync(".").filter(f=>/^ds-verdicts.*\.jsonl$/.test(f)).flatMap(L).filter(v=>v.kind==="row").map(v=>v.input));
const r=L("to-check.jsonl").filter(r=>!ds.has(r.input));fs.writeFileSync("to-check-retry.jsonl",r.map(x=>JSON.stringify(x)).join("\n")+"\n");console.log(r.length,"rows DeepSeek retries")' >> select.out
node $NLU/tests/benchmark/semantic-goal/judge-checklist.mjs to-check-retry.jsonl ds-verdicts-retry.jsonl vibe:deepseek-v4-1-flash-1017 high 10 0/1 < /dev/null > ds-retry.out 2>&1
node -e '
const fs=require("fs");const L=f=>fs.existsSync(f)?fs.readFileSync(f,"utf8").split("\n").filter(Boolean).map(JSON.parse):[];
const v=new Map();for(const x of fs.readdirSync(".").filter(f=>/^ds-verdicts.*\.jsonl$/.test(f)).flatMap(L))if(x.kind==="row")v.set(x.input,x.verdict);
const cx=new Set(fs.readdirSync(".").filter(f=>/^codex-verdicts.*\.jsonl$/.test(f)).flatMap(L).filter(x=>x.kind==="row").map(x=>x.input));
const all=L("to-check.jsonl").filter(r=>v.get(r.input)==="complete");fs.writeFileSync("to-codex.jsonl",all.map(x=>JSON.stringify(x)).join("\n")+"\n");
const r=all.filter(r=>!cx.has(r.input));fs.writeFileSync("to-codex-rest.jsonl",r.map(x=>JSON.stringify(x)).join("\n")+"\n");console.log(all.length,"DeepSeek complete,",r.length,"to codex in pass 3")' >> select.out
node $NLU/tests/benchmark/semantic-goal/judge.mjs to-codex-rest.jsonl codex-verdicts-2.jsonl --rows 30 < /dev/null > codex-2.out 2>&1
echo "pass 3 done $(date)" >> select.out
