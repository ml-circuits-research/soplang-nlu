// The vote of the readers, word by word (marks.mjs). A key of a word is settled when two readers give it the same value;
// where they do not, it stays open and carries no label: the other keys and the other words of the message keep theirs.
import {KEYS} from './marks.mjs'
import {wordsOf} from '../../lib/syntax.mjs'

// readings: the marks of each reader that has read the message. Returns {marks, open}: open holds "word:key".
export function vote(length,readings){
  const marks=[],open=[]
  for(let k=0;k<length;k++){
    const mark={}
    for(const key of KEYS){
      const said=readings.map(m=>m[k]?.[key]),won=said.find((v,i)=>v!==undefined&&said.indexOf(v)!==i&&said.indexOf(v)<i)
      if(won===undefined)open.push(k+':'+key);else mark[key]=won
    }
    marks.push(mark)
  }
  return {marks,open}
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
  return groups.map(({mark:m,from,to,id})=>'@'+id+' syntactic-chunk text='+JSON.stringify(text.slice(words[from].start,words[to].end))+(m.kind?' kind='+m.kind:'')+
    (m.verb>=0&&at[m.verb]!==id?' verb=$'+at[m.verb]:'')+(m.role?' role='+m.role:'')+(m.marker?' marker='+JSON.stringify(m.marker):'')+(m.negated?' negated=true':'')+(m.form?' form='+m.form:'')).join('\n')
}
