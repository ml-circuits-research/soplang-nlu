// The station model, as a shared component of the readers: for every word of a message, the posterior over the 25
// stations (word classes) of an unsupervised hidden Markov model (HMM) learned from raw text by Baum–Welch. rVSS and
// brainVSS take this posterior as one input per word; hmm-rules builds its own reading on the same kind of model.
//
// The model is chosen by NAME. A name is a folder of models/stations/ holding model.json (and manifest.json: what it
// was learned from). A path of a model file is accepted too.
//   DEFAULT_STATION_MODEL  'webmeet-2026-11-27'  the model the installed readers were trained with
//   SOP_STATIONS=<name or path>                  environment variable: the model of the module's default exports
//   openStations(<name or path>)                 any model, beside the default one
//
//   import {STATIONS, stationPosteriors} from 'lib/stations.mjs'   -> stationPosteriors(text) = {words, post}
//   import {openStations} from 'lib/stations.mjs'                  -> openStations(name) = {name, file, STATIONS, stationPosteriors,
//                                                                     tokenKinds (which words the model does not know), symbols}
//   node lib/stations.mjs [--model <name or path>] <out.jsonl> <in.jsonl[.gz]>...
//     every distinct text of the inputs (lines with `text`) -> one line {key: words joined by U+0001, post: per word
//     [[station, p], ...] with p >= 0.01, rounded to 3 decimals}
//
// The posterior is computed by forward–backward over each sentence with the HMM alone (no bans, no prototypes' lift,
// no verb budget: the plain hidden Markov model). The model's tokens and the words of lib/syntax.mjs wordsOf (the
// units the readers place) can differ; a word takes the mean posterior of the tokens that overlap it, and a word no
// token overlaps gets none.
//
// The HMM's own code (tokeniser, legend, model reader) still lives in strategies/hmm-rules/src and is imported here,
// and only here: no other strategy imports it. Moving that code out is a later step (docs/project/station-model.md).
// A reader must be given the stations of the model it was trained with: change the default only together with
// retrained readers.
import {createReadStream, createWriteStream, existsSync, readFileSync, readdirSync, statSync} from 'node:fs'
import {createInterface} from 'node:readline'
import {createGunzip} from 'node:zlib'
import {join, resolve} from 'node:path'
import {fileURLToPath, pathToFileURL} from 'node:url'
import {openModel} from '../strategies/hmm-rules/src/reader.mjs'
import {observe, isFormShape, shapeIndex, SHAPES} from '../strategies/hmm-rules/src/observe.mjs'
import {symbolOf} from '../strategies/hmm-rules/src/routes.mjs'
import {sentencesOf} from '../strategies/hmm-rules/src/legend.mjs'
import {wordsOf} from './syntax.mjs'

const repo = resolve(fileURLToPath(import.meta.url), '../..')
export const STATION_MODELS_DIR = join(repo, 'models/stations')
export const DEFAULT_STATION_MODEL = 'webmeet-2026-11-27'

/** the names of the station models in models/stations/ */
export function stationModelNames() {
  if (!existsSync(STATION_MODELS_DIR)) return []
  return readdirSync(STATION_MODELS_DIR).filter(name => existsSync(join(STATION_MODELS_DIR, name, 'model.json'))).sort()
}

/** a model's name or the path of a model file -> {name, file}; an unknown one is an error, never a silent default */
export function resolveStationModel(nameOrPath) {
  const given = String(nameOrPath ?? '').trim()
  if (!given) throw new Error('station model: no name given')
  const named = join(STATION_MODELS_DIR, given, 'model.json')
  if (/^[\w.-]+$/.test(given) && existsSync(named)) return {name: given, file: named}
  if (/[\\/]|\.json$/.test(given)) {
    const file = resolve(given)
    if (existsSync(file) && statSync(file).isFile()) return {name: file, file}
  }
  throw new Error(`station model "${given}" not found: neither a name in models/stations/ (${stationModelNames().join(', ') || 'none'}) nor the path of a model file`)
}

const opened = new Map()

