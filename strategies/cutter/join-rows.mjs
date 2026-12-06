// Joins the formalised units of cut-rows.mjs back into one circuit per row (cut-then-read join).
//   node strategies/cutter/join-rows.mjs <rows.jsonl> <cut dir> <out.jsonl> <units-out.jsonl>... [--links=<links.jsonl>]
// <units-out.jsonl>: label-rows.mjs outputs over <cut dir>/units.jsonl; for each unit the first valid circuit in the
// order of the files is used (each engine's output, then the retry outputs).
// Writes one line per row: the row's fields plus sop (null when no valid circuit), valid, engines (of its units),
// checks (what a stricter pipeline would have doubted: assembler problems, code-check flags, join problems, pieces
// left as fragments) and, for a cut row, pieces: [{text, sop, engine, kind}] (each piece's own circuit).
// --links: answers of the link question (link-rows.mjs). A cut row whose answer was given for the same pieces is joined
// with it (cut-then-read/links.mjs joinWithLinks) instead of with the cut's attachments; checks gets `link-question`.
// When the answer cannot be applied or the result fails validateSyntax, the code join stays and checks says why
// (`link-question not applied: ...`). Every row that is not prose (prose-filter.mjs isProse) gets `non-prose`.
import {writeFileSync, existsSync, readFileSync} from 'node:fs'
import {join as joinPath} from 'node:path'
import {join} from '../cut-then-read/core.mjs'
import {joinWithLinks, readLinks, linkKey} from '../cut-then-read/links.mjs'
import {readJsonl} from '../qa-formaliser/lib.mjs'
import {isProse} from '../../tests/benchmark/syntax/official/prose-filter.mjs'

const argv = process.argv.slice(2), linksFile = argv.find(a => a.startsWith('--links='))?.slice(8)
const [rowsFile, dir, out, ...outs] = argv.filter(a => !a.startsWith('--'))
// (a line still being written by link-rows is skipped)
const links = new Map(linksFile && existsSync(linksFile) ? readFileSync(linksFile, 'utf8').split('\n').flatMap(t => { try { const l = JSON.parse(t); return [[l.key, l]] } catch { return [] } }) : [])
const units = new Map(readJsonl(joinPath(dir, 'units.jsonl')).map(u => [u.text, u]))
const got = new Map(), tried = new Set()   // unit id -> labelled line; units some engine has answered
// a circuit counts when it is valid and the engine answered the clause question (no "no clause found" fallback: the
// engine gave no answer at all, e.g. a failed call)
const answered = l => l.valid && !l.problems.some(p => /^no clause found/u.test(p.why))
for (const f of outs) if (existsSync(f)) for (const l of readJsonl(f)) { tried.add(l.id); if (answered(l) && !got.has(l.id)) got.set(l.id, l) }
if (process.env.RETRY_LIST) writeFileSync(process.env.RETRY_LIST, [...tried].filter(id => !got.has(id)).join('\n') + '\n')
const cuts = new Map(readJsonl(joinPath(dir, 'cuts.jsonl')).map(c => [c.id, c]))
const short = e => e?.replace(/^(local|vibe|kiro):/u, '').replace(/-v4-1-flash-1017$/u, '-flash') ?? null
const doubts = l => [...l.problems.map(p => `problem ${p.label}: ${p.why}`), ...Object.entries(l.flags ?? {}).map(([s, f]) => `flag ${s}: ${f.join(',')}`)]
const stats = {rows: 0, valid: 0, whole: 0, joined: 0, pending: 0, noUnit: 0, joinInvalid: 0, linked: 0, linkKept: 0, nonProse: 0}
const lines = readJsonl(rowsFile).map(r => joinRow(r)).map(l => {
  if (!l.pending && !isProse(l.text)) { l.checks = [...l.checks, 'non-prose']; stats.nonProse++ }
  return l
})
function joinRow(r) {
  stats.rows++
  const c = cuts.get(r.id)
  const ids = c.cut ? c.cut.pieces.filter(p => p.text).map(p => units.get(p.text)?.id) : [units.get(r.text)?.id]
  if (ids.some(id => !tried.has(id))) { stats.pending++; return {...r, sop: null, valid: false, pending: true, engines: [], checks: []} }
  if (!c.cut) {
    const l = got.get(units.get(r.text)?.id)
    if (!l) { stats.noUnit++; return {...r, sop: null, valid: false, engines: [], checks: ['no valid circuit from any engine']} }
    stats.whole++; stats.valid++
    return {...r, sop: l.sop, valid: true, engines: [short(l.engine)], checks: doubts(l)}
  }
  const readings = new Map(), pieces = [], checks = [], engines = new Set()
  for (const p of c.cut.pieces) {
    if (!p.text) { readings.set(p.id, null); pieces.push({text: null, sop: null, engine: null, kind: p.kind}); continue }
    const l = got.get(units.get(p.text)?.id)
    readings.set(p.id, l?.sop ?? null)
    if (l) { engines.add(short(l.engine)); checks.push(...doubts(l).map(d => `${p.id} ${d}`)) }
    pieces.push({text: p.text, sop: l?.sop ?? null, engine: short(l?.engine), kind: p.kind})
  }
  const res = join(r.text, c.cut.pieces.map(p => ({...p})), readings, new Map(Object.entries(c.cut.attach).map(([k, v]) => [k, v])))
  // the link question's answer, when one was given for these same pieces
  const bare = c.cut.pieces.map(({id, kind, joint, words}) => ({id, kind, joint, words}))
  const link = links.get(linkKey(r.text, bare, readings))
  if (link) {
    const got = link.answer.length ? joinWithLinks(r.text, bare, readings, readLinks(link.answer)) : {valid: false, problems: ['no answer for this text']}
    if (got.valid) {
      stats.linked++; stats.joined++; stats.valid++
      return {...r, sop: got.sop, valid: true, engines: [...engines].sort(), checks: [...checks, ...got.problems.map(p => `link: ${p}`), 'link-question'], pieces, cut: c.cut.how}
    }
    stats.linkKept++
    checks.push(`link-question not applied: ${got.problems.at(-1)}; code join kept`)
  }
  checks.push(...res.problems.map(p => `join: ${p}`))
  if (!res.valid) { stats.joinInvalid++; return {...r, sop: null, valid: false, engines: [...engines], checks: [...checks, 'joined circuit invalid'], pieces} }
  stats.joined++; stats.valid++
  return {...r, sop: res.sop, valid: true, engines: [...engines].sort(), checks, pieces, cut: c.cut.how}
}
writeFileSync(out, lines.map(l => JSON.stringify(l)).join('\n') + '\n')
console.log(JSON.stringify(stats))
