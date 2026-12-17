// Smoke-test the public API with no locally installed resources.
import {createHash} from 'node:crypto'
import {readFileSync, mkdtempSync, rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import assert from 'node:assert/strict'

for (const line of readFileSync('models/release/SHA256SUMS', 'utf8').trim().split('\n')) {
  const [expected, file] = line.split('  ')
  assert.equal(createHash('sha256').update(readFileSync(file)).digest('hex'), expected, file)
}
const empty = mkdtempSync(join(tmpdir(), 'nlu-release-'))
try {
  for (const key of Object.keys(process.env)) {
    if (/^SOP_NLU_.*_MODEL$/.test(key) || key === 'SOP_STATIONS') delete process.env[key]
  }
  process.env.SOP_NLU_LOCAL_DATA = join(empty, 'data')
  process.env.SOP_NLU_RUNS = join(empty, 'runs')
  process.env.XDG_CACHE_HOME = join(empty, 'cache')
  const {exclusionSet} = await import('../lib/reader-exclusions.mjs')
  for (const rule of ['exact','normalized']) assert.ok(exclusionSet(rule).size>0)
  const {createReader} = await import('soplang-nlu')
  for (const name of ['rvss', 'brainvss']) {
    const strategy = (await import('soplang-nlu/strategies/' + name))[name]
    const reader = await createReader({strategy})
    try {
      const {candidates, error} = await reader.propose('Could you tell me where the bus stops?')
      assert.ok(candidates[0]?.check.valid, error ?? name)
      console.log(name, 'OK')
    } finally { await reader.close() }
  }
} finally { rmSync(empty, {recursive: true, force: true}) }
