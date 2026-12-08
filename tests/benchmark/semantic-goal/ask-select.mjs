// The candidates of the asking route (ask-lib.mjs): lines of webmeet-dataset/syntax/train (training side only) on which
// the goal rules leave something a few short questions can settle FROM THE TEXT ITSELF (owner, 2026-12-08; ask-lib.mjs
// focus): an unresolved thing or a pronoun left as the word with a thing of its number near it, a missing doer, object or
// holder, or a thing with no word, with a thing near it that can answer; a pronoun the rules linked only when their choice
// is uncertain. Questions whose answer can only be outside the line (0) are not asked. Each line gets a score from these
// signals (bands high >= 6, middle 3-5, low 1-2); train-ask.mjs takes the lines by score, long texts first.
//   node tests/benchmark/semantic-goal/ask-select.mjs [--shards 8] [--limit-files N]
// Every CSV of syntax/train (folders: the four WebMeet tabs and general/<source>; real-turns-pending holds no CSV) whose
// row has a syntax circuit (`sop`, any accepted_by; the judge later checks what the rules make of it). The circuit is cut
// per sentence (splitGold); a sentence it cannot be cut for is read by brainVSS later (train-ask.mjs) and counted here
// as unread. Left out, by text (normalised as strategies/cutter/eval-texts.mjs): every evaluation text (loadEvalTexts:
// the eval folders of the dataset and the held-out run folders, also near duplicates), every input of
// semantic-goal/train and semantic-goal/eval, a text with a credential or contact details (sample.mjs unsafe), a text
// over 250 words, and a text seen before (each text once).
// Output: $SOP_NLU_LOCAL_DATA/semantic-goal/train-ask/candidates.jsonl, one line per candidate {text, folder, accepted_by,
// words, pieces, long, unread, pronoun, gaps: {gap kind: n}, questions: {kind: n} (kept ones), score, band, signals, dropped}, and the counts in
// $SOP_NLU_RUNS/2026-12-08-train-ask/candidates.json. No language model; the rules read from the circuits (about 1-6 ms a line).
import {spawn} from 'node:child_process'
import {existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync, appendFileSync, rmSync} from 'node:fs'
import {dirname, join, relative} from 'node:path'
import {readCsv} from '../syntax/lib.mjs'
import {SG_EVAL, SG_TRAIN, SYNTAX_TRAIN, trainingOnly} from '../../../lib/dataset-paths.mjs'
import {LOCAL_DATA, RUNS} from '../../../lib/local-paths.mjs'
import {loadEvalTexts, norm} from '../../../strategies/cutter/eval-texts.mjs'
import {goalRules} from '../../../strategies/goal-rules/index.mjs'
import {unsafe, wordCount} from './sample.mjs'
import {candidateList, focus, gapCounts, hasPronoun, questionsOf, readRules, splitGold} from './ask-lib.mjs'

export const WORK = join(LOCAL_DATA, 'semantic-goal/train-ask'), REPORT = join(RUNS, '2026-12-08-train-ask')
const args = process.argv.slice(2), named = {}
for (let i = 0; i < args.length; i++) if (args[i].startsWith('--')) named[args[i].slice(2)] = args[++i]
const log = (...a) => console.log(new Date().toISOString().slice(11, 19), ...a)
const csvFiles = dir => !existsSync(dir) ? [] : readdirSync(dir).sort().flatMap(f => { const p = join(dir, f); return statSync(p).isDirectory() ? csvFiles(p) : f.endsWith('.csv') ? [p] : [] })
const csvRecords = file => { const [h, ...rows] = readCsv(readFileSync(file, 'utf8')); return rows.filter(r => r.length > 1).map(r => Object.fromEntries(h.map((c, i) => [c, r[i] ?? '']))) }
export const MAX_WORDS = 250

