import {execFile} from 'node:child_process'
import {existsSync} from 'node:fs'
import {homedir} from 'node:os'
import {promisify} from 'node:util'
import {mkdir, readdir, readFile, writeFile} from 'node:fs/promises'
import {dirname, join, relative, resolve} from 'node:path'
import {build} from 'esbuild'
import {zipEntry} from '../tools/portable-build/zip.mjs'
import {releasePath, sharedPath} from '../lib/release.mjs'
import {LOCAL_DATA, PACKAGE_ROOT} from '../lib/local-paths.mjs'

const run = promisify(execFile)
const here = import.meta.dirname
const dist = join(here, 'dist')
const assets = new Map()

async function addAsset(file, key, optional = false) {
  try {
    assets.set(key, await readFile(file, 'utf8'))
  } catch (error) {
    if (!optional || error.code !== 'ENOENT') throw error
  }
}

for (const schema of ['core', 'syntax', 'semantic-goal']) {
  await addAsset(join(PACKAGE_ROOT, 'schemas', schema, 'schema.sop'), 'schema/' + schema)
}
for (const language of ['en.goal', 'en.forms', 'en.valency']) {
  const folder = sharedPath('lexicon', language)
  const names = await readdir(folder)
  for (const name of names.filter(name => name.endsWith('.sop')).sort()) {
    await addAsset(join(folder, name), 'lexicon/' + language + '/' + name)
  }
}
for (const model of ['goalscore', 'linkscore', 'refscore']) {
  const env = process.env['SOP_GOAL_' + model.toUpperCase() + '_MODEL']
  const bundled = sharedPath('goal-rules', model, 'model.json')
  await addAsset(env ?? bundled, 'model/' + model, !env)
}

const stations = process.env.SOP_STATIONS || 'webmeet-2026-11-27'
if (!/^[\w.-]+$/u.test(stations)) throw Error('SOP_STATIONS must name a bundled station model')
await addAsset(join(PACKAGE_ROOT, 'models', 'stations', stations, 'model.json'), 'stations/' + stations)
await addAsset(join(PACKAGE_ROOT, 'tools/portable-build/selector-permutation.json'), 'brainvss/selector-permutation')
const brainPath = process.env.SOP_NLU_BRAINVSS_MODEL ?? releasePath('brainvss')
for (const filename of ['first-reading.json', 'first-reading-ens.json']) {
  await addAsset(join(brainPath, filename), 'brainvss/' + filename, true)
}

function replaceRequired(source, pattern, replacement, file) {
  if (!pattern.test(source)) throw Error('Browser build adapter no longer matches ' + file)
  return source.replace(pattern, replacement)
}

