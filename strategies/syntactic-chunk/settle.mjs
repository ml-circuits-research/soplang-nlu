// settle.mjs ask MESSAGES.jsonl READ-FOLDER OUT.jsonl PACKET LIMIT [EARLIER-PACKETS.jsonl …]   the packets
// settle.mjs repack PACKETS.jsonl OUT.jsonl PACKET                     the same messages in requests of another size
// settle.mjs take PACKETS.jsonl ANSWERS.jsonl PATCHES.jsonl BY          its answers as patches (store.mjs)
//
// The messages that stand for most rows come first, and those that differ on more than what a group belongs to before the rest;
// what earlier packets hold is not asked again. Only what the readers do not all say alike goes to a language model: a message on which they agree is never asked.
// One request holds PACKET messages. Of each it shows the words and the different readings as wires, in an order that does not
// say who wrote them; the answer is one line: the best reading, and what is still wrong in it.
//   12 B
//   13 A k5.verb=k3 k5.role=subject k7.negated=yes
//   14 A join(k9,k11) k4.kind=nominal
//   15 ?
// An answer that names a group or a value that does not exist is refused whole, and the message stays open.
import {createHash} from 'node:crypto'
import {readFileSync,readdirSync,writeFileSync} from 'node:fs'
import {join} from 'node:path'
import {pathToFileURL} from 'node:url'
import {messagesOf} from './list.mjs'
import {KEYS,marksOf} from './marks.mjs'
import {vote,wiresOf} from './vote.mjs'
import {wordsOf} from '../../lib/syntax.mjs'

const READERS=['spacy','rvss','brainvss']
const lines=f=>readFileSync(f,'utf8').split('\n').filter(Boolean).map(l=>JSON.parse(l))
export const VALUES={kind:['verb','nominal','auxiliary','modifier','negation','marker','conjunction','discourse'],role:['subject','complement','none'],
  negated:['yes','no'],form:['imperative','declarative','interrogative','nonfinite']}

// The wires as a model reads them: one short line a group.
export const shown=wires=>wires.split('\n').map(l=>{
  const [,id,text,rest]=l.match(/^@(k\d+) syntactic-chunk text=("(?:\\.|[^"\\])*")(.*)$/s)
  return id+' '+text+rest.replace(/ verb=\$/,' of=').replace(/ negated=true/,' negated=yes')
}).join('\n')

export const TASK=`You settle disagreements between programs that cut English messages into groups of words.
Each group is one line: its id, its words, and
  kind     verb, nominal (a noun group with its articles, adjectives and numbers; a pronoun), auxiliary, modifier (adverb, loose adjective), negation (not, don't), marker (preposition or linking word: to, from, with, that, if), conjunction (and, or, but), discourse (please, thanks, hi, ok, um)
  of       the group it belongs to: subject, object, auxiliary, negation and adverb belong to their verb; "from A" in "the arrow from A" belongs to "the arrow"; a relative clause's verb belongs to the noun it describes
  role     subject or complement (object, or what follows "is") of that verb; none for all else
  marker   the preposition or linking word that ties the group to the other one
  negated  yes when the group is what is denied or left out
  form     of a verb: imperative (an order, also a polite one without a question), declarative, interrogative (a question), nonfinite (to go, going, an infinitive that depends on another verb)
Conventions: "a scoop of butter" is three groups (a scoop | of | butter). Names keep all their words in one nominal, also when a name contains words like "and", "of" or a verb. Two readings that differ only in an attachment that a reasonable person could make either way are both right: choose either.

For each message below choose the reading with the fewest errors. Then, only if something in it is plainly wrong, add corrections, separated by spaces, using the ids of the chosen reading:
  k5.of=k3   k5.of=none   k5.role=subject|complement|none   k5.kind=nominal   k5.marker=from   k5.marker=none   k5.negated=yes|no   k5.form=nonfinite   join(k9,k11) makes one group of k9 to k11
Answer with one line a message and nothing else: the number, the letter, the corrections. When the text makes no sense, or all readings are wrong beyond a few corrections, answer the number and ?.
Example:
1 B
2 A k5.of=k3 k5.role=complement
3 ?`

