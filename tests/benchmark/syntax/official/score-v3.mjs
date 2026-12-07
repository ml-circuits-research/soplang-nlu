// Scores official benchmark v3 (owner decision 2026-12-04: syntax is judged on short texts).
//   node tests/benchmark/syntax/official/score-v3.mjs <run> [--readers brainvss,rvss,spacy] [--packet <dir>] [--spacy spacy]
//   node tests/benchmark/syntax/official/score-v3.mjs <run> merge <dir> [--name <reader>]
// <run> holds nlu.csv (n, text, id), pieces.csv (n, text, source, turn, index, pieces, capped) and the readings
// readers/<reader>.jsonl or readers/<reader>.<i>-of-<count>.jsonl (lines {n, text, sop, error}), made by build.mjs and
// webmeet-dataset tools/real-turns/read-segments.mjs. A reading is found by its text, never by its row.
//
// A reading is accepted when a verdict for the same text and the same core (coreOf of lib/syntax.mjs) has grade L8, L9
// or L10. Verdicts come, in this order, from:
//   frozen label   the circuit is a variant of the frozen NLU label of the text (key/labels-before.jsonl of the v2 run): L9
//   v3             <run>/judging/verdicts.jsonl, the verdicts of this protocol ({text, core, sop, grade, note, reader, judge, batch})
//   v2 and earlier the whole-message verdicts that v2's score-v2.mjs used (earlier official runs, public prompts, v2 judging)
//   dev set        $SOP_NLU_RUNS/2026-12-04-real-segments-dev/verdicts.jsonl
// A reading that is missing or fails validateSyntax is rejected without a judge ("no valid reading").
// --packet <dir> writes the circuits without a verdict as <dir>/NNNN.csv (n, text, sop; 200 rows each) for
// tests/benchmark/syntax/codex/judge-batch.mjs, which writes NNNN.verdicts.jsonl beside them; `merge <dir>` adds those
// verdicts to <run>/judging/verdicts.jsonl. Scoring prints Markdown tables and writes them to <run>/<out>.md and the counts to
// <run>/<out>.json; <out> is --out, else "results" for the default readers, else "results-<readers>".
// --verdicts <file>: the one-judge protocol (2026-12-05, docs/results/2026-12-05-one-judge/): verdicts come ONLY from
// that file ({text, core, sop, grade, note, votes, judge}), no frozen label, no v2 or earlier verdicts, no dev set; the
// circuits it lacks count as not judged (and go to --packet). --pairs <file> writes every distinct (text, core) with a
// valid reading as JSON lines {text, core, sop, readers, grade, origin} (the verdict of the protocol in use, if any).
// Readers whose name starts with "brainvss" also get the error breakdown (by grade and length, 20 examples) and the
// comparison with spaCy (--spacy names the spaCy readings).
import {createHash} from 'node:crypto'
import {appendFileSync, existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync} from 'node:fs'
import {join, resolve} from 'node:path'
import {coreOf, validateSyntax, wordsOf} from '../../../../lib/syntax.mjs'
import {isProse} from './prose-filter.mjs'
import {isVariant, normalForm, packageRoot, readCsv, readJsonl, readLabelsBefore, readRunVerdicts, writeCsv} from '../lib.mjs'
import {RUNS} from '../../../../lib/local-paths.mjs'

const args = process.argv.slice(2), named = {}, files = []
for (let i = 0; i < args.length; i++) { if (args[i].startsWith('--')) named[args[i].slice(2)] = args[++i]; else files.push(args[i]) }
const run = resolve(files[0] ?? '')
if (!files[0] || !existsSync(join(run, 'pieces.csv'))) { console.error('Usage: node score-v3.mjs <run> [--readers a,b] [--packet dir] | <run> merge <dir> [--name reader]'); process.exit(2) }
const lines = file => existsSync(file) ? readJsonl(file) : []
const table = file => { const [header, ...body] = readCsv(readFileSync(file, 'utf8')); return body.filter(r => r.length > 1).map(r => Object.fromEntries(header.map((h, k) => [h, r[k]]))) }
const accepting = grade => ['L8', 'L9', 'L10'].includes(grade)
const key = (text, core) => text + '\0' + core
const sha = s => createHash('sha256').update(s).digest('hex')
const results = join(RUNS), v2 = join(results, '2026-12-04-official-2')
const verdictFile = join(run, 'judging/verdicts.jsonl')
const own = new Map(lines(verdictFile).map(v => [key(v.text, v.core), v]))

