// Step 2 of the pretraining corpus of syntacticSegmenter (plan step 9): the documents of pretrain-extract.py cut into
// the reader's own segments (lib/syntax.mjs readerInput {segments: true}: sentences, list items, lines; code blocks
// left out) and tokenised exactly as the reader reads them (words and gap atoms, the first 3 characters, as
// build-data.mjs writes them). Only prose segments are kept (prose() below). No labels.
//
// Evaluation texts are excluded by normalised text, with the same near-duplicate rule as the cutter's and the
// segmenter's training data (strategies/cutter/eval-texts.mjs: same text, holds or is held by a qa-formaliser
// measure/dev text, or half of its 6-word runs in evaluation strings). The evaluation strings: every string of
// eval-texts.mjs evalDirs() (webmeet-dataset nlu/, $SOP_NLU_RUNS/*official*, *public-prompts*, *benchmark*), and also
// $SOP_NLU_RUNS/*real-segments-dev*, every real segment and real-segment piece of webmeet-dataset syntax/train/general
// (the held-out measurement of the segmenter is a fold of these), the real-turn pool (real-turns-pending), the
// normalised evaluation list of the real-turn import ($SOP_NLU_LOCAL_DATA/official/real-import/evaluation-normalized.txt);
// and labels.mjs loadExcluded() (exact). An excluded segment is left out; when the whole text of a document is
// excluded, every document of its group (WildChat conversation, oasst2 tree, GSM8K row) is left out. (The source ids of
// every evaluation and real-text turn are already left out whole by pretrain-extract.py.)
//
// A unit is one segment or, with probability 0.25 (as segmenter.py --concat joins two labelled messages), a segment
// joined with the next kept segment of the same document. Units are deduplicated by lower-cased words and written
// in random order to --buckets files.
//   node strategies/syntactic-segmenter/pretrain-corpus.mjs --docs=$SOP_NLU_LOCAL_DATA/segmenter-pretrain/docs --out=$SOP_NLU_LOCAL_DATA/segmenter-pretrain/corpus [--shards=8]
import {readFileSync, writeFileSync, existsSync, createWriteStream, createReadStream, readdirSync, statSync, mkdirSync, unlinkSync} from 'node:fs'
import {join} from 'node:path'
import {spawn} from 'node:child_process'
import {createInterface} from 'node:readline'
import {gunzipSync} from 'node:zlib'
import {readerInput} from '../../lib/syntax.mjs'
import {readCsv} from '../../tests/benchmark/syntax/lib.mjs'
import {loadEvalTexts, evalDirs, norm} from '../cutter/eval-texts.mjs'
import {loadExcluded} from './labels.mjs'
import {LOCAL_DATA, RUNS} from '../../lib/local-paths.mjs'

const nlu = join(import.meta.dirname, '../..'), data = join(nlu, '../webmeet-dataset')
const args = process.argv.slice(2), opt = (n, d) => args.find(a => a.startsWith(`--${n}=`))?.split('=').slice(1).join('=') ?? d
const docs = opt('docs'), out = opt('out'), S = +opt('shards', 8), NB = +opt('buckets', 64), JOIN = +opt('join', 0.25)
const cache = join(out, 'eval-texts.json')
const SOURCES = ['wildchat', 'oasst2', 'gsm8k']

// FNV-style 52-bit hash (as eval-texts.mjs)
const hash = s => { let h1 = 0x811c9dc5, h2 = 0x01000193; for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); h1 = Math.imul(h1 ^ c, 16777619); h2 = Math.imul(h2 ^ c, 2246822519) } return (h1 >>> 0) * 2097152 + ((h2 >>> 0) & 2097151) }
const rand = s => (hash(s) % 1000003) / 1000003

function files(dir) { const o = []; for (const f of readdirSync(dir)) { const p = join(dir, f), s = statSync(p); if (s.isDirectory()) o.push(...files(p)); else o.push(p) } return o }
function stringsOf(x, o) {
  if (typeof x === 'string') { if (!x.startsWith('@') && /\p{L}/u.test(x)) o.push(x) }
  else if (Array.isArray(x)) for (const y of x) stringsOf(y, o)
  else if (x && typeof x === 'object') for (const y of Object.values(x)) stringsOf(y, o)
}

