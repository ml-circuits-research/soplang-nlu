// What a reading says of each word of a message, in the terms of the syntactic-chunk wires (lib/chunks.mjs), so that
// readings of different readers can be laid side by side whatever their wires are called.
//   kind     of the group the word stands in; symbol for an operator such as "->"
//   first    the word begins its group
//   verb     the place of the word that the group belongs to, -1 for none
//   role, marker, negated, form    as in the wire; marker in small letters; form empty for all but a verb
import {parseCircuit,wordsOf} from '../../lib/syntax.mjs'
import {chunksOf} from '../../lib/chunks.mjs'
export const KEYS=['kind','first','verb','role','marker','negated','form']

// The wires of a stored reading, with the place of its words, as the tools of the virtual machine hold them.
export function rowsOfReading(text,{sop,order}){
  const words=wordsOf(text)
  const rows=parseCircuit(sop).map(w=>({...w,slots:w.slots.map(([key,raw])=>raw[0]==='$'?[key,'ref',raw.slice(1)]:raw[0]==='"'?[key,'str',JSON.parse(raw)]:[key,'enum',raw])}))
  rows.sourceOrder=order.map(([first,last,wires,flags])=>({value:text.slice(words[first].start,words[last].end),first,last,wires,
    ...flags&1?{boundary:true}:{},...flags&2?{symbol:true}:{},...flags&4?{literal:true}:{}}))
  return rows
}
export function marksOf(text,reading,options){
  const rows=rowsOfReading(text,reading),chunks=chunksOf(rows,undefined,options),order=rows.sourceOrder
  const place=new Map(chunks.map(c=>[c.id,order[c.parts[0]].first])),marks=[]
  for(const c of chunks)for(const [n,i] of c.parts.entries())for(let k=order[i].first;k<=order[i].last;k++)
    marks[k]={kind:order[i].symbol?'symbol':c.kind,first:n===0&&k===order[i].first,verb:place.get(c.verb)??-1,role:c.role??'',marker:(c.marker??'').toLowerCase(),negated:!!c.negated,form:c.form??''}
  return marks
}