if (files[1] === 'merge') {
  const dir = resolve(files[2]); let added = 0
  mkdirSync(join(run, 'judging'), {recursive: true})
  for (const file of readdirSync(dir).filter(f => /^\d+\.csv$/u.test(f)).sort()) {
    const byN = new Map(table(join(dir, file)).map(r => [Number(r.n), r]))
    for (const v of lines(join(dir, file.replace(/\.csv$/u, '.verdicts.jsonl')))) {
      const r = byN.get(v.n); if (!r || !v.grade) continue
      const core = coreOf(r.text, r.sop); if (!core || own.has(key(r.text, core))) continue
      const line = {text: r.text, core, sop: r.sop, grade: v.grade, note: v.note ?? '', reader: named.name ?? r.reader ?? '', judge: 'codex gpt-6.2-sol medium', batch: named.batch ?? 'v3-' + new Date().toISOString().slice(0, 10)}
      own.set(key(r.text, core), line); appendFileSync(verdictFile, JSON.stringify(line) + '\n'); added++
    }
  }
  console.log(`${added} verdicts added; ${own.size} in ${verdictFile}`)
  process.exit(0)
}

// ---- earlier verdicts (read only)
const labels = readLabelsBefore(v2)
const earlier = new Map()   // id of v2 (sha256 of ["row", text, core of normalForm]) -> {grade, note, origin}
for (const name of ['2026-11-29-nlu-benchmark', '2026-11-30-official-1']) {
  const {items, verdicts} = readRunVerdicts(join(results, name))
  const spans = new Set(items.filter(i => i.span).map(i => i.n))
  for (const [text, vs] of verdicts) for (const [core, v] of vs) if (v.by === 'judge' && !spans.has(v.n)) earlier.set(sha(JSON.stringify(['row', text, core])), {grade: v.grade, note: v.note ?? '', origin: 'earlier official run'})
}
{
  const pub = join(results, '2026-12-03-public-prompts')
  const texts = new Map(readJsonl(join(pub, 'prompts.jsonl')).map(r => [r.key, r.text]))
  const grades = new Map(readJsonl(join(pub, 'verdicts.jsonl')).map(v => [v.n, v]))
  for (const name of ['brainvss', 'rvss', 'spacy']) for (const r of readJsonl(join(pub, name + '.jsonl'))) {
    const text = texts.get(r.key)
    for (const sop of r.readings) {
      const core = normalForm(text, sop)?.core, v = core && grades.get(parseInt(sha(r.key + '\n' + core).slice(0, 12), 16))
      if (v) earlier.set(sha(JSON.stringify(['row', text, core])), {grade: v.grade, note: v.note ?? '', origin: 'public prompts'})
    }
  }
}
for (const v of lines(join(v2, 'judging/verdicts.jsonl'))) earlier.set(v.id, {grade: v.grade, note: v.note ?? '', origin: 'v2'})
const dev = new Map(lines(join(results, '2026-12-04-real-segments-dev/verdicts.jsonl')).map(v => [key(v.text, v.core), {grade: v.grade, note: v.note ?? '', origin: 'dev set'}]))

const oneJudge = named.verdicts ? new Map(lines(resolve(named.verdicts)).map(v => [key(v.text, v.core), v])) : null
function verdictOf(text, sop) {
  const core = coreOf(text, sop)
  if (!core) return {core: null}
  if (oneJudge) { const v = oneJudge.get(key(text, core)); return v ? {core, grade: v.grade, note: v.note ?? '', origin: 'one judge'} : {core} }
  if (isVariant(labels, text, core)) return {core, grade: 'L9', note: 'frozen label', origin: 'frozen label'}
  const mine = own.get(key(text, core)); if (mine) return {core, ...mine, origin: 'v3'}
  const normal = normalForm(text, sop)?.core
  for (const c of new Set([normal, core])) {
    if (!c) continue
    if (isVariant(labels, text, c)) return {core, grade: 'L9', note: 'frozen label', origin: 'frozen label'}
    const old = earlier.get(sha(JSON.stringify(['row', text, c]))); if (old) return {core, ...old}
  }
  const d = dev.get(key(text, core)); if (d) return {core, ...d}
  return {core}
}

