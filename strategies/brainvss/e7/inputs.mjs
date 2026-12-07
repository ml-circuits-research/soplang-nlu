// brainVSS E7: the reader's input lines of a set of messages: words and the marks between them (as rVSS's sets), and
// for training and dev messages the oracle's moves (oracle2.mjs derive, late openings, checked by replay as
// b2/to-moves.mjs) of the first accepted reading that derives: the forced history of an accepted circuit.
//   node strategies/brainvss/e7/inputs.mjs groups <groups.jsonl,...> <out.jsonl> [--sets train,dev] [--rejected-only]
//        [--other N] [--seed 3]     groups with a judged rejection, plus N others drawn at random (variants only)
//   node strategies/brainvss/e7/inputs.mjs fresh-f <out.jsonl>      the 2,592 texts of fresh sample f
//   node strategies/brainvss/e7/inputs.mjs nlu <out.jsonl>          the labelled texts of webmeet-dataset/syntax/eval/nlu
// line: {mid, text, set, area, words, gaps, moves?, gacc? (the accepted reading the moves are of), judged?}; mid = the line's number in the file
import {readFileSync, openSync, writeSync, closeSync} from 'node:fs'
import {join} from 'node:path'
import {RUNS} from '../../../lib/local-paths.mjs'
const root = '/home/salboaie/work/sopworlds/soplang-nlu/'
const {readSample, readLabels, readArguments, normalForm} = await import(root + 'tests/benchmark/syntax/lib.mjs')
const {derive, replay, Fail} = await import(join(root, 'strategies/rvss/hierarchy-checks/v2/oracle2.mjs'))
const {coreOf, wordsOf} = await import(root + 'lib/syntax.mjs')
const {words: [mode, ...rest], named} = readArguments(process.argv.slice(2))
const io = text => {
  const ws = wordsOf(text); let prev = 0; const gaps = []
  for (const w of ws) { gaps.push(text.slice(prev, w.start).replace(/\s+/gu, '')); prev = w.end }
  gaps.push(text.slice(prev).replace(/\s+/gu, ''))
  return {words: ws.map(w => w.text), gaps}
}
const movesOf = (text, sop) => {
  try {
    const d = derive(text, sop, {late: true})
    return coreOf(text, replay(text, d.moves)) === coreOf(text, sop) ? d.moves : null
  } catch { return null }
}
const rows = [], count = {}
const note = k => { count[k] = (count[k] ?? 0) + 1 }
if (mode === 'groups') {
  const [files, outFile] = rest
  const sets = new Set((named.sets ?? 'train,dev').split(','))
  let seed = Number(named.seed ?? 3); const random = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 2 ** 32 }
  const other = Number(named.other ?? 0), pickOther = []
  for (const file of files.split(',')) for (const line of readFileSync(file, 'utf8').split('\n')) {
    if (!line.trim()) continue
    const g = JSON.parse(line)
    if (!sets.has(g.set)) continue
    const judged = g.neg.some(n => n.kind === 'rejected')
    if (!judged) { if (g.set === 'dev' || other) pickOther.push(g); continue }
    rows.push(g)
  }
  for (let i = pickOther.length - 1; i > 0; i--) { const j = Math.floor(random() * (i + 1)); [pickOther[i], pickOther[j]] = [pickOther[j], pickOther[i]] }
  // every dev group is kept (the dev pools need the messages with no judged rejection too); `other` train groups
  rows.push(...pickOther.filter(g => g.set === 'dev'), ...pickOther.filter(g => g.set !== 'dev').slice(0, other))
  const out = openSync(outFile, 'w')
  rows.forEach((g, mid) => {
    let moves = null, gacc = -1
    for (const [i, a] of g.acc.entries()) { moves = movesOf(g.text, a.sop); if (moves) { gacc = i; break } }
    note(moves ? 'derived' : 'no derivation'); note(g.set)
    writeSync(out, JSON.stringify({mid, id: mid, text: g.text, set: g.set, area: 'registry', ...io(g.text), moves, gacc, judged: g.neg.some(n => n.kind === 'rejected')}) + '\n')
  })
  closeSync(out)
} else {
  const [outFile] = rest
  let list
  if (mode === 'fresh-f') list = readSample(RUNS + '/2026-11-28-syntax-benchmark-fresh-f/sample.json.gz').map(r => ({text: r.text, area: r.id.startsWith('general/') ? 'general' : 'webmeet'}))
  else { const nlu = readLabels(root + '../webmeet-dataset/syntax/eval/nlu'); list = [...nlu.keys()].map(text => ({text, area: nlu.files.get(text).split('/')[0]})) }
  const out = openSync(outFile, 'w')
  list.forEach((r, mid) => { note(r.area); writeSync(out, JSON.stringify({mid, id: mid, text: r.text, set: mode, area: r.area, ...io(r.text)}) + '\n') })
  closeSync(out)
}
console.log(JSON.stringify(count))
