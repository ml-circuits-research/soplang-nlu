// Read the parts of the sessions of sessions.mjs with the spaCy syntax reader (CPU, one process) and write their circuits to
// session-syntax.sop beside this file: the syntax the unit tests and tests/benchmark/semantic-goal/seed.mjs use, so
// that they need no reader. Run again when the seed or the way the session cuts a text into parts changes:
//   node tests/fixtures/semantic-goal/read-session-syntax.mjs
import {writeFileSync} from 'node:fs'
import {homedir} from 'node:os'
import {join} from 'node:path'
import {sessions} from './sessions.mjs'
import {piecesOf} from '../../../strategies/goal-rules/pieces.mjs'
import {readerInput} from '../../../lib/syntax.mjs'

const trf = join(homedir(), 'models/sop-nlu-trf')
Object.assign(process.env, {CUDA_VISIBLE_DEVICES: '', OMP_NUM_THREADS: '1', OPENBLAS_NUM_THREADS: '1', MKL_NUM_THREADS: '1',
  SOP_STATIONS: 'webmeet-2026-11-27', SOP_NLU_SYNTAX_PYTHON: join(trf, 'python-trf-one'),
  SOP_NLU_SYNTAX_MODEL: join(trf, 'venv/lib/python3.12/site-packages/en_core_web_trf/en_core_web_trf-3.8.0')})
const {createReader} = await import('../../../lib/index.mjs')
const {spacy} = await import('../../../strategies/spacy/index.mjs')

// Every part the session will send to the reader, and, to spare a second reading, every segment of the whole text.
const parts = new Set()
for (const {text} of Object.values(sessions).flat()) {
  for (const piece of piecesOf(text)) if (!piece.attachment) parts.add(piece.text)
  for (const {start, end} of readerInput(text, {segments: true}).segments) parts.add(text.slice(start, end).trim())
}
const reader = await createReader({strategy: spacy, device: 'cpu', timeoutMs: 600000})
const blocks = ['# The syntax circuit of every part of the invented sessions of sessions.mjs, as the spaCy',
  '# reader (strategies/spacy, en_core_web_trf, CPU) wrote it. Written by read-session-syntax.mjs; each block starts with "> "',
  '# and the part\'s text. A part the reader could not read has no wires.', '']
try {
  for (const text of parts) {
    const {candidates = []} = await reader.propose(text)
    blocks.push('> ' + text, candidates[0]?.sop ?? '', '')
  }
} finally { await reader.close() }
writeFileSync(new URL('./session-syntax.sop', import.meta.url), blocks.join('\n'))
console.log(`${parts.size} parts written`)
