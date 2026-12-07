// The official benchmark of the SOP Lang syntax readers (owner's definition of 2026-11-29; docs/validation/official-benchmark.md).
// One run, one seed, one folder $SOP_NLU_RUNS/<date>-official-<seed>/, three parts:
//   sample  a fresh random 10% of webmeet-dataset/syntax/eval/nlu/ (16,000 held-out messages, Codex labels, never trained on)
//   concat  10% of that sample joined into about 8 long texts of 15-25 messages, read by streaming with safe cuts
//   long    the 100 fixed held-out long texts of nlu/long-texts/ (263 rows): the 95 paragraphs one row each; the 5
//           documents (168 rows) read whole like a joined text (rows joined in order, mapped back to the rows, linked
//           spans judged); every row also read alone, reported as "rows given separately" for comparison
// Score: GOAL, the share of messages (rows) with an acceptable reading: L9 equal to a variant of the label (sop, sop2,
// sop3), L10 judged acceptable in this run and different from every variant, L8 accepted earlier or for a message with
// no label. A reader gives 1-3 readings; a message counts when one of them is acceptable.
//
//   node --max-old-space-size=8000 tests/benchmark/syntax/official/run-official.mjs <step> --seed <s> [options]
// Steps (each can be run again; what exists is kept):
//   prepare   draw the sample and the joined texts, list the long texts, keep the labels before the run
//   read      the readers' outputs: taken from files (--from) or run here (spaCy, rVSS, brainVSS; one process at a time)
//   judge     the circuits no judge has seen: packets and Codex parts, an estimate of the rows; Codex only with --judge
//   publish   every circuit judged acceptable in this run that is no variant yet becomes a variant of its message (L10)
//   report    README.md and results.json: per reader and per part, GOAL with L8/L9/L10, readings, single readings
//   all       prepare, read, judge (no Codex without --judge), report
// Options:
//   --seed <s>                 required; the run folder is $SOP_NLU_RUNS/<date>-official-<seed>
//   --date <yyyy-mm-dd>        default today; --run <folder> names the folder instead
//   --readers spacy,rvss         readers for a new run; later steps use official.json by default
//   --combine spacy+rvss       combinations of readers scored as one reader with their readings together (two-reading rule)
//   --from <reader>.<part>=<file>   a reader's output made elsewhere (several, comma-separated): for sample and long,
//                              JSONL {id?, text, sop, readings?}; for concat, JSONL per joined text {id, parts: [{a, b, sop}]}
//                              or {id, sop}, or stream.py's own lines (parts with rVSS nodes)
//   --stream-config "k=2,m=0"  the rVSS streaming setting (chosen on the dev half, docs/results/2026-11-29-longtext-cuts)
//   --memory <run,...>         earlier run folders whose verdicts count as known (default: 2026-11-29-nlu-benchmark and
//                              every other $SOP_NLU_RUNS/*-official-* folder)
//   --judge                    call Codex (gpt-6.2-sol, judge-batch.mjs --mode full); --max-rows <n> (default 2000)
//                              refuses when more rows wait; --effort <e> passes to judge-batch.mjs
//   --only-spans               judge only the packets of linked spans (see below), not the other waiting rows
//   --from-packet <k>          judge only the packets numbered k or more (the ones a later step wrote)
//   --packet-span <n> / --packet-span-long <n>   rows per Codex call for linked spans of joined texts (20) and of documents (5)
// Linked spans: in the joined texts, a run of consecutive messages whose circuits a reader tied together across the
// junctions has no circuit per message; the span (its text and the reader's sub-circuit) goes to the same judge with
// one more rule (linked-span-rule.md). Accepted, every message of it counts as accepted ("linked"); rejected or
// corrected, they count as rejected. Spans are never published to nlu/ (items with `span: true`).
//   --packet <n> / --packet-long <n>   rows per Codex call for messages (400) and for long-text rows (20)
// Memory: the registry is read only for the run's messages (readRegistry {texts}); the labels only from nlu/.
// Files: heavy inputs (station posteriors, raw stream lines) go to $SOP_NLU_LOCAL_DATA/official/<run name>/, never to git.
import {spawnSync} from 'node:child_process'
import {readFileSync, writeFileSync, existsSync, mkdirSync, readdirSync, copyFileSync} from 'node:fs'
import {join, resolve, dirname, basename, relative} from 'node:path'
import {fileURLToPath} from 'node:url'
import {gzipSync} from 'node:zlib'
import {homedir} from 'node:os'
import {createHash} from 'node:crypto'
import {readArguments, readJsonl, writeJsonl, readJson, writeJson, readSample, readLabels, readRegistry, addToRegistry, emptyRegistry,
  defaultRegistryDir, packageRoot, levelOf, keepLabelsBefore, readLabelsBefore, readItems, readRunVerdicts, collectItems, writeJudging,
  isVariant, lookup, labelLine, writeLabels, writeCsv, readCsv, GOAL_LEVELS, normalForm} from '../lib.mjs'
import {quotesTheMessage} from '../check.mjs'
import {wordsOf, validateSyntax} from '../../../../lib/syntax.mjs'
import {writeNodes} from '../../../../strategies/rvss/writer.mjs'
import {concatCircuits} from '../longtext/gold-cuts.mjs'
import {strategyModules} from './strategies.mjs'
import {addNluVariant, PARTS, nluMessages, longTexts, drawShare, sopsOfRow, readingsOf, messagesOfJoined, mergedSpans, combineReadings, emptyScore, addToScore, sharesOf,
  emptySpanScore, addSpanToScore, LINKED} from './official-lib.mjs'
import {LOCAL_DATA, RUNS} from '../../../../lib/local-paths.mjs'

const here = dirname(fileURLToPath(import.meta.url))
const syntaxDir = join(here, '..'), longtextDir = join(syntaxDir, 'longtext')
const dataset = resolve(packageRoot, '../webmeet-dataset'), nluDir = join(dataset, 'syntax/eval/nlu')
const PYTHON = process.env.OFFICIAL_PYTHON ?? '/home/salboaie/nlp-venv/bin/python'
const SHARE = 0.1, CONCAT_SHARE = 0.1, CONCAT_MIN = 15, CONCAT_MAX = 25
const JUDGE_MODEL = 'gpt-6.2-sol'
const PART_NAMES = {sample: 'Fresh 10% of NLU', concat: 'Joined texts (from 10% of the sample)', long: 'The 100 held-out long texts (rows; the 5 documents read whole)',
  longSeparate: 'The 100 held-out long texts, rows given separately (for comparison)'}

