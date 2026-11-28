// brainVSS r0: write the re-keyed moves (r0.py) as circuits and measure them against the labels of fresh f, beside the
// a19b pilot alone (its own moves written the same way, and its published outputs).
//   node strategies/brainvss/b1/r0-write.mjs <r0.jsonl> <a19b outputs.jsonl> <out prefix>
// Writes <out>.outputs.jsonl ({id, text, sop, error}: the strategy contract's fields) and <out>.json (the measures).
// Keys right = the words whose key (validateSyntax placements) is the label's key; exact = the normal-form core of the
// circuit is the label's (tests/benchmark/syntax/lib.mjs normalForm).
import {readFileSync, writeFileSync} from 'node:fs'
import {join} from 'node:path'
const root = '/home/salboaie/work/sopworlds/soplang-nlu/'
const {readLabels, normalForm} = await import(root + 'tests/benchmark/syntax/lib.mjs')
const {replay} = await import(join(root, 'strategies/rvss/hierarchy-checks/v2/oracle2.mjs'))
const {validateSyntax, wordsOf} = await import(root + 'lib/syntax.mjs')
const [inFile, a19bFile, outPrefix] = process.argv.slice(2)
const labels = readLabels()
const a19b = new Map(readFileSync(a19bFile, 'utf8').split('\n').filter(Boolean).map(l => JSON.parse(l)).map(o => [o.text, o.sop]))
const keysOf = (text, sop) => {
  const v = validateSyntax(text, sop); if (!v.valid) return null
  const k = new Array(wordsOf(text).length).fill(null)
  for (const {key, first, last} of v.placements) for (let i = first; i <= last; i++) k[i] = key
  return k
}
const write = (text, moves) => { try { return replay(text, moves) } catch (error) { return null } }
const blank = () => ({texts: 0, valid: 0, exact: 0, wordsRight: 0, words: 0})
const sys = ['r0', 'pilot moves written the same way', 'a19b published outputs', 'r0, invalid -> a19b']
const res = {}; for (const a of ['all', 'webmeet', 'general']) { res[a] = {}; for (const s of sys) res[a][s] = blank() }
const outs = []
let changedCircuits = 0
for (const line of readFileSync(inFile, 'utf8').split('\n').filter(Boolean)) {
  const o = JSON.parse(line); const label = labels.get(o.text)?.label; if (!label) continue
  const gold = normalForm(o.text, label), gk = keysOf(o.text, label)
  if (!gk || !gold) continue
  const r0 = write(o.text, o.moves), pm = write(o.text, o.pilot_moves), pub = a19b.get(o.text) ?? null
  const r0v = r0 && validateSyntax(o.text, r0).valid
  const cands = {'r0': r0, 'pilot moves written the same way': pm, 'a19b published outputs': pub, 'r0, invalid -> a19b': r0v ? r0 : pub}
  if (r0 !== pm) changedCircuits++
  outs.push({id: o.id, text: o.text, sop: r0v ? r0 : null, error: r0v ? null : (r0 ? 'invalid circuit' : 'replay failed')})
  for (const [s, sop] of Object.entries(cands)) for (const a of ['all', o.area]) {
    const x = res[a][s]; x.texts++; x.words += gk.length
    const k = sop ? keysOf(o.text, sop) : null
    if (!k) continue
    x.valid++
    if (normalForm(o.text, sop)?.core === gold.core) x.exact++
    for (let i = 0; i < gk.length; i++) if (k[i] === gk[i]) x.wordsRight++
  }
}
for (const a of Object.values(res)) for (const x of Object.values(a)) {
  x['valid %'] = +(100 * x.valid / x.texts).toFixed(2); x['exact %'] = +(100 * x.exact / x.texts).toFixed(2); x['word keys right %'] = +(100 * x.wordsRight / x.words).toFixed(2)
}
res.circuitsChangedFromPilot = changedCircuits
writeFileSync(outPrefix + '.outputs.jsonl', outs.map(o => JSON.stringify(o)).join('\n') + '\n')
writeFileSync(outPrefix + '.json', JSON.stringify(res, null, 1))
console.log(JSON.stringify(res, null, 1))
