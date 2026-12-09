// Owner decision 2026-12-08: once the fresh evaluation pool exists (webmeet-dataset/semantic-goal/eval/fresh/, texts that
// never reached any of our data), the rows of the OLD semantic-goal eval pool that hold something validated become
// training data, and their texts leave the syntax official benchmark pool for the syntax training side.
//
// Semantic-goal layer (semantic-goal/eval/<source>/, eval/fresh/ untouched):
//   - a row with a label (goal1 … goalN) or a non-empty `accepted_goals` moves to semantic-goal/train/<source>/ (new
//     files after the last one, at most 100 rows a file), with every column it had, plus `written_by` and `accepted_by`
//     from its judging history:
//       benchmark-1 rows: written_by `claude-opus (benchmark-1, 2026-12-04)`, accepted_by `codex-gpt-6.2-sol`; their
//       accepted_goals stay in that column;
//       the other rows (only accepted_goals): the goal columns get the accepted circuits, one per goal head (type and
//       concept of the goal wire; the last published, i.e. the newest, when several share a head: earlier rule versions
//       wrote variants of the same goal), and the whole list stays in `accepted_goals`; written_by `goal-rules (official
//       semantic-goal runs)`, plus `claude-opus-5-5 (rewrite)` when the column `unresolved` records a rewrite or fix;
//       accepted_by: the judges of the accepted verdicts of these circuits in the store (semantic-goal/verdicts/);
//   - a row with nothing validated stays in eval/<source>/ (an open case of the old pool, `--pool old`).
// Syntax layer:
//   - every real turn of syntax/eval/real-turns/sample.jsonl whose text is the input of a moved row leaves that file;
//   - its pieces (readerInput segments as run-v4.mjs cuts them, literal blocks left out) with an accepted reading in the
//     verdict store (syntax/verdicts/: the judgment that counts for each reading) become rows of
//     syntax/train/general/real-turns-from-eval/<source>/NNNN.csv (text, sop, sop2, sop3, source, accepted_by = judge),
//     with sources.jsonl (row, source, source_id, turn, piece); a piece that is already a training text is left out (a
//     message appears once in syntax/train/).
//   node tools/eval-to-train.mjs [--write]          counts only, unless --write
import {copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync} from 'node:fs'
import {basename, dirname, join, relative} from 'node:path'
import {readCsv, writeCsv} from '../tests/benchmark/syntax/lib.mjs'
import {coreOf, readerInput, wordsOf} from '../lib/syntax.mjs'
import {readCache, newestIndex} from '../lib/verdict-cache.mjs'
import {readJudged} from '../tests/benchmark/semantic-goal/judged-store.mjs'
import {goalCore} from '../lib/semantic-goal.mjs'
import {DATASET, REAL_TURNS, SG_EVAL, SG_TRAIN, SYNTAX_TRAIN, SYNTAX_VERDICTS} from '../lib/dataset-paths.mjs'

const write = process.argv.includes('--write')
const csvFiles = dir => !existsSync(dir) ? [] : readdirSync(dir).sort().flatMap(f => { const p = join(dir, f); return statSync(p).isDirectory() ? csvFiles(p) : f.endsWith('.csv') ? [p] : [] })
const table = f => { const [header, ...rows] = readCsv(readFileSync(f, 'utf8')); return {header, rows: rows.filter(r => r.length > 1)} }
const counts = {sg: {moved: {}, stayed: {}, movedByOrigin: {}, stayedByOrigin: {}, filesWritten: 0}, syntax: {}}
const bump = (o, k, n = 1) => { o[k] = (o[k] ?? 0) + n }

// ---- the judges of the accepted goal verdicts, by (context, input, core)
const safeCore = sop => { try { return goalCore(sop) } catch { return sop } }
const judges = new Map()
for (const r of readJudged({kind: 'goal'})) {
  if (r.verdict !== 'accepted') continue
  const k = JSON.stringify([r.context ?? '', r.input, r.core ?? safeCore(r.sop)]), name = r.appeal ? `${r.judge ?? 'deepseek'} (appeal)` : r.judge ?? 'unknown'
  if (!judges.has(k)) judges.set(k, new Set())
  judges.get(k).add(name.replace(/ \(local llama\.cpp.*\)$/u, ' (local, wire by wire)'))
}
const headOf = sop => { const first = sop.split('\n')[0], type = first.split(/\s+/u)[1] ?? '', c = /concept="([^"]*)"/u.exec(first); return type + '\0' + (c?.[1] ?? '') }

