import {mkdir, readdir, readFile} from 'node:fs/promises'
import {dirname, join, relative, resolve} from 'node:path'
import {build} from 'esbuild'
import {LOCAL_DATA, PACKAGE_ROOT} from '../lib/local-paths.mjs'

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
  const folder = join(LOCAL_DATA, 'lexicon', language)
  const names = await readdir(folder)
  for (const name of names.filter(name => name.endsWith('.sop')).sort()) {
    await addAsset(join(folder, name), 'lexicon/' + language + '/' + name)
  }
}
for (const model of ['goalscore', 'linkscore']) {
  const env = process.env['SOP_GOAL_' + model.toUpperCase() + '_MODEL']
  const bundled = join(LOCAL_DATA, 'goal-rules', model, 'model.json')
  await addAsset(env ?? bundled, 'model/' + model, !env)
}

function replaceRequired(source, pattern, replacement, file) {
  if (!pattern.test(source)) throw Error('Browser build adapter no longer matches ' + file)
  return source.replace(pattern, replacement)
}

function adaptSource(file, source) {
  const replace = (pattern, replacement) => {
    source = replaceRequired(source, pattern, replacement, file)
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
  if (/^strategies\/goal-rules\/(goalscore|linkscore)\.mjs$/u.test(file)) {
    replace(/^import \{existsSync, readFileSync\} from 'node:fs'\nimport \{join\} from 'node:path'\nimport \{LOCAL_DATA\} from '[^']+'$/mu,
      "import {asset} from 'portable:assets'")
    const name = file.split('/').at(-1).slice(0, -4)
    replace(/  const file = process\.env\.SOP_GOAL_[A-Z]+_MODEL[^\n]*\n  model = existsSync\(file\) \? JSON\.parse\(readFileSync\(file, 'utf8'\)\) : null/u,
      `  const text = asset('model/${name}')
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
      replace(/^export async function annotate(?:Implicit|RoleHints)\(pieces\) \{[\s\S]*?^\}\nexport function close(?:Implicit|RoleHint)[^\n]+\n/mu, '')
    }
  }
  if (file === 'lib/goal-session.mjs') {
    replace(/createGoalSession\(\{strategy, reader\}\)/u, 'createGoalSession({strategy, reader, annotatePieces})')
    replace(/      \/\/ the noun kind head[\s\S]*?(?=      const goals = strategy\.read)/u,
      '      await annotatePieces?.(pieces)\n')
    replace(/goalsOf\(\{context, input, strategy, reader\}\)/u, 'goalsOf({context, input, strategy, reader, annotatePieces})')
    replace(/await createGoalSession\(\{strategy, reader\}\)/u, 'await createGoalSession({strategy, reader, annotatePieces})')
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
      contents: `const assets = new Map(${JSON.stringify([...assets])})
export const asset = key => assets.get(key)`
    }))
    bundler.onLoad({filter: /\.mjs$/}, async args => {
      const file = relative(PACKAGE_ROOT, args.path)
      return {contents: adaptSource(file, await readFile(args.path, 'utf8')), resolveDir: dirname(args.path)}
    })
  }
}

const env = Object.fromEntries(Object.entries(process.env).filter(([name]) =>
  /^(SOP_GOAL_|SOP_NLU_)/u.test(name) && !/(_MODEL|_HEAD|_TRUNK|_DATA|_PYTHON|_HINTS)$/u.test(name)))
await mkdir(dist, {recursive: true})
await build({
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
