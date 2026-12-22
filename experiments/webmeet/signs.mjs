// Development cases for source boundaries. Never used as training assignments.
import {readFileSync,writeFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
import assert from 'node:assert/strict'
import {wordsOf} from '../../lib/syntax.mjs'
const dest=process.argv[2]
assert(dest)
const raw=globalThis.fetch
const web=new URL('../../../nlu-demo/docs/build/nlu/',import.meta.url)
const bundle=new URL('../../portableLib/dist/soplang-nlu.mjs',import.meta.url)
const sha=b=>createHash('sha256').update(b).digest('hex')
globalThis.fetch=async uri=>{const u=new URL(uri);assert.equal(u.protocol,'file:');return new Response(readFileSync(new URL(u.pathname.split('/').at(-1),web)))}
const lib=await import(bundle)
const model=readFileSync(new URL('rvss.zip',web))
const reader=await lib.createReader({strategy:lib.rvss,readings:1,modelUrl:Uint8Array.from(model).buffer})
globalThis.fetch=raw
const inputs=[]
for(const sep of [' -> ','->',' → ','→',' => ',' = ','=',': ',':',' – ','—',' - ',' / ']){
  for(const [a,b] of [['Lantern','Trellis'],['North Pier','Check Tickets']])inputs.push({text:a+sep+b,values:[a,b]})
}
for(const [text,...values] of [
  ['Rename West to "Hours: Office".','West','Hours: Office'],['Give "East-East" a red border.','East-East','red'],
  ['Draw a line from Coast to Valley.','Coast','Valley'],['Create a node with the name "A=B".','A=B'],
  ['Add a box called Second-Place.','Second-Place'],['Turn the fourth node from the right violet.','fourth node from the right','violet'],
  ['Add Gate to the left of the green tower.','Gate','green tower'],['Set the first one to blue, then the third one to red.','first one','blue','third one','red'],
  ['Switch the label on Station to Path through the Park.','Station','Path through the Park'],['Rename Start: Red Bell.','Start','Red Bell'],
  ['Connect Red Hill→Blue Gate.','Red Hill','Blue Gate'],['Hall=green, Grove=yellow.','Hall','green','Grove','yellow'],
  ['Make the Old Mill blue, not the New Mill.','Old Mill','blue','New Mill']
])inputs.push({text,values})
const rows=[]
try{
 for(const pair of inputs){
  const r=await reader.propose(pair.text),c=r.candidates[0]
  rows.push({...pair,words:wordsOf(pair.text),sop:c?.sop,placements:c?.check.placements,literals:c?.literals,error:c?null:r.rejected?.[0]?.check?.findings??'rejected'})
 }
}finally{await reader.close()}
const report={model:sha(model),bundle:sha(readFileSync(bundle)),cases:sha(JSON.stringify(inputs)),rows}
writeFileSync(dest,JSON.stringify(report,null,2)+'\n',{flag:'wx'})
console.log(dest,rows.length,rows.filter(x=>x.sop).length,report.bundle)
