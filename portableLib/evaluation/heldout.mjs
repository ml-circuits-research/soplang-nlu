import {execFileSync} from 'node:child_process'
import {createHash} from 'node:crypto'
import {readdir, readFile, writeFile} from 'node:fs/promises'
import {homedir} from 'node:os'
import {join, relative, resolve, sep} from 'node:path'
import {pathToFileURL} from 'node:url'
import {isDeepStrictEqual, parseArgs} from 'node:util'
import * as native from '../../lib/index.mjs'
import {brainvss} from '../../strategies/brainvss/index.mjs'
import {rvss} from '../../strategies/rvss/index.mjs'
import {closeNounKind} from '../../strategies/goal-rules/nounkind.mjs'
import {readCsv} from '../../tests/benchmark/syntax/lib.mjs'

const {values: opts} = parseArgs({options: {
  dataset: {type: 'string', default: resolve(import.meta.dirname, '../../../webmeet-dataset')},
  output: {type: 'string', default: '/tmp/portable-heldout.json'},
  python: {type: 'string', default: join(homedir(), 'nlp-venv/bin/python')},
  reader: {type: 'string', multiple: true, default: ['rvss', 'brainvss']},
  seed: {type: 'string', default: 'portable-parity-2026-12-10-v1'},
  limit: {type: 'string'},
  case: {type: 'string', multiple: true},
  'brain-beam': {type: 'string', default: '8'},
  dist: {type: 'string'},
  'syntax-only': {type: 'boolean', default: false},
}})
const dataset = resolve(opts.dataset)
const brainBeam = Number(opts['brain-beam'])
if (!Number.isSafeInteger(brainBeam) || brainBeam < 1) throw Error('brainVSS beam must be a positive integer')
const nativeReaders = {brainvss, rvss}
if (opts.reader.some(name => !Object.hasOwn(nativeReaders, name))) throw Error('Specify --reader rvss or --reader brainvss')
const limit = opts.limit === undefined ? Infinity : Number(opts.limit)
if (!(limit === Infinity || Number.isSafeInteger(limit) && limit > 0)) throw Error('Case limit must be a positive integer')
process.env.SOP_NLU_RVSS_PYTHON = opts.python
process.env.SOP_NLU_BRAINVSS_PYTHON = opts.python
process.env.SOP_GOAL_NOUNKIND_THREADS = '1'
process.env.OPENBLAS_NUM_THREADS = '1'
process.env.OMP_NUM_THREADS = '1'
process.env.MKL_NUM_THREADS = '1'

const hash = value => createHash('sha256').update(value).digest('hex')
const dist = opts.dist ? pathToFileURL(resolve(opts.dist) + sep) : new URL('../dist/', import.meta.url)
const asset = name => new URL(name, dist)
const binary = name => readFile(asset(name))
const initialFetch = globalThis.fetch
globalThis.fetch = (url, options) => String(url) === asset('soplang-nlu-assets.zip').href
  ? binary('soplang-nlu-assets.zip').then(bytes => new Response(bytes)) : initialFetch(url, options)
let portable
try { portable = await import(asset('soplang-nlu.mjs')) } finally { globalThis.fetch = initialFetch }

const bounds = [
  [1, 12, 24], [13, 25, 24], [26, 40, 24], [41, 80, 24], [81, 160, 24], [161, Infinity, 8],
]
function stratum(words) {
  const [min, max] = bounds.find(([min, max]) => words >= min && words <= max) ?? [0, 0]
  return max === Infinity ? min + '+' : min + '–' + max
}

async function filesUnder(directory) {
  const paths = await Promise.all((await readdir(directory, {withFileTypes: true})).map(entry => {
    const path = join(directory, entry.name)
    return entry.isDirectory() ? filesUnder(path) : entry.name.endsWith('.csv') ? [path] : []
  }))
  return paths.flat().sort()
}

async function collect(directory, type) {
  const rows = []
  for (const file of await filesUnder(join(dataset, directory))) {
    const [header, ...data] = readCsv(await readFile(file, 'utf8'))
    const input = header.indexOf(type === 'syntax' ? 'text' : 'input')
    const context = header.indexOf('context')
    for (const [i, record] of data.entries()) {
      const text = record[input], previous = record[context] ?? ''
      const words = text ? native.wordsOf(text).length : 0
      if (!words || (type === 'context' && (!previous.trim() || native.wordsOf(previous).length > 140 || words > 100))) continue
      const path = relative(dataset, file)
      rows.push({id: path + '#' + (i + 1), text, context: previous, words, source: path.slice(directory.length + 1).split('/')[0], type})
    }
  }
  const seen = new Set()
  return rows.filter(row => {
    if (seen.has(row.text)) return false
    seen.add(row.text)
    return true
  })
}

