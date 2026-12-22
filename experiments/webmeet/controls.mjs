// Compare only changes from the released reader on already accepted development inputs.
import {readFileSync,writeFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
import assert from 'node:assert/strict'
const sha=v=>createHash('sha256').update(v).digest('hex')
const dist=new URL('../../../nlu-demo/docs/build/nlu/',import.meta.url)
const current=new URL('../../portableLib/dist/soplang-nlu.mjs',import.meta.url)
const baseline=new URL('soplang-nlu.mjs',dist)
const data=readFileSync(new URL('../../../nlu-demo/benchmarks/webmeet/results/context/clutter/reader.jsonl',import.meta.url))
const cases=data.toString().trimEnd().split('\n').map(JSON.parse)
const model=readFileSync(new URL('rvss.zip',dist))
assert.equal(cases.length,300)
assert.equal(sha(model),cases[0].readerSha256)
const raw=globalThis.fetch
globalThis.fetch=async loc=>{
  const u=new URL(loc)
  assert(u.protocol==='file:')
  return new Response(readFileSync(new URL(u.pathname.split('/').at(-1),dist)))
}
async function open(url){
  const lib=await import(url)
  return lib.createReader({strategy:lib.rvss,modelUrl:Uint8Array.from(model).buffer,readings:1})
}
const before=await open(baseline),after=await open(current)
const rows=[]
try{
  for(const c of cases){
    const a=await before.propose(c.say),b=await after.propose(c.say)
    rows.push({id:c.id,prior:a.candidates[0]?sha(a.candidates[0].sop):null,current:b.candidates[0]?sha(b.candidates[0].sop):null})
    if(rows.length%50===0)console.log(rows.length)
  }
}finally{await before.close();await after.close();globalThis.fetch=raw}
const report={weights:sha(model),before:sha(readFileSync(baseline)),after:sha(readFileSync(current)),inputs:sha(data),
  changed:rows.filter(r=>r.prior!==r.current).length,priorRejected:rows.filter(r=>!r.prior).length,
  rejected:rows.filter(r=>!r.current).length}
console.log(report)
writeFileSync(new URL('../../tests/fixtures/webmeet/controls.json',import.meta.url),JSON.stringify({...report,rows},null,2)+'\n',{flag:'wx'})