const {words, named} = readArguments(process.argv.slice(2))
const step = words[0]
if (!['prepare', 'read', 'judge', 'publish', 'report', 'all'].includes(step) || (!named.seed && !named.run)) {
  console.error('Usage: node --max-old-space-size=8000 tests/benchmark/syntax/official/run-official.mjs <prepare|read|judge|publish|report|all> --seed <s> [--readers spacy,rvss] [--combine spacy+rvss] [--from reader.part=file] [--judge]')
  process.exit(2)
}
const today = new Date().toISOString().slice(0, 10)
const runDir = resolve(named.run ?? join(RUNS, `${named.date ?? today}-official-${named.seed}`))
const runName = basename(runDir), local = join(LOCAL_DATA, 'official', runName)
const stateFile = join(runDir, 'official.json')
mkdirSync(runDir, {recursive: true}); mkdirSync(local, {recursive: true})
const state = existsSync(stateFile) ? readJson(stateFile) : {}
const list = value => typeof value === 'string' ? value.split(',').map(s => s.trim()).filter(Boolean) : null
const seed = String(named.seed ?? state.seed)
// Old folders without a version and the historical seed-1 invocation retain v1 semantics.
const historical = (existsSync(stateFile) && !state.version) || runName === '2026-11-30-official-1'
const version = Number(named.version ?? state.version ?? (historical ? 1 : 2))
if (![1,2].includes(version)) throw Error('Expected --version 1 or 2')
const readers = list(named.readers) ?? state.readers ?? (version === 2 ? ['brainvss','spacy','rvss'] : ['spacy','rvss'])
const combos = list(named.combine) ?? state.combine ?? (version === 2 ? ['rvss+brainvss','spacy+brainvss','spacy+rvss+brainvss'] : [])
const streamConfig = named['stream-config'] ?? state.streamConfig ?? 'k=2,m=0'
const fromFiles = Object.fromEntries((list(named.from) ?? []).map(spec => { const [key, file] = spec.split('='); return [key, resolve(file)] }))
const log = (...args) => console.log(...args)
const peak = {rss: 0}
const noteMemory = () => { peak.rss = Math.max(peak.rss, process.memoryUsage().rss) }

const files = {
  sample: join(runDir, 'sample.json.gz'), lock: join(runDir, 'sample.lock.json'),
  concatSample: join(runDir, 'concat/sample.json.gz'), concatTexts: join(runDir, 'concat/texts.json'), concatLocal: join(local, 'concat-texts.jsonl'),
  longRows: join(runDir, 'long/rows.json'), longLocal: join(local, 'long-texts.jsonl'),
  docs: join(runDir, 'long/documents.json'), docsLocal: join(local, 'long-documents.jsonl'),
  reader: (reader, part) => join(runDir, 'readers', `${reader}.${part}.jsonl`),
  estimate: join(runDir, 'judging/estimate.json'), codex: join(runDir, 'judging/codex')
}
const writeState = extra => { Object.assign(state, extra); writeJson(stateFile, state) }
const run = (command, args, options = {}) => {
  log(`$ ${command} ${args.map(a => /\s/u.test(a) ? JSON.stringify(a) : a).join(' ')}`)
  const result = spawnSync(command, args, {stdio: 'inherit', ...options, env: {...process.env, CUDA_VISIBLE_DEVICES: '', OMP_NUM_THREADS: '1', ...options.env}})
  if (result.status !== 0) throw new Error(`${command} ${args[0]} ended with ${result.status ?? result.signal}`)
}
const datasetCommit = () => spawnSync('git', ['-C', dataset, 'log', '-1', '--format=%H', '--', 'syntax/eval/nlu'], {encoding: 'utf8'}).stdout.trim()

// ---------------------------------------------------------------- prepare
function prepare() {
  if (!existsSync(files.sample)) {
    const all = nluMessages(nluDir)
    const sample = drawShare(all, SHARE, `official\0${seed}`)
    writeFileSync(files.sample, gzipSync(JSON.stringify(sample.map(({id, text}) => ({id, text})))))
    const bySource = {}
    for (const m of sample) bySource[m.source] = (bySource[m.source] ?? 0) + 1
    writeJson(files.lock, {seed, share: SHARE, messages: sample.length, of: all.length, bySource, dataset: 'webmeet-dataset/syntax/eval/nlu (every folder but long-texts)', commit: datasetCommit(),
      drawn: today, how: `the first ${SHARE * 100}% of the messages ordered by sha256("official\\0<seed>\\0<text>"), kept in folder and file order`,
      sampleSha256: createHash('sha256').update(JSON.stringify(sample.map(m => m.id))).digest('hex'), tool: 'tests/benchmark/syntax/official/run-official.mjs'})
    log(`sample: ${sample.length} of ${all.length} messages`)
  } else log('sample.json.gz exists: kept')
  const sample = readSample(files.sample)
  if (!existsSync(files.concatSample)) {
    mkdirSync(dirname(files.concatSample), {recursive: true})
    writeFileSync(files.concatSample, gzipSync(JSON.stringify(drawShare(sample, CONCAT_SHARE, `concat\0${seed}`))))
  }
  if (!existsSync(files.concatLocal)) {
    run('node', [join(longtextDir, 'make-texts.mjs'), 'sample', files.concatLocal, '--run', runDir, '--sample', files.concatSample, '--labels', nluDir,
      '--name', `${runName}/concat`, '--seed', `official-${seed}`, '--min', String(CONCAT_MIN), '--max', String(CONCAT_MAX)])
  }
  if (!existsSync(files.concatTexts)) {
    const idOf = new Map(readSample(files.concatSample).map(m => [m.text, m.id]))
    const texts = readJsonl(files.concatLocal).map(t => ({id: t.id, words: t.words.length, text: t.text,
      messages: t.messages.map(m => ({id: idOf.get(m.original), text: m.original, a: m.a, b: m.b}))}))
    writeJson(files.concatTexts, texts)
    log(`concat: ${texts.length} texts, ${texts.reduce((n, t) => n + t.messages.length, 0)} messages, ${texts.reduce((n, t) => n + t.words, 0)} words`)
  }
  if (!existsSync(files.longRows)) {
    const {rows, units} = longTexts(nluDir)
    writeJson(files.longRows, {rows: rows.map(({id, text, unit}) => ({id, text, unit})), units})
    log(`long: ${rows.length} rows in ${units.length} texts`)
  }
  if (!existsSync(files.longLocal)) run('node', [join(longtextDir, 'make-texts.mjs'), 'rows', files.longLocal, '--dir', join(nluDir, 'long-texts'), '--prefix', 'nlu/long-texts'])
  // the 5 documents as whole texts: their rows joined in order, as the joined texts
  if (!existsSync(files.docsLocal)) run('node', [join(longtextDir, 'make-texts.mjs'), 'units', files.docsLocal, '--rows', files.longRows, '--kind', 'document'])
  if (!existsSync(files.docs)) {
    const idOf = new Map(readJson(files.longRows).rows.map(r => [r.text, r.id]))
    const docs = readJsonl(files.docsLocal).map(t => ({id: t.id, words: t.words.length, text: t.text,
      messages: t.messages.map(m => ({id: idOf.get(m.original), text: m.original, a: m.a, b: m.b}))}))
    writeJson(files.docs, docs)
    log(`documents: ${docs.length} texts, ${docs.reduce((n, t) => n + t.messages.length, 0)} rows, ${docs.reduce((n, t) => n + t.words, 0)} words`)
  }
  const labels = readLabels(nluDir)
  keepLabelsBefore(runDir, labels, () => [...sample.map(m => m.text), ...readJson(files.longRows).rows.map(r => r.text)])
  writeState({seed, date: state.date ?? named.date ?? today, readers, combine: combos, streamConfig, share: SHARE, concatShare: CONCAT_SHARE, concatMessages: [CONCAT_MIN, CONCAT_MAX], judgeModel: JUDGE_MODEL})
  noteMemory()
}

