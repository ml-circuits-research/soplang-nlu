// Read each complete turn through the library. Optional selection uses exact prompt digests.
import {appendFileSync, existsSync, readFileSync} from 'node:fs'
import {createReader} from '../../lib/index.mjs'

const [name, output, budget = '3', selection = 'all', shard = '0/1'] = process.argv.slice(2)
if (!['brainvss','spacy','rvss'].includes(name) || !output) throw Error('Expected reader and output path')
if (process.env.CUDA_VISIBLE_DEVICES !== '') throw Error('Set CUDA_VISIBLE_DEVICES="" for this CPU benchmark')
const { [name]: strategy } = await import('../../strategies/' + name + '/index.mjs')
const jsonLines = path => readFileSync(path, 'utf8').split('\n').filter(Boolean).map(JSON.parse)
const done = new Set(existsSync(output) ? jsonLines(output).map(row => row.key) : [])
const selectedKeys = selection.startsWith('@') ? new Set(jsonLines(selection.slice(1)).map(r => r.key)) : null
const [index, total] = shard.split('/').map(Number)
if (!Number.isSafeInteger(total) || !Number.isSafeInteger(index) || index < 0 || index >= total) throw Error('Invalid shard')
const reader = await createReader({strategy, readings: Number(budget), device: 'cpu', timeoutMs: 1800000})
try {
  for (const row of jsonLines(new URL('./prompts.jsonl', import.meta.url))) {
    if (parseInt(row.key.slice(0, 8), 16) % total !== index) continue
    if (done.has(row.key)) continue
    if (selection === 'missing' && !row.upstream) continue
    if (selectedKeys && !selectedKeys.has(row.key)) continue
    if (!selectedKeys && !['all','missing'].includes(selection) && !selection.split(',').includes(row.pool)) continue
    const {candidates, error, rejected} = await reader.propose(row.text)
    if (error && /worker exited|timed out|another request/i.test(error)) throw Error(error)
    appendFileSync(output, JSON.stringify({key: row.key, readings: candidates.map(c => c.sop), error,
      ...(rejected?.length ? {findings: rejected.flatMap(c => c.check.findings.map(f => f.code))} : {})}) + '\n')
  }
} finally { await reader.close() }
