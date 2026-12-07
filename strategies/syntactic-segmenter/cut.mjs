// The clause cut of syntacticSegmenter's cut head, in the tiny cutter's answer format ({id, cut: [lines], attach,
// words_read}; strategies/cutter/model.py predict), so the long-text chain (strategies/cutter/e2e.mjs, cut-rows.mjs) can
// use it in place of the tiny cutter (--segmenter=<dir>). The input is the reader's (lib/syntax.mjs readerInput: words
// and gap atoms); the head outputs are decoded and repaired by the tiny cutter's own decode (segmenter.py cut_of).
//   node strategies/syntactic-segmenter/cut.mjs <rows.jsonl: {id, text}> <out.jsonl> [--ckpt=$SOP_NLU_LOCAL_DATA/syntactic-segmenter/f0] [--device=cpu]
import {writeFileSync, readFileSync, mkdirSync} from 'node:fs'
import {join, dirname} from 'node:path'
import {homedir} from 'node:os'
import {spawnSync} from 'node:child_process'
import {readerInput} from '../../lib/syntax.mjs'
import {LOCAL_DATA} from '../../lib/local-paths.mjs'

const nlu = join(import.meta.dirname, '../..')
export const defaultCkpt = join(LOCAL_DATA, 'syntactic-segmenter/f0')

/** rows [{id, text}] -> cut answers [{id, cut, attach, words_read}]; work files go to workDir. */
export function segmenterCut(rows, workDir, {ckpt = defaultCkpt, device = 'cpu', py = join(homedir(), 'nlp-venv/bin/python')} = {}) {
  mkdirSync(workDir, {recursive: true})
  const input = join(workDir, 'segmenter-input.jsonl'), output = join(workDir, 'segmenter-cut.jsonl')
  writeFileSync(input, rows.map(r => { const x = readerInput(r.text); return JSON.stringify({id: r.id, words: x.words, gaps: x.gaps.map(g => g.slice(0, 3))}) }).join('\n') + '\n')
  const run = spawnSync(py, [join(import.meta.dirname, 'segmenter.py'), 'predict-cut', '--ckpt', ckpt, '--input', input, '--output', output, '--device', device, '--threads', '4'],
    {encoding: 'utf8', env: {...process.env, ...(device === 'cpu' ? {CUDA_VISIBLE_DEVICES: ''} : {})}, maxBuffer: 1 << 28})
  if (run.status) throw new Error('segmenter predict-cut failed: ' + run.stderr.slice(-2000))
  return {answers: readFileSync(output, 'utf8').split('\n').filter(Boolean).map(l => JSON.parse(l)), output, log: run.stdout.trim()}
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const args = process.argv.slice(2), opt = (n, d) => args.find(a => a.startsWith(`--${n}=`))?.split('=').slice(1).join('=') ?? d
  const [rowsFile, out] = args.filter(a => !a.startsWith('--'))
  const rows = readFileSync(rowsFile, 'utf8').split('\n').filter(Boolean).map(l => JSON.parse(l))
  const r = segmenterCut(rows, join(dirname(out), 'segmenter-work'), {ckpt: opt('ckpt', defaultCkpt), device: opt('device', 'cpu')})
  writeFileSync(out, r.answers.map(o => JSON.stringify(o)).join('\n') + '\n')
  console.log(r.log)
}