/** the evaluation strings (normalised), written once as a loadEvalTexts cache */
function buildCache() {
  const ev = join(RUNS), gen = join(data, 'syntax/train/general')
  const dirs = [...evalDirs(), ...readdirSync(ev).filter(d => /real-segments-dev/u.test(d)).map(d => join(ev, d)),
    ...['real-segments', 'real-segments-pieces', 'real-turns-pending'].map(d => join(gen, d))]
  const set = new Set()
  for (const d of dirs) for (const f of files(d)) {
    const name = f.replace(/\.gz$/u, '').replace(/\.pending$/u, '')
    if (!/\.(json|jsonl|csv|tsv)$/u.test(name)) continue
    let c = readFileSync(f); if (f.endsWith('.gz')) { try { c = gunzipSync(c) } catch { continue } }
    const s = c.toString('utf8'), o = []
    if (name.endsWith('.csv') || name.endsWith('.tsv')) { try { for (const row of readCsv(s)) for (const cell of row) if (cell && !cell.startsWith('@')) o.push(cell) } catch {} }
    else if (name.endsWith('.json')) { try { stringsOf(JSON.parse(s), o) } catch {} }
    else for (const line of s.split('\n')) { if (!line.trim()) continue; try { stringsOf(JSON.parse(line), o) } catch {} }
    for (const x of o) { const n = norm(x); if (n) set.add(n) }
  }
  const rn = join(LOCAL_DATA, 'official/real-import/evaluation-normalized.txt')
  if (existsSync(rn)) for (const l of readFileSync(rn, 'utf8').split('\n')) { const n = norm(l); if (n) set.add(n) }
  writeFileSync(cache, JSON.stringify([...set]))
  return {dirs: dirs.map(d => d.replace(nlu + '/', '').replace(data + '/', 'webmeet-dataset/')), strings: set.size}
}

