// Builds webmeet-dataset/legacy/rephrasing/: one JSONL row per text with its words, the cut (pieces and joints), the
// attachments, the standalone forms of the pieces and the writer, split train/dev/test by source turn id (80/10/10 by a
// hash of the id, so no turn is in two splits). Only answers that pass the code check are kept (every word in exactly
// one piece or joint, a valid joint and gap, each attach answer names a word of another piece).
//   node strategies/cutter/build-dataset.mjs <out dir> <gen dir> <pool.jsonl>:<writer file>:<writer> ...
//   e.g. ... $SOP_NLU_LOCAL_DATA/cutter/gen pool.jsonl:qwen:qwen4-35b-a3b pool-d.jsonl:deepseek:deepseek-flash
// Standalone forms are read from <gen dir>/standalone-<writer file>.jsonl when present.
import {writeFileSync, existsSync, mkdirSync} from 'node:fs'
import {join} from 'node:path'
import {createHash} from 'node:crypto'
import {readCut, pieceText, checkCut} from '../cut-then-read/core.mjs'
import {readJsonl} from '../qa-formaliser/lib.mjs'
import {wordsOf} from '../../lib/syntax.mjs'
import {formText, editsOf} from './standalone.mjs'

export const splitOf = id => { const h = parseInt(createHash('sha256').update(id).digest('hex').slice(0, 8), 16) % 10; return h === 0 ? 'test' : h === 1 ? 'dev' : 'train' }

/** A dataset row from a text and one writer's answer, or null when the answer fails the code check. */
export function rowOf(r, ans, writer, forms = {}) {
  if (!ans?.cut) return null
  const pieces = readCut(ans.cut)
  if (checkCut(r.text, pieces).length) return null
  const w = wordsOf(r.text)
  return {
    id: r.id, text: r.text, words: w.map(v => v.text), spans: w.map(v => [v.start, v.end]),
    pieces: pieces.map(p => ({id: p.id, kind: p.kind, joint: p.joint, words: p.words, text: p.kind === 'literal' ? null : pieceText(r.text, p).text,
      ...(forms[p.id] ? {standalone: formText(forms[p.id]).text, standalone_marked: forms[p.id], edits: editsOf(r.text, p, forms[p.id])} : {standalone: null})})),
    joints: pieces.filter(p => p.joint.length).map(p => ({piece: p.id, words: p.joint, text: p.joint.map(i => w[i - 1].text).join(' ')})),
    attachments: ans.attach ?? {}, writer,
    source: r.source, source_id: r.source_id, turn: r.turn, segment_row: r.row, licence: r.licence, bucket: r.bucket,
  }
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const [outDir, dir, ...specs] = process.argv.slice(2)
  const out = {train: [], dev: [], test: []}, counts = {}
  for (const spec of specs) {
    const [poolFile, file, writer] = spec.split(':')
    const ans = new Map(readJsonl(join(dir, `${file}.jsonl`)).map(o => [o.id, o]))
    const sf = join(dir, `standalone-${file}.jsonl`), forms = existsSync(sf) ? new Map(readJsonl(sf).map(o => [o.id, o.forms])) : new Map()
    counts[file] = {writer, texts: 0, kept: 0, forms: 0}
    for (const r of readJsonl(poolFile)) {
      if (!ans.has(r.id)) continue
      counts[file].texts++
      const row = rowOf(r, ans.get(r.id), writer, forms.get(r.id) ?? {})
      if (!row) continue
      counts[file].kept++; counts[file].forms += row.pieces.filter(p => p.standalone).length
      out[splitOf(r.source_id)].push(row)
    }
  }
  mkdirSync(outDir, {recursive: true})
  for (const [k, rows] of Object.entries(out)) writeFileSync(join(outDir, `${k}.jsonl`), rows.map(o => JSON.stringify(o)).join('\n') + '\n')
  const turns = k => new Set(out[k].map(r => r.source_id))
  const overlap = [...turns('train')].filter(t => turns('dev').has(t) || turns('test').has(t)).length + [...turns('dev')].filter(t => turns('test').has(t)).length
  console.log(`rephrasing: train ${out.train.length}, dev ${out.dev.length}, test ${out.test.length}; turns shared between splits ${overlap}; by writer ${JSON.stringify(counts)}`)
}
