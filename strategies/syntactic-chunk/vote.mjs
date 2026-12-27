// The vote on each word (marks.mjs). A key is settled when all the readers give it the same value: on 196 messages with a label
// found right, 99.6% of such keys are as the label. A split vote of the readers is right far less often (66 to 83%). It counts
// only when a language model confirms it, and every one that was asked: 83% right with one (Carbon, Hydrogen or Codex terra;
// Helium 78%), 86% with two, so each message goes to one of them and twice as many are covered. Everything else stays
// open and carries no label: the other keys and the other words of the message keep theirs.
import {KEYS} from './marks.mjs'
import {wordsOf} from '../../lib/syntax.mjs'

// readings: the marks of each reader; models: those of each language model that was asked about this message.
// Returns {marks, open, split}: open and split hold "word:key"; split is what the readers alone do not agree on.
export function vote(length,readings,models=[]){
  const marks=[],open=[],split=[]
  for(let k=0;k<length;k++){
    const mark={}
    for(const key of KEYS){
      const said=readings.map(m=>m[k]?.[key]),won=said.find((v,i)=>v!==undefined&&said.indexOf(v)!==i&&said.indexOf(v)<i)
      if(said.length>1&&said[0]!==undefined&&said.every(v=>v===said[0])){mark[key]=said[0];continue}
      split.push(k+':'+key)
      if(won!==undefined&&models.length&&models.every(m=>m[k]?.[key]===won))mark[key]=won;else open.push(k+':'+key)
    }
    marks.push(mark)
  }
  return {marks,open,split}
}
// The settled marks as wires. A group begins where the vote says so, or where its kind changes. A key that is open at the
// first word of its group is left out of the wire; `open` says so beside it.
export function wiresOf(text,marks){
  const words=wordsOf(text),groups=[],at=[]
  for(const [k,m] of marks.entries()){
    const last=groups.at(-1)
    if(last&&m.first!==true&&m.kind===last.mark.kind&&m.kind==='nominal')last.to=k
    else groups.push({mark:m,from:k,to:k,id:'k'+(groups.length+1)})
    at[k]=groups.at(-1).id
  }
  return groups.map(({mark:m,from,to,id})=>'@'+id+' syntactic-chunk text='+JSON.stringify(text.slice(words[from].start,words[to].end))+(m.kind?' kind='+m.kind:'')+(m.request?' request='+m.request:'')+
    (m.verb>=0&&at[m.verb]!==id?' verb=$'+at[m.verb]:'')+(m.role?' role='+m.role:'')+(m.marker?' marker='+JSON.stringify(m.marker):'')+(m.negated?' negated=true':'')+(m.form?' form='+m.form:'')).join('\n')
}
