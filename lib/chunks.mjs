// The syntactic-chunk wires: the words of a message in groups, for the tools. One flat kind of wire in the place of the
// four of the syntax schema (owner, 27 December 2026):
//   text      the words of the group
//   kind      verb, nominal, or one of the small words: auxiliary, modifier, negation, marker, conjunction, discourse
//   request   which request of the message the group belongs to, counted from 1
//   verb      the verb that the group belongs to
//   role      subject or complement of that verb
//   marker    the word that ties the group to its verb: "from", "to", "except"
//   negated   what the group says is denied
//   form      of a verb: imperative, declarative, interrogative, nonfinite, as the reading has it (owner, 27 December 2026)
// chunksOf makes them from a reading of soplang-nlu, rowsOf gives them back in the form that the tools read today. What
// the tools do on rowsOf(chunksOf(reading)) and not on the reading itself is what the chunks do not hold.
const slots=(w,key)=>w?w.slots.filter(([k])=>k===key).map(([,,v])=>v):[]
const is=(w,type)=>w?.type==='syntax.'+type
const word={auxiliary:'auxiliary',modifier:'modifier',negation:'negation',discourse:'discourse',marker:'marker',conjunction:'conjunction'}

// near: the verb of a group may be the nominal it hangs from, "the arrow from A", in place of the verb above both.
export function chunksOf(rows,requests,{near=false}={}){
  const wires=new Map(rows.map(w=>[w.id,w])),order=rows.sourceOrder??[],chunks=[],at=new Map()
  // The groups: neighbouring words of one wire, a nominal whole, of a clause or a relation each kind of word alone.
  for(const [i,p] of order.entries()){
    const w=wires.get(p.wires[0]),said=String(p.value).toLowerCase()
    const slot=w.slots.find(([,t,v])=>t==='str'&&String(v).toLowerCase()===said)?.[0]
    const kind=is(w,'nominal')?'nominal':slot==='verb'?'verb':word[slot]??(is(w,'clause')?'modifier':is(w,'relation')?'marker':'conjunction')
    const last=chunks.at(-1)
    if(last&&last.wire===w.id&&last.kind===kind&&kind==='nominal'&&!p.symbol&&!order[i-1].symbol){last.parts.push(i);Object.assign(last,{text:last.parts.map(k=>order[k].value).join(' ')});continue}
    const c={id:'k'+(chunks.length+1),text:p.value,kind,request:requests?.[i]??1,wire:w.id,parts:[i]}
    chunks.push(c)
    if((kind==='nominal'||kind==='verb')&&!at.has(w.id))at.set(w.id,c)
  }
  // What a wire hangs from: the verb of its clause, its role there, the marker of its relation.
  const every=new Map(),use=(id,x)=>{if(!every.has(id))every.set(id,[]);every.get(id).push(x)}
  for(const w of rows){
    if(is(w,'clause'))for(const role of ['subject','complement'])for(const id of slots(w,role))use(id,{from:w.id,role,denied:!slots(w,'verb').length&&slots(w,'negation').length>0})
    if(is(w,'relation'))for(const id of slots(w,'to'))use(id,{from:slots(w,'from')[0],marker:slots(w,'marker').join(' ')||undefined,denied:slots(w,'negation').length>0})
  }
  // A group used twice, "the number we focus on is …", keeps the use outside the clause that describes it.
  const within=(from,id,seen=new Set())=>from===id||!seen.has(from)&&!!seen.add(from)&&(every.get(from)??[]).some(u=>within(u.from,id,seen))
  const uses=new Map([...every].map(([id,all])=>[id,all.find(u=>!within(u.from,id))??all[0]]))
  for(const w of rows)if(is(w,'coordination'))for(const id of slots(w,'conjunct'))if(!uses.has(id)&&uses.has(w.id))uses.set(id,uses.get(w.id))
  const anchor=(id,seen=new Set())=>{
    if(!id||seen.has(id))return
    seen.add(id)
    const w=wires.get(id)
    if(is(w,'clause'))return at.get(id)?.kind==='verb'?at.get(id).id:anchor(slots(w,'ellipsis')[0],seen)
    if(is(w,'coordination'))return anchor(slots(w,'conjunct')[0],seen)
    if(near&&at.has(id))return at.get(id).id
    return anchor(uses.get(id)?.from,seen)
  }
  for(const c of chunks){
    const w=wires.get(c.wire),u=uses.get(c.wire)
    if(c.kind==='nominal'||c.kind==='verb'){
      const verb=u&&anchor(u.from)
      if(verb&&verb!==c.id)c.verb=verb
      if(u?.role&&(c.verb||c.kind==='nominal'))c.role=u.role
      if(u?.marker)c.marker=u.marker
      if(u?.denied||c.kind==='verb'&&slots(w,'negation').length)c.negated=true
      if(c.kind==='verb'&&slots(w,'form')[0]!=='fragment')c.form=slots(w,'form')[0]
    }else if(is(w,'clause')){const verb=anchor(c.wire);if(verb)c.verb=verb}
  }
  // A reading may hang two groups from each other; one of them then stands alone, so that every walk upwards ends.
  const named=new Map(chunks.map(c=>[c.id,c]))
  for(const c of chunks)for(let g=named.get(c.verb),n=chunks.length;g&&n--;g=named.get(g.verb))if(g===c)delete c.verb
  return chunks
}