/** the station model of a name or path: {name, file, STATIONS, stationPosteriors(text)} */
export function openStations(nameOrPath = process.env.SOP_STATIONS || DEFAULT_STATION_MODEL) {
  const {name, file} = resolveStationModel(nameOrPath)
  if (opened.has(file)) return opened.get(file)
  const {legend, book, index} = openModel(JSON.parse(readFileSync(file, 'utf8')))
  const STATIONS = legend.stations.map(station => station.name)
  const n = STATIONS.length, v = book.symbols.length, k = SHAPES.length

  /** forward–backward over one sentence: per token, the posterior over the stations */
  function posterior(tokens) {
    const T = tokens.length
    const sym = tokens.map(token => symbolOf(index, legend, token))
    const form = tokens.map(token => isFormShape(token.shape) ? -1 : shapeIndex(token.shape))
    const emit = (t, s) => book.emission[book.base[s] * v + sym[t]] * (form[t] < 0 ? 1 : book.shape[book.base[s] * k + form[t]])
    const alpha = new Float64Array(T * n), beta = new Float64Array(T * n), scale = new Float64Array(T)
    for (let t = 0; t < T; t++) {
      const states = book.active[sym[t]]; let total = 0
      for (const j of states) {
        let a
        if (t === 0) a = book.start[j] * emit(t, j)
        else { let s = 0; for (const i of book.active[sym[t - 1]]) s += alpha[(t - 1) * n + i] * book.transition[i * n + j]; a = s * emit(t, j) }
        alpha[t * n + j] = a; total += a
      }
      if (!(total > 0)) { total = 1; for (const j of states) alpha[t * n + j] = 1 / states.length } else for (const j of states) alpha[t * n + j] /= total
      scale[t] = total
    }
    for (const i of book.active[sym[T - 1]]) beta[(T - 1) * n + i] = book.end[i] > 0 ? book.end[i] : 1e-12
    for (let t = T - 2; t >= 0; t--) for (const i of book.active[sym[t]]) {
      let s = 0
      for (const j of book.active[sym[t + 1]]) s += book.transition[i * n + j] * emit(t + 1, j) * beta[(t + 1) * n + j]
      beta[t * n + i] = s / scale[t + 1]
    }
    const out = []
    for (let t = 0; t < T; t++) {
      const p = new Float64Array(n); let z = 0
      for (const j of book.active[sym[t]]) { p[j] = alpha[t * n + j] * beta[t * n + j]; z += p[j] }
      if (z > 0) for (let j = 0; j < n; j++) p[j] /= z
      else for (const j of book.active[sym[t]]) p[j] = 1 / book.active[sym[t]].length
      out.push(p)
    }
    return out
  }

  function stationPosteriors(text) {
    const words = wordsOf(text)
    const tokens = observe(text, legend.compounds, legend.variants)
    const per = new Array(tokens.length)
    for (const [from, to] of sentencesOf(legend, tokens)) posterior(tokens.slice(from, to)).forEach((p, t) => { per[from + t] = p })
    const post = words.map(w => {
      const over = tokens.map((token, t) => token.start < w.end && token.end > w.start ? per[t] : null).filter(Boolean)
      if (!over.length) return []
      const m = new Float64Array(n)
      for (const p of over) for (let j = 0; j < n; j++) m[j] += p[j] / over.length
      const list = []
      for (let j = 0; j < n; j++) if (m[j] >= 0.01) list.push([j, Math.round(m[j] * 1000) / 1000])
      return list
    })
    return {words: words.map(w => w.text), post}
  }

  /** how the model knows each token of the text: 'mark' (punctuation), 'form' (number, date, clock time, code, quoted
   *  text: read by its form on purpose), 'known' (in the vocabulary), 'stem' (read as a known word it is a form of),
   *  'unknown' (read only through a class for unseen words) */
  function tokenKinds(text) {
    return observe(text, legend.compounds, legend.variants).map(token => {
      if (token.shape === 'mark') return {word: token.word, kind: 'mark'}
      if (isFormShape(token.shape) && !legend.places.has(token.word)) return {word: token.word, kind: 'form'}
      const symbol = book.symbols[symbolOf(index, legend, token)]
      return {word: token.word, kind: index.has(token.word) ? 'known' : symbol.startsWith('~') ? 'unknown' : 'stem'}
    })
  }

  const model = {name, file, STATIONS, stationPosteriors, tokenKinds, symbols: v}
  opened.set(file, model)
  return model
}

// the default exports: the model of SOP_STATIONS, or the default model
const chosen = openStations()
export const STATION_MODEL = chosen.name
export const STATIONS = chosen.STATIONS
export const stationPosteriors = chosen.stationPosteriors

/** the command line: [--model <name or path>] <out.jsonl> <in.jsonl[.gz]>... */
export async function writeStations(argv) {
  const args = [...argv]; let model = chosen
  const at = args.indexOf('--model')
  if (at >= 0) { model = openStations(args[at + 1]); args.splice(at, 2) }
  const [outFile, ...inputs] = args
  if (!outFile || !inputs.length) throw new Error('usage: node lib/stations.mjs [--model <name or path>] <out.jsonl> <in.jsonl[.gz]>...')
  const out = createWriteStream(resolve(outFile)); const seen = new Set(); let lines = 0, empty = 0, words = 0
  for (const file of inputs) {
    const s = createReadStream(resolve(file))
    for await (const line of createInterface({input: file.endsWith('.gz') ? s.pipe(createGunzip()) : s, crlfDelay: Infinity})) {
      if (!line) continue
      const {text} = JSON.parse(line)
      if (seen.has(text)) continue
      seen.add(text)
      const r = model.stationPosteriors(text)
      lines++; words += r.words.length; empty += r.post.filter(p => !p.length).length
      if (!out.write(JSON.stringify({key: r.words.join('\u0001'), post: r.post}) + '\n')) await new Promise(ok => out.once('drain', ok))
    }
  }
  out.end()
  // the summary names the model when it is not the default one (the default's line is as it always was)
  console.log(JSON.stringify({stations: model.STATIONS, texts: lines, words, wordsWithoutStation: empty, ...(model.name === DEFAULT_STATION_MODEL ? {} : {model: model.name})}))
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) await writeStations(process.argv.slice(2))
