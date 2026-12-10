import {execFileSync, fork} from 'node:child_process'
import {readFile, writeFile} from 'node:fs/promises'
import {homedir} from 'node:os'
import {join, resolve} from 'node:path'
import {fileURLToPath, pathToFileURL} from 'node:url'
import {isDeepStrictEqual, parseArgs} from 'node:util'
import {digest, frozenPanel} from './decision-panel.mjs'

const revision = 'e1f8dbc6502ec979cf359510644d7ca64500e323'
const timeoutMs = 12_000
const budgetMs = 330_000
const width = 8
const rawBundle = 'soplang-nlu-decisions.mjs'
const open = (host, name) => import(pathToFileURL(join(host, name)))

async function child([host, mode, side, reader, model, python]) {
  const {brainvss, openWorker} = await open(host, 'strategies/brainvss/index.mjs')
  const options = {python, device: 'cpu', readings: 3, beam: width, delta: 1, ensemble: '0', hints: false, units: [], timeoutMs}
  let session
  if (side === 'native') {
    session = mode === 'raw' ? await openWorker(options) : reader === 'brainvss' ? await brainvss.open(options) :
      await (await open(host, 'strategies/rvss/index.mjs')).rvss.open({python, device: 'cpu', readings: 3})
  } else {
    const dist = resolve(host, 'portableLib/dist')
    globalThis.fetch = async url => {
      if (String(url) !== pathToFileURL(join(dist, 'soplang-nlu-assets.zip')).href) throw Error('Unexpected portable fetch')
      return new Response(await readFile(join(dist, 'soplang-nlu-assets.zip')))
    }
    const browser = await open(host, 'portableLib/dist/' + (mode === 'raw' ? rawBundle : 'soplang-nlu.mjs'))
    const bytes = await readFile(model)
    if (mode === 'raw') session = await browser.openBrainWorker({...options, modelURL: bytes})
    else session = await browser[reader].open(reader === 'brainvss' ? {...options, modelURL: bytes} : {readings: 3, modelUrl: bytes})
  }
  let closing
  const close = () => closing ??= session.close()
  process.once('disconnect', close)
  process.on('message', async message => {
    if (message.close) {
      await close()
      process.disconnect()
      return
    }
    const start = performance.now()
    try {
      const result = await (mode === 'raw' ? session.ask(message.value) : session.analyse(message.value))
      process.send({result, ms: performance.now() - start})
    } catch (error) { process.send({error: error.message, ms: performance.now() - start}) }
  })
  process.send({ready: true})
}

function publicView(result) {
  const {status, error, greedyLogp, nbest, greedyError, nbestError, usedOriginalListGaps} = result.analysisDiagnostics ?? {}
  return {analyses: result.analyses, error: result.error, diagnostics: {status, error, greedyLogp, nbest, greedyError, nbestError, usedOriginalListGaps}}
}
function rawView({greedy, nbest, error, nbestError, nbestEndGather}) {
  return {greedy, nbest, error, nbestError, nbestEndGather}
}
function decisions(raw) {
  const {greedy, nbest, ...rest} = raw
  return {...rest, greedy: greedy && {moves: greedy.moves, error: greedy.error, endGather: greedy.endGather},
    nbest: nbest?.map(path => path.moves) ?? nbest}
}
const same = isDeepStrictEqual

