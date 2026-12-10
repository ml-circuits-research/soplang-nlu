import {execFileSync} from 'node:child_process'
import {createHash} from 'node:crypto'
import {readdir, readFile, writeFile} from 'node:fs/promises'
import {join, relative, resolve} from 'node:path'
import {wordsOf} from '../../lib/syntax.mjs'
import {readCsv} from '../../tests/benchmark/syntax/lib.mjs'
import {inputs, lengthProbes} from '../rvss/fixtures.mjs'

const previousSeed = 'portable-parity-2026-12-10-v1'
const seed = 'portable-beam-decision-2026-12-10-v1'
const selection = new URL('./decision-panel.json', import.meta.url)
export const digest = value => createHash('sha256').update(value).digest('hex')
const byHash = (salt, rows) => rows.map(row => [digest(salt + '\0' + row.id), row])
  .sort(([a], [b]) => a.localeCompare(b)).map(([, row]) => row)

async function csvFiles(root) {
  const paths = await Promise.all((await readdir(root, {withFileTypes: true})).map(entry => {
    const path = join(root, entry.name)
    return entry.isDirectory() ? csvFiles(path) : entry.name.endsWith('.csv') ? [path] : []
  }))
  return paths.flat().sort()
}

async function population(dataset) {
  const seen = new Set(), rows = []
  for (const path of await csvFiles(join(dataset, 'syntax/eval/nlu'))) {
    const [head, ...records] = readCsv(await readFile(path, 'utf8'))
    const column = head.indexOf('text')
    for (const [index, record] of records.entries()) {
      const text = record[column], words = text ? wordsOf(text).length : 0
      if (!words || seen.has(text)) continue
      seen.add(text)
      rows.push({id: relative(dataset, path) + '#' + (index + 1), words, text})
    }
  }
  return rows
}

async function select(dataset) {
  const revision = execFileSync('git', ['-C', dataset, 'rev-parse', 'HEAD'], {encoding: 'utf8'}).trim()
  const modified = execFileSync('git', ['-C', dataset, 'status', '--porcelain', '--', 'syntax/eval/nlu'], {encoding: 'utf8'}).trim()
  if (modified) throw Error('Expected the unmodified syntax evaluation corpus')
  const pool = await population(dataset)
  const previous = [[1, 12, 24], [13, 25, 24], [26, 40, 24], [41, 80, 24], [81, 160, 24], [161, Infinity, 8]]
    .flatMap(([min, max, quota]) => byHash(previousSeed, pool.filter(row => row.words >= min && row.words <= max)).slice(0, quota))
  const excluded = new Set([...previous.map(row => row.text), ...inputs, ...Object.values(lengthProbes).flat()])
  const rows = [[1, 12], [13, 20], [21, 32]].flatMap(([min, max]) => byHash(
    seed, pool.filter(row => row.words >= min && row.words <= max && !excluded.has(row.text))
  ).slice(0, 4))
  if (rows.length !== 12) throw Error('Unexpected frozen sample size')
  const metadata = {seed, previousSeed, datasetRevision: revision, rows: rows.map(({id, words, text}) => ({id, words, sha256: digest(text)}))}
  return {metadata, rows}
}

export async function frozenPanel(dataset) {
  const {metadata, rows} = await select(dataset)
  const frozen = JSON.parse(await readFile(selection, 'utf8'))
  if (JSON.stringify(frozen) !== JSON.stringify(metadata)) throw Error('Frozen beam panel does not match source history')
  return {metadata, rows}
}

if (process.argv.includes('--freeze')) {
  const dataset = resolve(process.argv.at(-1))
  await writeFile(selection, JSON.stringify((await select(dataset)).metadata, null, 2) + '\n', {flag: 'wx'})
}
