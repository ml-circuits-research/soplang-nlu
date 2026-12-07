#!/usr/bin/env node
// Writes the training and evaluation data of the verifier to $SOP_NLU_LOCAL_DATA/verifier/ (or --out):
//   train.jsonl  {text, input, label, kind, grade}  every circuit of the registry that counts (newest line per
//                message and core), label 1 accepted / 0 rejected, plus synthetic corruptions of accepted circuits
//                (kind "synthetic", label 0). With --holdout <run dir>, the messages of that run are left out (by text).
//   eval-<strategy>.jsonl  {id, text, input, label, valid}  the circuits of the held-out run with the registry verdict, or
//                accepted when equal to the label the message had before the run (label null when the registry has no verdict; valid false for a circuit that is not valid).
// Usage: node export-data.mjs [--holdout $SOP_NLU_RUNS/<run>] [--out $SOP_NLU_LOCAL_DATA/verifier/<name>] [--synthetic 0.25] [--seed 7]
import {existsSync, mkdirSync} from 'node:fs'
import {join, resolve} from 'node:path'
import {readRegistry, lookup, readJsonl, writeJsonl, packageRoot, normalForm, readLabelsBefore, isVariant} from '../lib.mjs'
import {parseCircuit, validateSyntax} from '../../../../lib/syntax.mjs'
import {modelInput} from './represent.mjs'
import {LOCAL_DATA} from '../../../../lib/local-paths.mjs'

const args = process.argv.slice(2)
const option = (name, fallback) => { const at = args.indexOf('--' + name); return at >= 0 ? args[at + 1] : fallback }
const holdout = option('holdout', null)
const out = resolve(option('out', join(LOCAL_DATA, 'verifier', holdout ? 'holdout' : 'all')))
const syntheticShare = Number(option('synthetic', '0.25'))
let seed = Number(option('seed', '7'))
const random = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 2 ** 32 }
const pick = list => list[Math.floor(random() * list.length)]

const registry = readRegistry()
const heldTexts = new Set()
const evalSets = []
if (holdout) {
  const dir = resolve(holdout)
  // a circuit equal to a variant the message had before the run needed no judge (level L9): it counts as accepted
  const labelsBefore = readLabelsBefore(dir)
  for (const strategy of ['spacy', 'rvss']) {
    const file = join(dir, strategy + '.jsonl')
    if (!existsSync(file)) continue
    const rows = readJsonl(file).map(row => {
      heldTexts.add(row.text)
      const model = modelInput(row.text, row.sop)
      const isLabel = Boolean(model) && isVariant(labelsBefore, row.text, model.core)
      const verdict = !model ? undefined : isLabel ? 'accepted' : lookup(registry, row.text, model.core)?.verdict
      return {id: row.id, text: row.text, input: model?.input ?? null, core: model?.core ?? null, valid: Boolean(model), isLabel,
        label: verdict === 'accepted' ? 1 : verdict === 'rejected' ? 0 : null}
    })
    evalSets.push({strategy, rows})
  }
}

// ---- synthetic corruptions: one change a formalizer could plausibly make, kept only when the circuit stays valid
const quote = word => JSON.stringify(word)
const unquote = raw => JSON.parse(raw)
const clone = wires => wires.map(wire => ({...wire, slots: wire.slots.map(slot => [...slot])}))
const write = wires => wires.map(wire => `@${wire.id} ${wire.type}` + wire.slots.map(([key, raw]) => ` ${key}=${raw}`).join('')).join('\n')
const ofType = (wires, type) => wires.filter(wire => wire.type === type)
const slotsOf = (wire, key) => wire.slots.map((slot, index) => [slot, index]).filter(([slot]) => slot[0] === key)
const refersTo = (wires, id) => wires.flatMap(wire => wire.slots.filter(([, raw]) => raw === '$' + id).map(slot => ({wire, slot})))
const newId = (wires, letter) => { let n = wires.length + 1; while (wires.some(wire => wire.id === letter + n)) n++; return letter + n }

