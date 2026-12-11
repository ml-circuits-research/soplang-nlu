// Program checks of syntax circuits for the external-fails suite (fail-proposal/syntax.md): does the syntax reading keep
// what the semantic layer needs? A check is [kind, ...args]; evaluateSyntax(checks, sop) -> [{check, ok, why}].
// Words are compared without case. The syntax readers themselves (brainVSS, rVSS) are other work: these checks
// report, they fix nothing.
import {parseCircuit} from '../../../../lib/syntax.mjs'

const lc = s => String(s ?? '').toLowerCase()
function parse(sop) {
  try { const wires = parseCircuit(sop); return {wires, byId: new Map(wires.map(w => [w.id, w]))} } catch { return {wires: [], byId: new Map()} }
}
const vals = (w, key) => w.slots.filter(([k, raw]) => k === key && raw.startsWith('"')).map(([, raw]) => JSON.parse(raw))
const refs = (w, key) => w.slots.filter(([k, raw]) => k === key && raw.startsWith('$')).map(([, raw]) => raw.slice(1))
const words = w => [...vals(w, 'head'), ...vals(w, 'dependent')].flatMap(t => t.split(/\s+/u)).map(lc)
const headIs = (w, word) => w?.type === 'syntax.nominal' && vals(w, 'head').some(h => lc(h) === lc(word))

const KINDS = {
  // the two numbers are linked by the operator word: a relation marker from one to the other, or a coordination
  // conjunction over both (not the operator read as a nominal head)
  opLink: (g, a, b, op) => {
    const ok = g.wires.some(w => w.type === 'syntax.relation' && vals(w, 'marker').some(m => lc(m) === lc(op)) && headIs(g.byId.get(refs(w, 'from')[0]), a) && headIs(g.byId.get(refs(w, 'to')[0]), b)) ||
      g.wires.some(w => w.type === 'syntax.coordination' && vals(w, 'conjunction').some(c => lc(c) === lc(op)) && headIs(g.byId.get(refs(w, 'conjunct')[0]), a) && headIs(g.byId.get(refs(w, 'conjunct')[1]), b))
    const asHead = g.wires.some(w => headIs(w, op))
    return [ok, ok ? 'linked' : asHead ? `"${op}" read as a nominal head` : 'not linked']
  },
  // the word links no two numbers (an ordinary use)
  noOpLink: (g, op) => {
    const num = w => w?.type === 'syntax.nominal' && vals(w, 'head').some(h => /^\d+$|^(one|two|three|four|five|six|seven|eight|nine|ten)$/iu.test(h))
    const bad = g.wires.some(w => w.type === 'syntax.relation' && vals(w, 'marker').some(m => lc(m) === lc(op)) && num(g.byId.get(refs(w, 'from')[0])) && num(g.byId.get(refs(w, 'to')[0])))
    return [!bad, bad ? 'linked as an operator' : 'ordinary use']
  },
  // all the words are in one nominal (a name span not cut)
  nameSpan: (g, ws) => { const ok = g.wires.some(w => w.type === 'syntax.nominal' && ws.every(x => words(w).includes(lc(x)))); return [ok, ok ? 'one nominal' : 'span cut'] },
  // a coordination with this conjunction over nominals with these heads, in order
  coord: (g, conj, heads) => { const ok = g.wires.some(w => w.type === 'syntax.coordination' && vals(w, 'conjunction').some(c => lc(c) === lc(conj)) && refs(w, 'conjunct').map(id => vals(g.byId.get(id) ?? {slots: []}, 'head').map(lc).join(' ')).join('|') === heads.map(lc).join('|')); return [ok, ok ? 'coordinated' : 'no such coordination'] },
  // the question word is an argument (subject or complement, or its dependent) of the clause with this verb
  wh: (g, q, verb) => {
    const ok = g.wires.some(c => c.type === 'syntax.clause' && vals(c, 'verb').some(v => lc(v) === lc(verb)) && [...refs(c, 'subject'), ...refs(c, 'complement')].some(id => words(g.byId.get(id) ?? {slots: []}).includes(lc(q))))
    return [ok, ok ? 'in scope' : 'outside the clause']
  },
  // a relation with this marker from the nominal of `from` to the nominal of `to`
  attach: (g, marker, from, to) => { const ok = g.wires.some(w => w.type === 'syntax.relation' && vals(w, 'marker').some(m => lc(m) === lc(marker)) && headIs(g.byId.get(refs(w, 'from')[0]), from) && headIs(g.byId.get(refs(w, 'to')[0]), to)); return [ok, ok ? 'attached' : 'not attached so'] },
  // a relation with this marker from the clause of one verb to the clause of the other (a subordinate clause, not a
  // linking word before a nominal)
  clauseLink: (g, marker, fromVerb, toVerb) => {
    const verbIs = (w, v) => w?.type === 'syntax.clause' && vals(w, 'verb').some(x => lc(x) === lc(v))
    const ok = g.wires.some(w => w.type === 'syntax.relation' && vals(w, 'marker').some(m => lc(m) === lc(marker)) && verbIs(g.byId.get(refs(w, 'from')[0]), fromVerb) && verbIs(g.byId.get(refs(w, 'to')[0]), toVerb))
    return [ok, ok ? 'clause linked' : `"${marker}" does not open the clause of "${toVerb}"`]
  },
  // the quantifier is a dependent of the nominal with this head
  quant: (g, q, head) => { const ok = g.wires.some(w => headIs(w, head) && vals(w, 'dependent').some(d => lc(d) === lc(q))); return [ok, ok ? 'quantified' : 'quantifier lost'] },
}

export function evaluateSyntax(checks, sop) {
  const g = parse(sop ?? '')
  return (checks ?? []).map(check => { const [kind, ...args] = check; const [ok, why] = KINDS[kind](g, ...args); return {check: JSON.stringify(check), ok, why} })
}