// ---------------------------------------------------------------- read
const messagesOfPart = part => part === 'sample' ? readSample(files.sample)
  : part === 'concat' ? readJson(files.concatTexts).flatMap(t => t.messages)
  : readJson(files.longRows).rows

/** A strategy of strategies.mjs over a list of {id, text}, by run.mjs in a folder of $SOP_NLU_LOCAL_DATA; its rows. */
function runStrategy(reader, items, name) {
  const folder = join(local, `run-${name}`), sampleFile = join(folder, 'input.json')
  mkdirSync(folder, {recursive: true})
  writeFileSync(sampleFile, JSON.stringify(items))
  const trf = join(homedir(), 'models/sop-nlu-trf')
  const env = {...(reader === 'brainvss' && {SOP_NLU_BRAINVSS_READINGS: '3'}),
    SOP_NLU_SYNTAX_PYTHON: process.env.SOP_NLU_SYNTAX_PYTHON ?? join(trf, 'python-trf-one'),
    SOP_NLU_SYNTAX_MODEL: process.env.SOP_NLU_SYNTAX_MODEL ?? join(trf, 'venv/lib/python3.12/site-packages/en_core_web_trf/en_core_web_trf-3.8.0')}
  run('node', [join(syntaxDir, 'run.mjs'), folder, '--sample', sampleFile, '--strategies', join(here, 'strategies.mjs'), '--only', reader, '--jobs', '1', '--timeout', '600',
    '--reuse', folder], {env})
  return readJsonl(join(folder, `${reader}.jsonl`))
}

/** stream.py over a texts file; its lines. */
function stream(textsFile, name, mode = 'stream') {
  const out = join(local, `${name}.jsonl`)
  if (!existsSync(out)) run(PYTHON, [join(longtextDir, 'stream.py'), textsFile, out + '.part', '--mode', mode, ...mode === 'stream' ? ['--configs', streamConfig] : []])
  if (existsSync(out + '.part')) copyFileSync(out + '.part', out)
  return readJsonl(out)
}

/** stream.py lines (parts with rVSS nodes) as parts with circuits: {id, text, parts: [{a, b, sop}], error, ms, words}. */
function partsOfStream(record, text) {
  if (!record || record.error || !record.parts) return {id: record?.id, text, parts: null, error: record?.error ?? 'missing', ms: record?.ms ?? null}
  const W = wordsOf(text)
  const parts = record.parts.map(p => { let sop = null; try { sop = p.nodes ? writeNodes(text.slice(W[p.a].start, W[p.b - 1].end), p.nodes) : null } catch { sop = null } return {a: p.a, b: p.b, sop} })
  return {id: record.id, text, parts, error: null, ms: record.ms, words: record.words, config: record.config}
}

/** A message-level output (sample, long) from rows made elsewhere or by run.mjs, in the order of the part, found by id or text. */
function messageRows(part, rows) {
  const byId = new Map(rows.filter(r => r.id).map(r => [r.id, r])), byText = new Map(rows.map(r => [r.text, r]))
  return messagesOfPart(part).map(({id, text}) => {
    const row = byText.get(text) ?? (byId.get(id)?.text === text ? byId.get(id) : null)
    if (!row) return {id, text, sop: null, error: 'missing: the reader gave no line for this message', ms: null}
    return {id, text, sop: row.sop ?? null, ...Array.isArray(row.readings) ? {readings: row.readings} : {}, error: row.error ?? null, ms: row.ms ?? null, ...row.from ? {from: row.from} : {}}
  })
}

/** Long-text rows from stream.py lines: the parts' circuits joined, checked on the row's own text. */
function longRowsOfStream(lines) {
  const byId = new Map(lines.map(l => [l.id, l])), joined = new Map(readJsonl(files.longLocal).map(t => [t.id, t.text]))
  return messagesOfPart('long').map(({id, text}) => {
    const record = byId.get(id)
    if (!record) return {id, text, sop: null, error: 'missing', ms: null}
    const converted = partsOfStream(record, joined.get(id) ?? text)
    if (!converted.parts) return {id, text, sop: null, error: converted.error, ms: converted.ms}
    const bad = converted.parts.filter(p => !p.sop).length
    const sop = bad ? null : concatCircuits(converted.parts)
    const valid = !!sop && validateSyntax(text, sop).valid
    return {id, text, sop: valid ? sop : null, error: valid ? null : bad ? `${bad} of ${converted.parts.length} parts with no circuit` : 'the joined circuit is not valid', ms: converted.ms, parts: converted.parts.length}
  })
}

function readOne(reader, part) {
  const target = files.reader(reader, part), from = fromFiles[`${reader}.${part}`]
  if (existsSync(target) && !from) { log(`${reader}.${part}: kept`); return true }
  const texts = part === 'concat' ? readJson(files.concatTexts) : part === 'docs' ? readJson(files.docs) : null
  let rows, how
  if (from) {
    how = `taken from \`${relative(packageRoot, from)}\``
    const lines = readJsonl(from)
    if (part !== 'concat' && part !== 'docs') rows = part === 'long' && lines.some(l => l.parts?.some(p => p.nodes)) ? longRowsOfStream(lines) : messageRows(part, lines)
    else {
      const byId = new Map(lines.map(l => [l.id, l]))
      rows = texts.map(t => { const l = byId.get(t.id); return l?.parts?.some(p => p.nodes) ? partsOfStream(l, t.text) : l ? {id: t.id, text: t.text, ...l.parts ? {parts: l.parts} : {sop: l.sop ?? null}, error: l.error ?? null, ms: l.ms ?? null} : {id: t.id, text: t.text, parts: null, error: 'missing'} })
    }
    log(`${reader}.${part}: taken from ${relative(packageRoot, from)}`)
  } else if (part === 'sample' && strategyModules[reader]) {
    rows = messageRows(part, runStrategy(reader, readSample(files.sample), `${reader}-sample`)); how = 'run here (run.mjs, one message at a time)'
  } else if (part === 'docs' && reader === 'rvss') {
    const byId = new Map(stream(files.docsLocal, 'rvss-docs-stream').map(l => [l.id, l]))
    rows = texts.map(t => partsOfStream(byId.get(t.id), t.text)); how = `run here (stream.py, safe cuts, ${streamConfig}; each document read whole)`
  } else if (part === 'docs' && strategyModules[reader]) {
    const byId = new Map(runStrategy(reader, texts.map(t => ({id: t.id, text: t.text})), `${reader}-docs`).map(r => [r.id, r]))
    rows = texts.map(t => ({id: t.id, text: t.text, sop: byId.get(t.id)?.sop ?? null, error: byId.get(t.id)?.error ?? null, ms: byId.get(t.id)?.ms ?? null, read: 'whole'}))
    how = 'run here (run.mjs, each document read whole)'
  } else if (part === 'concat' && reader === 'rvss') {
    const byId = new Map(stream(files.concatLocal, 'rvss-concat-stream').map(l => [l.id, l]))
    rows = texts.map(t => partsOfStream(byId.get(t.id), t.text)); how = `run here (stream.py, safe cuts, ${streamConfig})`
    // the cut measures of docs/results/2026-11-29-longtext-cuts on these texts: against the labels and against rVSS's own per-message reading
    stream(files.concatLocal, 'rvss-concat-separate', 'separate')
    run('node', ['--max-old-space-size=4000', join(longtextDir, 'measure.mjs'), '--texts', files.concatLocal, '--separate', join(local, 'rvss-concat-separate.jsonl'),
      '--runs', join(local, 'rvss-concat-stream.jsonl'), '--out', join(runDir, 'concat/rvss-cuts'), '--title', `rVSS streaming on the joined texts of ${runName}`])
  } else if (part === 'concat' && strategyModules[reader]) {
    const byId = new Map(runStrategy(reader, texts.map(t => ({id: t.id, text: t.text})), `${reader}-concat`).map(r => [r.id, r]))
    rows = texts.map(t => ({id: t.id, text: t.text, sop: byId.get(t.id)?.sop ?? null, error: byId.get(t.id)?.error ?? null, ms: byId.get(t.id)?.ms ?? null, read: 'whole'}))
    how = 'run here (run.mjs, each joined text read whole)'
  } else if (part === 'long' && reader === 'rvss') {
    rows = longRowsOfStream(stream(files.longLocal, 'rvss-long-stream')); how = `run here (stream.py, safe cuts, ${streamConfig}; the parts' circuits joined per row)`
  } else if (part === 'long' && strategyModules[reader]) {
    rows = messageRows(part, runStrategy(reader, messagesOfPart('long').map(({id, text}) => ({id, text})), `${reader}-long`)); how = 'run here (run.mjs, each row read whole)'
  } else {
    log(`${reader}.${part}: MISSING. This reader is not run here: give its output with --from ${reader}.${part}=<file>`)
    return false
  }
  writeJsonl(target, rows)
  writeState({sources: {...state.sources, [`${reader}.${part}`]: how}})
  noteMemory()
  return true
}