export function rowsOf(chunks,order){
  const byId=new Map(chunks.map(c=>[c.id,c])),rows=[],own=new Map(),wire=(id,type,slots=[])=>{const w={id,type:'syntax.'+type,slots};rows.push(w);return w}
  const small=['auxiliary','modifier','negation','discourse']
  // Clauses and nominals.
  for(const c of chunks)if(c.kind==='verb'){
    const mine=chunks.filter(x=>x.verb===c.id),subject=mine.find(x=>x.role==='subject'),helper=mine.find(x=>x.kind==='auxiliary')
    const before=(a,b)=>chunks.indexOf(a)<chunks.indexOf(b)
    const form=c.form??(c.verb||c.marker?subject?'declarative':'nonfinite':subject?helper&&before(helper,subject)&&before(subject,c)?'interrogative':'declarative':
      /ing$/i.test(c.text)?'nonfinite':'imperative')
    own.set(c.id,wire(c.id,'clause',[['form','enum',form],['verb','str',c.text]]))
  }else if(c.kind==='nominal'){
    const said=c.text.split(' ')
    own.set(c.id,wire(c.id,'nominal',c.parts.length>1||said.length>1?[...c.parts.slice(0,-1).flatMap(i=>String(order[i].value).split(' ')).map(v=>['dependent','str',v]),['head','str',String(order[c.parts.at(-1)].value)]]:[['head','str',c.text]]))
  }
  // Lists: neighbours that hang alike, with nothing but words of joining between them.
  const lists=[],units=chunks.filter(c=>c.kind==='nominal'||c.kind==='marker'||c.kind==='verb'||c.kind==='conjunction'||c.kind==='modifier'||c.kind==='negation')
  const alike=(a,b)=>a.kind==='nominal'&&b.kind==='nominal'&&a.verb===b.verb&&a.role===b.role&&a.marker===b.marker&&!a.negated===!b.negated&&a.request===b.request
  for(const [i,c] of units.entries()){
    if(c.kind!=='nominal')continue
    let j=i-1;const joins=[]
    while(units[j]?.kind==='conjunction'){joins.push(units[j]);j--}
    const last=units[j],first=order[c.parts[0]]
    if(last&&alike(last,c)&&(joins.length||first.boundary)&&(c.verb||c.marker||joins.length)){
      const list=lists.find(l=>l.members.includes(last))??lists[lists.push({members:[last],joins:[]})-1]
      list.members.push(c);list.joins.push(...joins)
    }
  }
  const group=new Map(),joined=new Map()
  for(const [n,l] of lists.entries()){
    const w=wire('l'+(n+1),'coordination',[...l.joins.map(j=>['conjunction','str',j.text]),...l.members.map(m=>['conjunct','ref',m.id])])
    for(const m of l.members)group.set(m,w)
    for(const j of l.joins)joined.set(j,w)
  }
  // Verbs joined by a word: the clause before it and the one after it.
  const verbs=chunks.filter(c=>c.kind==='verb')
  for(const c of chunks)if(c.kind==='conjunction'&&!joined.has(c)){
    const i=chunks.indexOf(c),a=verbs.findLast(v=>chunks.indexOf(v)<i),b=verbs.find(v=>chunks.indexOf(v)>i)
    joined.set(c,wire(c.id,'coordination',[['conjunction','str',c.text],...[a,b].filter(Boolean).map(v=>['conjunct','ref',v.id])]))
  }
  // What hangs from what.
  const ties=new Map(),done=new Set();let loose
  const fragment=c=>wire('f'+c.id.slice(1),'clause',[['form','enum','fragment']])
  for(const c of chunks){
    if(c.kind!=='nominal'&&c.kind!=='verb')continue
    const w=group.get(c)??own.get(c.id)
    if(done.has(w))continue
    done.add(w)
    const above=byId.get(c.verb)
    if(c.role&&!c.negated&&above?.kind==='verb')own.get(above.id).slots.push([c.role,'ref',w.id])
    else if(c.marker||above&&c.kind==='verb'||above&&!c.role){
      const from=above??chunks.find(x=>x!==c&&(x.kind==='verb'||x.kind==='nominal')&&x.request===c.request)
      if(from)ties.set(c,wire('r'+c.id.slice(1),'relation',[...c.marker?[['marker','str',c.marker]]:[],...c.negated&&c.kind==='nominal'?[['negation','str','not']]:[],['from','ref',(own.get(from.id)).id],['to','ref',w.id]]))
    }else if(c.kind==='nominal'){
      const f=fragment(c)
      if(c.negated){f.slots.push(['negation','str','not']);if(above)f.slots.push(['ellipsis','ref',above.id])}
      f.slots.push(['complement','ref',w.id]);ties.set(c,f)
    }
  }
  // The small words go to the wire of their verb, a marker to the relation of the group after it.
  const place=new Map()
  for(const [i,c] of chunks.entries()){
    if(c.kind==='nominal'||c.kind==='verb')place.set(c,own.get(c.id))
    else if(c.kind==='conjunction')place.set(c,joined.get(c))
    else if(c.kind==='marker'){
      const next=chunks.slice(i+1).find(x=>ties.has(x)&&x.marker&&x.marker.toLowerCase().split(' ').some(v=>c.text.toLowerCase().split(' ').includes(v)))
      place.set(c,next?ties.get(next):wire(c.id,'relation',[['marker','str',c.text]]))
    }else{
      let w=c.verb&&own.get(c.verb)
      if(!w){const tie=c.kind==='negation'&&chunks.slice(i+1).find(x=>x.negated&&ties.has(x));w=tie?ties.get(tie):loose??=wire('f0','clause',[['form','enum','fragment']])}
      if(!(c.kind==='negation'&&slots(w,'negation').length))w.slots.push([c.kind,'str',c.text])
      place.set(c,w)
    }
  }
  const parts=order.map(p=>({...p}))
  for(const c of chunks)for(const i of c.parts)parts[i].wires=[place.get(c).id]
  return Object.assign(rows,{sourceOrder:parts})
}