const population = await collect('syntax/eval/nlu', 'syntax')
const contextPool = await collect('semantic-goal/eval/fresh', 'context')
const selectedIds = new Set(opts.case ?? [])
const availableIds = new Set([...population, ...contextPool].map(row => row.id))
for (const id of selectedIds) {
  if (!availableIds.has(id)) throw Error('Case outside the eligible held-out population: ' + id)
}
const sampled = []
const strata = {}
const randomOrder = values => values.map(row => [hash(opts.seed + '\0' + row.id), row])
  .sort(([a], [b]) => a.localeCompare(b)).map(([, row]) => row)
for (const [min, max, quota] of bounds) {
  const candidates = population.filter(row => row.words >= min && row.words <= max)
  const rows = selectedIds.size ? candidates.filter(row => selectedIds.has(row.id)) : randomOrder(candidates).slice(0, Math.min(quota, limit))
  strata[stratum(min)] = {population: candidates.length, sampled: rows.length}
  sampled.push(...rows)
}
const contexts = opts['syntax-only'] ? [] : selectedIds.size
  ? contextPool.filter(row => selectedIds.has(row.id))
  : randomOrder(contextPool).slice(0, Math.min(12, limit))

const timed = async fn => {
  const start = performance.now()
  try { return {result: await fn(), ms: performance.now() - start} }
  catch (error) { return {result: {exception: error.message}, ms: performance.now() - start} }
}

function captureSyntax(reading) {
  return {
    candidates: (reading.candidates ?? []).map(candidate => candidate.sop),
    rejected: (reading.rejected ?? []).map(candidate => candidate.sop),
    error: reading.error ?? reading.exception ?? null,
  }
}

function captureGoals(reading) {
  return {goals: (reading.goals ?? []).map(({kind, sop}) => ({kind, sop})), error: reading.error ?? reading.exception ?? null}
}

async function evaluate(row, readers, goalModelURL) {
  const result = {id: row.id, source: row.source, type: row.type, words: row.words, stratum: stratum(row.words), inputHash: hash(row.text)}
  const sides = Number.parseInt(hash(row.id).slice(0, 2), 16) % 2 ? ['native', 'portable'] : ['portable', 'native']
  const input = {context: row.context, input: row.text}
  const captured = {}
  for (const side of sides) {
    const api = side === 'native' ? native : portable
    const reader = readers[side]
    if (row.type === 'syntax') {
      const {result: actual, ms} = await timed(() => reader.propose(row.text))
      captured[side] = {syntax: captureSyntax(actual), syntaxMs: ms}
    } else captured[side] = {}
    if (opts['syntax-only']) continue
    const pieces = []
    const {result: goals, ms: goalsMs} = await timed(() => api.goalsOf({
      ...input,
      strategy: api.goalRules,
      reader: {async propose(text) {
        const reading = await reader.propose(text)
        pieces.push({text, reading})
        return reading
      }},
      goalModelURL,
    }))
    captured[side].goalPieces = pieces
    captured[side].goals = captureGoals(goals)
    captured[side].goalsMs = goalsMs
  }

  const reference = captured.native
  const actual = captured.portable
  result.syntaxMs = row.type === 'syntax' ? {native: reference.syntaxMs, portable: actual.syntaxMs} : undefined
  if (!opts['syntax-only']) result.goalsMs = {native: reference.goalsMs, portable: actual.goalsMs}
  if (row.type === 'syntax') {
    result.syntax = {
      exact: isDeepStrictEqual(reference.syntax, actual.syntax),
      first: Boolean(reference.syntax.candidates.length) && reference.syntax.candidates[0] === actual.syntax.candidates[0],
      nativeCandidates: reference.syntax.candidates.length,
      portableCandidates: actual.syntax.candidates.length,
      nativeError: reference.syntax.error,
      portableError: actual.syntax.error,
      canonical: isDeepStrictEqual(
        reference.syntax.candidates.map(sop => native.coreOf(row.text, sop)),
        actual.syntax.candidates.map(sop => native.coreOf(row.text, sop)),
      ),
    }
  }
  if (opts['syntax-only']) {
    if (result.syntax?.exact === false || result.syntax?.nativeError || result.syntax?.portableError)
      result.detail = {text: row.text, syntax: {native: reference.syntax, portable: actual.syntax}}
    return result
  }
  result.goalPiecesExact = isDeepStrictEqual(reference.goalPieces, actual.goalPieces)
  result.goal = {
    exact: isDeepStrictEqual(reference.goals, actual.goals),
    nativeCount: reference.goals.goals.length,
    portableCount: actual.goals.goals.length,
    nativeError: reference.goals.error,
    portableError: actual.goals.error,
  }
  if (!result.goal.exact && !result.goalPiecesExact) {
    let index = 0
    const {result: replayed} = await timed(() => portable.goalsOf({
      ...input, strategy: portable.goalRules, goalModelURL,
      reader: {async propose(text) {
        const piece = reference.goalPieces[index++]
        if (!piece || piece.text !== text) throw Error('Native and portable goal segmentation differ')
        return piece.reading
      }},
    }))
    result.goal.replayFromNativeExact = isDeepStrictEqual(reference.goals, captureGoals(replayed))
  }
  if (result.syntax?.exact === false || result.syntax?.nativeError || result.syntax?.portableError ||
      !result.goal.exact || result.goal.nativeError || result.goal.portableError) {
    result.detail = {
      text: row.text, context: row.context,
      syntax: {native: reference.syntax, portable: actual.syntax},
      goals: {native: reference.goals, portable: actual.goals},
      notableGoalPieces: reference.goalPieces.flatMap((piece, i) => {
        const other = actual.goalPieces[i]
        const exact = isDeepStrictEqual(piece, other)
        if (exact && piece.reading.candidates?.length) return []
        return [{index: i, text: piece.text, exact, native: captureSyntax(piece.reading), portable: other && captureSyntax(other.reading)}]
      }),
    }
  }
  return result
}

