// soplang-nlu depends on one other repository only: webmeet-dataset (the data, lib/dataset-paths.mjs). This test
// fails when live code names a path into another repository beside it (sop-to-action, sop-knowledge-worlds, ...).
// Live code: lib/, strategies/ (archived strategies left out: those with a folder in tests/archived/), tests/ (not
// tests/archived/), tools/, bin/, workflows/, run-scripts/. Runtime tools are not code dependencies and are allowed where
// documented: the local language-model server (../local-llm, only through tools/local-llm.sh) and the pworker URL (an
// environment variable read by tests/benchmark/local-llm-endpoint.mjs). Archived code may keep its old paths.
// The local data and runs folders beside the checkout (../local-data, ../runs) are named only by the paths module
// (lib/local-paths.mjs and its Python and shell sides); a second test checks that no live code names the old in-repo
// folders (.local-data/, eval-results/, worlds/) any more.
import test from 'node:test'
import assert from 'node:assert/strict'
import {existsSync, readdirSync, readFileSync, statSync} from 'node:fs'
import {basename, join, relative, resolve} from 'node:path'

const root = resolve(import.meta.dirname, '..')
const parent = resolve(root, '..')
const ALLOWED = new Set(['soplang-nlu', 'webmeet-dataset'])
// the runtime tools and the one file allowed to name each
const PATHS_MODULE = ['lib/local-paths.mjs', 'lib/local_paths.py', 'tools/local-paths.sh']
const RUNTIME = {'local-llm': ['tools/local-llm.sh'], 'local-data': PATHS_MODULE, 'runs': PATHS_MODULE}
// the sibling repositories known on 2026-12-07, and every folder beside this checkout
const KNOWN = ['sop-to-action', 'sop-knowledge-worlds', 'soplang-words-lib', 'symbolic-spell', 'pb-head', 'st-head',
  'Ploinky-Worker', 'local-llm', 'external', 'local-data', 'runs', 'backups']
const siblings = [...new Set([...KNOWN, ...readdirSync(parent).filter(name => !name.startsWith('.') && statSync(join(parent, name)).isDirectory())])]
  .filter(name => !ALLOWED.has(name))
const escape = s => s.replace(/[.*+?^${}()|[\]\\]/gu, '\\$&')
// a path to a sibling: its name after `/` or a quote, followed by `/`, a quote or the end of the path
// Folders with a common name (runs, local-data, backups) count only when reached from the parent: `../runs/`.
const COMMON = new Set(['runs', 'local-data', 'backups'])
const pathTo = name => COMMON.has(name)
  ? new RegExp(`(?:\\.\\.|sopworlds)/${escape(name)}(?=[/'"\`]|$)`, 'mu')
  : new RegExp(`(?:/|['"\`])${escape(name)}(?=[/'"\`]|$)`, 'mu')

const CODE = /\.(m?js|cjs|py|sh|json|smt2|toml|ya?ml)$/u
const archivedStrategies = new Set(readdirSync(join(root, 'tests/archived')).filter(name => existsSync(join(root, 'strategies', name))))
const skipDir = path => {
  const rel = relative(root, path)
  return /(^|\/)(node_modules|__pycache__|\.venv|venv)$/u.test(rel) || rel === 'tests/archived' ||
    (rel.startsWith('strategies/') && rel.split('/').length === 2 && archivedStrategies.has(basename(rel)))
}
const files = dir => !existsSync(dir) ? [] : readdirSync(dir).sort().flatMap(name => {
  const path = join(dir, name)
  if (statSync(path).isDirectory()) return skipDir(path) ? [] : files(path)
  return CODE.test(name) && statSync(path).size < 5e6 ? [path] : []
})
const self = resolve(import.meta.filename)
const live = ['lib', 'strategies', 'tests', 'tools', 'bin', 'workflows', 'run-scripts'].flatMap(dir => files(join(root, dir))).filter(file => file !== self)

test('live code names no path into a sibling repository other than webmeet-dataset', () => {
  assert.ok(live.length > 100, 'the live code was found')
  assert.ok(archivedStrategies.has('z3') && !archivedStrategies.has('brainvss'))
  const found = []
  for (const file of live) {
    const rel = relative(root, file), source = readFileSync(file, 'utf8')
    for (const name of siblings) {
      if (RUNTIME[name]?.includes(rel)) continue
      const match = pathTo(name).exec(source)
      if (match) found.push(`${rel}:${source.slice(0, match.index).split('\n').length} names ${name}`)
    }
  }
  assert.deepEqual(found, [])
})

test('the check finds a path to a sibling and lets a word pass', () => {
  assert.match("join(root, '../sop-to-action/.cache')", pathTo('sop-to-action'))
  assert.match("NLU.parent / 'sop-knowledge-worlds'", pathTo('sop-knowledge-worlds'))
  assert.doesNotMatch('copied from sop-knowledge-worlds once', pathTo('sop-knowledge-worlds'))
  assert.doesNotMatch("import x from './local-llm-endpoint.mjs'", pathTo('local-llm'))
  assert.doesNotMatch('the server of tools/local-llm.sh', pathTo('local-llm'))
  assert.match("join(root, '../runs/soplang-nlu')", pathTo('runs'))
  assert.doesNotMatch("join(E, 'runs', name)", pathTo('runs'))
})

// The folders that left the repository on 2026-12-07 (.local-data/ -> SOP_NLU_LOCAL_DATA, eval-results/ -> SOP_NLU_RUNS,
// worlds/ -> webmeet-dataset/lexicon with the installed copy in SOP_NLU_LOCAL_DATA/lexicon): live code reaches them only
// through the paths module, so no live file names them. Comments that cite a run record name docs/results/<run>.
// The runs folder outside the repo (../runs/soplang-nlu/eval-results) is not the old in-repo folder, and
// tools/results-record.mjs maps the old in-repo links of a run's pages, so it names the old folder on purpose.
const OLD = /(?<![\w$-])\.local-data(?![\w-])|(?<![\w$/-])eval-results(?![\w-])|(?<![\w$./-])worlds\//u
const NAMES_OLD_ON_PURPOSE = ['tools/results-record.mjs']
test('live code names no in-repo .local-data/, eval-results/ or worlds/ folder', () => {
  const found = []
  // code files (result records in .json keep the paths they were written with) and the workflow pages
  const workflows = (function md(dir) { return readdirSync(dir).flatMap(n => statSync(join(dir, n)).isDirectory() ? md(join(dir, n)) : n.endsWith('.md') ? [join(dir, n)] : []) })(join(root, 'workflows'))
  for (const file of [...live.filter(f => /\.(m?js|cjs|py|sh)$/u.test(f)), ...workflows]) {
    const rel = relative(root, file)
    if (PATHS_MODULE.includes(rel) || NAMES_OLD_ON_PURPOSE.includes(rel)) continue
    readFileSync(file, 'utf8').split('\n').forEach((line, i) => { if (OLD.test(line)) found.push(`${rel}:${i + 1}: ${line.trim().slice(0, 120)}`) })
  }
  assert.deepEqual(found, [])
})