const corruptions = {
  // a word of one nominal is given to another nominal
  moveDependent(wires) {
    const nominals = ofType(wires, 'syntax.nominal'), from = pick(nominals.filter(n => slotsOf(n, 'dependent').length))
    const to = from && pick(nominals.filter(n => n !== from))
    if (!to) return null
    const [[slot, index]] = [pick(slotsOf(from, 'dependent'))]
    from.slots.splice(index, 1); to.slots.push(slot); return wires
  },
  // a dependent of a nominal becomes a modifier of a clause, or a modifier of a clause a dependent of a nominal
  moveModifier(wires) {
    const clauses = ofType(wires, 'syntax.clause'), nominals = ofType(wires, 'syntax.nominal')
    if (random() < 0.5) {
      const from = pick(nominals.filter(n => slotsOf(n, 'dependent').length)), to = pick(clauses)
      if (!from || !to) return null
      const [slot, index] = pick(slotsOf(from, 'dependent'))
      from.slots.splice(index, 1); to.slots.push(['modifier', slot[1]]); return wires
    }
    const from = pick(clauses.filter(c => slotsOf(c, 'modifier').length)), to = pick(nominals)
    if (!from || !to) return null
    const [slot, index] = pick(slotsOf(from, 'modifier'))
    from.slots.splice(index, 1); to.slots.push(['dependent', slot[1]]); return wires
  },
  // the subject and a complement trade places
  swapSubjectComplement(wires) {
    const clause = pick(ofType(wires, 'syntax.clause').filter(c => slotsOf(c, 'subject').length && slotsOf(c, 'complement').length))
    if (!clause) return null
    const [subject] = slotsOf(clause, 'subject'), [complement] = [pick(slotsOf(clause, 'complement'))]
    const keep = subject[0][1]; subject[0][1] = complement[0][1]; complement[0][1] = keep; return wires
  },
  // the head and a dependent of a nominal trade places
  swapHead(wires) {
    const nominal = pick(ofType(wires, 'syntax.nominal').filter(n => slotsOf(n, 'dependent').length))
    if (!nominal) return null
    const [head] = slotsOf(nominal, 'head'), [dependent] = [pick(slotsOf(nominal, 'dependent'))]
    const keep = head[0][1]; head[0][1] = dependent[0][1]; dependent[0][1] = keep; return wires
  },
  // a dependent leaves its nominal and becomes a nominal of its own, a complement of the clause of the nominal
  splitNominal(wires) {
    const nominal = pick(ofType(wires, 'syntax.nominal').filter(n => slotsOf(n, 'dependent').length))
    const clause = nominal && (refersTo(wires, nominal.id).find(ref => ref.wire.type === 'syntax.clause')?.wire ?? pick(ofType(wires, 'syntax.clause')))
    if (!clause) return null
    const [slot, index] = pick(slotsOf(nominal, 'dependent')), id = newId(wires, 'n')
    nominal.slots.splice(index, 1)
    wires.push({id, type: 'syntax.nominal', slots: [['head', slot[1]]]})
    clause.slots.push(['complement', '$' + id]); return wires
  },
  // two nominals that stand side by side in one clause become one
  mergeNominal(wires) {
    const pairs = []
    for (const clause of ofType(wires, 'syntax.clause')) {
      const refs = [...slotsOf(clause, 'subject'), ...slotsOf(clause, 'complement')].map(([slot]) => slot[1].slice(1))
      const nominals = refs.map(id => wires.find(wire => wire.id === id)).filter(wire => wire?.type === 'syntax.nominal')
      for (const a of nominals) for (const b of nominals) if (a !== b && refersTo(wires, b.id).length === 1) pairs.push([clause, a, b])
    }
    for (const relation of ofType(wires, 'syntax.relation')) {
      if (slotsOf(relation, 'marker').length) continue
      const [a, b] = ['from', 'to'].map(key => wires.find(wire => '$' + wire.id === slotsOf(relation, key)[0]?.[0][1]))
      if (a?.type === 'syntax.nominal' && b?.type === 'syntax.nominal' && refersTo(wires, b.id).length === 1 && !relation.slots.some(([key]) => key === 'negation')) pairs.push([relation, a, b])
    }
    const chosen = pick(pairs)
    if (!chosen) return null
    const [holder, a, b] = chosen
    a.slots.push(...b.slots.map(([, raw]) => ['dependent', raw]))
    if (holder.type === 'syntax.relation') wires.splice(wires.indexOf(holder), 1)
    else holder.slots.splice(holder.slots.findIndex(([, raw]) => raw === '$' + b.id), 1)
    wires.splice(wires.indexOf(b), 1); return wires
  },
  // a relation starts at another wire
  reattachRelation(wires) {
    const relation = pick(ofType(wires, 'syntax.relation'))
    if (!relation) return null
    const [[from]] = slotsOf(relation, 'from'), [[to]] = slotsOf(relation, 'to')
    const other = pick(wires.filter(wire => wire.type !== 'syntax.relation' && '$' + wire.id !== from[1] && '$' + wire.id !== to[1]))
    if (!other) return null
    from[1] = '$' + other.id
    const ambiguous = relation.slots.findIndex(([key]) => key === 'attachment')
    if (ambiguous >= 0) relation.slots.splice(ambiguous, 1)
    return wires
  },
  // a relation is dropped: its marker becomes a modifier of the clause it started at, its end a complement
  dropRelation(wires) {
    const relation = pick(ofType(wires, 'syntax.relation').filter(r => {
      const from = wires.find(wire => '$' + wire.id === slotsOf(r, 'from')[0]?.[0][1])
      const to = wires.find(wire => '$' + wire.id === slotsOf(r, 'to')[0]?.[0][1])
      return from?.type === 'syntax.clause' && to?.type === 'syntax.nominal' && !r.slots.some(([key]) => key === 'negation')
    }))
    if (!relation) return null
    const clause = wires.find(wire => '$' + wire.id === slotsOf(relation, 'from')[0][0][1])
    clause.slots.push(...slotsOf(relation, 'marker').map(([slot]) => ['modifier', slot[1]]), ['complement', slotsOf(relation, 'to')[0][0][1]])
    wires.splice(wires.indexOf(relation), 1); return wires
  },
  // the form of a clause with a verb changes between imperative, declarative and interrogative
  changeForm(wires) {
    const clause = pick(ofType(wires, 'syntax.clause').filter(c => ['imperative', 'declarative', 'interrogative'].includes(slotsOf(c, 'form')[0]?.[0][1])))
    if (!clause) return null
    const [[form]] = slotsOf(clause, 'form')
    form[1] = pick(['imperative', 'declarative', 'interrogative'].filter(value => value !== form[1])); return wires
  },
}
const names = Object.keys(corruptions)

