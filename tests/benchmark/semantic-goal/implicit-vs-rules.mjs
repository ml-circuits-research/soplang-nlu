// Measure (a) of the implicit-parts head (docs/results/2026-12-08-implicit-parts-head): on training-side rows held out
// from the head's training (the 700 labelled rows of the goal-rules-roles dev set), compare, verb by verb, the doer and
// the object that the labels give, that the rules alone give, and that the rules give with the head
// (SOP_GOAL_IMPLICIT=on). A verb counts when the label and the rules' reading both have an action wire on the same word
// of the same piece (implicit-data.mjs verbLabels codes both, so a pointer is the same word index).
//   node tests/benchmark/semantic-goal/implicit-vs-rules.mjs <dev.csv> <base baseline.jsonl> <head baseline.jsonl> [--show 8]
import {readFileSync} from 'node:fs'
import {readCsv} from '../syntax/lib.mjs'
import {verbLabels, goalsOfCells, goalOfSop, ABSENT, CODES} from '../../../strategies/syntactic-segmenter/implicit-data.mjs'

const args = process.argv.slice(2), named = {}, files = []
for (let i = 0; i < args.length; i++) { if (args[i].startsWith('--')) named[args[i].slice(2)] = args[++i]; else files.push(args[i]) }
const [devFile, baseFile, headFile] = files
const jsonl = f => readFileSync(f, 'utf8').split('\n').filter(Boolean).map(l => JSON.parse(l))
const key = (c, i) => JSON.stringify([c ?? '', i])
const [h, ...rows] = readCsv(readFileSync(devFile, 'utf8'))
const base = new Map(jsonl(baseFile).map(r => [key(r.context, r.input), r])), head = new Map(jsonl(headFile).map(r => [key(r.context, r.input), r]))
const verbsOf = (context, input, goals) => new Map(verbLabels({context, input, goals}).flatMap(P => P.verbs.map(v => [P.text + '\u0000' + v.i, {...v, text: P.text, words: P.words}])))
const name = (x, words) => x >= 0 ? `"${words[x]}"` : CODES[x]
const C = {}, show = []
const tally = (role, what) => { C[role] ??= {}; C[role][what] = (C[role][what] ?? 0) + 1 }
for (const r of rows) {
  if (r.length < 2) continue
  const context = r[h.indexOf('context')], input = r[h.indexOf('input')]
  const b = base.get(key(context, input)), x = head.get(key(context, input))
  if (!b || !x) continue
  const L = verbsOf(context, input, goalsOfCells(h, r))
  const B = verbsOf(context, input, b.goals.map(goalOfSop).filter(Boolean)), X = verbsOf(context, input, x.goals.map(goalOfSop).filter(Boolean))
  for (const [k, l] of L) {
    const bv = B.get(k), xv = X.get(k)
    if (!bv || !xv) continue
    for (const role of ['doer', 'obj']) {
      const lab = l[role], rb = bv[role], rx = xv[role]
      tally(role, 'verbs')
      if (rb === lab) tally(role, 'rules right'); if (rx === lab) tally(role, 'with head right')
      if (rb === ABSENT && lab !== ABSENT) tally(role, 'missing in the rules (label has it)')
      if (rb === ABSENT && rx !== ABSENT) {
        const what = rx === lab ? 'head filled: right' : lab === ABSENT ? 'head filled: invented (label has none)' : 'head filled: wrong value'
        tally(role, what)
        if (show.length < Number(named.show ?? 12) && what !== 'head filled: right' || show.length < 4) show.push(`${what} | ${l.text.slice(0, 110)} | ${l.concept} ${role}: label ${name(lab, l.words)}, head ${name(rx, l.words)}`)
      }
      if (rb === ABSENT && rx === ABSENT && lab !== ABSENT) { tally(role, 'missing, head left it open: label ' + (lab >= 0 ? 'a word' : CODES[lab])); if (named.open && show.length < 40) show.push(`left open | ${l.text.slice(0, 110)} | ${l.concept} ${role}: label ${name(lab, l.words)}`) }
      if (rb !== ABSENT && rx !== rb) tally(role, 'changed although the rules had it')
    }
  }
}
console.log(JSON.stringify(C, null, 1))
console.log(show.join('\n'))
