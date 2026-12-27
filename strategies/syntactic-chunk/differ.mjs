// differ.mjs MESSAGES.jsonl PREFIX-A PREFIX-B [OUT.json]: where two readers disagree, word by word, on the messages both
// have read. Prints how often, for each key; OUT gets the numbers of the messages on which any key differs, for the third
// reader (read.mjs ONLY).
import {readFileSync,readdirSync,writeFileSync} from 'node:fs'
import {basename,dirname} from 'node:path'
import {messagesOf} from './list.mjs'
import {KEYS,marksOf} from './marks.mjs'
const [list,a,b,out]=process.argv.slice(2),near=process.env.NEAR==='1'
export const readings=prefix=>new Map(readdirSync(dirname(prefix)).filter(f=>f.startsWith(basename(prefix)+'-')&&f.endsWith('.jsonl'))
  .flatMap(f=>readFileSync(dirname(prefix)+'/'+f,'utf8').split('\n').slice(0,-1).map(l=>JSON.parse(l)).map(r=>[r.i,r])))
const texts=messagesOf(list,dirname(a)).map(m=>m.text),A=readings(a),B=readings(b)
const messages={},words={};let both=0,total=0,failed=0;const differ=[]
for(const [i,x] of A){
  const y=B.get(i);if(!y)continue
  both++
  if(!x.sop||!y.sop){failed++;differ.push(i);continue}
  const m=marksOf(texts[i],x,{near}),n=marksOf(texts[i],y,{near}),seen=new Set()
  for(let k=0;k<m.length;k++){total++;for(const key of KEYS)if(m[k]?.[key]!==n[k]?.[key]){words[key]=(words[key]??0)+1;seen.add(key)}}
  for(const key of seen)messages[key]=(messages[key]??0)+1
  if(seen.size)differ.push(i)
}
if(out)writeFileSync(out,JSON.stringify(differ.sort((p,q)=>p-q)))
const share=(n,of)=>+(100*n/of).toFixed(1)
console.log(JSON.stringify({both,failed,'messages that differ':share(differ.length,both),'by key, messages':Object.fromEntries(KEYS.map(k=>[k,share(messages[k]??0,both)])),
  'by key, words':Object.fromEntries(KEYS.map(k=>[k,share(words[k]??0,total)]))}))