/** The inputs of semantic-goal/train and semantic-goal/eval, normalised: a line already there is no candidate. */
export function semanticGoalTexts() {
  const out = new Set()
  for (const f of [...csvFiles(SG_TRAIN), ...csvFiles(SG_EVAL)]) for (const r of csvRecords(f)) if (r.input) out.add(norm(r.input))
  return out
}
/** The analysis of one syntax line: the rules on its cut circuit, the candidates, the questions. */
export async function analyse(text, sop, {extraSyntax = null} = {}) {
  const pieces = goalRules.piecesOf(text)
  const {byPiece, missing} = splitGold(text, sop, pieces)
  const syntaxOf = t => byPiece.get(t) ?? extraSyntax?.get(t) ?? null
  const read = await readRules({context: '', input: text}, syntaxOf)
  const asked = read.pieces.length ? Math.max(...read.pieces.map((_, k) => k)) : 0
  const cands = candidateList(read.pieces, syntaxOf, {upTo: asked})
  const all = questionsOf(read, cands), f = focus(read, cands, all)
  return {read, cands, questions: f.questions, allQuestions: all.length, score: f.score, band: f.band, signals: f.signals, dropped: f.dropped, byPiece, missing, syntaxOf}
}

async function shard(part, parts, out) {
  const files = csvFiles(trainingOnly(SYNTAX_TRAIN)).filter((f, k) => k % parts === part).slice(0, named['limit-files'] ? Math.ceil(Number(named['limit-files']) / parts) : undefined)
  const ev = loadEvalTexts(), sg = semanticGoalTexts(), seen = new Set()
  const c = {rows: 0, withSop: 0, left: {eval: 0, semanticGoal: 0, unsafe: 0, long: 0, seen: 0}, failed: 0, noQuestion: 0, onlyOutsideOrCertain: 0}
  writeFileSync(out, '')
  let buf = []
  for (const file of files) {
    const folder = relative(SYNTAX_TRAIN, dirname(file))
    for (const r of csvRecords(file)) {
      c.rows++
      const text = (r.text ?? '').trim(), sop = r.sop ?? ''
      if (!text || !sop.trim()) continue
      c.withSop++
      const n = norm(text)
      if (seen.has(n)) { c.left.seen++; continue }
      seen.add(n)
      if (wordCount(text) > MAX_WORDS) { c.left.long++; continue }
      if (sg.has(n)) { c.left.semanticGoal++; continue }
      if (unsafe(text)) { c.left.unsafe++; continue }
      if (ev.excluded(text)) { c.left.eval++; continue }
      let a
      try { a = await analyse(text, sop) } catch { c.failed++; continue }
      const qs = a.questions
      if (!a.allQuestions) { c.noQuestion++; continue }
      if (!qs.length) { c.onlyOutsideOrCertain++; continue }
      const kinds = {}
      for (const x of qs) { const k = x.chosen ? 'bound' : x.kind; kinds[k] = (kinds[k] ?? 0) + 1 }
      buf.push(JSON.stringify({text, folder, accepted_by: r.accepted_by ?? '', words: wordCount(text), pieces: a.read.pieces.length, long: a.read.pieces.length > 1,
        unread: a.read.unread.length, pronoun: hasPronoun(text), gaps: gapCounts(a.read.goals), questions: kinds, score: a.score, band: a.band, signals: a.signals, dropped: a.dropped}))
      if (buf.length >= 500) { appendFileSync(out, buf.join('\n') + '\n'); buf = [] }
    }
  }
  if (buf.length) appendFileSync(out, buf.join('\n') + '\n')
  writeFileSync(out + '.counts.json', JSON.stringify(c))
}