function requests(asked,packet){
  const packets=[]
  for(let n=0;n<asked.length;n+=packet){
    const items=asked.slice(n,n+packet)
    packets.push({id:'p'+(packets.length+1),items,messages:[{role:'user',content:TASK+'\n\n'+items.map((x,k)=>`### ${k+1}\n${x.text}\n`+x.options.map((o,j)=>`${'ABC'[j]}:\n${shown(o)}`).join('\n')).join('\n\n')+`\n\nNow the ${items.length} lines of the answer.`}]})
  }
  return packets
}
const repack=([packets,out,packet])=>writeFileSync(out,requests(lines(packets).flatMap(p=>p.items),+packet).map(p=>JSON.stringify(p)).join('\n')+'\n')
function ask([list,folder,out,packet='250',limit='1e9',...earlier]){
  const before=new Set(earlier.flatMap(lines).flatMap(p=>p.items.map(x=>x.text)))
  const messages=messagesOf(list,folder),read={}
  for(const r of READERS)read[r]=new Map(readdirSync(folder).filter(f=>f.startsWith(r+'-')&&f.endsWith('.jsonl')).flatMap(f=>lines(join(folder,f))).map(x=>[x.i,x]))
  const asked=[],count={read:0,settled:0,open:0}
  for(const [i,m] of messages.entries()){
    if(m.held)continue   // an evaluation case, or a request the fits keep out, is never sent out nor corrected
    const got=READERS.map(r=>read[r].get(i)).filter(x=>x?.sop)
    if(got.length<2)continue
    count.read++
    const said=got.map(x=>marksOf(m.text,x,{near:true})),v=vote(wordsOf(m.text).length,said)
    if(!v.split.length){count.settled++;continue}
    count.open++
    const hash=s=>createHash('sha256').update(m.text+'\n'+s).digest('hex')
    const options=[...new Set(said.map(x=>wiresOf(m.text,x)))].sort((a,b)=>hash(a)<hash(b)?-1:1)
    if(!before.has(m.text))asked.push({text:m.text,options,copies:m.copies??1,more:v.split.some(o=>!o.endsWith(':verb'))})
  }
  asked.sort((a,b)=>b.more-a.more||b.copies-a.copies);asked.length=Math.min(asked.length,+limit)
  const packets=requests(asked,+packet)
  writeFileSync(out,packets.map(p=>JSON.stringify(p)).join('\n')+'\n')
  console.log(JSON.stringify({...count,asked:asked.length,packets:packets.length,characters:Math.round(packets.reduce((a,p)=>a+p.messages[0].content.length,0)/packets.length)}))
}