// ---- semantic-goal: which rows move
const moved = new Map()   // source -> [{cells}]
const movedInputs = new Set()
const evalFiles = csvFiles(SG_EVAL).filter(f => !['fresh', 'gold'].includes(relative(SG_EVAL, f).split(/[\\/]/u)[0]))   // the fixed gold (eval/gold/) never moves
const keepByFile = new Map()
for (const f of evalFiles) {
  const t = table(f), at = n => t.header.indexOf(n), source = basename(dirname(f)), keep = []
  for (const row of t.rows) {
    const cell = n => at(n) >= 0 ? row[at(n)] ?? '' : ''
    const goals = t.header.map((h, i) => /^goal\d+$/u.test(h) && row[i]?.trim() ? row[i] : null).filter(Boolean)
    const accepted = cell('accepted_goals') ? JSON.parse(cell('accepted_goals')) : []
    const origin = cell('origin')
    if (!goals.length && !accepted.length) { keep.push(row); bump(counts.sg.stayed, source); bump(counts.sg.stayedByOrigin, origin); continue }
    const out = Object.fromEntries(t.header.map((h, i) => [h, row[i] ?? '']))
    if (goals.length) {
      out.written_by = 'claude-opus (benchmark-1, 2026-12-04)'
      out.accepted_by = 'codex-gpt-6.2-sol'
    } else {
      const byHead = new Map()
      for (const sop of accepted) byHead.set(headOf(sop), sop)   // the last published wins
      ;[...byHead.values()].forEach((sop, i) => { out[`goal${i + 1}`] = sop })
      const un = cell('unresolved') ? JSON.parse(cell('unresolved')) : {}
      const rewritten = Object.values(un).some(v => v && typeof v === 'object' && (v.rewritten || v.fixed))
      out.written_by = 'goal-rules (official semantic-goal runs)' + (rewritten ? '; claude-opus-5-5 (rewrite)' : '')
      const names = new Set()
      for (const sop of accepted) for (const n of judges.get(JSON.stringify([out.context ?? '', out.input, safeCore(sop)])) ?? []) names.add(n)
      out.accepted_by = [...names].sort().join('; ') || 'qwen4-35b-a3b (local, wire by wire)'
    }
    if (!moved.has(source)) moved.set(source, [])
    moved.get(source).push(out)
    movedInputs.add(out.input)
    bump(counts.sg.moved, source); bump(counts.sg.movedByOrigin, origin)
  }
  keepByFile.set(f, {t, keep})
}
// a moved input that is already a training input is not written twice
const trainInputs = new Set(csvFiles(SG_TRAIN).flatMap(f => { const t = table(f), i = t.header.indexOf('input'); return i < 0 ? [] : t.rows.map(r => r[i]) }))
counts.sg.alreadyTraining = [...movedInputs].filter(x => trainInputs.has(x)).length

if (write) {
  for (const [source, rows] of moved) {
    const fresh = rows.filter(r => !trainInputs.has(r.input))
    const dir = join(SG_TRAIN, source)
    mkdirSync(dir, {recursive: true})
    for (const f of ['ATTRIBUTION.md', 'LICENSE']) {
      const from = [join(SG_EVAL, source, f), join(dirname(REAL_TURNS), 'sources', source.replace(/-transfer$/u, ''), f)].find(existsSync)
      if (from && !existsSync(join(dir, f))) copyFileSync(from, join(dir, f))
    }
    const maxGoal = Math.max(...fresh.map(r => Math.max(0, ...Object.keys(r).filter(k => /^goal\d+$/u.test(k) && r[k]).map(k => Number(k.slice(4))))))
    const header = ['context', 'input', ...Array.from({length: maxGoal}, (_, i) => `goal${i + 1}`), 'written_by', 'accepted_by', 'source_id', 'origin', 'converted', 'typed', 'typed_note', 'accepted_goals', 'unresolved']
    let n = Math.max(0, ...readdirSync(dir).filter(f => /^\d{4}\.csv$/u.test(f)).map(f => Number(f.slice(0, 4))))
    for (let i = 0; i < fresh.length; i += 100) {
      writeFileSync(join(dir, String(++n).padStart(4, '0') + '.csv'), writeCsv(header, fresh.slice(i, i + 100).map(r => header.map(h => r[h] ?? '')), '\n'))
      counts.sg.filesWritten++
    }
  }
  for (const [f, {t, keep}] of keepByFile) {
    if (keep.length === t.rows.length) continue
    if (keep.length) writeFileSync(f, writeCsv(t.header, keep, '\n')); else rmSync(f)
  }
}

