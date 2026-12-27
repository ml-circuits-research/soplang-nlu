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
  return [x.text,{truth:truth(x.text),r,open:vote(wordsOf(x.text).length,Object.values(r)).split}]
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
// What two sources say alike, on the open keys alone: how much of them it settles and how much of that is right. And the vote
// itself: how much of what it settled is right.
const answers=new Map(readdirSync(folder).filter(f=>/^answers-.*\.jsonl$/.test(f)).map(f=>[f.slice(8,-6),new Map(lines(join(folder,f)).filter(a=>a.ok).flatMap(a=>answersOf(packets.find(p=>p.id===a.id),a.content)).filter(a=>a.chunks).map(a=>[a.item.text,marksOfWires(a.item.text,a.chunks)]))]).filter(([,m])=>m.size))
const same=[],names=[...answers.keys()]
for(const [i,a] of names.entries())for(const b of names.slice(i+1)){
  let all=0,alike=0,right=0;const by={}
  for(const [text,x] of cases)for(const o of x.open){
    const [k,key]=o.split(':'),p=answers.get(a).get(text)?.[k]?.[key],q=answers.get(b).get(text)?.[k]?.[key];all++
    if(p===undefined||p!==q)continue
    alike++;const ok=p===(x.truth[k]?.[key]??'');if(ok)right++
    const c=by[key]??=[0,0];c[1]++;if(ok)c[0]++
  }
  same.push({both:a+' + '+b,'settled of the open %':+(100*alike/all).toFixed(1),'right of the settled %':+(100*right/alike).toFixed(1),...Object.fromEntries(KEYS.map(k=>[k,by[k]?by[k].join('/'):'']))})
}
let settled=0,fine=0
for(const text of good){
  if(!at.has(text))continue
  const r=Object.values(read).map(m=>m.get(at.get(text))).filter(y=>y?.sop).map(y=>marksOf(text,y,near));if(r.length<2)continue
  const v=vote(wordsOf(text).length,r),real=truth(text)
  for(const [k,m] of v.marks.entries())for(const key of KEYS)if(key in m){settled++;if(m[key]===(real[k]?.[key]??''))fine++}
}
console.log('settled by the vote:',settled,'keys, as the label',(100*fine/settled).toFixed(1)+'%')
console.log('messages with something open and a label found right:',cases.size);console.table(table)
console.table(same)