/** a prose segment: 3-120 words, mostly words of letters, no code marks, not shouted, in ASCII letters */
function prose(text, words) {
  const n = words.length
  if (n < 3 || n > 120) return false
  if (/[{}<>=\\|_~`^]|https?:|www\./u.test(text)) return false
  const alpha = words.filter(w => /^[\p{L}'’]+$/u.test(w)).length
  if (alpha < 0.75 * n || !words.some(w => /^[a-z]/u.test(w))) return false
  const letters = text.match(/\p{L}/gu) ?? []
  if (letters.filter(c => c >= 'A' && c <= 'Z').length > 0.5 * letters.length) return false
  if (letters.filter(c => c.charCodeAt(0) < 128).length < 0.97 * letters.length) return false
  return true
}

async function* lines(f) { for await (const l of createInterface({input: createReadStream(f), crlfDelay: Infinity})) if (l) yield l }

if (opt('shard') === undefined) {
  // ---- main ----
  mkdirSync(out, {recursive: true})
  const t0 = Date.now(), ev = buildCache()
  console.error(`eval strings ${ev.strings} (${Math.round((Date.now() - t0) / 1000)}s)`)
  await Promise.all(Array.from({length: S}, (_, k) => new Promise((ok, bad) => {
    const p = spawn(process.execPath, ['--max-old-space-size=8000', import.meta.filename, ...args, `--shard=${k}`], {stdio: ['ignore', 'inherit', 'inherit']})
    p.on('exit', c => c ? bad(new Error(`shard ${k} exit ${c}`)) : ok())
  })))
  // merge: dedupe by lower-cased words, random bucket, then shuffle each bucket
  const seen = new Set(), ws = Array.from({length: NB}, (_, b) => createWriteStream(join(out, `b${String(b).padStart(3, '0')}.jsonl`)))
  const stats = {eval_strings: ev.strings, eval_dirs: ev.dirs, by_source: {}, units: 0, duplicates: 0, words: 0, joined: 0}
  let r = 12345
  const rnd = () => (r = (Math.imul(r, 1103515245) + 12345) >>> 0) / 4294967296
  for (let k = 0; k < S; k++) {
    const st = JSON.parse(readFileSync(join(out, `part${k}.stats`), 'utf8'))
    for (const [s, v] of Object.entries(st)) { stats.by_source[s] ??= {}; for (const [a, b] of Object.entries(v)) stats.by_source[s][a] = (stats.by_source[s][a] ?? 0) + b }
    for await (const line of lines(join(out, `part${k}.jsonl`))) {
      const o = JSON.parse(line), key = hash(o.w.join(' ').toLowerCase())
      if (seen.has(key)) { stats.duplicates++; continue }
      seen.add(key); stats.units++; stats.words += o.w.length; if (o.j) stats.joined++
      stats.by_source[o.s].units = (stats.by_source[o.s].units ?? 0) + 1
      const w = ws[Math.floor(rnd() * NB)]
      if (!w.write(line + '\n')) await new Promise(res => w.once('drain', res))
    }
    unlinkSync(join(out, `part${k}.jsonl`)); unlinkSync(join(out, `part${k}.stats`))
  }
  await Promise.all(ws.map(w => new Promise(res => w.end(res))))
  for (let b = 0; b < NB; b++) {
    const f = join(out, `b${String(b).padStart(3, '0')}.jsonl`), ls = readFileSync(f, 'utf8').split('\n').filter(Boolean)
    for (let i = ls.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [ls[i], ls[j]] = [ls[j], ls[i]] }
    writeFileSync(f, ls.join('\n') + '\n')
  }
  stats.seconds = Math.round((Date.now() - t0) / 1000)
  writeFileSync(join(out, 'stats.json'), JSON.stringify(stats, null, 1) + '\n')
  console.log(JSON.stringify(stats))
} else {
  // ---- one shard: the groups with hash(group) mod S == k ----
  const k = +opt('shard'), evx = loadEvalTexts(cache), exact = loadExcluded()
  const isExcluded = t => exact.has(norm(t)) || evx.excluded(t)
  const w = createWriteStream(join(out, `part${k}.jsonl`)), st = {}
  const flushGroup = async (src, docsOf) => {
    const c = st[src] ??= {groups: 0, groups_excluded: 0, documents: 0, documents_too_long: 0, segments: 0, segments_prose: 0, segments_excluded: 0}
    c.groups++
    const units = []; let bad = false
    for (const d of docsOf) {
      c.documents++
      if (d.text.length > 30000) { c.documents_too_long++; continue }
      if (isExcluded(d.text)) { bad = true; break }
      let segs
      try { segs = readerInput(d.text, {segments: true}).segments } catch { continue }
      let prev = null
      for (const sg of segs) {
        if (sg.literal) { prev = null; continue }
        const sub = d.text.slice(sg.body, sg.end).trim(); c.segments++
        if (!sub) continue
        if (isExcluded(sub)) { c.segments_excluded++; prev = null; continue }
        const inp = readerInput(sub)
        if (!prose(sub, inp.words)) { prev = null; continue }
        c.segments_prose++
        const u = {w: inp.words, g: inp.gaps.map(g => g.slice(0, 3)), s: src}
        if (prev && !prev.j && rand(d.id + ':' + units.length) < JOIN && prev.w.length + u.w.length <= 160) {
          // joined as segmenter.py concat joins two messages
          prev.g = [...prev.g.slice(0, -1), (prev.g.at(-1) + u.g[0]).slice(0, 3), ...u.g.slice(1)]; prev.w = [...prev.w, ...u.w]; prev.j = 1
        } else { units.push(u); prev = u }
      }
    }
    if (bad) { c.groups_excluded++; return }
    for (const u of units) if (!w.write(JSON.stringify(u) + '\n')) await new Promise(res => w.once('drain', res))
  }
  const t0 = Date.now(); let n = 0
  for (const src of SOURCES) {
    const f = join(docs, `${src}.jsonl`); if (!existsSync(f)) continue
    // a WildChat conversation's turns are contiguous in the extract; oasst2 trees and GSM8K rows are gathered first
    let group = null, cur = []; const gathered = new Map()
    for await (const line of lines(f)) {
      const g = /"group": "([^"]*)"/u.exec(line)[1]
      if (hash(g) % S !== k) continue
      if (++n % 100000 === 0) console.error(`shard ${k}: ${n} documents, ${Math.round((Date.now() - t0) / 1000)}s`)
      if (src !== 'wildchat') { if (!gathered.has(g)) gathered.set(g, []); gathered.get(g).push(JSON.parse(line)); continue }
      if (g !== group) { if (cur.length) await flushGroup(src, cur); group = g; cur = [] }
      cur.push(JSON.parse(line))
    }
    if (cur.length) await flushGroup(src, cur)
    for (const ds of gathered.values()) await flushGroup(src, ds)
  }
  await new Promise(res => w.end(res))
  writeFileSync(join(out, `part${k}.stats`), JSON.stringify(st))
  console.error(`shard ${k} done: ${n} documents, ${Math.round((Date.now() - t0) / 1000)}s`)
}
