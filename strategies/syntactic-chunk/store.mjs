// store.mjs MESSAGES.jsonl READ-FOLDER OUT-FOLDER [ANSWERS.jsonl …]: the readings, the vote and what the language models said, as the CSV files of
// webmeet-dataset/syntactic-chunk, compressed, 10,000 messages a file. The messages that are kept out of training go below
// eval/, all others below train/ (the one rule of the dataset). The files are written whole, so a second run replaces them.
//   text                     the message; a row is found by it, never by its place
//   spacy, rvss, brainvss    the circuit each reader wrote, empty where it did not read the message or found no circuit
//   chunks                   the syntactic-chunk wires that are settled (vote.mjs): all readers alike, or two readers and all models
//   open                     word:key that is not settled, counted from 0; such a key carries no label
//   asked                    what each language model answered on this message, as {name: wires}; empty where none was asked
//   copies                   how many rows of the drawing models say this message with other names
import {mkdirSync,readFileSync,readdirSync,rmSync,writeFileSync} from 'node:fs'
import {gzipSync} from 'node:zlib'
import {join} from 'node:path'
import {messagesOf} from './list.mjs'
import {marksOf} from './marks.mjs'
import {vote,wiresOf} from './vote.mjs'
import {marksOfWires} from './settle.mjs'
import {wordsOf} from '../../lib/syntax.mjs'
const [list,folder,out,...answers]=process.argv.slice(2),READERS=['spacy','rvss','brainvss'],PER=10000
const lines=f=>readFileSync(f,'utf8').split('\n').slice(0,-1).map(l=>JSON.parse(l))
const messages=messagesOf(list,folder),read={}
for(const r of READERS)read[r]=new Map(readdirSync(folder).filter(f=>f.startsWith(r+'-')&&f.endsWith('.jsonl')).flatMap(f=>lines(join(folder,f))).map(x=>[x.i,x]))
const asked=new Map();for(const a of answers.flatMap(lines)){if(!asked.has(a.text))asked.set(a.text,{});asked.get(a.text)[a.by]=a.chunks}
const cell=v=>/[",\n\r]/.test(v)?'"'+v.replaceAll('"','""')+'"':v
const head=['text',...READERS,'chunks','open','asked','copies'],counts={}
const parts={train:[],eval:[]}
for(const [i,m] of messages.entries()){
  const got=READERS.map(r=>read[r].get(i)).filter(x=>x?.sop)
  if(!got.length)continue
  const p=asked.get(m.text),v=got.length>1?vote(wordsOf(m.text).length,got.map(x=>marksOf(m.text,x,{near:true})),Object.values(p??{}).map(w=>marksOfWires(m.text,w))):undefined
  const kind=m.held?'eval':'train';counts[kind]=(counts[kind]??0)+1
  if(v)counts[v.open.length?'with something open':'settled whole']=(counts[v.open.length?'with something open':'settled whole']??0)+1
  if(p)counts.asked=(counts.asked??0)+1
  parts[kind].push([m.text,...READERS.map(r=>read[r].get(i)?.sop??''),v?wiresOf(m.text,v.marks):'',v?v.open.join(' '):'',p?JSON.stringify(p):'',String(m.copies)].map(cell).join(','))
}
for(const kind of ['train','eval']){
  const to=join(out,kind,'drawing-requests');rmSync(to,{recursive:true,force:true});mkdirSync(to,{recursive:true})
  for(let n=0;n*PER<parts[kind].length;n++)writeFileSync(join(to,String(n+1).padStart(3,'0')+'.csv.gz'),gzipSync([head.join(','),...parts[kind].slice(n*PER,(n+1)*PER)].join('\n')+'\n',{level:9}))
}
console.log(JSON.stringify(counts))
