import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {existsSync} from 'node:fs'
import {homedir} from 'node:os'
import {join, resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
import {rvss as native} from '../../strategies/rvss/index.mjs'
import {loadRvssModel, rvss} from './index.mjs'
import {inputs, lengthProbes} from './fixtures.mjs'
import {frozenPanel} from '../evaluation/decision-panel.mjs'

const [baselineCheckout, archive, repeats = '5', profile] = process.argv.slice(2)
const rounds = Number(repeats)
if (!baselineCheckout || !archive || !Number.isSafeInteger(rounds) || rounds < 1 || (profile !== undefined && !['--lengths', '--panel'].includes(profile))) {
  throw Error('Usage: node portableLib/rvss/benchmark.mjs <baseline checkout> <rvss.zip> [repeats] [--lengths|--panel]')
}
const baseline = await import(pathToFileURL(resolve(baselineCheckout, 'portableLib/rvss/index.mjs')))
const venv = join(homedir(), 'nlp-venv/bin/python')
const python = process.env.SOP_NLU_RVSS_PYTHON ?? (existsSync(venv) ? venv : 'python3')
const bytes = await readFile(archive)
const model = await loadRvssModel(bytes)

const readers = {
  native: await native.open({python, device: 'cpu', readings: 3}),
  baseline: await baseline.rvss.open({model, readings: 3}),
  current: await rvss.open({model, readings: 3}),
}
const variants = Object.keys(readers)
const expected = new Map()
const probes = profile === '--panel' ? {
  frozen: (await frozenPanel(resolve(process.env.SOP_NLU_PARITY_DATASET ?? join(import.meta.dirname, '../../../webmeet-dataset'))))
    .rows.map(row => row.text),
} : profile === '--lengths' ? lengthProbes : {parity: inputs}
const timings = Object.fromEntries(Object.keys(probes).map(group => [group, []]))
try {
  for (const text of Object.values(probes).flat()) {
    const reference = await readers.native.analyse(text)
    assert.equal(reference.error, undefined, text)
    expected.set(text, reference.analyses)
    for (const name of variants.slice(1)) {
      const warmup = await readers[name].analyse(text)
      assert.deepEqual(warmup.analyses, reference.analyses, text)
    }
  }
  for (let round = 0; round < rounds; round++) {
    for (const [group, texts] of Object.entries(probes)) {
      for (const [i, text] of texts.entries()) {
        const offset = (round + i) % variants.length
        const paired = {}
        for (const name of [...variants.slice(offset), ...variants.slice(0, offset)]) {
          const start = performance.now()
          const result = await readers[name].analyse(text)
          paired[name] = performance.now() - start
          assert.deepEqual(result.analyses, expected.get(text), name + ': ' + text)
        }
        timings[group].push(paired)
      }
    }
  }
} finally {
  await Promise.all(Object.values(readers).map(reader => reader.close()))
}
const median = values => {
  const sorted = [...values].sort((a, b) => a - b), mid = Math.floor(sorted.length / 2)
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2
}
if (profile === '--lengths') timings.all = Object.values(timings).flat()
console.table(Object.entries(timings).map(([group, pairs]) => ({
  group,
  messages: pairs.length,
  ...Object.fromEntries(variants.map(name => [name + 'Ms', median(pairs.map(pair => pair[name])).toFixed(1)])),
  currentOverNative: median(pairs.map(pair => pair.current / pair.native)).toFixed(2),
  currentOverBaseline: median(pairs.map(pair => pair.current / pair.baseline)).toFixed(2),
})))
