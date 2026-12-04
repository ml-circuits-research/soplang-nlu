// Builds the inputs of official benchmark v3 (run once; the result is frozen in this folder).
//   node build.mjs
// NLU part: the 1,600 NLU messages of v2 (../2026-12-04-official-2/sample.json.gz), written to nlu.csv (n, text, id).
// REAL part: the 1,600 held-out real turns of v2 (../2026-12-04-official-2/real/sample.jsonl), each cut into pieces by
// readerInput(text, {segments: true}) of lib/syntax.mjs. A piece is text.slice(start, end).trim(). Literal segments
// (passages the cutter keeps verbatim, such as code) and pieces with no words are left out and counted. A turn keeps at
// most 12 pieces: all of them when it has 12 or fewer, otherwise 12 chosen by a seeded shuffle (seed 3), kept in text
// order. Written to pieces.csv (n, text, source, turn, index, pieces, capped) and build.json (the counts).
// read.csv holds every distinct text of both parts once (n, text): the readers read it.
import {writeFileSync} from 'node:fs'
import {dirname, join} from 'node:path'
import {fileURLToPath} from 'node:url'
import {readerInput, wordsOf} from '../../lib/syntax.mjs'
import {readJsonl, readSample, writeCsv} from '../../tests/benchmark/syntax/lib.mjs'
const here = dirname(fileURLToPath(import.meta.url)), v2 = join(here, '../2026-12-04-official-2')
const CAP = 12, SEED = 3
// mulberry32: a small seeded random number generator, so the choice of pieces can be made again
function random(seed) { return () => { seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296 } }
const nlu = readSample(join(v2, 'sample.json.gz'))
writeFileSync(join(here, 'nlu.csv'), writeCsv(['n', 'text', 'id'], nlu.map((r, k) => [k + 1, r.text, r.id])))
const turns = readJsonl(join(v2, 'real/sample.jsonl')), next = random(SEED)
const rows = [], counts = {turns: turns.length, literal: 0, noWords: 0, pieces: 0, kept: 0, cappedTurns: 0, turnsWithoutPieces: 0}
for (const turn of turns) {
  const all = []
  for (const s of readerInput(turn.text, {segments: true}).segments) {
    const text = turn.text.slice(s.start, s.end).trim()
    if (s.literal) { counts.literal++; continue }
    if (!wordsOf(text).length) { counts.noWords++; continue }
    all.push(text)
  }
  counts.pieces += all.length
  if (!all.length) counts.turnsWithoutPieces++
  let keep = all.map((_, i) => i)
  if (all.length > CAP) {
    counts.cappedTurns++
    for (let i = keep.length - 1; i > 0; i--) { const j = Math.floor(next() * (i + 1)); [keep[i], keep[j]] = [keep[j], keep[i]] }
    keep = keep.slice(0, CAP).sort((a, b) => a - b)
  }
  for (const i of keep) rows.push([rows.length + 1, all[i], turn.source, turn.id, i + 1, all.length, all.length > CAP ? 1 : 0])
}
counts.kept = rows.length
counts.distinctKept = new Set(rows.map(r => r[1])).size
// read.csv: every distinct text of both parts, the input of the readers (a reading is found again by its text)
const texts = [...new Set([...nlu.map(r => r.text), ...rows.map(r => r[1])])]
counts.distinctRead = texts.length
writeFileSync(join(here, 'read.csv'), writeCsv(['n', 'text'], texts.map((t, k) => [k + 1, t])))
writeFileSync(join(here, 'pieces.csv'), writeCsv(['n', 'text', 'source', 'turn', 'index', 'pieces', 'capped'], rows))
writeFileSync(join(here, 'build.json'), JSON.stringify({cap: CAP, seed: SEED, ...counts}, null, 1) + '\n')
console.log(JSON.stringify(counts))