// ---- inputs and readings
const nlu = table(join(run, 'nlu.csv')).map(r => ({...r, source: r.id.split('/')[1]}))
const pieces = table(join(run, 'pieces.csv')).map(r => ({...r, index: Number(r.index), pieces: Number(r.pieces), capped: r.capped === '1'}))
const available = existsSync(join(run, 'readers')) ? readdirSync(join(run, 'readers')) : []
const readers = (named.readers ?? 'brainvss,rvss,spacy').split(',')
function readingsOf(name) {
  const map = new Map()
  for (const f of available.filter(f => f === name + '.jsonl' || new RegExp('^' + name.replace(/[.+]/gu, '\\$&') + '\\.\\d+-of-\\d+\\.jsonl$', 'u').test(f))) for (const r of readJsonl(join(run, 'readers', f))) map.set(r.text, r.sop)
  return map
}
const bucketOf = n => n <= 5 ? '1-5' : n <= 10 ? '6-10' : n <= 20 ? '11-20' : n <= 40 ? '21-40' : '41+'
const BUCKETS = ['1-5', '6-10', '11-20', '21-40', '41+']
const status = new Map()   // reader -> text -> {state, grade, note, sop, origin}
const pending = new Map()  // text+core -> {text, sop, reader}
const origins = {}
for (const name of readers) {
  const readings = readingsOf(name), states = new Map()
  for (const text of new Set([...nlu.map(r => r.text), ...pieces.map(r => r.text)])) {
    const sop = readings.get(text)
    if (!readings.has(text)) { states.set(text, {state: 'unread'}); continue }
    if (!sop || !validateSyntax(text, sop).valid) { states.set(text, {state: 'invalid', sop, grade: 'no valid reading'}); continue }
    const v = verdictOf(text, sop)
    if (!v.grade) { states.set(text, {state: 'unjudged', sop}); if (!pending.has(key(text, v.core))) pending.set(key(text, v.core), {text, sop, reader: name}); continue }
    states.set(text, {state: accepting(v.grade) ? 'accepted' : 'rejected', sop, grade: v.grade, note: v.note, origin: v.origin})
  }
  status.set(name, states)
}
// provenance over the distinct (text, core) pairs that have a verdict
{
  const seen = new Set()
  for (const states of status.values()) for (const [text, s] of states) if (s.origin) {
    const k = key(text, coreOf(text, s.sop)); if (seen.has(k)) continue
    seen.add(k); origins[s.origin] = (origins[s.origin] ?? 0) + 1
  }
  origins['not judged yet'] = pending.size
}

if (named.pairs) {
  const pairs = new Map()
  for (const [name, states] of status) for (const [text, s] of states) {
    if (!s.sop || s.state === 'invalid' || s.state === 'unread') continue
    const core = coreOf(text, s.sop), k = key(text, core)
    const p = pairs.get(k) ?? pairs.set(k, {text, core, sop: s.sop, readers: [], grade: s.grade ?? null, origin: s.origin ?? null}).get(k)
    p.readers.push(name)
  }
  writeFileSync(resolve(named.pairs), [...pairs.values()].map(p => JSON.stringify(p)).join('\n') + '\n')
  console.log(`${pairs.size} distinct (text, core) pairs -> ${named.pairs}`)
}
if (named.packet) {
  const dir = resolve(named.packet), rows = [...pending.values()]
  mkdirSync(dir, {recursive: true})
  for (let k = 0; k * 200 < rows.length; k++) {
    const part = rows.slice(k * 200, k * 200 + 200)
    writeFileSync(join(dir, String(k + 1).padStart(4, '0') + '.csv'), writeCsv(['n', 'text', 'sop', 'reader'], part.map((r, i) => [i + 1, r.text, r.sop, r.reader])))
  }
  console.log(`${rows.length} circuits to judge -> ${dir} (${Math.ceil(rows.length / 200)} files)`)
}

