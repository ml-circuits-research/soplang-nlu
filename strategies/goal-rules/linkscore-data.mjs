// Training rows of the linking-role scorer (linkscore.mjs; docs/results/2026-12-09-linking-role-scorer). The rules read
// each training row of webmeet-dataset syntax/train that has a `links` answer (strategies/links-column, keyed by text and
// circuit) from its own syntax circuit, as one piece; every linking-role decision they log (SOP_GOAL_LINKSCORE_LOG=on)
// becomes a row {text, src, wire, w, roles, features, value, label}: label = the role of the answer for that relation wire
// (":relation" and "+negative" left out). So the scorer is trained on exactly the features the reader computes.
// The same rows and exclusions as strategies/syntactic-segmenter/links-data.mjs: long-texts and real-turns-pending left
// out, every evaluation text (eval/ folders, official benchmarks, public prompts, near duplicates: cutter/eval-texts.mjs,
// labels.mjs loadExcluded) and the real-segment dev set. The first row of a text wins.
//   node strategies/goal-rules/linkscore-data.mjs <out.jsonl> [--part i/n]
import {readFileSync, writeFileSync} from 'node:fs'
import {join, relative} from 'node:path'
import {readCsv} from '../../tests/benchmark/syntax/lib.mjs'
import {loadEvalTexts} from '../cutter/eval-texts.mjs'
import {stripFlag} from '../cutter/cut-from-circuit.mjs'
import {loadExcluded, norm, files} from '../syntactic-segmenter/labels.mjs'
import {rowKey, loadAnswers, ANSWERS_FILE} from '../links-column/core.mjs'
import {RUNS} from '../../lib/local-paths.mjs'
import {createGoalSession} from '../../lib/goal-session.mjs'
import {goalRules} from './index.mjs'

process.env.SOP_GOAL_LINKSCORE_LOG = 'on'
process.env.SOP_GOAL_LINKSCORE = 'off'
const args = process.argv.slice(2)
const out = args[0], partArg = args.includes('--part') ? args[args.indexOf('--part') + 1].split('/').map(Number) : [0, 1]
if (!out) { console.error('usage: linkscore-data.mjs <out.jsonl> [--part i/n]'); process.exit(1) }
const nlu = join(import.meta.dirname, '../..'), syn = join(nlu, '../webmeet-dataset/syntax/train')
const answers = loadAnswers(readFileSync(ANSWERS_FILE, 'utf8').split('\n'))
const excluded = loadExcluded(), evalTexts = loadEvalTexts()
const [sh, ...seg] = readCsv(readFileSync(join(RUNS, '2026-12-04-real-segments-dev/segments.csv'), 'utf8'))
for (const r of seg) if (r.length > 1) excluded.add(norm(r[sh.indexOf('text')]))
const all = files(syn).filter(f => f.endsWith('.csv') && !/\/(long-texts|real-turns-pending)\//u.test(f)).sort()
const strategy = {...goalRules, piecesOf: text => [{text}]}
const t0 = Date.now(); let tRead = 0
const seen = new Set(), lines = [], stats = {rows: 0, rows_read: 0, decisions: 0, labelled: 0, label_in_roles: 0, excluded: 0, errors: 0}
let k = 0
for (const f of all) {
  const group = relative(syn, f).split('/').slice(0, 2).join('/')
  const csv = readCsv(readFileSync(f, 'utf8')); const head = csv[0] ?? []; const si = head.indexOf('sop')
  if (si < 0) continue
  for (const r of csv.slice(1)) {
    const text = r[0], sop = r[si]
    if (!text || !sop || !/ marker=/u.test(sop)) continue
    const vals = answers.get(rowKey(text, sop))
    if (!vals) continue
    const kn = norm(text); if (seen.has(kn)) continue
    seen.add(kn)
    if (k++ % partArg[1] !== partArg[0]) continue
    if (excluded.has(kn) || evalTexts.excluded(text)) { stats.excluded++; continue }
    stats.rows++
    const circuit = stripFlag(sop)
    const session = await createGoalSession({strategy, reader: {propose: async () => ({candidates: [{sop: circuit}]})}})
    const t1 = Date.now()
    try { await session.send({role: 'request', text}) } catch { stats.errors++; continue }
    tRead += Date.now() - t1
    stats.rows_read++
    for (const d of session.memory.linkExamples ?? []) {
      stats.decisions++
      const value = d.wire ? vals[d.wire] : undefined
      if (!value) continue
      const label = value.split(/[:+]/u)[0]
      stats.labelled++
      if (d.roles.includes(label)) stats.label_in_roles++
      lines.push(JSON.stringify({text, src: group, wire: d.wire, w: d.w, roles: d.roles, features: d.features, value, label}))
    }
    if (stats.rows % 2000 === 0) console.error(JSON.stringify(stats))
  }
}
stats.seconds = Math.round((Date.now() - t0) / 1000); stats.read_seconds = Math.round(tRead / 1000)
writeFileSync(out, lines.join('\n') + '\n')
writeFileSync(out.replace(/\.jsonl$/u, '') + '.stats.json', JSON.stringify(stats, null, 1) + '\n')
console.log(JSON.stringify(stats))
process.exit(0)
