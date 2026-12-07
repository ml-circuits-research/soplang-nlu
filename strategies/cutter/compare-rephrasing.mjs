// How often the model-written cuts of webmeet-dataset/legacy/rephrasing/ (Qwen4, DeepSeek) agree with the circuit-derived
// cut of the same text. Texts are matched by exact text.
//   node strategies/cutter/compare-rephrasing.mjs <circuit rows dir> [<rephrasing dir>]
// Prints the measures of score.mjs per writer, with the circuit-derived cut as the reference; kinds are compared too
// (exact cut), and "exact (no kinds)" ignores the kind of each piece.
import {readFileSync, readdirSync} from 'node:fs'
import {join} from 'node:path'
import {cutLines} from '../cut-then-read/core.mjs'
import {score} from './score.mjs'

const [dir, reph = join(import.meta.dirname, '../../../webmeet-dataset/legacy/rephrasing')] = process.argv.slice(2)
const load = f => readFileSync(f, 'utf8').split('\n').filter(Boolean).map(l => JSON.parse(l))
const circuit = new Map()
for (const f of readdirSync(dir).filter(f => f.endsWith('.jsonl'))) for (const r of load(join(dir, f))) circuit.set(r.text, r)
const byWriter = {}
for (const f of ['train.jsonl', 'dev.jsonl', 'test.jsonl']) for (const r of load(join(reph, f))) {
  const c = circuit.get(r.text); if (!c) continue
  ;(byWriter[r.writer] ??= []).push({ref: {...c, id: r.id, bucket: r.bucket}, ans: {id: r.id, cut: cutLines(r.pieces), attach: r.attachments}})
}
const pct = x => (100 * x).toFixed(1) + '%'
const noKind = rows => rows.map(r => ({...r, pieces: r.pieces.map(p => ({...p, kind: 'main'}))}))
console.log('| Writer | texts | exact cut | exact (no kinds) | boundary F1 | piece F1 | attach (found) | pieces per text, writer / circuit | exact 1-10 / 11-20 / 21-40 / 41+ |')
console.log('| --- | ---: | ---: | ---: | ---: | ---: | ---: | --- | --- |')
for (const [w, xs] of Object.entries(byWriter)) {
  const refs = xs.map(x => x.ref), ans = new Map(xs.map(x => [x.ans.id, x.ans]))
  const s = score(refs, ans)
  const s2 = score(noKind(refs), new Map(xs.map(x => [x.ans.id, {...x.ans, cut: x.ans.cut.map(l => l.replace(/^(P\d+) \w+/u, '$1 main'))}])))
  const pw = xs.reduce((a, x) => a + x.ans.cut.length, 0) / xs.length, pc = xs.reduce((a, x) => a + x.ref.pieces.length, 0) / xs.length
  console.log(`| ${w} | ${xs.length} | ${pct(s.exact)} | ${pct(s2.exact)} | ${pct(s.boundaryF1)} | ${pct(s.pieceF1)} | ${pct(s.attachFound)} | ${pw.toFixed(2)} / ${pc.toFixed(2)} | ${['1-10', '11-20', '21-40', '41+'].map(k => s.byBucket[k] ? `${pct(s.byBucket[k].exact / s.byBucket[k].n)} (${s.byBucket[k].n})` : '-').join(' / ')} |`)
}
