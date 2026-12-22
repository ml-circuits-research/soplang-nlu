// Compare the unchanged saved circuits with optional source coordinates on the same first reading.
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {readFileSync,writeFileSync} from 'node:fs'
const sha=bytes=>createHash('sha256').update(bytes).digest('hex')
const src=new URL('../../tests/fixtures/webmeet/signs-before.json',import.meta.url)
const dist=new URL('../../portableLib/dist/',import.meta.url)
const web=new URL('../../../nlu-demo/docs/build/nlu/',import.meta.url)
const control=JSON.parse(readFileSync(src))
const bundle=new URL('soplang-nlu.mjs',dist)
const model=readFileSync(new URL('rvss.zip',web))
assert.equal(sha(model),control.model)
const old=globalThis.fetch
globalThis.fetch=async loc=>{
  const u=new URL(loc)
  assert.equal(u.protocol,'file:')
  return new Response(readFileSync(new URL(u.pathname.split('/').at(-1),web)))
}
const lib=await import(bundle)
const reader=await lib.createReader({strategy:lib.rvss,readings:1,includeSourceOrder:true,modelUrl:Uint8Array.from(model).buffer})
globalThis.fetch=old
const rows=[]
try{
 for(const expected of control.rows){
   const r=await reader.propose(expected.text),c=r.candidates[0]
   assert(c?.check.valid&&c.sourceOrder.length)
   assert.deepEqual(c.check.placements,expected.placements)
   assert.equal(c.sop,expected.sop)
   const {sourceOrder}=c
   rows.push({text:expected.text,sourceOrder})
 }
}finally{await reader.close()}
const result={model:control.model,inputs:sha(readFileSync(src)),cases:control.cases,bundle:sha(readFileSync(bundle)),rows}
writeFileSync(process.argv[2],JSON.stringify(result,null,2)+'\n',{flag:'wx'})
console.log(rows.length,'valid, no changes to predicted SOP or placements',result.bundle)
