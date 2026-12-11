// Which failure reports of nlu-demo are new, changed or not yet processed into the external-fails suite?
//   SOP_NLU_DEMO=<the nlu-demo checkout> node tests/benchmark/semantic-goal/external-fails/check-sources.mjs [--demo <dir>]
// Compares nlu-demo/fails, nlu-demo/fail-proposal and the captures the cases point into with sources.json (written by
// build-cases.mjs). Reads nlu-demo only. Exit code 1 when something needs processing.
import {existsSync, readFileSync, readdirSync, statSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {execFileSync} from 'node:child_process'
import {dirname, join} from 'node:path'
import {fileURLToPath} from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))
const i = process.argv.indexOf('--demo')
const sources = JSON.parse(readFileSync(join(here, 'sources.json'), 'utf8'))
const DEMO = i > 0 ? process.argv[i + 1] : process.env.SOP_NLU_DEMO
if (!DEMO) throw Error('give the nlu-demo checkout: --demo <dir> or SOP_NLU_DEMO')
const sha = file => statSync(join(DEMO, file)).isDirectory()
  ? createHash('sha256').update(readdirSync(join(DEMO, file)).sort().map(f => f + ':' + sha(file + '/' + f)).join('\n')).digest('hex')   // a folder: its files
  : createHash('sha256').update(readFileSync(join(DEMO, file))).digest('hex')
const known = new Map(sources.files.map(f => [f.file, f]))
const now = ['fails', 'fail-proposal'].flatMap(dir => existsSync(join(DEMO, dir)) ? readdirSync(join(DEMO, dir)).sort().map(f => `${dir}/${f}`) : [])
let commit = null
try { commit = execFileSync('git', ['-C', DEMO, 'rev-parse', '--short', 'HEAD'], {encoding: 'utf8'}).trim() } catch {}
console.log(`nlu-demo ${commit} (suite built from ${sources.demoCommit} on ${sources.built})`)
const out = []
for (const f of now) if (!known.has(f)) out.push(['new', f])
for (const [f, entry] of known) {
  // a source retired upstream stays in the suite with its recorded sha (its cases are never dropped): not reported
  if (!existsSync(join(DEMO, f))) { if (!entry.retired) out.push(['gone', f]); continue }
  if (sha(f) !== entry.sha256) out.push(['changed', f])
  else if (entry.status === 'processed' && !entry.cases.length && !entry.note) out.push(['unprocessed', f])
}
for (const [kind, f] of out) console.log(`${kind.padEnd(12)} ${f}${known.get(f)?.status?.startsWith('not ours') ? '  (' + known.get(f).status + ')' : ''}`)
if (!out.length) console.log('nothing new: every source is processed and unchanged')
process.exit(out.some(([kind, f]) => !known.get(f)?.status?.startsWith('not ours')) ? 1 : 0)
