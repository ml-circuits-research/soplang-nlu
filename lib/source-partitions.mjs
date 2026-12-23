// Slice the original input at offsets selected in a validated sourceOrder.
// Nothing here infers sentence boundaries. The caller supplies every cut.
import {wordsOf} from './syntax.mjs'
import {literalSpans} from './literal-spans.mjs'
import {operatorSpan} from './source-order.mjs'

function requireThat(ok,reason){if(!ok)throw Error(reason)}
export function sourcePartitions(text,order,cuts){
  requireThat(typeof text==='string'&&Array.isArray(order)&&order.length,'Missing ordered input')
  requireThat(Array.isArray(cuts),'Missing proposed partitions')
  const words=wordsOf(text),ranges=literalSpans(text,words)
  const protectedAt=new Map(ranges.map(p=>[p.first,p]))
  let next=0
  const starts=order.map(p=>{
    const {first,last}=p
    requireThat(first===next&&Number.isInteger(last)&&last>=first&&last<words.length,'Incomplete token range')
    next=last+1
    const span=protectedAt.get(first)
    let start=words[first].start,end=words[last].end
    if(span){
      requireThat(p.literal===span.kind&&last===span.last,'Inconsistent protected span')
      start=span.start
      end=span.end
    }else{
      requireThat(!p.literal,'Missing protected span')
      if(p.symbol)({start,end}=operatorSpan(text,words,first,last))
    }
    requireThat(start>=0&&text.slice(start,end)===p.value,'Different source text')
    return start-(span?.kind==='quote'?1:0)
  })
  requireThat(next===words.length,'Unrepresented source tokens')
  const indices=[0,...cuts,order.length]
  const parts=indices.slice(1).map((high,i)=>{
    const low=indices[i]
    requireThat(Number.isInteger(high)&&high>low&&high<=order.length,'Nonmonotonic partition')
    const from=low?starts[low]:0,to=high<order.length?starts[high]:text.length
    const original=text.slice(from,to)
    const local=wordsOf(original),old=words.slice(order[low].first,order[high-1].last+1)
    requireThat(local.length===old.length&&local.every((w,j)=>w.text===old[j].text&&
      w.start+from===old[j].start&&w.end+from===old[j].end),'Changed token at partition')
    return {low,high,from,to,original}
  })
  requireThat(parts.map(p=>p.original).join('')===text,'Inconsistent partition')
  return parts
}