// ---- tables
const cell = () => ({n: 0, accepted: 0, rejected: 0, invalid: 0, unjudged: 0, unread: 0})
const count = (c, s) => { c.n++; c[s.state]++ }
const pct = (a, n) => n ? (100 * a / n).toFixed(1) + '%' : '-'
const show = c => `${c.accepted} of ${c.n} (${pct(c.accepted, c.n)})${c.unjudged + c.unread ? ` [${c.unjudged} not judged, ${c.unread} not read]` : ''}`
// normal text (owner decision 2026-12-05): pieces that prose-filter.mjs keeps (code, formulas, tables, markup, logs, data
// records and texts in another script are out of scope)
const proseMemo = new Map(), prose = t => proseMemo.get(t) ?? proseMemo.set(t, isProse(t)).get(t)
const out = {protocol: 3, run: files[0], readers: {}, origins}
const print = []
for (const name of readers) {
  const st = status.get(name), r = out.readers[name] = {}
  r.nlu = cell(); r.nluBySource = {}
  for (const m of nlu) { const s = st.get(m.text); count(r.nlu, s); count(r.nluBySource[m.source] ??= cell(), s) }
  r.real = cell(); r.realBySource = {}; r.realByLength = Object.fromEntries(BUCKETS.map(b => [b, cell()])); r.realProse = cell(); r.realNonProse = cell()
  const turns = new Map()
  for (const p of pieces) {
    const s = st.get(p.text); count(r.real, s); count(prose(p.text) ? r.realProse : r.realNonProse, s); count(r.realBySource[p.source] ??= cell(), s); count(r.realByLength[bucketOf(wordsOf(p.text).length)], s)
    const t = turns.get(p.turn) ?? turns.set(p.turn, {capped: p.capped, source: p.source, n: 0, accepted: 0, open: 0}).get(p.turn)
    t.n++; t.accepted += s.state === 'accepted'; t.open += s.state === 'unjudged' || s.state === 'unread'
  }
  const whole = [...turns.values()].filter(t => !t.capped)
  r.turns = {withPieces: turns.size, notCapped: whole.length, allAccepted: whole.filter(t => t.accepted === t.n).length,
    open: whole.filter(t => t.open).length, meanShare: [...turns.values()].reduce((a, t) => a + t.accepted / t.n, 0) / turns.size}
  r.noReading = [...st.values()].filter(s => s.state === 'invalid').length
  r.noReadingPieces = pieces.filter(p => st.get(p.text).state === 'invalid').length
  r.noReadingNlu = nlu.filter(m => st.get(m.text).state === 'invalid').length
}
const V2 = {brainvss: '30.0%', rvss: '29.8%', spacy: '49.3%'}
print.push(`## NLU part: accepted messages of ${nlu.length} (default single reading)`, '', '| Source | ' + readers.join(' | ') + ' |', '| --- |' + readers.map(() => ' ---: |').join(''))
print.push('| all | ' + readers.map(n => show(out.readers[n].nlu)).join(' | ') + ' |')
for (const src of Object.keys(out.readers[readers[0]].nluBySource).sort()) print.push(`| ${src} | ` + readers.map(n => show(out.readers[n].nluBySource[src])).join(' | ') + ' |')
print.push('', `## REAL part per piece: accepted piece occurrences of ${pieces.length}`, '', '| Source or length | ' + readers.join(' | ') + ' |', '| --- |' + readers.map(() => ' ---: |').join(''))
print.push('| all pieces | ' + readers.map(n => show(out.readers[n].real)).join(' | ') + ' |')
print.push('| normal text (prose-filter.mjs) | ' + readers.map(n => show(out.readers[n].realProse)).join(' | ') + ' |')
print.push('| non-prose | ' + readers.map(n => show(out.readers[n].realNonProse)).join(' | ') + ' |')
for (const src of Object.keys(out.readers[readers[0]].realBySource).sort()) print.push(`| ${src} | ` + readers.map(n => show(out.readers[n].realBySource[src])).join(' | ') + ' |')
for (const b of BUCKETS) print.push(`| ${b} words | ` + readers.map(n => show(out.readers[n].realByLength[b])).join(' | ') + ' |')
print.push('', '## REAL part per turn (derived from the pieces)', '', '| Measure | ' + readers.join(' | ') + ' |', '| --- |' + readers.map(() => ' ---: |').join(''))
print.push('| Turns not capped in which every piece is accepted | ' + readers.map(n => { const t = out.readers[n].turns; return `${t.allAccepted} of ${t.notCapped} (${pct(t.allAccepted, t.notCapped)})${t.open ? ` [${t.open} open]` : ''}` }).join(' | ') + ' |')
if (pieces.length === 5250) print.push('| v2: whole turn read as one text, accepted (1,600 turns) | ' + readers.map(n => V2[n] ?? '-').join(' | ') + ' |')
print.push('| Mean over turns of the share of accepted pieces | ' + readers.map(n => (100 * out.readers[n].turns.meanShare).toFixed(1) + '%').join(' | ') + ' |')
print.push('| Distinct texts with no valid reading (NLU messages, REAL piece occurrences) | ' + readers.map(n => `${out.readers[n].noReading} (${out.readers[n].noReadingNlu}, ${out.readers[n].noReadingPieces})`).join(' | ') + ' |')