function read() {
  const missing = []
  for (const reader of readers) for (const part of [...PARTS, 'docs']) if (!readOne(reader, part)) missing.push(`${reader}.${part}`)
  if (missing.length) log(`Missing outputs: ${missing.join(', ')}`)
  return missing
}

// ---------------------------------------------------------------- what is known: labels, earlier verdicts
/** The rows of the 5 documents read whole (readers/<reader>.docs.jsonl) override their rows read alone, unless 'longSeparate'. */
const docsRead = reader => existsSync(files.docs) && existsSync(files.reader(reader, 'docs'))
/**
 * The readings of every message of a part for one reader: Map text -> {readings: [{sop, core}], status, spans}.
 * Part 'long': the paragraphs' rows, and the documents' rows from the documents read whole (when read); part
 * 'longSeparate': every long-text row read alone.
 */
function readerMessages(reader, part) {
  const file = files.reader(reader, part === 'longSeparate' ? 'long' : part)
  if (!existsSync(file)) return null
  const lines = readJsonl(file), found = new Map()
  const joinedTexts = (texts, records) => {
    const byId = new Map(records.map(l => [l.id, l]))
    for (const t of texts) {
      messagesOfJoined(t, byId.get(t.id)).forEach(m => found.set(m.text, {readings: m.sop ? readingsOf(m.text, [m.sop]) : [], status: m.status, spans: []}))
      for (const span of mergedSpans(t, byId.get(t.id))) for (const text of span.texts) found.get(text).spans.push(span)
    }
  }
  if (part === 'concat') joinedTexts(readJson(files.concatTexts), lines)
  else {
    for (const row of lines) found.set(row.text, {readings: readingsOf(row.text, sopsOfRow(row)), status: row.sop || row.readings?.length ? 'ok' : 'error', spans: []})
    if (part === 'long' && docsRead(reader)) joinedTexts(readJson(files.docs), readJsonl(files.reader(reader, 'docs')))
  }
  return found
}
function allReaderMessages() {
  const out = {}
  const parts = [...PARTS, 'longSeparate']
  for (const reader of readers) { out[reader] = {}; for (const part of parts) out[reader][part] = readerMessages(reader, part) }
  for (const combo of combos) {
    const members = combo.split('+')
    out[combo] = {}
    for (const part of parts) {
      if (members.some(m => !out[m]?.[part])) { out[combo][part] = null; continue }
      const found = new Map()
      for (const {text} of messagesOfPart(part === 'longSeparate' ? 'long' : part)) {
        const of = members.map(m => out[m][part].get(text) ?? {readings: [], status: 'error'})
        const readings = combineReadings(of.map(x => x.readings))
        // the linked spans of the members, each once (a span is one more reading of the message)
        const spans = [...new Map(of.flatMap(x => x.spans ?? []).map(sp => [sp.text + '\0' + sp.core, sp])).values()]
        found.set(text, {readings, spans, status: readings.length ? 'ok' : of.some(x => x.status === 'merged') ? 'merged' : 'error'})
      }
      out[combo][part] = found
    }
  }
  return out
}
/** The linked spans of a reader on the joined texts (part 'concat') or the documents read whole ('long'), each once: [{text, sop, core, texts, first, last}]. */
const spansOfReader = (reader, part = 'concat') => [...new Map([...readerMessages(reader, part) ?? new Map()].flatMap(([, m]) => m.spans ?? []).map(sp => [sp.text + '\0' + sp.first + '\0' + sp.texts[0], sp])).values()]
const runTexts = () => new Set([...readSample(files.sample).map(m => m.text), ...readJson(files.longRows).rows.map(r => r.text)])

/**
 * What earlier judges decided of the run's messages, as one registry: the dataset's registry (only the lines of these
 * messages; nlu messages are normally not in it, since nlu is held out) and the verdicts of earlier runs on nlu (the
 * first NLU benchmark, earlier official runs), which stay in their run folders.
 */
function memoryOf(texts) {
  const memory = readRegistry(defaultRegistryDir, {texts})
  const fromRegistry = memory.rows
  const runs = list(named.memory) ?? ['2026-11-29-nlu-benchmark', ...readdirSync(join(RUNS)).filter(n => /-official-/u.test(n))]
  const used = {}
  for (const name of runs.filter(n => n !== runName)) {
    const dir = join(RUNS, name)
    if (!existsSync(join(dir, 'key/items.jsonl'))) continue
    const {verdicts} = readRunVerdicts(dir)
    let n = 0
    for (const [text, byCore] of verdicts) {
      if (!texts.has(text)) continue
      for (const v of byCore.values()) {
        if (v.by !== 'judge') continue
        if (addToRegistry(memory, {text, sop: v.sop, verdict: v.grade === 'L8' ? 'accepted' : 'rejected', grade: v.grade, note: v.note, judge: JUDGE_MODEL, run: name, source: (v.sources ?? []).join('+')}, `run:${name}`)) n++
      }
    }
    used[name] = n
  }
  noteMemory()
  return {memory, fromRegistry, runs: used}
}

