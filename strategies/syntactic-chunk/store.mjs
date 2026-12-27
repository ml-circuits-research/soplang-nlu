// store.mjs MESSAGES.jsonl READ-FOLDER OUT-FOLDER [PATCHES.jsonl]: the readings, the vote and the corrections, as the CSV files of
// webmeet-dataset/syntactic-chunk, compressed, 10,000 messages a file. The messages that are kept out of training go below
// eval/, all others below train/ (the one rule of the dataset). The files are written whole, so a second run replaces them.
//   text                     the message; a row is found by it, never by its place
//   spacy, rvss, brainvss    the circuit each reader wrote, empty where it did not read the message or found no circuit
//   chunks                   the syntactic-chunk wires on which two readers agree
//   open                     word:key where they do not, counted from 0; such a key carries no label
//   patch, patched_by        the wires as a judge corrected them, and who: where filled, they are the label
//   copies                   how many rows of the drawing models say this message with other names
import {existsSync,mkdirSync,readFileSync,readdirSync,rmSync,writeFileSync} from 'node:fs'
import {gzipSync} from 'node:zlib'
import {join} from 'node:path'
import {marksOf} from './marks.mjs'
import {vote,wiresOf} from './vote.mjs'
import {wordsOf} from '../../lib/syntax.mjs'
const [list,folder,out,patches]=process.argv.slice(2),READERS=['spacy','rvss','brainvss'],PER=10000
const lines=f=>readFileSync(f,'utf8').split('\n').slice(0,-1).map(l=>JSON.parse(l))
const messages=lines(list),read={}
for(const r of READERS)read[r]=new Map(readdirSync(folder).filter(f=>f.startsWith(r+'-')&&f.endsWith('.jsonl')).flatMap(f=>lines(join(folder,f))).map(x=>[x.i,x]))
const patch=new Map(patches&&existsSync(patches)?lines(patches).map(p=>[p.text,p]):[])
const cell=v=>/[",\n\r]/.test(v)?'"'+v.replaceAll('"','""')+'"':v
const head=['text',...READERS,'chunks','open','patch','patched_by','copies'],counts={}
const parts={train:[],eval:[]}
for(const [i,m] of messages.entries()){
  const got=READERS.map(r=>read[r].get(i)).filter(x=>x?.sop)
  if(!got.length)continue
  const v=got.length>1?vote(wordsOf(m.text).length,got.map(x=>marksOf(m.text,x,{near:true}))):undefined,p=patch.get(m.text)
  const kind=m.held?'eval':'train';counts[kind]=(counts[kind]??0)+1
  if(v)counts[v.open.length?'with something open':'settled whole']=(counts[v.open.length?'with something open':'settled whole']??0)+1
  if(p)counts.patched=(counts.patched??0)+1
  parts[kind].push([m.text,...READERS.map(r=>read[r].get(i)?.sop??''),v?wiresOf(m.text,v.marks):'',v?v.open.join(' '):'',p?.chunks??'',p?.by??'',String(m.copies)].map(cell).join(','))
}
for(const kind of ['train','eval']){
  const to=join(out,kind,'drawing-requests');rmSync(to,{recursive:true,force:true});mkdirSync(to,{recursive:true})
  for(let n=0;n*PER<parts[kind].length;n++)writeFileSync(join(to,String(n+1).padStart(3,'0')+'.csv.gz'),gzipSync([head.join(','),...parts[kind].slice(n*PER,(n+1)*PER)].join('\n')+'\n',{level:9}))
}
console.log(JSON.stringify(counts))
