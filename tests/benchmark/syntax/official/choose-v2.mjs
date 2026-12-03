// Ordered members are brainVSS, rVSS, spaCy, with absent readers omitted.
// Identities distinguish linked-span texts from individual-message circuits.
export function choose(members,records) {
  if (members.length===1) return records[0]
  const lists = records.map(r=>[...new Set([r.first,...r.options].filter(Boolean))])
  const interleaved = [...new Set([0,1,2].flatMap(k=>lists.map(l=>l[k]).filter(Boolean)))]
  const votes = id=>lists.filter(l=>l.includes(id)).length
  const shared = interleaved.filter(id=>votes(id)>=2).sort((a,b)=>votes(b)-votes(a))[0]
  const first = shared ?? records.find(r=>r.first)?.first ?? null
  return {first,options:[...new Set([first,...interleaved].filter(Boolean))].slice(0,3)}
}
