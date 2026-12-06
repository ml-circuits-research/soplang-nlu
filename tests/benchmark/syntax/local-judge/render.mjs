// A syntax circuit written as numbered parts in plain words, for a small judge model: one line per clause, nominal,
// relation and coordination, with the words of the message each part holds. Also the deterministic facts about the
// circuit (untied nominals) that the judge uses before asking the model.
import {parseCircuit, validateSyntax, wordsOf} from '../../../../lib/syntax.mjs'

const unq = v => v.startsWith('"') ? JSON.parse(v) : v

/** Parts of a circuit: [{label, kind, line, wire}], plus facts. null when the circuit is invalid for the text. */
export function renderCircuit(text, sop) {
  let wires
  try { wires = parseCircuit(sop) } catch { return null }
  const check = validateSyntax(text, sop)
  if (!check.valid) return null
  const words = wordsOf(text), byId = new Map(wires.map(w => [w.id, w]))
  const own = new Map()   // wire id -> word positions it holds itself
  for (const p of check.placements) { const l = own.get(p.wire) ?? own.set(p.wire, []).get(p.wire); for (let i = p.first; i <= p.last; i++) l.push(i) }
    // labels: the part's number in the order written (#1, #2, ...)
  const label = new Map(wires.map((w, i) => [w.id, '#' + (i + 1)]))
  const phrase = ns => {
    const s = [...new Set(ns)].sort((a, b) => a - b); if (!s.length) return ''
    const out = []; s.forEach((n, i) => { if (i && n !== s[i - 1] + 1) out.push('…'); out.push(words[n].text) })
    return out.join(' ')
  }
  const span = (id, seen = new Set()) => {   // words of a nominal or coordination with what it holds
    if (seen.has(id)) return []; seen.add(id)
    const w = byId.get(id); if (!w) return []
    const out = [...own.get(id) ?? []]
    if (w.type === 'syntax.coordination') for (const [k, v] of w.slots) if (v.startsWith('$')) out.push(...span(v.slice(1), seen))
    return out
  }
  const slotWords = (w, key) => w.slots.filter(([k]) => k === key).map(([, v]) => unq(v))
  const ref = v => {
    const id = v.slice(1), w = byId.get(id); if (!w) return '?'
    if (w.type === 'syntax.clause') { const verb = slotWords(w, 'verb')[0]; return `${label.get(id)} (${verb ? 'verb "' + verb + '"' : 'fragment: "' + phrase(clauseWords(w)) + '"'})` }
    return `${label.get(id)} "${phrase(span(id))}"`
  }
  const clauseWords = w => [...own.get(w.id) ?? [], ...w.slots.filter(([k, v]) => v.startsWith('$') && ['subject', 'complement'].includes(k)).flatMap(([, v]) => span(v.slice(1)))]
  const referenced = new Set()
  for (const w of wires) for (const [, v] of w.slots) if (v.startsWith('$')) referenced.add(v.slice(1))
  const parts = wires.map(w => {
    const L = label.get(w.id), g = k => w.slots.filter(([key]) => key === k).map(([, v]) => v)
    let line
    if (w.type === 'syntax.clause') {
      const bits = [`form ${g('form')[0]}`]
      for (const k of ['verb', 'auxiliary', 'negation']) for (const v of g(k)) bits.push(`${k} "${unq(v)}"`)
      for (const v of g('subject')) bits.push(`subject ${ref(v)}`)
      for (const v of g('complement')) bits.push(`complement ${ref(v)}`)
      for (const v of g('modifier')) bits.push(`modifier "${unq(v)}"`)
      for (const v of g('discourse')) bits.push(`discourse "${unq(v)}"`)
      for (const v of g('ellipsis')) bits.push(`shares the verb of ${ref(v)}`)
      line = `clause: ${bits.join('; ')}`
    } else if (w.type === 'syntax.nominal') {
      const heads = g('head').map(unq)
      line = `nominal "${phrase(own.get(w.id) ?? [])}": head "${heads.join(' ')}"${g('dependent').length ? ', other words ' + g('dependent').map(v => '"' + unq(v) + '"').join(' ') : ''}`
    } else if (w.type === 'syntax.relation') {
      const m = g('marker').map(unq), neg = g('negation').map(unq)
      line = `relation${m.length ? ' marked "' + m.join(' ') + '"' : ' with no marker'}${neg.length ? ', negation "' + neg.join(' ') + '"' : ''}: from ${g('from').map(ref).join(', ') || '?'} to ${g('to').map(ref).join(', ') || '?'}${g('attachment').length ? ' (start ambiguous)' : ''}`
    } else if (w.type === 'syntax.coordination') {
      const c = g('conjunction').map(unq)
      line = `coordination${c.length ? ' "' + c.join(' ') + '"' : ' with no conjunction'} joins ${g('conjunct').map(ref).join(' | ')}`
    } else line = w.type
    return {label: L, n: +L.slice(1), kind: w.type.slice(7), line, wire: w.id}
  })
  // facts: a nominal or coordination that no other wire refers to (tied to nothing)
  const untied = wires.filter(w => (w.type === 'syntax.nominal' || w.type === 'syntax.coordination') && !referenced.has(w.id)).map(w => label.get(w.id))
  // part 0, the coverage check: which words the circuit makes verbs, so the model can see a lost verb or a false one
  const verbs = wires.filter(w => w.type === 'syntax.clause').flatMap(w => w.slots.filter(([k]) => k === 'verb').map(([, v]) => `"${unq(v)}"`))
  const fragments = wires.filter(w => w.type === 'syntax.clause' && !w.slots.some(([k]) => k === 'verb')).length
  const coverage = {label: '#0', n: 0, kind: 'coverage', line: `verbs of the whole circuit: ${verbs.length ? verbs.join(', ') : 'none'}${fragments ? `; ${fragments} fragment clause${fragments > 1 ? 's' : ''} with no verb` : ''}`, wire: null}
  return {parts: [coverage, ...parts], words: words.length, untied}
}
