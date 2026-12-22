// Reproduce with the exact shipped browser bundle. A second run may use a candidate build.
import {readFileSync,writeFileSync} from 'node:fs'
import {gunzipSync,gzipSync} from 'node:zlib'
import {createHash} from 'node:crypto'
import assert from 'node:assert/strict'
import {pathToFileURL} from 'node:url'
const [out,candidate]=process.argv.slice(2)
const source=new URL('../../tests/fixtures/webmeet/',import.meta.url)
const dist=new URL('../../../nlu-demo/docs/build/nlu/',import.meta.url)
const url=candidate?pathToFileURL(candidate):new URL('soplang-nlu.mjs',dist)
const raw=gunzipSync(readFileSync(new URL('failures.jsonl.gz',source)))
const sha=b=>createHash('sha256').update(b).digest('hex')
assert.equal(sha(raw),JSON.parse(readFileSync(new URL('sources.json',source))).sha256)
const fixtures=raw.toString().trimEnd().split('\n').map(JSON.parse)
const model=readFileSync(new URL('rvss.zip',dist))
const bundle=sha(readFileSync(url))
const original=globalThis.fetch
globalThis.fetch=async loc=>{
  const u=new URL(loc)
  assert(u.protocol==='file:')
  return new Response(readFileSync(new URL(u.pathname.split('/').at(-1),dist)))
}
const lib=await import(url)
const reader=await lib.createReader({strategy:lib.rvss,readings:1,modelUrl:Uint8Array.from(model).buffer})
const counts={},details=[]
try{
  for(const {group,source,id,text} of fixtures){
    const r=await reader.propose(text)
    const first=r.candidates[0]??r.rejected[0]
    const errors=first?.check.findings??[{code:r.error}]
    const category=errors.length?[...new Set(errors.map(f=>f.code))].sort().join('+'):'valid'
    const summary=counts[group]??={}
    summary[category]=(summary[category]??0)+1
    details.push({group,source,id,valid:!!r.candidates.length,errors,sop:first?.sop})
    if(details.length%100===0)console.log(details.length)
  }
}finally{await reader.close();globalThis.fetch=original}
const result=details.map(d=>JSON.stringify(d)+'\n').join('')
writeFileSync(out+'.jsonl.gz',gzipSync(result),{flag:'wx'})
writeFileSync(out+'.json',JSON.stringify({model:sha(model),bundle,fixtures:sha(raw),raw:sha(result),counts},null,2)+'\n',{flag:'wx'})
console.log(counts)
