// model-data.mjs: the rows that the small model of the wires (model.py) is trained and measured on, one JSON line a message. Never in
// git: these commands make them from webmeet-dataset.
//   node model-data.mjs circuits OUT.jsonl [--shards=4]          the circuits of webmeet-dataset/syntax/train, every key known but the request
//   node model-data.mjs tables OUT.jsonl DATASET train|eval [--shards=4]      the messages of webmeet-dataset/syntactic-chunk, labels by the vote
// A row: text, words, gaps (readerInput), src, copies, and for each word a number for each head, -1 where the key is open and teaches nothing:
//   first     1 where the word begins a group          kind, form, role   their place in HEADS (0 of form and role: none)
//   negated   0 or 1                                   request            1 where the word begins a request of the message
//   verb      0 for none, else 1 + the place of the first word of the verb that the group belongs to
//   near      the same, where a group may hang from a nominal: "the arrow from A"
//   marker    0 for none, else 1 + the place of the first word of its marker, `from`
// Evaluation texts are left out as for the segmenter (labels.mjs, cutter/eval-texts.mjs), and the rows whose circuit nobody read.
import {spawn} from 'node:child_process'
import {appendFileSync,createWriteStream,readFileSync,statSync,unlinkSync,writeFileSync} from 'node:fs'
import {join,relative} from 'node:path'
import {pathToFileURL} from 'node:url'
import {trainingOnly} from '../../lib/dataset-paths.mjs'
import {readerInput} from '../../lib/syntax.mjs'
import {readCsv} from '../../tests/benchmark/syntax/lib.mjs'
import {files,loadExcluded,norm} from '../syntactic-segmenter/labels.mjs'
import {loadEvalTexts} from '../cutter/eval-texts.mjs'
import {labelled,marksOfCircuit} from './store.mjs'
export const HEADS={kind:['verb','nominal','auxiliary','modifier','negation','marker','conjunction','discourse','symbol'],form:['','imperative','declarative','interrogative','nonfinite'],role:['','subject','complement']}
const MOST=160,PLAIN={near:false}
// The word where the marker of a group stands: the nearest before the group that says it, else the nearest after.
function placeOf(marker,words,from,to){
  const said=marker.split(' '),fits=k=>said.every((s,i)=>words[k+i]?.toLowerCase()===s)
  for(let k=from-said.length;k>=0;k--)if(fits(k))return k
  for(let k=to+1;k<words.length;k++)if(fits(k))return k
}
// marks with `near`, plain the marks without it; undefined for a message without words or too long.
export function row(text,marks,plain,more={}){
  const {words,gaps}=readerInput(text),n=words.length
  if(!n||n>MOST||marks.length!==n||plain.length!==n)return
  const out={text,words,gaps,...more},num=(key,f)=>out[key]=marks.map((m,k)=>m[key]===undefined?-1:f(m[key],k)),place=v=>v+1
  num('first',Number);num('negated',Number);num('verb',place);out.near=out.verb;out.verb=plain.map(m=>m.verb===undefined?-1:place(m.verb))
  for(const key of ['kind','form','role'])num(key,v=>{const i=HEADS[key].indexOf(v);if(i<0)throw Error('No '+key+' '+v);return i})
  let lost=0;const ends=k=>{let j=k+1;while(j<n&&marks[j].first===false)j++;return j-1},begins=k=>{while(k>0&&marks[k].first===false)k--;return k}
  num('marker',(v,k)=>{if(!v)return 0;const at=placeOf(v,words,begins(k),ends(k));if(at===undefined){lost++;return -1}return at+1})
  out.request=marks.map((m,k)=>m.request===undefined?-1:+(k===0||m.request!==marks[k-1].request))
  return Object.defineProperty(out,'lost',{value:lost})
}
const option=(args,k,d)=>args.find(a=>a.startsWith('--'+k+'='))?.split('=')[1]??d
// The same command in as many processes, each with its --shard.
const inLanes=(shards,args)=>Promise.all(Array.from({length:shards},(_,k)=>new Promise((ok,bad)=>spawn(process.execPath,['--max-old-space-size=6000',import.meta.filename,...args,'--shard='+k],{stdio:['ignore','inherit','inherit']}).on('exit',c=>c?bad(Error('Shard '+k+' failed')):ok()))))
async function tables([out,data,kind,...args]){
  const shards=+option(args,'shards',4),lane=option(args,'shard')
  if(lane===undefined){
    await inLanes(shards,['tables',out,data,kind,'--shards='+shards]);writeFileSync(out,'');const count={}
    for(let k=0;k<shards;k++){for(const [key,n] of Object.entries(JSON.parse(readFileSync(out+'.count'+k))))count[key]=(count[key]??0)+n
      appendFileSync(out,readFileSync(out+'.part'+k));unlinkSync(out+'.part'+k);unlinkSync(out+'.count'+k)}
    console.log(JSON.stringify(count));return
  }
  await part(out+'.part'+lane,out+'.count'+lane,data,kind,{lane:+lane,lanes:shards})
}
async function part(file,counted,data,kind,lanes){
  const out=createWriteStream(file),count={},add=(k,n=1)=>{count[k]=(count[k]??0)+n},plain=labelled(data,kind,{options:PLAIN,...lanes})
  for(const m of labelled(data,kind,{add,...lanes})){
    const p=plain.next().value;if(p.text!==m.text)throw Error('Two votes out of step: '+m.text)
    const r=row(m.text,m.marks,p.marks,{src:'drawing',copies:m.copies})
    if(!r){add('too long or empty');continue}
    add('messages');add('words',r.words.length);add('markers not found',r.lost);for(const k of ['first','kind','negated','form','role','verb','near','marker','request'])add(k+' open',r[k].filter(v=>v<0).length)
    if(!out.write(JSON.stringify(r)+'\n'))await new Promise(done=>out.once('drain',done))
  }
  await new Promise(done=>out.end(done));writeFileSync(counted,JSON.stringify(count))
}
const root=join(import.meta.dirname,'../../../webmeet-dataset/syntax/train')
// Not read by anyone and wrong in about a quarter of the rows: they wait for the vote of the readers.
const UNREAD=/\/general\/(real-text-qa|real-text-units)\/|\/(long-texts|real-turns-pending)\//u
async function circuits([out,...args]){
  trainingOnly(root)
  const shards=+option(args,'shards',4),shard=option(args,'shard'),all=files(root).filter(f=>f.endsWith('.csv')&&!UNREAD.test(f)).sort()
  if(shard===undefined){
    await inLanes(shards,['circuits',out,'--shards='+shards])
    const w=createWriteStream(out),seen=new Set(),count={}
    for(let k=0;k<shards;k++){
      for(const [key,n] of Object.entries(JSON.parse(readFileSync(out+'.count'+k))))count[key]=(count[key]??0)+n
      for(const line of readFileSync(out+'.part'+k,'utf8').split('\n')){if(!line)continue
        const text=norm(JSON.parse(line).text);if(seen.has(text)){count['said twice']=(count['said twice']??0)+1;continue}
        seen.add(text);count.messages=(count.messages??0)+1;if(!w.write(line+'\n'))await new Promise(done=>w.once('drain',done))}
      unlinkSync(out+'.part'+k);unlinkSync(out+'.count'+k)
    }
    await new Promise(done=>w.end(done));console.log(JSON.stringify(count));return
  }
  // The files by size, so that the lanes end together.
  const mine=all.map(f=>[statSync(f).size,f]).sort((a,b)=>b[0]-a[0]||(a[1]<b[1]?-1:1)).filter((_,i)=>i%shards===+shard),excluded=loadExcluded(),evalTexts=loadEvalTexts(),w=createWriteStream(out+'.part'+shard),count={},add=(k,n=1)=>{count[k]=(count[k]??0)+n}
  for(const [,f] of mine){
    const [head,...rows]=readCsv(readFileSync(f,'utf8')),at=Object.fromEntries((head??[]).map((k,i)=>[k,i])),src=relative(root,f).split('/').slice(0,2).join('/')
    for(const r of rows){
      const text=r[at.text],sop=r[at.sop];if(!text||!sop)continue
      add('rows');if(excluded.has(norm(text))||evalTexts.excluded(text)){add('evaluation text');continue}
      let x;try{x=row(text,marksOfCircuit(text,sop),marksOfCircuit(text,sop,PLAIN),{src})}catch(e){add('not readable');continue}
      if(!x){add('too long or empty');continue}
      add('markers not found',x.lost);if(!w.write(JSON.stringify(x)+'\n'))await new Promise(done=>w.once('drain',done))
    }
  }
  await new Promise(done=>w.end(done));writeFileSync(out+'.count'+shard,JSON.stringify(count))
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href)await ({tables,circuits})[process.argv[2]](process.argv.slice(3))