async function parent() {
  const {values} = parseArgs({options: {
    host: {type: 'string'}, dataset: {type: 'string'}, reader: {type: 'string', default: 'brainvss'},
    output: {type: 'string'}, python: {type: 'string', default: join(homedir(), 'nlp-venv/bin/python')},
  }})
  if (!values.host || !values.output || !['brainvss', 'rvss'].includes(values.reader)) {
    throw Error('Usage: node beam-decisions.mjs --host <isolated e1f8dbc checkout> --output file [--reader brainvss|rvss] [--dataset path]')
  }
  const host = resolve(values.host), dist = join(host, 'portableLib/dist'), model = join(dist, values.reader + '.zip')
  const dataset = resolve(values.dataset ?? join(import.meta.dirname, '../../../webmeet-dataset'))
  const git = args => execFileSync('git', ['-C', host, ...args], {encoding: 'utf8'}).trim()
  if (git(['rev-parse', 'HEAD']) !== revision || git(['diff', '--name-only', 'HEAD'])) throw Error('Expected an unmodified decoder revision')
  const {metadata, rows} = await frozenPanel(dataset)
  const localData = process.env.SOP_NLU_LOCAL_DATA ?? resolve(import.meta.dirname, '../../../local-data/soplang-nlu')
  Object.assign(process.env, {SOP_NLU_LOCAL_DATA: localData, CUDA_VISIBLE_DEVICES: '',
    OMP_NUM_THREADS: '1', MKL_NUM_THREADS: '1', OPENBLAS_NUM_THREADS: '1'})
  const modes = values.reader === 'brainvss' ? ['public', 'raw'] : ['public']
  if (modes.includes('raw')) {
    // Export the bundled implementation unchanged. A source-level import would
    // bypass the browser build's model and lexicon asset adapters.
    const module = await readFile(join(dist, 'soplang-nlu.mjs'), 'utf8')
    const worker = /^\/\/ [^\n]*portableLib\/brainvss\/worker\.mjs\n[\s\S]*?^async function (openWorker\d*)\(options = \{\}\)/mu.exec(module)
    if (!worker) throw Error('Cannot locate the compiled brainVSS worker')
    await writeFile(join(dist, rawBundle), module + '\nexport {' + worker[1] + ' as openBrainWorker};\n')
  }
  const {inputOf} = await open(host, 'strategies/brainvss/index.mjs')
  const {stationPosteriors} = await open(host, 'lib/stations.mjs')
  const report = {
    metadata: {...metadata, revision, node: process.version, python: execFileSync(values.python, ['--version'], {encoding: 'utf8'}).trim(),
      reader: values.reader, readings: 3, brainBeam: width, timeoutMs, budgetMs,
      sha256: Object.fromEntries(await Promise.all([model, join(dist, 'soplang-nlu.mjs'), join(dist, 'soplang-nlu-assets.zip'),
        ...(modes.includes('raw') ? [join(dist, rawBundle)] : [])].map(async file => [file.split('/').at(-1), digest(await readFile(file))])))},
    results: [],
  }
  const stopAt = performance.now() + budgetMs
  const workers = new Map()
  const save = () => writeFile(values.output, JSON.stringify(report, null, 2) + '\n')
  function kill(proc) {
    if (proc.exitCode !== null || proc.signalCode !== null || !proc.pid) return
    try { process.kill(-proc.pid, 'SIGKILL') } catch (error) {
      if (error.code !== 'ESRCH') throw error
    }
  }
  function receive(proc, limit, send) {
    return new Promise((resolve, reject) => {
      const finish = (cause, value) => {
        clearTimeout(timer)
        proc.off('message', reply).off('error', fail).off('exit', exit)
        if (cause) reject(cause)
        else resolve(value)
      }
      const reply = value => finish(null, value)
      const fail = error => finish(error)
      const exit = (code, signal) => finish(Error('Probe process exited: ' + (signal ?? code)))
      const timer = setTimeout(() => finish(Error('timeout')), limit)
      proc.once('message', reply).once('error', fail).once('exit', exit)
      if (send) proc.send(send, error => { if (error) finish(error) })
    })
  }
  async function probe(mode, side, text) {
    let remaining = stopAt - performance.now()
    if (remaining <= 0) return {state: 'budget'}
    const key = mode + '/' + side
    let proc = workers.get(key)
    try {
      if (!proc) {
        proc = fork(fileURLToPath(import.meta.url), ['--child', host, mode, side, values.reader, model, values.python], {detached: true, stdio: ['ignore', 'ignore', 'inherit', 'ipc']})
        workers.set(key, proc)
        const ready = await receive(proc, Math.min(30_000, remaining))
        if (!ready.ready) throw Error('Probe worker did not initialize')
        remaining = stopAt - performance.now()
      }
      if (remaining <= 0) return {state: 'budget'}
      const value = mode === 'raw' ? {...inputOf(text), stations: stationPosteriors(text).post,
        greedy: true, beam: width, nbest: width, branch: 4, greedyBranch: 3} : text
      const reply = await receive(proc, Math.min(timeoutMs, remaining), {value})
      if (reply.error) throw Error(reply.error)
      const result = mode === 'raw' ? rawView(reply.result) : publicView(reply.result)
      if (/timed out/iu.test(result.error ?? '')) throw Error('timeout')
      return {state: 'completed', ms: reply.ms, result}
    } catch (error) {
      workers.delete(key)
      if (proc) kill(proc)
      return error.message === 'timeout' ? {state: 'timeout'} : {state: 'error', error: error.message}
    }
  }
  try {
    for (const mode of modes) {
      for (const side of ['native', 'portable']) {
        const warmup = await probe(mode, side, 'The light was on.')
        if (warmup.state !== 'completed' || warmup.result.error) {
          throw Error(mode + '/' + side + ' warmup failed: ' + (warmup.error ?? warmup.result?.error ?? warmup.state))
        }
      }
      for (const [index, row] of rows.entries()) {
        const sides = index % 2 ? ['native', 'portable'] : ['portable', 'native']
        const pair = {mode, id: row.id, words: row.words}
        for (const side of sides) pair[side] = await probe(mode, side, row.text)
        const {native, portable} = pair
        if (native.result && portable.result) {
          pair.exact = same(native.result, portable.result)
          pair.decisionExact = mode === 'raw' ? same(decisions(native.result), decisions(portable.result)) :
            same(native.result.analyses, portable.result.analyses) && native.result.error === portable.result.error
          if (mode === 'raw' && pair.decisionExact) {
            const r = native.result, p = portable.result
            pair.scoreDelta = Math.max(0, ...(r.nbest ?? []).map((path, i) => Math.abs(path.logp - p.nbest[i].logp)),
              Math.abs((r.greedy?.logp ?? 0) - (p.greedy?.logp ?? 0)))
          }
        }
        report.results.push(pair)
        console.error(mode, row.id, native.state, portable.state, pair.decisionExact)
        await save()
      }
      for (const [key, proc] of workers) if (key.startsWith(mode + '/')) {
        proc.send({close: true})
        workers.delete(key)
      }
    }
  } finally { for (const proc of workers.values()) kill(proc) }
}
if (process.argv[2] === '--child') await child(process.argv.slice(3))
else await parent()