// ---------------------------------------------------------------- judge
function judge() {
  // Codex parts judged outside this step (judge-batch.mjs run directly, e.g. several parts in parallel) become the
  // run's verdict files here too, before the pending rows are counted.
  const judgingDir = join(runDir, 'judging')
  if (existsSync(judgingDir)) for (const f of readdirSync(judgingDir)) { const k = /^packet-(\d+)\.jsonl$/u.exec(f)?.[1]; if (k) convertVerdicts(Number(k)) }
  const texts = runTexts()
  const labelsBefore = readLabelsBefore(runDir)
  const {memory, fromRegistry, runs} = memoryOf(texts)
  const byReader = allReaderMessages()
  const longTextsSet = new Set(readJson(files.longRows).rows.map(r => r.text))
  // every reading of every base reader, as the rows collectItems reads (combinations add no circuit of their own)
  const outputs = readers.map(reader => ({strategy: reader, rows: PARTS.flatMap(part => [...byReader[reader][part] ?? new Map()].flatMap(([text, m]) => m.readings.map(r => ({text, core: r.core, normal: r.sop}))))}))
  const longSpanTexts = new Set(readers.flatMap(reader => spansOfReader(reader, 'long').map(sp => sp.text)))
  const earlier = readItems(runDir)
  const first = collectItems(outputs, memory, {earlier, labels: labelsBefore})
  // the linked spans of the joined texts and of the documents read whole, with a valid sub-circuit: items of their own,
  // marked `span`, never published
  const spanOutputs = readers.map(reader => ({strategy: reader, rows: ['concat', 'long'].flatMap(part => spansOfReader(reader, part)).filter(sp => sp.core).map(sp => ({text: sp.text, core: sp.core, normal: normalForm(sp.text, sp.sop).sop}))}))
  const second = collectItems(spanOutputs, memory, {earlier: first.items, labels: labelsBefore})
  for (const item of second.added) item.span = true
  const items = second.items, added = [...first.added, ...second.added]
  const {verdicts} = readRunVerdicts(runDir)
  // how the readings were settled before any judge of this run, per reader and part
  const settled = {}
  for (const reader of readers) for (const part of PARTS) {
    const counts = settled[`${reader}.${part}`] = {readings: 0, variant: 0, earlierVerdict: 0, thisRun: 0, toJudge: 0}
    for (const [text, m] of byReader[reader][part] ?? []) for (const r of m.readings) {
      counts.readings++
      if (isVariant(labelsBefore, text, r.core)) counts.variant++
      else if (verdicts.get(text)?.get(r.core)) counts.thisRun++
      else if (lookup(memory, text, r.core)) counts.earlierVerdict++
      else counts.toJudge++
    }
  }
  for (const reader of readers) for (const part of ['concat', 'long']) {
    const counts = settled[`${reader}.${part} linked spans`] = {readings: 0, variant: 0, earlierVerdict: 0, thisRun: 0, toJudge: 0}
    for (const sp of spansOfReader(reader, part).filter(sp => sp.core)) { counts.readings++; if (verdicts.get(sp.text)?.get(sp.core)) counts.thisRun++; else counts.toJudge++ }
  }
  const spanShort = added.filter(item => item.span && !longSpanTexts.has(item.text)), spanLong = added.filter(item => item.span && longSpanTexts.has(item.text))
  const short = added.filter(item => !item.span && !longTextsSet.has(item.text)), long = added.filter(item => !item.span && longTextsSet.has(item.text))
  const size = Number(named.packet ?? 400), sizeLong = Number(named['packet-long'] ?? 20), sizeSpan = Number(named['packet-span'] ?? 20), sizeSpanLong = Number(named['packet-span-long'] ?? 5)
  const packets = [...writeJudging(runDir, items, short, size), ...long.length ? writeJudging(runDir, items, long, sizeLong) : [],
    ...spanShort.length ? writeJudging(runDir, items, spanShort, sizeSpan) : [], ...spanLong.length ? writeJudging(runDir, items, spanLong, sizeSpanLong) : []]
  copyFileSync(join(here, 'linked-span-rule.md'), join(runDir, 'judging/RULES-linked-spans.md'))
  if (!added.length && !existsSync(join(runDir, 'key/items.jsonl'))) writeJsonl(join(runDir, 'key/items.jsonl'), items)
  mkdirSync(files.codex, {recursive: true})
  for (const [name] of packets) {
    const k = /packet-(\d+)/u.exec(name)[1]
    const rows = readJsonl(join(runDir, 'judging', name))
    writeFileSync(join(files.codex, `part-${k}.csv`), writeCsv(['n', 'text', 'sop'], rows.map(r => [r.n, r.text, r.sop])))
  }
  // the estimate: every packet that has no verdicts yet
  const rulesChars = readFileSync(join(syntaxDir, 'rules.md'), 'utf8').length
  const pending = pendingPackets().filter(p => (!named['only-spans'] || p.span) && p.k >= Number(named['from-packet'] ?? 0))
  const rowChars = pending.reduce((n, p) => n + p.rows.reduce((m, r) => m + JSON.stringify(r).length, 0), 0)
  const promptChars = pending.length * (rulesChars + 900) + rowChars
  const estimate = {model: JUDGE_MODEL, mode: 'full', items: items.length, newItems: added.length, newShort: short.length, newLong: long.length,
    pendingPackets: pending.length, pendingRows: pending.reduce((n, p) => n + p.rows.length, 0), pendingLongRows: pending.filter(p => p.long).reduce((n, p) => n + p.rows.length, 0),
    pendingSpanRows: pending.filter(p => p.span).reduce((n, p) => n + p.rows.length, 0), onlySpans: !!named['only-spans'], fromPacket: named['from-packet'] ? Number(named['from-packet']) : null,
    codexCalls: pending.length, promptChars, approxInputTokens: Math.round(promptChars / 4), approxOutputTokens: Math.round(pending.reduce((n, p) => n + p.rows.length, 0) * 60),
    memory: {registryLines: fromRegistry, earlierRuns: runs}, settled}
  writeJson(files.estimate, estimate)
  log(`judge: ${estimate.pendingRows} rows wait for Codex in ${estimate.codexCalls} calls (${estimate.pendingLongRows} of them long-text rows, ${estimate.pendingSpanRows} linked spans${named['only-spans'] ? '; only the linked spans' : ''}); about ${estimate.approxInputTokens} input tokens`)
  log(JSON.stringify(settled))
  noteMemory()
  if (!named.judge) { log('No Codex call (dry): give --judge to judge them.'); return estimate }
  const max = Number(named['max-rows'] ?? 2000)
  if (estimate.pendingRows > max) { log(`Refused: ${estimate.pendingRows} rows is more than --max-rows ${max}.`); return estimate }
  for (const p of pending) {
    const part = join(files.codex, `part-${p.k}.csv`)
    run('node', [join(syntaxDir, 'codex/judge-batch.mjs'), part, '--mode', 'full', '--model', JUDGE_MODEL, '--rows', String(p.size), ...named.effort ? ['--effort', named.effort] : [],
      ...p.span ? ['--rules-extra', join(here, 'linked-span-rule.md')] : []])
    const made = convertVerdicts(p.k)
    if (!made) { log(`Codex gave no verdict for part ${p.k}: stopped (usage limit?).`); break }
  }
  return estimate
}
/**
 * The packets with rows Codex has not answered yet (no line in codex/part-<k>.verdicts.jsonl, which judge-batch.mjs
 * appends to and resumes from): [{k, rows: the rows still to judge, size: the packet's rows, long, span}].
 * A packet of linked spans (items with `span`) is judged with linked-span-rule.md added to the rules.
 */