async function main() {
  const shards = Number(named.shards ?? 8), parts = join(WORK, 'select-parts')
  mkdirSync(parts, {recursive: true})
  const t0 = Date.now()
  await Promise.all(Array.from({length: shards}, (_, i) => new Promise((ok, no) => {
    const child = spawn(process.execPath, ['--max-old-space-size=6000', process.argv[1], '--part', `${i}/${shards}`, ...(named['limit-files'] ? ['--limit-files', named['limit-files']] : [])], {stdio: ['ignore', 'inherit', 'inherit']})
    child.on('exit', code => code === 0 ? ok() : no(Error(`shard ${i} ended with ${code}`)))
  })))
  const lines = [], counts = {rows: 0, withSop: 0, left: {}, failed: 0, noQuestion: 0, onlyOutsideOrCertain: 0}
  for (let i = 0; i < shards; i++) {
    const f = join(parts, `part-${i}.jsonl`)
    lines.push(...readFileSync(f, 'utf8').split('\n').filter(Boolean))
    const c = JSON.parse(readFileSync(f + '.counts.json', 'utf8'))
    counts.rows += c.rows; counts.withSop += c.withSop; counts.failed += c.failed; counts.noQuestion += c.noQuestion; counts.onlyOutsideOrCertain += c.onlyOutsideOrCertain
    for (const [k, v] of Object.entries(c.left)) counts.left[k] = (counts.left[k] ?? 0) + v
  }
  // a text kept by two shards (the same text in two files): once
  const uniq = new Map()
  for (const l of lines) { const r = JSON.parse(l); const k = norm(r.text); if (!uniq.has(k)) uniq.set(k, r) }
  const rows = [...uniq.values()]
  mkdirSync(WORK, {recursive: true})
  writeFileSync(join(WORK, 'candidates.jsonl'), rows.map(r => JSON.stringify(r)).join('\n') + '\n')
  rmSync(parts, {recursive: true, force: true})
  const sum = (list, f) => list.reduce((o, r) => { for (const [k, v] of Object.entries(f(r))) o[k] = (o[k] ?? 0) + v; return o }, {})
  const side = list => ({lines: list.length, withPronoun: list.filter(r => r.pronoun).length, withUnreadSentence: list.filter(r => r.unread).length,
    linesByGap: sum(list, r => Object.fromEntries(Object.keys(r.gaps).map(k => [k, 1]))), gaps: sum(list, r => r.gaps),
    linesByQuestion: sum(list, r => Object.fromEntries(Object.keys(r.questions).map(k => [k, 1]))), questions: sum(list, r => r.questions),
    linesWithGapQuestions: list.filter(r => Object.keys(r.questions).some(k => k !== 'bound')).length,
    byBand: Object.fromEntries(['high', 'middle', 'low'].map(b => { const l = list.filter(r => r.band === b), q = l.reduce((s, r) => s + Object.values(r.questions).reduce((a, n) => a + n, 0), 0)
      return [b, {lines: l.length, questions: q, questionsPerLine: l.length ? +(q / l.length).toFixed(2) : 0}] })),
    signals: sum(list, r => r.signals), dropped: sum(list, r => r.dropped),
    questionsPerLine: list.length ? +(list.reduce((s, r) => s + Object.values(r.questions).reduce((a, n) => a + n, 0), 0) / list.length).toFixed(2) : 0})
  const bySource = {}
  for (const r of rows) { const s = r.folder.split('/').slice(0, 2).join('/'); bySource[s] = (bySource[s] ?? 0) + 1 }
  const res = {when: new Date().toISOString(), seconds: +((Date.now() - t0) / 1000).toFixed(1), scanned: counts, candidates: rows.length,
    short: side(rows.filter(r => !r.long)), long: side(rows.filter(r => r.long)), bySource}
  mkdirSync(REPORT, {recursive: true})
  writeFileSync(join(REPORT, 'candidates.json'), JSON.stringify(res, null, 1) + '\n')
  log(JSON.stringify(res, null, 1))
}

if (import.meta.url === `file://${process.argv[1]}`) {
  if (named.part) { const [i, n] = named.part.split('/').map(Number); await shard(i, n, join(WORK, 'select-parts', `part-${i}.jsonl`)) }
  else await main()
  process.exit(0)
}
