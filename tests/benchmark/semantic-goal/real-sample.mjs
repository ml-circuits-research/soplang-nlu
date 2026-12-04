// Run the goal-rules strategy on a fixed sample of real sessions and count what it does, without judging meaning.
//   node tests/benchmark/semantic-goal/real-sample.mjs [label] [--out .local-data/semantic-goal/real-sample-1]
// Sample: 300 rows of webmeet-dataset/semantic-goal/real-pending (the training part; real-pending-eval is never read),
// stratified by source and by empty or non-empty context: 100 GSM8K, 100 WildChat, 50 + 50 OpenAssistant. Within a
// stratum the rows are ranked by SHA-256("real-sample-1\0" + source_id). Syntax: the spaCy reader on the CPU, one
// process (environment as tests/benchmark/syntax/official/read-v2.mjs). Every part read is kept in
// <out>/syntax-cache.jsonl, so a later run with changed goal rules reads no part again.
// Writes <out>/sample.jsonl, <out>/goals.<label>.jsonl, <out>/counts.<label>.json and <out>/reading.<label>.md (60 goals,
// 20 per source, for a reading by a person).
import {appendFileSync, existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {homedir} from 'node:os'
import {join} from 'node:path'
import {fileURLToPath} from 'node:url'
import {partsOf, parseGoalCircuit, partsOfGoal, refsOf, THIRD_PERSON, validateGoals, valuesOf} from '../../../lib/semantic-goal.mjs'
import {goalsOf} from '../../../lib/goal-session.mjs'
import {goalRules} from '../../../strategies/goal-rules/index.mjs'
import {readCsv} from '../syntax/lib.mjs'

const here = fileURLToPath(new URL('.', import.meta.url))
const packageRoot = join(here, '../../..')
const args = process.argv.slice(2)
const label = args.find(a => !a.startsWith('--') && args[args.indexOf(a) - 1] !== '--out') ?? 'before'
const out = join(packageRoot, args.includes('--out') ? args[args.indexOf('--out') + 1] : '.local-data/semantic-goal/real-sample-1')
const pool = join(packageRoot, '../webmeet-dataset/semantic-goal/real-pending')
mkdirSync(out, {recursive: true})
const sha = text => createHash('sha256').update(text, 'utf8').digest('hex')
const clip = (text, n) => text.length > n ? text.slice(0, n - 1) + '…' : text

// ---- the sample
function sample() {
  const file = join(out, 'sample.jsonl')
  if (existsSync(file)) return readFileSync(file, 'utf8').split('\n').filter(Boolean).map(line => JSON.parse(line))
  const strata = {gsm8k: [], wildchat: [], 'oasst2/empty': [], 'oasst2/context': []}
  for (const source of ['gsm8k', 'wildchat', 'oasst2']) for (const f of readdirSync(join(pool, source)).filter(f => f.endsWith('.csv')).sort()) {
    const [header, ...body] = readCsv(readFileSync(join(pool, source, f), 'utf8'))
    for (const cells of body) {
      const row = Object.fromEntries(header.map((name, k) => [name, cells[k] ?? '']))
      const stratum = source === 'oasst2' ? source + (row.context ? '/context' : '/empty') : source
      strata[stratum].push({source, stratum, ...row})
    }
  }
  const size = {gsm8k: 100, wildchat: 100, 'oasst2/empty': 50, 'oasst2/context': 50}
  const rows = Object.entries(strata).flatMap(([name, list]) =>
    list.sort((a, b) => sha('real-sample-1\0' + a.source_id) < sha('real-sample-1\0' + b.source_id) ? -1 : 1).slice(0, size[name]))
  writeFileSync(file, rows.map(r => JSON.stringify(r)).join('\n') + '\n')
  return rows
}

// ---- the syntax reader, behind a cache of every part read
async function spacyReader() {
  const trf = join(homedir(), 'models/sop-nlu-trf')
  Object.assign(process.env, {CUDA_VISIBLE_DEVICES: '', OMP_NUM_THREADS: '1', OPENBLAS_NUM_THREADS: '1', MKL_NUM_THREADS: '1',
    SOP_STATIONS: 'webmeet-2026-11-27', SOP_NLU_SYNTAX_PYTHON: join(trf, 'python-trf-one'),
    SOP_NLU_SYNTAX_MODEL: join(trf, 'venv/lib/python3.12/site-packages/en_core_web_trf/en_core_web_trf-3.8.0')})
  const {createReader} = await import('../../../lib/index.mjs')
  const {spacy} = await import('../../../strategies/spacy/index.mjs')
  return createReader({strategy: spacy, device: 'cpu', timeoutMs: 600000})
}
function cachedReader() {
  const file = join(out, 'syntax-cache.jsonl'), cache = new Map()
  if (existsSync(file)) for (const line of readFileSync(file, 'utf8').split('\n').filter(Boolean)) { const r = JSON.parse(line); cache.set(r.text, r) }
  let inner = null
  return {
    cache,
    async propose(text) {
      if (!cache.has(text)) {
        inner ??= await spacyReader()
        const {candidates = [], error} = await inner.propose(text)
        const r = {text, sop: candidates[0]?.sop ?? null, error: candidates.length ? null : error ?? 'no circuit'}
        cache.set(text, r)
        appendFileSync(file, JSON.stringify(r) + '\n')
      }
      const {sop, error} = cache.get(text)
      return sop ? {candidates: [{sop}], error: null} : {candidates: [], error}
    },
    async close() { await inner?.close() }
  }
}

// ---- what a goal circuit holds
// Reference words beyond the third-person pronouns the checker knows: pronouns of the "one" type and words that point
// back as dependents (possessive and demonstrative pronouns, "same", "such", "other").
const REFERENCE_HEAD = new Set(['one', 'ones', 'same', 'other', 'others', 'another', 'former', 'latter', 'such', 'both', 'either', 'neither'])
const REFERENCE_DEPENDENT = new Set(['his', 'her', 'its', 'their', 'this', 'that', 'these', 'those', 'same', 'such', 'other', 'former', 'latter', 'above', 'following', 'said'])
const value = (wire, key) => valuesOf(wire).find(([k]) => k === key)?.[1]
const words = wire => valuesOf(wire).map(([, v]) => v).join(' ')
function describe(sop) {
  const wires = parseGoalCircuit(sop), parts = partsOfGoal(wires), byId = new Map(wires.map(w => [w.id, w]))
  const anaphors = new Set(parts.anaphora.flatMap(({wire}) => refsOf(wire, 'anaphor')))
  const unresolved = new Set(refsOf(parts.goal, 'unresolved'))
  const status = id => anaphors.has(id) ? 'bound' : unresolved.has(id) ? 'unresolved' : 'unmarked'
  const own = wires.filter(w => parts.own.has(w.id))
  const references = []
  for (const w of own.filter(w => w.type === 'syntax.nominal')) {
    const head = (value(w, 'head') ?? '').toLowerCase(), deps = valuesOf(w).filter(([k]) => k === 'dependent').map(([, v]) => v.toLowerCase())
    if (THIRD_PERSON.has(head)) references.push({word: head, as: 'pronoun', status: status(w.id)})
    else if (REFERENCE_HEAD.has(head)) references.push({word: deps.includes('the') && head !== 'one' ? 'the ' + head : head, as: 'head', status: status(w.id)})
    else if (deps[0] === 'the') references.push({word: 'the', as: 'definite', status: status(w.id)})
    for (const d of deps) if (REFERENCE_DEPENDENT.has(d)) references.push({word: d, as: 'dependent', status: status(w.id)})
  }
  const [content] = refsOf(parts.goal, 'content')
  const form = byId.get(content)?.slots.find(([k]) => k === 'form')?.[1] ?? byId.get(content)?.type.replace('syntax.', '')
  return {
    kind: parts.goal.type.split('.').at(-1), form, givens: refsOf(parts.goal, 'given').length,
    fragment: form === 'fragment' ? status(content) : null,
    ownWords: own.reduce((n, w) => n + valuesOf(w).reduce((m, [, v]) => m + v.split(/\s+/u).length, 0), 0),
    references,
    anaphora: parts.anaphora.map(({wire}) => refsOf(wire, 'anaphor').map(id => words(byId.get(id))).join(' ') + ' -> ' +
      refsOf(wire, 'antecedent').map(id => clip(byId.get(id).type === 'syntax.nominal' ? words(byId.get(id)) : '[clause: ' + words(byId.get(id)) + ']', 60)).join(' + ')),
    unresolved: [...unresolved].map(id => words(byId.get(id)))
  }
}

// ---- read and count
const rows = sample()
const reader = cachedReader()
const results = []
try {
  let n = 0
  for (const row of rows) {
    const {goals, error} = await goalsOf({context: row.context, input: row.input, strategy: goalRules, reader})
    const parts = partsOf(row.input).map(p => reader.cache.get(p.text)?.sop ?? null)
    const check = validateGoals({context: row.context, input: row.input, goals: goals.map(g => g.sop), syntax: parts.every(Boolean) ? parts : undefined})
    results.push({source_id: row.source_id, stratum: row.stratum, error, inputFailed: parts.some(p => !p), goals: goals.map(g => ({sop: g.sop, ...describe(g.sop)})),
      valid: check.valid, findings: check.findings.map(f => f.code + (f.severity === 'warning' ? ' (warning)' : ''))})
    if (++n % 20 === 0) console.error(`${n}/${rows.length}`)
  }
} finally { await reader.close() }
writeFileSync(join(out, `goals.${label}.jsonl`), results.map(r => JSON.stringify(r)).join('\n') + '\n')

const tally = (list, key = x => x) => list.reduce((m, x) => (m[key(x)] = (m[key(x)] ?? 0) + 1, m), {})
const sorted = object => Object.fromEntries(Object.entries(object).sort((a, b) => b[1] - a[1]))
const goals = results.flatMap(r => r.goals.map(g => ({...g, source: r.stratum.split('/')[0]})))
const refs = goals.flatMap(g => g.references)
const bucket = n => n >= 6 ? '6+' : String(n)
const counts = {
  rows: results.length,
  readerFailedRows: results.filter(r => r.error).length,
  readerFailedInputRows: results.filter(r => r.inputFailed).length,
  rowsWithoutGoal: results.filter(r => !r.goals.length).length,
  goals: goals.length,
  goalsPerRow: tally(results, r => bucket(r.goals.length)),
  kinds: tally(goals, g => g.kind),
  kindsBySource: Object.fromEntries(['gsm8k', 'wildchat', 'oasst2'].map(s => [s, tally(goals.filter(g => g.source === s), g => g.kind)])),
  checkerAccepted: results.filter(r => r.valid).length,
  findings: sorted(tally(results.flatMap(r => [...new Set(r.findings)]))),
  findingsTotal: sorted(tally(results.flatMap(r => r.findings))),
  thirdPersonPronouns: tally(refs.filter(r => r.as === 'pronoun'), r => r.status),
  definitePhrases: tally(refs.filter(r => r.as === 'definite'), r => r.status),
  referenceDependents: tally(refs.filter(r => r.as === 'dependent'), r => r.status),
  referenceHeads: tally(refs.filter(r => r.as === 'head'), r => r.status),
  fragments: tally(goals.filter(g => g.fragment), g => g.fragment),
  material: {goals: goals.filter(g => g.kind === 'material').length, words: goals.filter(g => g.kind === 'material').map(g => g.ownWords).sort((a, b) => a - b)},
  givensPerGoal: tally(goals.filter(g => g.kind === 'query' || g.kind === 'task' || g.kind === 'constraint'), g => bucket(g.givens)),
  goalsWithMoreThan5Givens: goals.filter(g => g.givens > 5).length,
  unboundReferenceWords: Object.entries(tally(refs.filter(r => r.status !== 'bound' && r.as !== 'definite'), r => `${r.word} (${r.as}, ${r.status})`))
    .sort((a, b) => b[1] - a[1]).slice(0, 30)
}
writeFileSync(join(out, `counts.${label}.json`), JSON.stringify(counts, null, 1) + '\n')
console.log(JSON.stringify(counts, null, 1))

// ---- 60 goals for a reading by a person: 20 per source, ranked by SHA-256 of source_id and goal number
const byRow = new Map(rows.map(r => [r.source_id, r]))
const lines = [`# Goals for reading (${label})`, '']
for (const source of ['gsm8k', 'wildchat', 'oasst2']) {
  const pick = results.filter(r => r.stratum.startsWith(source)).flatMap(r => r.goals.map((g, i) => ({r, g, i})))
    .sort((a, b) => sha('reading-1\0' + a.r.source_id + '\0' + a.i) < sha('reading-1\0' + b.r.source_id + '\0' + b.i) ? -1 : 1).slice(0, 20)
  for (const {r, g, i} of pick) {
    const row = byRow.get(r.source_id)
    lines.push(`## ${source} ${r.source_id} goal ${i + 1}/${r.goals.length}`, '',
      row.context ? 'CONTEXT: ' + clip(row.context, 500).replace(/\n+/gu, ' / ') : 'CONTEXT: (none)',
      'INPUT: ' + clip(row.input, 900).replace(/\n+/gu, ' / '), '',
      `kind=${g.kind} form=${g.form} givens=${g.givens} valid=${r.valid}`, '```', g.sop.split('\n').slice(0, 40).join('\n'), '```',
      'anaphora: ' + (g.anaphora.join(' | ') || '-'), 'unresolved: ' + (g.unresolved.join(', ') || '-'), '')
  }
}
writeFileSync(join(out, `reading.${label}.md`), lines.join('\n'))