function pendingPackets() {
  const folder = join(runDir, 'judging')
  if (!existsSync(folder)) return []
  const longSet = new Set(readJson(files.longRows).rows.map(r => r.text))
  const spanSet = new Set(readItems(runDir).filter(item => item.span).map(item => item.n))
  return readdirSync(folder).map(f => /^packet-(\d+)\.jsonl$/u.exec(f)?.[1]).filter(Boolean).map(Number).sort((a, b) => a - b)
    .map(k => {
      const all = readJsonl(join(folder, `packet-${k}.jsonl`)), raw = join(files.codex, `part-${k}.verdicts.jsonl`)
      const answered = new Set(existsSync(raw) ? readJsonl(raw).map(v => v.n) : [])
      return {k, rows: all.filter(r => !answered.has(r.n)), size: all.length, long: all.some(r => longSet.has(r.text)), span: all.some(r => spanSet.has(r.n))}
    })
    .filter(p => p.rows.length)
}
/**
 * Codex's verdicts of one part (judge-batch.mjs: {n, grade, note[, sop]}) as the run's judging files: verdicts-<k>.jsonl
 * ({n, grade, note}, what check.mjs checks) and corrections-<k>.jsonl ({n, sop}, Codex's corrected circuit of a
 * rejection). A rejection whose note quotes no words of the message is left out (its circuit stays waiting).
 */
function convertVerdicts(k) {
  const folder = join(runDir, 'judging'), source = join(files.codex, `part-${k}.verdicts.jsonl`)
  if (!existsSync(source)) return 0
  const packet = new Map(readJsonl(join(folder, `packet-${k}.jsonl`)).map(r => [r.n, r]))
  const verdicts = [], corrections = []
  for (const v of readJsonl(source)) {
    const row = packet.get(v.n)
    if (!row || (v.grade !== 'L8' && !quotesTheMessage(v.note ?? '', row.text))) continue
    verdicts.push({n: v.n, grade: v.grade, note: v.note ?? ''})
    if (v.grade !== 'L8' && v.sop) corrections.push({n: v.n, sop: v.sop})
  }
  if (!verdicts.length) return 0
  writeJsonl(join(folder, `verdicts-${k}.jsonl`), verdicts.sort((a, b) => a.n - b.n))
  writeJsonl(join(folder, `corrections-${k}.jsonl`), corrections.sort((a, b) => a.n - b.n))
  return verdicts.length
}

// ---------------------------------------------------------------- publish
/**
 * Every circuit a judge of this run accepted, for a message that had a label before the run and that is no variant of
 * it (L10), becomes a variant of the message in its nlu/ file by addVariant: appended as sop2 or sop3 while the
 * message has fewer than three variants. The nlu labels (accepted_by "codex": written by Codex and checked by a second
 * Codex pass) count as judged, so they always stay primary. A message with no label gets nothing (its accepted circuit
 * stays in the run's verdicts, which later runs read). Nothing is committed.
 */
function publish() {
  const {items, verdicts} = readRunVerdicts(runDir)
  if (!verdicts.size) { log('publish: this run has no verdicts yet (judge --judge first); nothing published.'); return }
  const before = readLabelsBefore(runDir), labels = readLabels(nluDir)
  const changes = new Map()
  let added = 0, full = 0, unlabelled = 0
  for (const item of items) {
    const verdict = verdicts.get(item.text)?.get(item.core)
    if (item.span) continue   // a linked span of a joined text is no circuit of one message: never a variant
    if (verdict?.by !== 'judge' || verdict.grade !== 'L8' || verdict.n !== item.n) continue
    if (!before.has(item.text)) { unlabelled++; continue }
    const now = changes.has(item.text) ? labelLine(changes.get(item.text)) : labels.get(item.text)
    const {change, how} = addNluVariant(item.text, now, {label: item.sop, source: item.sources.join('+'), accepted_by: 'judge'})
    if (how === 'full') full++
    if (!change) continue
    changes.set(item.text, change)
    added++
  }
  const written = changes.size ? writeLabels(labels, changes) : {rows: 0, files: [], missing: []}
  const report = {published: today, added, full, unlabelled, rows: written.rows, files: written.files.map(f => 'syntax/eval/nlu/' + f), missing: written.missing.length}
  writeJson(join(runDir, 'judging/published.json'), report)
  log(`publish: ${added} variants added in ${written.files.length} files of nlu/ (${full} messages already had three variants; ${unlabelled} accepted circuits of unlabelled messages kept in the run only).`)
  if (written.files.length) log('Check and commit the dataset: (cd ../webmeet-dataset && node tools/layers.mjs check && git add syntax/eval/nlu && git commit)')
}

// ---------------------------------------------------------------- report
function report() {
  const texts = runTexts()
  const labelsBefore = readLabelsBefore(runDir)
  const {memory} = memoryOf(texts)
  const {verdicts, problems} = readRunVerdicts(runDir)
  let labelsNow = null
  const now = () => labelsNow ??= readLabels(nluDir)
  const level = (text, core) => levelOf({text, core}, memory, verdicts, labelsBefore, now)
  const byReader = allReaderMessages()
  const names = [...readers, ...combos]
  const results = {run: runName, seed, date: state.date, readers, combine: combos, parts: {}, judge: existsSync(files.estimate) ? readJson(files.estimate) : null, verdictProblems: problems.length}
  const longRows = readJson(files.longRows)
  const wordsOfRow = new Map(longRows.rows.map(r => [r.id, wordsOf(r.text).length]))
  const textOfId = new Map(longRows.rows.map(r => [r.id, r.text]))
  /** The 100 cases of the long part by kind: cases, words, accepted (every row accepted). */
  const casesOf = outcomeOfText => Object.fromEntries(['paragraph', 'document'].map(kind => {
    const units = longRows.units.filter(u => u.kind === kind)
    return [kind, {cases: units.length, rows: units.reduce((n, u) => n + u.rows.length, 0), words: units.reduce((n, u) => n + u.rows.reduce((m, id) => m + wordsOfRow.get(id), 0), 0),
      accepted: units.filter(u => u.rows.every(id => outcomeOfText.get(textOfId.get(id)) === 'accepted')).length}]
  }))
  for (const part of [...PARTS, 'longSeparate']) {
    const messages = messagesOfPart(part === 'longSeparate' ? 'long' : part)
    if (part === 'longSeparate' && !readers.some(docsRead)) continue
    results.parts[part] = {messages: messages.length, readers: {}}
    for (const name of names) {
      const found = byReader[name][part]
      if (!found) { results.parts[part].readers[name] = null; continue }
      const score = emptyScore(), outcomeOfText = new Map()
      const spanLevel = sp => sp.core ? level(sp.text, sp.core) : null
      for (const {text} of messages) {
        const m = found.get(text) ?? {readings: [], status: 'error'}
        outcomeOfText.set(text, addToScore(score, m.readings.map(r => level(text, r.core)), m.status, (m.spans ?? []).map(spanLevel).filter(Boolean)))
      }
      const entry = {...score, ...sharesOf(score)}
      if ((part === 'concat' || part === 'long') && readers.includes(name)) {
        entry.spans = emptySpanScore()
        for (const sp of spansOfReader(name, part)) addSpanToScore(entry.spans, spanLevel(sp), sp.texts.length)
      }
      if (part === 'long' || part === 'longSeparate') {
        entry.texts = longRows.units.length
        entry.textsAccepted = longRows.units.filter(u => u.rows.every(id => outcomeOfText.get(textOfId.get(id)) === 'accepted')).length
        entry.cases = casesOf(outcomeOfText)
        const docRows = new Set(longRows.units.filter(u => u.kind === 'document').flatMap(u => u.rows.map(id => textOfId.get(id))))
        entry.documentRows = {rows: docRows.size, accepted: [...docRows].filter(text => outcomeOfText.get(text) === 'accepted').length}
      }
      results.parts[part].readers[name] = entry
    }
  }
  noteMemory()
  results.peakRssMb = Math.round(peak.rss / 2 ** 20)
  writeJson(join(runDir, 'results.json'), results)
  writeFileSync(join(runDir, 'README.md'), renderReadme(results))
  log(renderTables(results).join('\n'))
}