function corrupt(text, sop, judged) {
  for (let attempt = 0; attempt < 8; attempt++) {
    const name = pick(names)
    const changed = corruptions[name](clone(parseCircuit(sop)))
    if (!changed) continue
    const written = write(changed)
    if (!validateSyntax(text, written).valid) continue
    const normal = normalForm(text, written)
    if (!normal?.core || judged.has(normal.core)) continue
    return {name, sop: written}
  }
  return null
}

// ---- the training rows
const train = []
const counts = {accepted: 0, rejected: 0, synthetic: 0, heldOutMessages: 0}
const syntheticKinds = {}
for (const [text, circuits] of registry.byText) {
  if (heldTexts.has(text)) { counts.heldOutMessages++; continue }
  for (const [, line] of circuits) {
    const model = modelInput(text, line.sop)
    if (!model) continue
    const label = line.verdict === 'accepted' ? 1 : 0
    counts[line.verdict]++
    train.push({text, input: model.input, label, kind: line.verdict, grade: line.grade ?? null})
    if (label === 1 && random() < syntheticShare) {
      const made = corrupt(text, model.sop, circuits)
      if (!made) continue
      const bad = modelInput(text, made.sop)
      if (!bad) continue
      counts.synthetic++; syntheticKinds[made.name] = (syntheticKinds[made.name] ?? 0) + 1
      train.push({text, input: bad.input, label: 0, kind: 'synthetic', grade: made.name})
    }
  }
}
mkdirSync(out, {recursive: true})
writeJsonl(join(out, 'train.jsonl'), train)
for (const {strategy, rows} of evalSets) writeJsonl(join(out, `eval-${strategy}.jsonl`), rows)
console.log(JSON.stringify({out, rows: train.length, ...counts, syntheticKinds,
  eval: Object.fromEntries(evalSets.map(({strategy, rows}) => [strategy, {rows: rows.length, bad: rows.filter(r => r.label === 0).length, invalid: rows.filter(r => !r.valid).length, unjudged: rows.filter(r => r.valid && r.label === null).length}]))}, null, 1))
