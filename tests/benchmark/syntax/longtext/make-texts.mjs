// Long test texts made by joining labelled messages, with the true circuit = the messages' labels concatenated in
// order (ids renamed): every junction of two messages is a safe cut by construction.
//
//   node --max-old-space-size=24000 tests/benchmark/syntax/longtext/make-texts.mjs files <out.jsonl> [--seed s] [--per-area 15] [--general 60]
//     consecutive labelled messages (10 to 60) of one dataset file of syntactic/ (calendar, diagram, document, drawing:
//     --per-area files each; general/: --general files); half = dev | test by a hash of the file
//   node ... make-texts.mjs sample <out.jsonl> --run <run folder> [--seed s] [--min 40] [--max 60] [--sample <file>] [--labels <dir>] [--name <id prefix>]
//     the run's fresh random sample (sample.json.gz, or --sample <file>), messages in a random order, 40 to 60 per text;
//     labels found by text in the syntactic files (or in --labels <dir>, such as webmeet-dataset/syntax/eval/nlu: only that folder is read)
//   node ... make-texts.mjs rows <out.jsonl> --dir <folder> --prefix <id prefix>
//     every row of every CSV file under <folder> as one text of one message, with its label (the official benchmark's
//     100 held-out long texts: --dir webmeet-dataset/syntax/eval/nlu/long-texts --prefix nlu/long-texts); id <prefix>/<file>#<row>
//   node ... make-texts.mjs units <out.jsonl> --rows <long/rows.json of an official run> [--kind document]
//     every text (unit) of that kind as one text, its rows joined in order (the official benchmark's 5 held-out
//     documents, read whole: the rows of documents.jsonl, paragraphs with row false left out); id = the unit
//   node ... make-texts.mjs long <out.jsonl>
//     the long texts of syntax/train/general/long-texts/ (read only), one text per file, rows joined (no labels yet)
//
// A message that does not end with a final mark gets "." before it is joined (a line break would be invisible to the
// reader: gaps keep punctuation only); a mark is no word, so its label stays valid. Every line carries what the rvss
// worker reads: words, gaps and the station HMM's posteriors, for the whole text and for every message alone.
import {readFileSync, readdirSync, statSync, existsSync} from 'node:fs'
import {join, relative, resolve} from 'node:path'
import {createHash} from 'node:crypto'
import {gunzipSync} from 'node:zlib'
import {readCsv, writeJsonl, packageRoot, defaultSyntacticDir} from '../lib.mjs'
import {wordsOf, validateSyntax} from '../../../../lib/syntax.mjs'
import {stationPosteriors} from '../../../../strategies/rvss/data/stations.mjs'
import {concatCircuits} from './gold-cuts.mjs'

const [mode, out, ...rest] = process.argv.slice(2)
const opt = (name, dflt) => { const i = rest.indexOf('--' + name); return i >= 0 ? rest[i + 1] : dflt }
const seed = opt('seed', '2026-11-29-longtext')
const hash = s => createHash('sha256').update(seed + '\0' + s).digest()
const rnd = s => hash(s).readUInt32BE(0) / 2 ** 32
const AREAS = ['calendar', 'diagram', 'document', 'drawing']