// ---- brainVSS error breakdown
const spacyName = named.spacy ?? 'spacy'
for (const name of readers.filter(n => n.startsWith('brainvss'))) {
  const st = status.get(name), r = out.readers[name], rejected = pieces.filter(p => ['rejected', 'invalid'].includes(st.get(p.text).state))
  const grades = [...new Set(rejected.map(p => st.get(p.text).grade))].sort()
  r.rejectedByGrade = Object.fromEntries(grades.map(g => [g, Object.fromEntries(BUCKETS.map(b => [b, rejected.filter(p => st.get(p.text).grade === g && bucketOf(wordsOf(p.text).length) === b).length]))]))
  print.push('', `## ${name}: rejected piece occurrences by the judge's grade and by length`, '', '| Grade | ' + BUCKETS.join(' | ') + ' | all |', '| --- |' + BUCKETS.map(() => ' ---: |').join('') + ' ---: |')
  for (const g of grades) print.push(`| ${g} | ` + BUCKETS.map(b => r.rejectedByGrade[g][b]).join(' | ') + ' | ' + Object.values(r.rejectedByGrade[g]).reduce((a, b) => a + b, 0) + ' |')
  if (status.has(spacyName)) {
    const sp = status.get(spacyName)
    r.vsSpacy = {brainvssFailsSpacyAccepted: pieces.filter(p => st.get(p.text).state !== 'accepted' && sp.get(p.text).state === 'accepted').length,
      spacyFailsBrainvssAccepted: pieces.filter(p => st.get(p.text).state === 'accepted' && sp.get(p.text).state !== 'accepted').length}
    print.push('', `Piece occurrences that ${name} fails and ${spacyName} gets accepted: ${r.vsSpacy.brainvssFailsSpacyAccepted}; the reverse: ${r.vsSpacy.spacyFailsBrainvssAccepted}.`)
  }
  // 20 varied examples: distinct texts, round robin over (grade, length) groups, a fixed order (sha of the text)
  const groups = new Map()
  for (const p of [...new Map(rejected.filter(p => st.get(p.text).state === 'rejected').map(p => [p.text, p])).values()].sort((a, b) => sha(a.text).localeCompare(sha(b.text)))) {
    const g = st.get(p.text).grade + ' ' + bucketOf(wordsOf(p.text).length); (groups.get(g) ?? groups.set(g, []).get(g)).push(p)
  }
  const examples = [], queues = [...groups.values()]
  for (let k = 0; examples.length < 20 && queues.some(q => q.length > k); k++) for (const q of queues) if (q[k] && examples.length < 20) examples.push(q[k])
  r.examples = examples.map(p => ({text: p.text, source: p.source, grade: st.get(p.text).grade, note: st.get(p.text).note, origin: st.get(p.text).origin, sop: st.get(p.text).sop}))
}
print.push('', '## Verdict provenance (distinct text and circuit core pairs)', '', '| Origin | Pairs |', '| --- | ---: |', ...Object.entries(origins).map(([o, n]) => `| ${o} | ${n} |`))
out.complete = pending.size === 0 && readers.every(n => [...status.get(n).values()].every(s => s.state !== 'unread'))
const base = named.out ?? (named.readers ? 'results-' + readers.join('-') : 'results') + (oneJudge ? '-one-judge' : '')
writeFileSync(resolve(run, base + '.json'), JSON.stringify(out, null, 1) + '\n')
writeFileSync(resolve(run, base + '.md'), print.join('\n') + '\n')
console.log(print.join('\n'))