function adaptSource(file, source) {
  const replace = (pattern, replacement) => {
    source = replaceRequired(source, pattern, replacement, file)
  }
  if (file === 'lib/stations.mjs') {
    replace(/^import \{createReadStream, createWriteStream[^\n]+\n(?:import [^\n]+\n){4}/mu,
      "import {asset} from 'portable:assets'\n")
    replace(/^const repo = [\s\S]*?(?=^const opened = )/mu, `export const DEFAULT_STATION_MODEL = ${JSON.stringify(stations)}
export function stationModelNames() { return [DEFAULT_STATION_MODEL] }
export function resolveStationModel(name = DEFAULT_STATION_MODEL) {
  if (name !== DEFAULT_STATION_MODEL) throw Error('Unknown bundled station model: ' + name)
  return {name, file: 'stations/' + name}
}
`)
    replace(/JSON\.parse\(readFileSync\(file, 'utf8'\)\)/u, 'JSON.parse(asset(file))')
    replace(/^\/\*\* the command line: [\s\S]*$/mu, '')
  }
  if (file === 'tests/benchmark/syntax/lib.mjs') {
    const start = source.indexOf('const PER_WORD')
    const end = source.indexOf('// ---- the names of strategies')
    if (start < 0 || end <= start) throw Error('Browser build adapter no longer matches ' + file)
    return "import {validateSyntax, parseCircuit, writeCircuit, coreOf, schema} from '../../../lib/syntax.mjs'\n" + source.slice(start, end)
  }
  if (file === 'strategies/rvss/hierarchy-checks/v2/oracle2.mjs') {
    replace(/^import \{writeFileSync\} from 'node:fs'\n[\s\S]*?(?=^export class Fail)/mu,
      "import {parseCircuit, validateSyntax, coreOf, writeCircuit, wordsOf} from '../../../../lib/syntax.mjs'\n\n")
    replace(/^if \(process\.argv\[1\] === new URL\(import\.meta\.url\)\.pathname\) \{[\s\S]*$/mu, '')
  }
  if (file === 'strategies/syntactic-segmenter/labels.mjs') {
    replace(/^import \{readFileSync[^\n]+\n[\s\S]*?(?=^export const KINDS)/mu,
      "import {readerInput, validateSyntax, parseCircuit} from '../../lib/syntax.mjs'\n" +
      "import {cutFromCircuit, stripFlag} from '../cutter/cut-from-circuit.mjs'\n")
    replace(/^\/\/ ---------- the reverse:[\s\S]*$/mu, '')
  }
  if (file === 'strategies/brainvss/index.mjs') {
    replace(/^import \{spawn, spawnSync\}[^\n]+\n(?:import [^\n]+\n){5}/mu,
      "import {asset} from 'portable:assets'\nimport {openWorker} from '../../portableLib/brainvss/worker.mjs'\n")
    replace(/^import \{releasePath\}[^\n]+$/mu, 'export {openWorker}')
    replace(/^const workerPath = [\s\S]*?(?=^export const SELECTOR_FEATURES)/mu, 'export const inputOf = readerInput\n\n')
    replace(/  const file = join\(modelPath, 'first-reading.json'\)\n  if \(!existsSync\(file\)\) return null\n  const json = JSON.parse\(readFileSync\(file, 'utf8'\)\)/u, `  const file = 'brainvss/first-reading.json'
  const source = asset(file)
  if (!source) return null
  const json = JSON.parse(source)`)
    replace(/  const file = join\(modelPath, 'first-reading-ens.json'\)\n  if \(!existsSync\(file\)\) throw Error\('brainvss: the ensemble needs ' \+ file\)\n  const json = JSON.parse\(readFileSync\(file, 'utf8'\)\)/u, `  const file = 'brainvss/first-reading-ens.json'
  const source = asset(file)
  if (!source) throw Error('brainvss: the ensemble needs ' + file)
  const json = JSON.parse(source)`)
    replace(/join\(modelPath, json.segmenter\)/u, 'json.segmenter')
    replace(/join\(modelPath, json.segmenter\)/u, 'json.segmenter')
    replace(/!\(segmenter && \(existsSync\(join\(segmenter, 'tagger.pt'\)\) \|\| existsSync\(join\(segmenter, 'model.pt'\)\)\)\)/u,
      "segmenter !== '.'")
    replace(/^export async function openWorker[\s\S]*?(?=^export const brainvss)/mu, '')
    replace(/^    const configuredPath = [\s\S]*?(?=^    const selector)/mu, '    const modelPath = options.modelURL ?? options.modelPath\n')
    replace(/await openWorker\(\{\.\.\.options, modelPath, preload\}\)/u, `await openWorker({...options, modelURL: modelPath, branchAtoms: options.branchAtoms ?? env.SOP_NLU_BRAINVSS_BRANCH_ATOMS === '1'})`)
    replace(/import\('..\/rvss\/index.mjs'\)/u, "import('../../portableLib/rvss/index.mjs')")
    replace(/rvssWorker = await openRvss\(\{python:[\s\S]*?timeoutMs: options.timeoutMs \?\? 600000\}\)/u,
      'rvssWorker = await openRvss({modelUrl: options.rvssModel})')
  }
  if (file === 'lib/lexicon.mjs') {
    return `import {asset} from 'portable:assets'
export const LEXICON = 'lexicon'
export const lexiconPath = (...parts) => [LEXICON, ...parts].join('/')
export function readLexicon(...parts) {
  const file = lexiconPath(...parts)
  const text = asset(file)
  if (text === undefined) throw Error('Missing lexicon asset: ' + file)
  return text
}
`
  }
  if (/^lib\/(schema|syntax|semantic-goal)\.mjs$/u.test(file)) {
    replace(/^import \{readFileSync\} from 'node:fs'$/mu, "import {asset} from 'portable:assets'")
    replace(/readFileSync\(new URL\('\.\.\/schemas\/([^/]+)\/schema\.sop', import\.meta\.url\), 'utf8'\)/u, "asset('schema/$1')")
  }
  if (/^strategies\/goal-rules\/(goalscore|linkscore|refscore)\.mjs$/u.test(file)) {
    replace(/^import \{existsSync, readFileSync\} from 'node:fs'\nimport \{join\} from 'node:path'\nimport \{sharedPath\} from '[^']+'$/mu,
      "import {asset} from 'portable:assets'")
    const name = file.split('/').at(-1).slice(0, -4)
    replace(/  const file = process\.env\.SOP_GOAL_[A-Z]+_MODEL[^\n]*\n  model = existsSync\(file\) \? JSON\.parse\(readFileSync\(file, 'utf8'\)\) : null/u,
      `  const file = 'bundled model/${name}'
  const text = asset('model/${name}')
  model = text === undefined ? null : JSON.parse(text)`)
  }
  if (/^strategies\/goal-rules\/(nounkind|rolehint|implicit)\.mjs$/u.test(file)) {
    replace(/^import \{spawn\} from 'node:child_process'\n(?:import [^\n]+\n){6}/mu, '')
    if (file.endsWith('/nounkind.mjs')) {
      replace(/^const HERE = [\s\S]*?^let worker = null\n[\s\S]*?(?=^\/\*\* The kind the head)/mu,
        'export const TIME_MIN = 0.8, PHYSICAL_MIN = 0.7\n\n')
      replace(/^\/\*\* Stop the worker[^\n]+\nexport function closeNounKind[^\n]+\n/mu, '')
    } else {
      replace(/^const HERE = [\s\S]*?^async function readPiece\(text\) \{[\s\S]*?^\}\n/mu, '')
      replace(/^const byText = new Map\(\)[^\n]+\n/mu, '')
      if (file.endsWith('/implicit.mjs')) replace(/byText\.get\(part\?\.text\)/u, 'part?.implicitHint')
      else replace(/byText\.get\(part\?\.text\)/u, 'part?.roleHint')
      replace(/^export async function annotate(?:Implicit|RoleHints)\(pieces\) \{[\s\S]*?^\}\nexport function close(?:Implicit|RoleHint)[^\n]+\n/mu, '')
    }
  }
  if (file === 'strategies/goal-rules/index.mjs') {
    replace(/        \.\.\.\(piece\.timekind[^\n]+/u, `        ...(piece.timekind ? {timekind: piece.timekind, physical: piece.physical} : {}),
        roleHint: piece.roleHint, implicitHint: piece.implicitHint}`)
  }
  if (file === 'lib/goal-session.mjs') {
    source = "import {createGoalAnnotator} from '../portableLib/goals/annotate.mjs'\n" + source
    replace(/createGoalSession\(\{strategy, reader\}\)/u, 'createGoalSession({strategy, reader, annotatePieces, goalModelURL})')
    replace(/      \/\/ the noun kind head[\s\S]*?(?=      const goals = strategy\.read)/u,
      `      if (annotatePieces !== false) {
        annotatePieces ??= await createGoalAnnotator({goalModelURL}) ?? false
        if (annotatePieces) await annotatePieces(pieces)
      }
`)
    replace(/goalsOf\(\{context, input, strategy, reader\}\)/u, 'goalsOf({context, input, strategy, reader, annotatePieces, goalModelURL})')
    replace(/await createGoalSession\(\{strategy, reader\}\)/u, 'await createGoalSession({strategy, reader, annotatePieces, goalModelURL})')
  }
  if (file === 'lib/reader.mjs') {
    replace(/^import \{createAnalysisValidator\}[^\n]+\n/mu, '')
    replace(/  const knowledgeDir = configuration\.knowledgeDir[^\n]*\n  const validate = [^\n]+/u,
      '  const validate = configuration.validate')
  }
  return source
}

const browserSources = {
  name: 'portable-sources',
  setup(bundler) {
    bundler.onResolve({filter: /^portable:assets$/}, args => ({path: args.path, namespace: 'portable'}))
    bundler.onLoad({filter: /^portable:assets$/, namespace: 'portable'}, () => ({
      contents: `import {inflateArchive} from './archive.mjs'
const archive = await inflateArchive(new URL('./soplang-nlu-assets.zip', import.meta.url))
const assets = new Map(JSON.parse(new TextDecoder().decode(archive)))
export const asset = key => assets.get(key)`,
      resolveDir: here
    }))
    bundler.onLoad({filter: /\.mjs$/}, async args => {
      const file = relative(PACKAGE_ROOT, args.path)
      return {contents: adaptSource(file, await readFile(args.path, 'utf8')), resolveDir: dirname(args.path)}
    })
  }
}

const env = Object.fromEntries(Object.entries(process.env).filter(([name]) =>
  /^(SOP_GOAL_|SOP_NLU_)/u.test(name) && !/(_MODEL|_HEAD|_TRUNK|_DATA|_RUNS|_PYTHON|_HINTS)$/u.test(name)))
for (const name of ['SOP_NLU_SEGMENTER_HINTS', 'SOP_GOAL_NOUNKIND_HINTS']) {
  if (process.env[name]) env[name] = 'bundled'
}
await mkdir(dist, {recursive: true})
await writeFile(join(dist, 'soplang-nlu-assets.zip'), zipEntry('assets.json', JSON.stringify([...assets])))
if (!process.argv.includes('--bundle-only')) {
  const venv = join(homedir(), 'nlp-venv/bin/python')
  const python = process.env.SOP_PORTABLE_PYTHON ?? process.env.SOP_NLU_BRAINVSS_PYTHON ?? (existsSync(venv) ? venv : 'python3')
  const env = {...process.env, SOP_NLU_BRAINVSS_PYTHON: python, SOP_NLU_BRAINVSS_MODEL: brainPath}
  const rvssPath = process.env.SOP_NLU_RVSS_MODEL ?? releasePath('rvss')
  const goalTrunk = process.env.SOP_GOAL_NOUNKIND_TRUNK ?? releasePath('brainvss')
  const nounHead = process.env.SOP_GOAL_NOUNKIND_HEAD ?? sharedPath('syntactic-segmenter/nounkind/n1/nounkind.pt')
  const timeHead = process.env.SOP_GOAL_TIMEKIND_HEAD ?? sharedPath('syntactic-segmenter/timekind/t1/timekind.pt')
  const goalArgs = ['noun=' + nounHead, 'time=' + timeHead]
  if (process.env.SOP_GOAL_ROLEHINT === 'on') {
    goalArgs.push('role=' + (process.env.SOP_GOAL_ROLEHINT_HEAD ?? join(LOCAL_DATA, 'syntactic-segmenter/rolehint/r1/rolehint.pt')))
  }
  if (process.env.SOP_GOAL_IMPLICIT === 'on' || process.env.SOP_GOAL_STACK === 'on') {
    goalArgs.push('implicit=' + (process.env.SOP_GOAL_IMPLICIT_HEAD ?? join(LOCAL_DATA, 'syntactic-segmenter/implicit/i2/implicit.pt')))
  }
  if (process.env.SOP_GOAL_NOUNKIND_HINTS) goalArgs.push('hints=' + process.env.SOP_GOAL_NOUNKIND_HINTS)
  const commands = [
    [process.execPath, [join(here, 'brainvss/model/build.mjs')]],
    [python, [join(PACKAGE_ROOT, 'tools/portable-build/rvss.py'), rvssPath, dist]],
    [python, [join(PACKAGE_ROOT, 'tools/portable-build/goal-heads.py'), goalTrunk, join(dist, 'goal-heads.zip'), ...goalArgs]]
  ]
  for (const [program, args] of commands) {
    const {stdout, stderr} = await run(program, args, {cwd: PACKAGE_ROOT, env})
    if (stdout.trim()) console.log(stdout.trim())
    if (stderr.trim()) console.error(stderr.trim())
  }
}
await build({
  // esbuild includes relative module paths in comments and initializers.
  // Pin this base for both npm --prefix and direct calls from the root.
  absWorkingDir: PACKAGE_ROOT,
  entryPoints: [resolve(here, 'index.mjs')],
  outfile: join(dist, 'soplang-nlu.mjs'),
  bundle: true,
  format: 'esm',
  platform: 'browser',
  target: 'es2022',
  define: {'process.env': JSON.stringify(env)},
  plugins: [browserSources],
  logLevel: 'info'
})