const pct = x => x === null || x === undefined ? '—' : (100 * x).toFixed(1) + '%'
function renderTables(results) {
  const out = []
  for (const part of [...PARTS, 'longSeparate']) {
    const p = results.parts[part]
    if (!p) continue
    const isLong = part === 'long' || part === 'longSeparate', linked = part === 'concat' || part === 'long'
    out.push(`### ${PART_NAMES[part]}`, '', `${p.messages} ${isLong ? 'rows' : 'messages'}.`, '',
      `| Reader | GOAL | L9 | L10 | L8 |${linked ? ' Accepted as part of a linked span |' : ''} Rejected (L1-L6) | No circuit (L0) |${linked ? ' Merged, span with no valid circuit |' : ''} Waiting | GOAL if every waiting reading is accepted |${isLong ? ' Whole texts accepted |' : ''}`,
      `| --- | ---: | ---: | ---: | ---: |${linked ? ' ---: |' : ''} ---: | ---: |${linked ? ' ---: |' : ''} ---: | ---: |${isLong ? ' ---: |' : ''}`)
    for (const [name, s] of Object.entries(p.readers)) {
      if (!s) { out.push(`| ${name} | no output |`); continue }
      out.push(`| ${name} | ${pct(s.goal)} | ${s.L9} | ${s.L10} | ${s.L8} |${linked ? ` ${s[LINKED] ?? 0} |` : ''} ${s.rejected} | ${s.L0} |${linked ? ` ${s.merged} |` : ''} ${s.waiting} | ${pct(s.atMost)} |${isLong ? ` ${s.textsAccepted} of ${s.texts} |` : ''}`)
    }
    if (isLong && Object.values(p.readers).some(s => s?.cases)) {
      const sep = results.parts.longSeparate?.readers ?? {}
      const c0 = Object.values(p.readers).find(s => s?.cases).cases
      out.push('', `Per case (a case is accepted when every row of it is accepted${part === 'long' ? ', a row of a linked span by the span\'s verdict' : ''}): ${c0.paragraph.cases} paragraph cases (${c0.paragraph.words.toLocaleString('en')} words, one row each) and ${c0.document.cases} document cases (${c0.document.rows} rows, ${c0.document.words.toLocaleString('en')} words).`, '',
        `| Reader | Paragraph cases accepted | Document cases accepted | All cases accepted | Document rows accepted |${part === 'long' && Object.keys(sep).length ? ' Document rows accepted, rows given separately |' : ''}`,
        `| --- | ---: | ---: | ---: | ---: |${part === 'long' && Object.keys(sep).length ? ' ---: |' : ''}`)
      for (const [name, s] of Object.entries(p.readers)) {
        if (!s?.cases) continue
        const c = s.cases, o = sep[name]?.documentRows
        out.push(`| ${name} | ${c.paragraph.accepted} of ${c.paragraph.cases} | ${c.document.accepted} of ${c.document.cases} | ${c.paragraph.accepted + c.document.accepted} of ${c.paragraph.cases + c.document.cases} | ${s.documentRows.accepted} of ${s.documentRows.rows} |${part === 'long' && Object.keys(sep).length ? ` ${o ? `${o.accepted} of ${o.rows}` : '—'} |` : ''}`)
      }
    }
    if (linked && Object.values(p.readers).some(s => s?.spans)) {
      out.push('', `Linked spans (maximal runs of consecutive ${part === 'long' ? 'rows of a document' : 'messages'} that a reader tied together across the junctions), judged as one text each:`, '',
        '| Reader | Linked spans | Messages in them | Spans accepted (messages) | Spans rejected or corrected (messages) | Spans waiting (messages) | Spans with no valid circuit (messages) |',
        '| --- | ---: | ---: | ---: | ---: | ---: | ---: |')
      for (const [name, s] of Object.entries(p.readers)) {
        if (!s?.spans) continue
        const x = s.spans
        out.push(`| ${name} | ${x.spans} | ${x.messages} | ${x.accepted} (${x.acceptedMessages}) | ${x.rejected} (${x.rejectedMessages}) | ${x.waiting} (${x.waitingMessages}) | ${x.noCircuit} (${x.noCircuitMessages}) |`)
      }
    }
    out.push('', '| Reader | Readings per message | GOAL with the first reading only | Messages with one reading | One reading, acceptable | One reading, wrong (rejected) | One reading, waiting |', '| --- | ---: | ---: | ---: | ---: | ---: | ---: |')
    for (const [name, s] of Object.entries(p.readers)) {
      if (!s) continue
      out.push(`| ${name} | ${s.meanReadings?.toFixed(2) ?? '—'} | ${pct(s.top1)} | ${s.single} (${pct(s.singleShare)}) | ${s.singleAccepted} | ${s.singleWrong} (${pct(s.singleWrongShare)} of single readings) | ${s.singleWaiting} |`)
    }
    out.push('')
  }
  return out
}
function renderReadme(results) {
  const lock = readJson(files.lock), concat = readJson(files.concatTexts), j = results.judge
  const judged = readItems(runDir).length
  const lines = [`# Official benchmark, seed ${seed} (${results.date})`, '',
    'The official benchmark of the SOP Lang syntax readers (owner\'s definition of 2026-11-29; how it works:',
    '[docs/validation/official-benchmark.md](../../docs/validation/official-benchmark.md)). The target is GOAL 98% on NLU.', '',
    '## What was measured', '',
    '| Part | What |', '| --- | --- |',
    `| Fresh 10% of NLU | ${lock.messages} of the ${lock.of} held-out messages of \`webmeet-dataset/syntax/eval/nlu/\` (Codex labels, never trained on), drawn with the seed "${seed}" (dataset commit ${lock.commit.slice(0, 9)}; \`sample.lock.json\`) |`,
    `| Joined texts | ${concat.reduce((n, t) => n + t.messages.length, 0)} messages of the sample (10%, seeded) joined in a random order into ${concat.length} texts of ${CONCAT_MIN}-${CONCAT_MAX} messages (${concat.reduce((n, t) => n + t.words, 0)} words; \`concat/texts.json\`); rVSS reads them by streaming with safe cuts (\`${results.readers.includes('rvss') ? streamConfig : '—'}\`), spaCy reads each whole text; a message is scored on the part of the reading that covers it |`,
    `| The 100 held-out long texts | the ${readJson(files.longRows).rows.length} rows of \`nlu/long-texts/\` (95 paragraphs and 5 documents), one circuit per row; "whole texts accepted" counts the 100 texts (cases) whose every row is accepted |`,
    ...existsSync(files.docs) ? [`| The 5 documents, read whole | a case is one text: each document's ${readJson(files.docs).reduce((n, t) => n + t.messages.length, 0)} rows joined in order (\`long/documents.json\`, ${readJson(files.docs).reduce((n, t) => n + t.words, 0).toLocaleString('en')} words; paragraphs of documents.jsonl that are no row left out) and read like a joined text: rVSS streams with its own safe cuts, spaCy reads each document whole; the reading is mapped back to the rows, rows tied across their boundaries form linked spans. The row boundaries are the source's own: the speaker turns of the AMI transcript and the paragraphs of the Gutenberg chapters and Wikipedia articles (\`webmeet-dataset/tools/long-texts/extract.py\`, \`syntax/train/general/long-texts/README.md\`); nobody checked that no wire crosses them. The table "rows given separately" keeps every row read alone, for comparison |`] : [], '',
    '## Results', '',
    'GOAL is the share of messages (rows) with an acceptable reading. **L9**: the reading equals a variant of the label (`sop`, `sop2`, `sop3`), no judge needed. **L10**: a judge (Codex Sol, `gpt-6.2-sol`) accepted it in this run and it differs from every variant; published, it becomes a variant. **L8**: accepted earlier (an earlier run\'s verdict) or by a judge for a message with no label. Rejected: a judge graded every reading L1-L6. A message whose readings still wait for a judge counts as not accepted; the next column gives GOAL if every waiting reading were accepted.',
    'A reader may give 1-3 readings; a message counts when one of them is acceptable. A combination such as `spacy+rvss` is the two-reading rule: one reading when both readers write the same circuit, both otherwise.',
    'In the joined texts (and in the 5 documents read whole) a message (row) whose circuit crosses its start or end (a wire or reference joining it to a neighbouring message) has no circuit of its own. The maximal run of messages tied together that way is a **linked span**: its text and the reader\'s sub-circuit for it go to the same judge with one more rule (`judging/RULES-linked-spans.md`: a link between the messages is acceptable only when it is a plausible reading of the text as written). Accepted, every message of the span counts as accepted, level "accepted as part of a linked span"; rejected or corrected, they count as rejected. A span counts as one reading of each of its messages. Linked spans are never published to nlu/. "Merged, span with no valid circuit": the span\'s sub-circuit is not valid on its own text.', '',
    ...renderTables(results)]
  if (state.sources) lines.push('Where each reader\'s output comes from:', '', '| Reader and part | Output |', '| --- | --- |', ...Object.entries(state.sources).map(([k, v]) => `| ${k} | ${v} |`), '')
  if (existsSync(join(runDir, 'concat/linked-spans.md'))) lines.push('The linked spans judged in this run, with the numbers before and after they were judged: [concat/linked-spans.md](concat/linked-spans.md).', '')
  if (existsSync(join(runDir, 'concat/rvss-cuts.md'))) lines.push('The cut measures of rVSS on the joined texts (safe cuts, junctions found, stability against its own per-message reading): [concat/rvss-cuts.md](concat/rvss-cuts.md).', '')
  lines.push('## Judging', '')
  if (j) {
    lines.push(`| Item | Count |`, '| --- | ---: |',
      `| Circuits sent to the judge in this run (items) | ${judged} |`,
      `| Rows waiting for Codex when \`judge\` last ran${j.onlySpans ? ' (--only-spans: the linked spans only)' : ''} | ${j.pendingRows} (${j.pendingLongRows} long-text rows, ${j.pendingSpanRows ?? 0} linked spans) in ${j.codexCalls} calls, about ${j.approxInputTokens.toLocaleString('en')} input tokens |`,
      `| Earlier verdicts used | ${Object.entries(j.memory.earlierRuns).map(([k, v]) => `${k}: ${v}`).join(', ') || 'none'}; registry lines: ${j.memory.registryLines} |`, '')
    const waiting = pendingPackets().reduce((n, p) => n + p.rows.length, 0)
    if (waiting) lines.push(`**${waiting} rows still wait for Codex**, so GOAL above is a lower bound; \`judge --judge\` judges them, \`report\` counts them.`, '')
    lines.push('Readings per reader and part before this run\'s judge: equal to a variant (L9), known from an earlier verdict, judged in this run, still to judge.', '',
      '| Reader and part | Readings | Variant | Earlier verdict | This run | To judge |', '| --- | ---: | ---: | ---: | ---: | ---: |',
      ...Object.entries(j.settled).map(([k, c]) => `| ${k} | ${c.readings} | ${c.variant} | ${c.earlierVerdict} | ${c.thisRun} | ${c.toJudge} |`), '')
  }
  if (existsSync(join(runDir, 'judging/published.json'))) { const p = readJson(join(runDir, 'judging/published.json')); lines.push(`Published ${p.published}: ${p.added} variants added to ${p.files.length} files of nlu/.`, '') }
  lines.push('## Files', '', '| File | What |', '| --- | --- |',
    '| `official.json` | seed, readers, combinations, settings |', '| `sample.json.gz`, `sample.lock.json` | the 10% sample and how it was drawn |',
    '| `concat/sample.json.gz`, `concat/texts.json` | the messages joined and the joined texts (word positions of every message) |',
    '| `long/rows.json` | the long-text rows and the 100 texts they form |', '| `readers/<reader>.<part>.jsonl` | every reader\'s output, per part |',
    '| `key/labels-before.jsonl`, `key/items.jsonl` | the labels before the run; the circuits sent to the judge |',
    '| `judging/` | packets, Codex parts (`codex/part-<k>.csv`), verdicts, corrections, `estimate.json`; `RULES-linked-spans.md`, the rule added for the packets of linked spans (items with `span: true` in `key/items.jsonl`) |', '| `results.json` | every number of this page |', '',
    'Commands (from `soplang-nlu`):', '', '```sh',
    `node --max-old-space-size=8000 tests/benchmark/syntax/official/run-official.mjs all --seed ${seed}${results.date !== today ? ` --date ${results.date}` : ''} --readers ${results.readers.join(',')}${results.combine.length ? ` --combine ${results.combine.join(',')}` : ''}`,
    `node --max-old-space-size=8000 tests/benchmark/syntax/official/run-official.mjs judge --seed ${seed}${results.date !== today ? ` --date ${results.date}` : ''} --judge   # --only-spans: the linked spans only`,
    `node --max-old-space-size=8000 tests/benchmark/syntax/official/run-official.mjs publish --seed ${seed}${results.date !== today ? ` --date ${results.date}` : ''}`,
    `node --max-old-space-size=8000 tests/benchmark/syntax/official/run-official.mjs report --seed ${seed}${results.date !== today ? ` --date ${results.date}` : ''}`, '```', '')
  return lines.join('\n')
}

// ---------------------------------------------------------------- main
const started = Date.now()
if (version === 2) {
  const {runV2} = await import('./run-v2.mjs')
  await runV2({step, named, runDir, local, state, prepare, writeState, run, readers, combos, dataset})
} else {
  if (step === 'prepare' || step === 'all') prepare()
  if (step === 'read' || step === 'all') read()
  if (step === 'judge' || step === 'all') judge()
  if (step === 'publish') publish()
  if (step === 'report' || step === 'all') report()
}
noteMemory()
log(`${step}: ${Math.round((Date.now() - started) / 1000)} s, peak RSS of this process ${Math.round(peak.rss / 2 ** 20)} MB`)
