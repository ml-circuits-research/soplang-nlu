// The work on the messages as CSV files of webmeet-dataset/syntactic-chunk, compressed, 10,000 messages a file. What is kept
// out of training goes below eval/, all else below train/ (the one rule of the dataset). A row is found by its text.
// store.mjs readings OUT NAMES.jsonl LIST FOLDER ONLY.json|all [LIST FOLDER ONLY …]
//   {train,eval}/readings/    text; spacy, rvss: the circuit each reader wrote, empty where it found none; starts: where each
//                             request of the message begins, as its writer divided it; copies: how many of our rows say it
// store.mjs names OUT NAMES.jsonl LIST FOLDER
//   {train,eval}/names/       text: a message of ours with its own names; wording: the row of readings/ that says the same with
//                             plain names; names: [start, end] of each name in the text; starts; copies
// store.mjs round OUT NAME LIST FOLDER ANSWERS.jsonl …
//   train/settled/NAME.csv.gz text; brainvss: its circuit; one column for each language model that was asked: its wires
// store.mjs labels OUT-FILE DATASET train|eval: the labels of every message from those tables, one JSON line each, {text,
//                             chunks, open, copies}, our messages with their own names. Never in git: this command makes them.
import {createReadStream,createWriteStream,mkdirSync,readFileSync,readdirSync,rmSync,writeFileSync} from 'node:fs'
import {createInterface} from 'node:readline'
import {gunzipSync,gzipSync} from 'node:zlib'
import {join} from 'node:path'
import {pathToFileURL} from 'node:url'
import {sourceOrder} from '../../lib/source-order.mjs'
import {validateSyntax,wordsOf} from '../../lib/syntax.mjs'
import {messagesOf} from './list.mjs'
import {marksOf} from './marks.mjs'
import {vote,wiresOf} from './vote.mjs'
import {marksOfWires} from './settle.mjs'
const PER=10000,near={near:true}
const lines=f=>readFileSync(f,'utf8').split('\n').filter(Boolean).map(l=>JSON.parse(l))
async function* each(f){for await(const l of createInterface({input:createReadStream(f)}))if(l)yield JSON.parse(l)}
const cell=v=>/[",\n\r]/.test(v)?'"'+v.replaceAll('"','""')+'"':v
export function table(file){
  const text=gunzipSync(readFileSync(file)).toString(),rows=[];let row=[],at=0
  while(at<text.length){
    let v=''
    if(text[at]==='"'){for(at++;;){const q=text.indexOf('"',at);v+=text.slice(at,q);at=q+1;if(text[at]!=='"')break;v+='"';at++}}
    else{let e=at;while(e<text.length&&text[e]!==','&&text[e]!=='\n')e++;v=text.slice(at,e);at=e}
    row.push(v);if(text[at++]==='\n'){rows.push(row);row=[]}
  }
  const [head,...rest]=rows
  return rest.map(r=>Object.fromEntries(head.map((h,i)=>[h,r[i]])))
}
const csv=(head,rows)=>gzipSync([head,...rows.map(r=>r.map(cell))].map(r=>r.join(',')).join('\n')+'\n',{level:9})
function write(out,name,head,parts){
  for(const kind of ['train','eval']){
    const to=join(out,kind,name);rmSync(to,{recursive:true,force:true});if(!parts[kind].length)continue
    mkdirSync(to,{recursive:true})
    for(let n=0;n*PER<parts[kind].length;n++)writeFileSync(join(to,String(n+1).padStart(3,'0')+'.csv.gz'),csv(head,parts[kind].slice(n*PER,(n+1)*PER)))
  }
  console.log(JSON.stringify({[name]:{train:parts.train.length,eval:parts.eval.length}}))
}
async function read(folder,reader,wanted){
  const got=new Map()
  for(const f of readdirSync(folder).filter(f=>f.startsWith(reader+'-')&&f.endsWith('.jsonl')))for await(const x of each(join(folder,f)))if(x.sop&&(!wanted||wanted.has(x.i)))got.set(x.i,x.sop)
  return got
}
async function readings([out,names,...lists]){
  const starts=new Map(),parts={train:[],eval:[]}
  for await(const x of each(names))if(x.starts)starts.set(x.plain,JSON.stringify(x.plain_starts))
  while(lists.length){
    const [list,folder,only]=lists.splice(0,3),messages=messagesOf(list,folder),wanted=only==='all'?undefined:new Set(JSON.parse(readFileSync(only)))
    const [s,r]=[await read(folder,'spacy',wanted),await read(folder,'rvss',wanted)]
    for(const [i,m] of messages.entries())if(s.has(i)||r.has(i))parts[m.held?'eval':'train'].push([m.text,s.get(i)??'',r.get(i)??'',starts.get(m.text)??'',String(m.copies??1)])
  }
  write(out,'readings',['text','spacy','rvss','starts','copies'],parts)
}
async function named([out,names,list,folder]){
  const parts={train:[],eval:[]},kept=new Set(messagesOf(join(folder,'messages.jsonl'),folder).filter(m=>m.held).map(m=>m.text)),messages=lines(list)
  for await(const x of each(names))if(x.names.length)parts[messages[x.i].held||kept.has(x.plain)?'eval':'train'].push([x.text,x.plain,JSON.stringify(x.names),x.starts?JSON.stringify(x.starts):'',String(messages[x.i].copies??1)])
  write(out,'names',['text','wording','names','starts','copies'],parts)
}
async function round([out,name,list,folder,...answers]){
  const messages=messagesOf(list,folder),said=new Map(),by=[]
  for(const x of answers.flatMap(lines)){if(!by.includes(x.by))by.push(x.by);if(!said.has(x.text))said.set(x.text,{});said.get(x.text)[x.by]=x.chunks}
  const brain=await read(folder,'brainvss'),rows=messages.flatMap((m,i)=>{
    const s=said.get(m.text);if(!s)return []
    if(m.held)throw Error('A message that is kept out was asked: '+m.text)
    return [[m.text,brain.get(i)??'',...by.map(b=>s[b]??'')]]
  })
  mkdirSync(join(out,'train/settled'),{recursive:true});writeFileSync(join(out,'train/settled',name+'.csv.gz'),csv(['text','brainvss',...by],rows))
  console.log(JSON.stringify({settled:name,rows:rows.length,brainvss:rows.filter(r=>r[1]).length,both:rows.filter(r=>r.slice(2).every(Boolean)).length}))
}

// The marks of a stored circuit; the place of its words is found again from its wires.
export const marksOfCircuit=(text,sop,options=near)=>marksOf(text,{sop,order:sourceOrder(text,{check:validateSyntax(text,sop)}).map(p=>[p.first,p.last,p.wires,(p.boundary?1:0)+(p.symbol?2:0)+(p.literal?4:0)])},options)
// The request that each word stands in. A group ends where a request ends: the writer of the message knew it.
export function divided(text,marks,starts){
  if(!starts?.length)return marks
  let n=0
  return wordsOf(text).map((w,k)=>{let first=false;while(n<starts.length&&w.end>starts[n]){n++;first=true};return {...marks[k],request:Math.max(1,n),...first&&marks[k].kind?{first:true}:{}}})
}
// The marks of a wording with plain names, on the same message with its own: each name takes the marks of the word that stood
// for it, as one group, whatever its words.
export function carried(text,names,wording,plain,marks){
  const words=wordsOf(text),before=wordsOf(wording),place=[],out=[]
  let shift=0,j=0
  const target=before.map(b=>{while(j<names.length&&b.start>=plain[j][1]){shift=names[j][1]-plain[j][1];j++}
    const inside=j<names.length&&b.end>plain[j][0]&&b.start<plain[j][1]
    return inside?names[j]:[b.start+shift,b.end+shift]})
  for(const [k,[a,b]] of target.entries()){const own=words.flatMap((w,i)=>w.start<b&&w.end>a?[i]:[]);if(!own.length)return;place[k]=own[0];for(const [n,i] of own.entries())out[i]??={...marks[k],from:k,...n?{first:marks[k].first===undefined?undefined:false}:{}}}
  if(words.some((_,i)=>!out[i]))return
  return out.map(({from,...m})=>({...m,...m.verb>=0?{verb:place[m.verb]}:{}}))
}
// The marks of every message of the dataset by the vote, each message with its own names: {text, marks, copies}. With `options` for
// the verb a group belongs to (chunksOf, near). Of the files of readings one in `lanes` is taken, for work in parallel. `add` counts what is left out, `lost` gives some of it.
export function* labelled(data,kind,{options=near,lane=0,lanes=1,add=()=>{},lost=()=>{}}={}){
  const folder=n=>{try{return readdirSync(join(data,kind,n)).filter(f=>f.endsWith('.csv.gz')).sort().map(f=>join(data,kind,n,f))}catch{return []}}
  const settled=new Map(),wanted=new Map()
  for(const f of folder('settled'))for(const r of table(f)){const {text,brainvss,...models}=r;settled.set(text,{brainvss,models:Object.values(models).filter(Boolean)})}
  for(const f of folder('names'))for(const r of table(f)){if(!wanted.has(r.wording))wanted.set(r.wording,[]);wanted.get(r.wording).push(r)}
  for(const f of folder('readings').filter((_,i)=>i%lanes===lane))for(const r of table(f)){
    const s=settled.get(r.text),got=[r.spacy,r.rvss,s?.brainvss].filter(Boolean);if(got.length<2){add('read by one reader only');continue}
    let marks;try{marks=vote(wordsOf(r.text).length,got.map(c=>marksOfCircuit(r.text,c,options)),(s?.models??[]).map(w=>marksOfWires(r.text,w,options))).marks}catch(e){add('not readable');lost(r.text+' | '+e.message);continue}
    const mine=wanted.get(r.text);marks=divided(r.text,marks,r.starts?JSON.parse(r.starts):undefined)
    if(!mine){yield {text:r.text,marks,copies:+r.copies};continue}
    for(const m of mine){
      const names=JSON.parse(m.names);let shift=0
      const plain=names.map(([a,b])=>{const start=a+shift,end=start+r.text.slice(start).match(/^\w+/)?.[0].length;shift=end-b;return [start,end]})
      const c=carried(m.text,names,r.text,plain,marks)
      if(c)yield {text:m.text,marks:c,copies:+m.copies};else{add('not carried over');lost(m.text+' | '+r.text)}
    }
  }
}
async function labels([file,data,kind]){
  const out=createWriteStream(file),count={},add=k=>{count[k]=(count[k]??0)+1},lost=[]
  for(const {text,marks,copies} of labelled(data,kind,{add,lost:s=>lost.length<6&&lost.push(s)})){
    const words=wordsOf(text),open=[];for(const [k,m] of marks.entries())for(const key of ['kind','first','verb','role','marker','negated','form'])if(m[key]===undefined)open.push(k+':'+key)
    add('messages');if(!open.length)add('settled whole');count.keys=(count.keys??0)+words.length*7;count['open keys']=(count['open keys']??0)+open.length
    if(marks[0]?.request)add('with the request of each group')
    out.write(JSON.stringify({text,chunks:wiresOf(text,marks),open,copies})+'\n')
  }
  await new Promise(done=>out.end(done));console.log(JSON.stringify(count));if(lost.length)console.log(lost.join('\n'))
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href)await ({readings,names:named,round,labels})[process.argv[2]](process.argv.slice(3))
