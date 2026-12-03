// One of three CPU workers. Preserve the installed reader's published first reading.
import {readFileSync, openSync, writeSync, closeSync} from 'node:fs'
import {join} from 'node:path'
import {createReader} from '../../../../lib/index.mjs'
import {brainvss, circuitOf} from '../../../../strategies/brainvss/index.mjs'
import {normalForm} from '../lib.mjs'

const [out, shard] = process.argv.slice(2)
process.env.CUDA_VISIBLE_DEVICES = ''
const rows = readFileSync(join(out, 'sample.jsonl'), 'utf8').trimEnd().split('\n')
const fd = openSync(join(out, 'probe-' + shard + '.jsonl'), 'wx')
const reader = await createReader({strategy: brainvss, device: 'cpu', readings: 3})
try {
  for (let i = Number(shard); i < rows.length; i += 3) {
    const {moves, ...row} = JSON.parse(rows[i])
    const gold = circuitOf(row.text, moves)
    const goldCore = normalForm(row.text, gold.sop)?.core
    if (!goldCore) throw Error('Invalid training moves at sample row ' + i)
    const result = await reader.propose(row.text)
    const first = result.candidates[0]?.sop ?? null
    const exact = goldCore === normalForm(row.text, first)?.core
    writeSync(fd, JSON.stringify({...row, gold: gold.sop, first, exact, error: result.error}) + '\n')
  }
} finally {
  await reader.close()
  closeSync(fd)
}
