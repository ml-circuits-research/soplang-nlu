// calibrate.mjs FOLDER JUDGED.json CIRCUITS.json VERDICTS.jsonl[,…]: how well a language model settles what the readers leave open.
// FOLDER holds messages.jsonl, the readings, packets.jsonl (settle.mjs ask) and answers-NAME.jsonl. The measure is a label that a
// judge has read and found right (grade ok). Counted on the word:key pairs that the readers left open, and on whole messages.
import {readFileSync,readdirSync} from 'node:fs'
import {join} from 'node:path'
import {sourceOrder} from '../../lib/source-order.mjs'
import {validateSyntax,wordsOf} from '../../lib/syntax.mjs'
import {KEYS,marksOf} from './marks.mjs'
import {vote} from './vote.mjs'
import {answersOf,marksOfWires} from './settle.mjs'
const [folder,judged,circuits,verdicts]=process.argv.slice(2),lines=f=>readFileSync(f,'utf8').split('\n').filter(Boolean).map(l=>JSON.parse(l))
const grade=new Map();for(const v of verdicts.split(',').flatMap(lines))if(v.grade!=='ok'||!grade.has(v.n))grade.set(v.n,v.grade)
const sop=JSON.parse(readFileSync(circuits)),good=new Set(JSON.parse(readFileSync(judged)).filter(r=>grade.get(r.n)==='ok').map(r=>r.text))
const messages=lines(join(folder,'messages.jsonl')),at=new Map(messages.map((m,i)=>[m.text,i])),packets=lines(join(folder,'packets.jsonl'))
const read=Object.fromEntries(['spacy','rvss','brainvss'].map(r=>[r,new Map(readdirSync(folder).filter(f=>f.startsWith(r+'-')&&f.endsWith('.jsonl')).flatMap(f=>lines(join(folder,f))).map(x=>[x.i,x]))]))
const near={near:true},truth=text=>{const check=validateSyntax(text,sop[text]);return marksOf(text,{sop:sop[text],order:sourceOrder(text,{check}).map(p=>[p.first,p.last,p.wires,(p.boundary?1:0)+(p.symbol?2:0)+(p.literal?4:0)])},near)}
const cases=new Map(packets.flatMap(p=>p.items).filter(x=>good.has(x.text)).map(x=>{
  const r=Object.fromEntries(Object.entries(read).map(([k,m])=>[k,m.get(at.get(x.text))]).filter(([,y])=>y?.sop).map(([k,y])=>[k,marksOf(x.text,y,near)]))
  return [x.text,{truth:truth(x.text),r,open:vote(wordsOf(x.text).length,Object.values(r)).open}]
}))
const table=[],score=(name,get)=>{
  const c={name,messages:0,whole:0,keys:0,right:0,none:0}
  for(const [text,x] of cases){
    const said=get(text,x);if(!said){c.none++;continue}
    c.messages++;let whole=true
    for(const o of x.open){const [k,key]=o.split(':');c.keys++;if((said[k]?.[key]??'')===(x.truth[k]?.[key]??''))c.right++}
    for(const [k,m] of x.truth.entries())for(const key of KEYS)if((said[k]?.[key]??'')!==(m[key]??''))whole=false
    if(whole)c.whole++
  }
  table.push({name,messages:c.messages,none:c.none,'open keys right %':+(100*c.right/c.keys).toFixed(1),'whole message as the label %':+(100*c.whole/c.messages).toFixed(1)})
}
for(const r of Object.keys(read))if(read[r].size)score(r,(t,x)=>x.r[r])
for(const f of readdirSync(folder).filter(f=>/^answers-.*\.jsonl$/.test(f))){
  const got=new Map(lines(join(folder,f)).filter(a=>a.ok).flatMap(a=>answersOf(packets.find(p=>p.id===a.id),a.content)).map(a=>[a.item.text,a.chunks]))
  if(got.size)score(f.slice(8,-6),t=>got.get(t)&&marksOfWires(t,got.get(t)))
}
console.log('messages with something open and a label found right:',cases.size);console.table(table)
