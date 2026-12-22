// Optional lexical coordinates for consumers that copy a span. No change to
// the learned attachments, the token indices, or the number of source words.
import {wordsOf} from './syntax.mjs'
import {literalSpans} from './literal-spans.mjs'

export function sourceOrder(text,candidate){
  if(!candidate?.check?.valid)throw Error('Source order requires a validated reading')
  const words=wordsOf(text)
  const owners=Array(words.length)
  for(const slot of candidate.check.placements){
    for(let i=slot.first;i<=slot.last;i++){
      if(owners[i])throw Error('Overlapping placements')
      owners[i]=slot
    }
  }
  const protectedAt=new Map(literalSpans(text,words).map(x=>[x.first,x]))
  const symbol=i=>/^[\p{Sm}\u2190-\u21ff]+$/u.test(words[i].text)
  const gap=i=>i===0?'':text.slice(words[i-1].end,words[i].start)
  const parts=[]
  for(let first=0;first<words.length;){
    const literal=protectedAt.get(first)
    const operator=!literal&&symbol(first)
    let last=literal?.last??first
    if(!literal){
      while(last+1<words.length&&!protectedAt.has(last+1)&&
        owners[last+1]===owners[first]&&symbol(last+1)===operator&&
        (operator?gap(last+1)==='':!gap(last+1).trim()))last++
    }
    const wires=[...new Set(owners.slice(first,last+1).map(o=>o.wire))]
    const mark=operator&&gap(first).endsWith('-')&&words[first].text==='>'?1:0
    const value=literal?.text??text.slice(words[first].start-mark,words[last].end)
    const boundary=!!(parts.length&&(gap(first).trim()||operator||parts.at(-1).symbol))
    parts.push({value,first,last,wires,...operator?{symbol:true}:{},...boundary?{boundary:true}:{},
      ...literal?{literal:literal.kind}:{}})
    first=last+1
  }
  return parts
}