const [goalModelURL, brainModel, rvssModel] = await Promise.all([
  opts['syntax-only'] ? undefined : binary('goal-heads.zip'),
  opts.reader.includes('brainvss') ? binary('brainvss.zip') : undefined,
  opts.reader.includes('rvss') ? binary('rvss.zip') : undefined,
])
const metadata = {
  seed: opts.seed,
  datasetRevision: execFileSync('git', ['-C', dataset, 'rev-parse', 'HEAD'], {encoding: 'utf8'}).trim(),
  sourceRevision: execFileSync('git', ['rev-parse', 'HEAD'], {cwd: new URL('../../', import.meta.url), encoding: 'utf8'}).trim(),
  node: process.version,
  python: execFileSync(opts.python, ['--version'], {encoding: 'utf8'}).trim(),
  brainBeam,
  nounKindThreads: Number(process.env.SOP_GOAL_NOUNKIND_THREADS),
  strata,
  contextualPopulation: contextPool.length,
  contextualSample: contexts.length,
  sha256: {
    ...(brainModel && {brainvss: hash(brainModel)}),
    ...(rvssModel && {rvss: hash(rvssModel)}),
    ...(goalModelURL && {goals: hash(goalModelURL)}),
    assets: hash(await binary('soplang-nlu-assets.zip')), module: hash(await binary('soplang-nlu.mjs')),
  },
}
const report = {metadata, results: {}}
const save = () => writeFile(opts.output, JSON.stringify(report, null, 2) + '\n')
try {
  for (const name of opts.reader) {
    const readings = name === 'brainvss' ? 3 : 1
    const beam = name === 'brainvss' ? {beam: brainBeam} : {}
    const reference = await native.createReader({strategy: nativeReaders[name], readings, python: opts.python, device: 'cpu', ...beam})
    let browser
    const results = report.results[name] = []
    try {
      browser = await portable.createReader({
        strategy: portable[name], readings, modelURL: brainModel, modelUrl: rvssModel, ...beam,
      })
      const readers = {native: reference, portable: browser}
      // Load both models and the lazy neural goal head before collecting wall times.
      await evaluate({id: 'warmup', text: 'The light was on.', context: '', source: 'warmup', words: 4, type: 'syntax'}, readers, goalModelURL)
      const ordered = randomOrder([...sampled, ...contexts])
      for (const row of ordered) {
        const outcome = await evaluate(row, readers, goalModelURL)
        results.push(outcome)
        if (results.length % 5 === 0 || results.length === ordered.length) {
          process.stderr.write(name + ' ' + results.length + '/' + ordered.length + '\n')
          await save()
        }
      }
    } finally { await Promise.all([reference.close(), browser?.close()]) }
  }
} finally { closeNounKind() }
await save()