function inputOf(text) {
  const ws = wordsOf(text); let prev = 0; const gaps = []
  for (const w of ws) { gaps.push(text.slice(prev, w.start).replace(/\s+/gu, '')); prev = w.end }
  gaps.push(text.slice(prev).replace(/\s+/gu, ''))
  return {words: ws.map(w => w.text), gaps}
}
const FINAL = /[.!?…]["'”’)\]]*\s*$/u
const closed = text => FINAL.test(text) ? text.trim() : text.trim() + '.'

/** A long text from messages [{text, label?, accepted_by?, ...}] joined by spaces. */
function build(id, extra, messages, labelled = true) {
  const parts = messages.map(m => ({...m, joined: closed(m.text)}))
  const text = parts.map(m => m.joined).join(' ')
  const whole = inputOf(text)
  let at = 0
  const msgs = []
  for (const m of parts) {
    const own = inputOf(m.joined)
    msgs.push({text: m.joined, original: m.text, label: m.label ?? null, accepted_by: m.accepted_by ?? null, a: at, b: at + own.words.length,
      words: own.words, gaps: own.gaps, stations: stationPosteriors(m.joined).post})
    at += own.words.length
  }
  if (at !== whole.words.length || msgs.some(m => m.words.join('\u0001') !== whole.words.slice(m.a, m.b).join('\u0001'))) return null
  const gold = labelled && msgs.every(m => m.label) ? concatCircuits(msgs.map(m => ({sop: m.label}))) : null
  if (gold && !validateSyntax(text, gold).valid) return null
  return {id, ...extra, text, words: whole.words, gaps: whole.gaps, stations: stationPosteriors(text).post, gold, messages: msgs}
}

function csvFiles(dir) {
  const outList = []
  const walk = d => { for (const e of readdirSync(d).sort()) { const p = join(d, e); if (statSync(p).isDirectory()) { if (e !== 'long-texts') walk(p) } else if (e.endsWith('.csv')) outList.push(p) } }
  walk(dir)
  return outList
}
function rowsOf(file) {
  const [header, ...records] = readCsv(readFileSync(file, 'utf8'))
  const iS = header.indexOf('sop'), iA = header.indexOf('accepted_by')
  return records.map(r => ({text: r[0], label: r[iS] || null, accepted_by: r[iA] || null}))
}

const lines = []
if (mode === 'files') {
  const perArea = Number(opt('per-area', 15)), nGeneral = Number(opt('general', 60))
  const pick = (files, count) => files.map(f => ({f, r: rnd(f)})).sort((a, b) => a.r - b.r).map(x => x.f)
  const plan = [...AREAS.map(a => [a, perArea]), ['general', nGeneral]]
  for (const [area, count] of plan) {
    let made = 0
    for (const file of pick(csvFiles(join(defaultSyntacticDir, area)), count)) {
      if (made >= count) break
      const rows = rowsOf(file).map(r => ({...r, ok: !!r.label && validateSyntax(r.text, r.label).valid}))
      // runs of consecutive valid labelled rows
      const runs = []; let s = -1
      rows.forEach((r, i) => { if (r.ok && s < 0) s = i; if ((!r.ok || i === rows.length - 1) && s >= 0) { runs.push([s, r.ok ? i + 1 : i]); s = -1 } })
      const long = runs.filter(([a, b]) => b - a >= 10)
      if (!long.length) continue
      const rel = relative(defaultSyntacticDir, file)
      const [a, b] = long[Math.floor(rnd(rel + ':run') * long.length)]
      const len = Math.min(b - a, 10 + Math.floor(rnd(rel + ':len') * 51))
      const start = a + Math.floor(rnd(rel + ':start') * (b - a - len + 1))
      const t = build(`${rel}#${start + 1}-${start + len}`, {set: 'files', area, file: rel, half: hash(rel)[0] % 2 ? 'test' : 'dev'}, rows.slice(start, start + len))
      if (t) { lines.push(t); made++ }
    }
    console.log(area, made)
  }
} else if (mode === 'sample') {
  const run = resolve(opt('run'))
  const sampleFile = opt('sample') ? resolve(opt('sample')) : join(run, 'sample.json.gz')
  const bytes = readFileSync(sampleFile)
  const sample = JSON.parse((bytes[0] === 0x1f && bytes[1] === 0x8b ? gunzipSync(bytes) : bytes).toString())
  const want = new Set(sample.map(m => m.text))
  const label = new Map()
  for (const file of csvFiles(opt('labels') ? resolve(opt('labels')) : defaultSyntacticDir)) for (const r of rowsOf(file)) if (want.has(r.text) && r.label && !label.has(r.text)) label.set(r.text, r)
  const lo = Number(opt('min', 40)), hi = Number(opt('max', 60))
  const order = sample.map(m => ({m, r: rnd(m.text)})).sort((a, b) => a.r - b.r).map(x => x.m)
  let i = 0, k = 0
  while (i < order.length) {
    let len = lo + Math.floor(rnd('len:' + k) * (hi - lo + 1))
    if (order.length - (i + len) < lo) len = order.length - i         // the rest joins the last text
    const msgs = order.slice(i, i + len).map(m => {
      const r = label.get(m.text)
      const ok = r && validateSyntax(closed(m.text), r.label).valid
      return {text: m.text, id: m.id, label: ok ? r.label : null, accepted_by: ok ? r.accepted_by : null}
    })
    const t = build(`${opt('name', run.split('/').pop())}#${k + 1}`, {set: 'sample', run: relative(packageRoot, run), half: 'test'}, msgs)
    if (t) lines.push(t); else console.log('skipped text', k + 1)
    i += len; k++
  }
  console.log('texts', lines.length, 'messages', lines.reduce((s, t) => s + t.messages.length, 0), 'labelled', lines.reduce((s, t) => s + t.messages.filter(m => m.label).length, 0))
} else if (mode === 'long') {
  const dir = join(defaultSyntacticDir, 'general/long-texts')
  for (const file of csvFiles(join(defaultSyntacticDir, 'general')).length ? walkLong(dir) : []) {
    const rows = rowsOf(file).filter(r => r.text.trim())
    const rel = relative(defaultSyntacticDir, file)
    const t = build(rel, {set: 'long', file: rel, half: 'test'}, rows, false)
    if (t) lines.push(t); else console.log('skipped', rel)
  }
} else if (mode === 'rows') {
  const dir = resolve(opt('dir')), prefix = opt('prefix', relative(packageRoot, dir))
  const walk = d => readdirSync(d).sort().flatMap(e => { const p = join(d, e); return statSync(p).isDirectory() ? walk(p) : e.endsWith('.csv') ? [p] : [] })
  for (const file of walk(dir)) {
    const rel = relative(dir, file)
    rowsOf(file).forEach((r, k) => {
      if (!r.text.trim()) return
      const t = build(`${prefix}/${rel}#${k + 1}`, {set: 'rows', file: rel, half: 'test'}, [r], false)
      if (t) lines.push(t); else console.log('skipped', rel, k + 1)
    })
  }
} else if (mode === 'units') {
  const {rows, units} = JSON.parse(readFileSync(resolve(opt('rows')), 'utf8')), kind = opt('kind', 'document')
  const byId = new Map(rows.map(r => [r.id, r]))
  for (const unit of units.filter(u => u.kind === kind)) {
    const t = build(unit.unit, {set: 'units', kind, half: 'test'}, unit.rows.map(id => ({text: byId.get(id).text, id})), false)
    if (t) lines.push(t); else console.log('skipped', unit.unit)
  }
} else throw new Error('mode: files | sample | long | rows | units')

function walkLong(dir) {
  if (!existsSync(dir)) return []
  const outList = []
  for (const d of readdirSync(dir).sort()) { const p = join(dir, d); if (statSync(p).isDirectory()) for (const f of readdirSync(p).sort()) if (f.endsWith('.csv')) outList.push(join(p, f)) }
  return outList
}

writeJsonl(out, lines)
console.log('wrote', lines.length, 'texts,', lines.reduce((s, t) => s + t.words.length, 0), 'words ->', out)