// The wires as marks (marks.mjs), to lay them beside a reading.
// Without `near` a group that hangs from a nominal is given the verb above both, as chunksOf does.
export function marksOfWires(text,wires,{near=true}={}){
  const words=wordsOf(text),groups=wires.split('\n').map(l=>{const [,id,said,rest]=l.match(/^@(k\d+) syntactic-chunk text=("(?:\\.|[^"\\])*")(.*)$/s),g={id,text:JSON.parse(said)}
    for(const [,k,v] of rest.matchAll(/ (\w+)=("(?:\\.|[^"\\])*"|\S+)/g))g[k]=v[0]==='"'?JSON.parse(v):v.replace('$','')
    return g})
  const marks=[],place=new Map();let from=0
  for(const g of groups){const at=text.indexOf(g.text,from);g.at=at;from=at+g.text.length;place.set(g.id,words.findIndex(w=>w.start>=at))}
  for(const g of groups)for(let k=place.get(g.id);k<words.length&&words[k].end<=g.at+g.text.length;k++)
    marks[k]={kind:g.kind,first:k===place.get(g.id),verb:g.verb?place.get(g.verb):-1,role:g.role??'',marker:g.marker??'',negated:!!g.negated,form:g.form??''}
  if(!near){
    const up=marks.map(m=>{let v=m.verb;for(let n=marks.length;v>=0&&marks[v].kind!=='verb'&&n--;)v=marks[v].verb;return v})
    for(const [k,m] of marks.entries())m.verb=up[k]
  }
  return marks
}
// One line of an answer on one message: the corrected wires, or undefined when it cannot be followed.
export function follow(item,line){
  const [letter,...edits]=line.trim().split(/\s+(?![^()]*\))/),wires=item.options['ABC'.indexOf(letter)]
  if(!wires||letter.length!==1)return
  let groups=wires.split('\n').map(l=>{
    const [,id,text,rest]=l.match(/^@(k\d+) syntactic-chunk text=("(?:\\.|[^"\\])*")(.*)$/s),g={id,text:JSON.parse(text)}
    for(const [,k,v] of rest.matchAll(/ (\w+)=("(?:\\.|[^"\\])*"|\S+)/g))g[k]=v[0]==='"'?JSON.parse(v):v.replace('$','')
    return g
  })
  const gone=new Map(),find=id=>groups.find(g=>g.id===(gone.get(id)??id))
  for(const e of edits){
    const j=e.match(/^join\((k\d+),\s*(k\d+)\)$/),s=e.match(/^(k\d+)\.(\w+)=(.+)$/)
    if(j){
      const a=groups.indexOf(find(j[1])),b=groups.indexOf(find(j[2]));if(a<0||b<=a)return
      const run=groups.slice(a,b+1),from=item.text.indexOf(run[0].text,groups.slice(0,a).reduce((at,g)=>item.text.indexOf(g.text,at)+g.text.length,0))
      let to=from;for(const g of run)to=item.text.indexOf(g.text,to)+g.text.length
      const inside=new Set(run.map(g=>g.id)),kept=run.find(g=>g.kind==='nominal'&&g.verb&&!inside.has(g.verb))??run[0]
      const one={...kept,id:run[0].id,text:item.text.slice(from,to)};if(inside.has(one.verb))delete one.verb
      groups.splice(a,run.length,one);for(const g of run)gone.set(g.id,one.id)
    }else if(s){
      const g=find(s[1]);if(!g)return
      let [, ,key,value]=s
      if(key==='of'||key==='verb'){if(value==='none')delete g.verb;else{const to=find(value);if(!to||to===g)return;g.verb=to.id}}
      else if(key==='marker'){value=value.replace(/^"|"$/g,'');if(value==='none')delete g.marker;else if(!item.text.toLowerCase().includes(value.toLowerCase()))return;else g.marker=value.toLowerCase()}
      else if(VALUES[key]?.includes(value)){
        if(value==='none'||value==='no')delete g[key];else g[key]=value==='yes'?'true':value
        if(key==='kind'&&value!=='verb')delete g.form
      }else return
    }else return
  }
  for(const g of groups)if(gone.has(g.verb))g.verb=gone.get(g.verb)
  return groups.map(g=>'@'+g.id+' syntactic-chunk text='+JSON.stringify(g.text)+(g.kind?' kind='+g.kind:'')+(g.verb&&g.verb!==g.id?' verb=$'+g.verb:'')+(g.role?' role='+g.role:'')+
    (g.marker?' marker='+JSON.stringify(g.marker):'')+(g.negated?' negated=true':'')+(g.form?' form='+g.form:'')).join('\n')
}
export function answersOf(packet,content){
  const out=new Map()
  for(const l of String(content).split('\n')){const m=l.match(/^\W*(\d+)[.:)]?\s+([ABC?].*)$/);if(m&&packet.items[m[1]-1]&&!out.has(+m[1]))out.set(+m[1],m[2].trim())}
  return packet.items.map((item,k)=>({item,line:out.get(k+1),chunks:out.has(k+1)&&out.get(k+1)[0]!=='?'?follow(item,out.get(k+1)):undefined}))
}

function take([packets,answers,out,by]){
  const said=new Map(lines(answers).filter(a=>a.ok).map(a=>[a.id,a.content])),rows=[],count={asked:0,answered:0,corrected:0,refused:0,unsure:0,missing:0}
  for(const p of lines(packets))if(said.has(p.id))for(const {item,line,chunks} of answersOf(p,said.get(p.id))){
    count.asked++
    if(!line)count.missing++
    else if(line[0]==='?')count.unsure++
    else if(!chunks)count.refused++
    else{count.answered++;if(line.trim().length>1)count.corrected++;rows.push({text:item.text,chunks,by})}
  }
  writeFileSync(out,rows.map(r=>JSON.stringify(r)).join('\n')+'\n');console.log(JSON.stringify(count))
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href)({ask,repack,take})[process.argv[2]](process.argv.slice(3))
export {KEYS}