// ---- syntax: the real turns of the moved texts leave the benchmark pool, their accepted pieces go to training
const lines = readFileSync(REAL_TURNS, 'utf8').split('\n').filter(Boolean), stay = [], leave = []
for (const l of lines) (movedInputs.has(JSON.parse(l).text) ? leave : stay).push(l)
counts.syntax.turnsBefore = lines.length; counts.syntax.turnsMoved = leave.length; counts.syntax.turnsLeft = stay.length
const turns = leave.map(l => JSON.parse(l))
counts.syntax.turnsMovedBySource = turns.reduce((o, t) => (bump(o, t.source), o), {})
const pieces = []
for (const turn of turns) {
  let k = 0
  for (const s of readerInput(turn.text, {segments: true}).segments) {
    const text = turn.text.slice(s.start, s.end).trim()
    if (s.literal || !wordsOf(text).length) continue
    pieces.push({text, turn, index: ++k})
  }
}
counts.syntax.pieces = pieces.length
const trainTexts = new Set()
for (const f of csvFiles(SYNTAX_TRAIN)) { const t = table(f), i = t.header.indexOf('text'); if (i >= 0) for (const r of t.rows) trainTexts.add(r[i]) }
const store = new Map()
readCache(SYNTAX_VERDICTS, {texts: new Set(pieces.map(p => p.text)), visit: line => store.set(line.text, line)})
const rowsBySource = new Map(), seen = new Set()
for (const p of pieces) {
  if (seen.has(p.text)) { bump(counts.syntax, 'piecesRepeated'); continue }
  seen.add(p.text)
  if (trainTexts.has(p.text)) { bump(counts.syntax, 'piecesAlreadyTraining'); continue }
  const line = store.get(p.text)
  const byCore = new Map()
  for (const j of line?.judgments ?? []) { let core; try { core = coreOf(p.text, j.sop) } catch { continue } if (!byCore.has(core)) byCore.set(core, []); byCore.get(core).push(j) }
  const ok = [...byCore.values()].map(js => js[newestIndex(js)]).filter(j => j.verdict === 'accepted').sort((a, b) => (b.date ?? '').localeCompare(a.date ?? ''))
  if (!ok.length) { bump(counts.syntax, line ? 'piecesNoAcceptedReading' : 'piecesNeverJudged'); continue }
  const source = p.turn.source
  if (!rowsBySource.has(source)) rowsBySource.set(source, [])
  rowsBySource.get(source).push({p, ok: ok.slice(0, 3)})
  bump(counts.syntax, 'piecesWithAcceptedReading')
}
if (write) {
  writeFileSync(REAL_TURNS, stay.join('\n') + '\n')
  const root = join(SYNTAX_TRAIN, 'general', 'real-turns-from-eval'), sources = []
  for (const [source, rows] of [...rowsBySource].sort()) {
    const dir = join(root, source)
    mkdirSync(dir, {recursive: true})
    for (const f of ['ATTRIBUTION.md', 'LICENSE']) { const from = join(dirname(REAL_TURNS), 'sources', source.replace(/-transfer$/u, ''), f); if (existsSync(from)) copyFileSync(from, join(dir, f)) }
    for (let i = 0; i < rows.length; i += 100) {
      const name = String(i / 100 + 1).padStart(4, '0') + '.csv', part = rows.slice(i, i + 100)
      writeFileSync(join(dir, name), writeCsv(['text', 'sop', 'sop2', 'sop3', 'source', 'accepted_by'], part.map(({p, ok}) => [p.text, ok[0].sop, ok[1]?.sop ?? '', ok[2]?.sop ?? '', ok[0].source ?? 'unrecorded', 'judge']), '\n'))
      part.forEach(({p}, k) => sources.push(JSON.stringify({row: `${source}/${name}#${k + 1}`, source, source_id: p.turn.source_id, turn: p.turn.id, piece: p.index})))
    }
  }
  writeFileSync(join(root, 'sources.jsonl'), sources.join('\n') + '\n')
}
console.log(JSON.stringify(counts, null, 1))
if (!write) console.log('(counts only; --write to write)')
