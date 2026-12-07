#!/usr/bin/env bash
# The owner's judging scheme (2026-12-06, mandatory for this page) for circuits that have no verdict yet:
#   1. every circuit goes to the local Qwen judge tests/benchmark/syntax/local-judge/judge.mjs (default settings; the
#      circuits shuffled with a fixed seed, so a batch mixes texts); Qwen accept (grade L8) = accepted;
#   2. only Qwen's rejections (and circuits Qwen gave no answer for) go once to DeepSeek Flash (Vibe,
#      deepseek-v4-1-flash-1017, effort low, rules.md, 50 rows per call: ../2026-12-05-one-judge/judge-dir.sh, < /dev/null);
#      DeepSeek accept = accepted, else rejected with DeepSeek's grade.
#   3. the verdicts go straight into the verdict store of the dataset (webmeet-dataset/syntax/verdicts/
#      <run>.jsonl, tests/benchmark/syntax/verdicts.mjs add), and DeepSeek's acceptances that differ from the label
#      become variants (L10) of their rows. No verdict file stays in the work dir: it keeps the inputs (qwen-in, ds
#      packets), the judges' raw answers and the logs; read the verdicts back with verdicts.mjs lookup.
# (Circuits equal to the label or a variant, or with an earlier verdict for the same (text, core), never reach this
# script: todo.mjs removes them.)
#   bash hybrid-judge.sh <todo pairs.jsonl ({text, core, sop})> <work dir> [store run name, default <date>-hybrid-<parent>-<dir>]
set -eu
. "$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)/../../tools/local-paths.sh"   # SOP_NLU_LOCAL_DATA, SOP_NLU_RUNS
N=/home/salboaie/work/sopworlds/soplang-nlu; O=$N/run-scripts/2026-12-05-one-judge
todo=$(realpath "$1"); W=$2; mkdir -p $W; W=$(realpath $W); cd $N
RUN=${3:-$(date +%F)-hybrid-$(basename $(dirname $W))-$(basename $W)}
node -e "
const fs=require('fs'); const rows=fs.readFileSync('$todo','utf8').split('\n').filter(Boolean).map(JSON.parse)
let seed=20261206; const rand=()=>(seed=(seed*1103515245+12345)%2147483648)/2147483648
for(let i=rows.length-1;i>0;i--){const j=Math.floor(rand()*(i+1));[rows[i],rows[j]]=[rows[j],rows[i]]}
fs.writeFileSync('$W/qwen-in.jsonl', rows.map((r,k)=>JSON.stringify({id:'q'+k,text:r.text,sop:r.sop,core:r.core,form:r.form})).join('\n')+'\n')
console.log(rows.length+' circuits to the local judge')"
[ -s $W/qwen-in.jsonl ] || { echo '{}' > $W/counts.json; exit 0; }
[ -s $W/qwen-out.jsonl ] || node tests/benchmark/syntax/local-judge/judge.mjs $W/qwen-in.jsonl --out $W/qwen-out.jsonl >> $W/qwen.log 2>&1
node -e "
const fs=require('fs'); const jl=f=>fs.readFileSync(f,'utf8').split('\n').filter(Boolean).map(JSON.parse)
const q=new Map(jl('$W/qwen-out.jsonl').map(v=>[v.id,v])); const rej=[]
for(const r of jl('$W/qwen-in.jsonl')){const v=q.get(r.id); if(!v||v.grade!=='L8') rej.push({text:r.text,core:r.core,sop:r.sop})}
fs.writeFileSync('$W/rejected.jsonl', rej.map(r=>JSON.stringify(r)).join('\n')+(rej.length?'\n':''))
console.log(rej.length+' rejected or unanswered by Qwen -> DeepSeek')"
if [ -s $W/rejected.jsonl ] && [ ! -e $W/ds/index.jsonl ]; then
  node $O/make-packets.mjs $W/ds --pairs $W/rejected.jsonl --seed 7
  [ -e $W/ds/0001.csv ] && bash $O/judge-dir.sh $W/ds
fi
node -e "
const fs=require('fs'), path=require('path'); const jl=f=>fs.existsSync(f)?fs.readFileSync(f,'utf8').split('\n').filter(Boolean).map(JSON.parse):[]
const ds=new Map(); const idx=jl('$W/ds/index.jsonl'); const vf=new Map()
for(const r of idx){ if(!vf.has(r.file)) vf.set(r.file,new Map(jl(path.join('$W/ds',r.file.replace('.csv','.verdicts.jsonl'))).map(v=>[v.n,v]))); const v=vf.get(r.file).get(r.n); if(v) ds.set(r.text+'\0'+r.core,v) }
const q=new Map(jl('$W/qwen-out.jsonl').map(v=>[v.id,v])); const out=[]; const c={qwenAccept:0,deepseekAccept:0,deepseekReject:0,none:0}
for(const r of jl('$W/qwen-in.jsonl')){ const v=q.get(r.id)
  if(v&&v.grade==='L8'){out.push({text:r.text,sop:r.sop,grade:'L8',note:'accepted (local Qwen judge)',judge:'qwen'});c.qwenAccept++;continue}
  const d=ds.get(r.text+'\0'+r.core); if(!d){c.none++;continue}
  const acc=['L8','L9','L10'].includes(d.grade); acc?c.deepseekAccept++:c.deepseekReject++
  out.push({text:r.text,sop:r.sop,grade:d.grade,note:(d.note??'')+(v?' | qwen: '+(v.note??v.grade):''),judge:'qwen+deepseek-v4-1-flash-1017'}) }
fs.writeFileSync('$W/new-verdicts.tmp.jsonl', out.map(r=>JSON.stringify(r)).join('\n')+(out.length?'\n':''))
fs.writeFileSync('$W/counts.json', JSON.stringify(c)); console.log(JSON.stringify(c))"
node --max-old-space-size=16000 tests/benchmark/syntax/verdicts.mjs add $W/new-verdicts.tmp.jsonl --run $RUN | tee -a $W/store.log
rm -f $W/new-verdicts.tmp.jsonl
