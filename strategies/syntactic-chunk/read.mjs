// read.mjs READER MESSAGES.jsonl OUT-PREFIX LANE LANES [ONLY.json]
// The circuit that one reader (spacy, rvss, brainvss) writes for each message, with the place of its words in the text.
// A line a message, {i, sop, order, error, ms}, i being the line of the message in the list; the text is looked up there.
// Can be stopped and begun again: what a lane has written is skipped. ONLY: the line numbers to read, all others are left.
import {appendFileSync,readFileSync,readdirSync,truncateSync} from 'node:fs'
import {basename,dirname} from 'node:path'
import {createReader} from '../../lib/index.mjs'
import {messagesOf} from './list.mjs'
const [name,list,prefix,lane,lanes,only]=process.argv.slice(2)
const {[name]:strategy}=await import('../'+name+'/index.mjs')
if(!strategy)throw Error('No reader called '+name)
const texts=messagesOf(list,dirname(prefix)).map(m=>m.text)
const out=prefix+'-'+lane+'.jsonl',done=new Set()
// What any lane of an earlier run has written is skipped, so a run may go on with another number of lanes. A lane takes the
// messages by their number in the list, never by their place among those left, which the lanes could count differently.
for(const f of readdirSync(dirname(prefix)).filter(f=>f.startsWith(basename(prefix)+'-')&&f.endsWith('.jsonl'))){
  const path=dirname(prefix)+'/'+f,old=readFileSync(path),end=old.lastIndexOf(10)+1
  if(path===out&&end<old.length)truncateSync(out,end)   // a line cut by a stop
  for(const l of old.subarray(0,end).toString().split('\n'))if(l)done.add(JSON.parse(l).i)
}
const wanted=(only?JSON.parse(readFileSync(only)):texts.map((_,i)=>i)).filter(i=>i%lanes===+lane&&!done.has(i))
const reader=await createReader({strategy,readings:1,includeSourceOrder:true})
for(const i of wanted){
  const begun=performance.now()
  let r;try{r=await reader.propose(texts[i])}catch(e){r={error:e.message}}
  const c=r.candidates?.[0]
  appendFileSync(out,JSON.stringify({i,sop:c?.sop??null,order:c?.sourceOrder?.map(p=>[p.first,p.last,p.wires,(p.boundary?1:0)+(p.symbol?2:0)+(p.literal?4:0)]),
    ...c?{}:{error:String(r.error??'no circuit').slice(0,200)},ms:Math.round(performance.now()-begun)})+'\n')
}
await reader.close?.()
process.exit(0)
