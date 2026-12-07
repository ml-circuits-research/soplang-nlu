// Copies the light record of measurement runs from the runs folder (SOP_NLU_RUNS, lib/local-paths.mjs) into git, under
// docs/results/<run>/: every .md file, results.json, and every other .json file that one of those .md files links to,
// each under 200 KB. The rest of a run (samples, packets, readings, verdicts, logs) stays in the runs folder.
// The run's pages are written as if the run folder stood at eval-results/<run>/ of the repository (the place of runs
// until 2026-12-07; the report writers still link from there): each relative link is rewritten for docs/results/<run>/,
// and a link to a file left in the runs folder becomes the text `$SOP_NLU_RUNS/<run>/<file>`.
//   node tools/results-record.mjs <run name>...     (or --all: every run folder; --dry-run: list, copy nothing)
import {copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync} from 'node:fs'
import {dirname, join, normalize, relative} from 'node:path'
import {PACKAGE_ROOT, RESULTS_RECORD, RUNS} from '../lib/local-paths.mjs'

export const MAX_BYTES = 200_000

/** The light files of one run folder: paths relative to the run folder. */
export function lightFiles(runDir) {
  const all = []
  const walk = dir => {
    for (const name of readdirSync(dir).sort()) {
      const path = join(dir, name), st = statSync(path)
      if (st.isDirectory()) { if (!name.startsWith('.')) walk(path) } else if (st.isFile() && st.size < MAX_BYTES) all.push(relative(runDir, path))
    }
  }
  walk(runDir)
  const md = all.filter(f => f.endsWith('.md'))
  const linked = new Set()
  for (const f of md) {
    for (const m of readFileSync(join(runDir, f), 'utf8').matchAll(/\]\(([^)\s#]+)/gu)) {
      if (/^[a-z]+:/iu.test(m[1])) continue
      linked.add(normalize(join(dirname(f), m[1])))
    }
  }
  return all.filter(f => f.endsWith('.md') || f.split('/').pop() === 'results.json' || (f.endsWith('.json') && linked.has(f)))
}

/** A page of the run (path f relative to the run folder) with its links rewritten for docs/results/<run>/<f>. */
export function recordPage(text, run, f, light) {
  const old = join('eval-results', run, f), now = relative(PACKAGE_ROOT, join(RESULTS_RECORD, run, f))
  return text.replace(/(!?)\[([^\]\n]*)\]\(([^)\s#]+)(#[^)\s]*)?\)/gu, (m, bang, label, target, anchor = '') => {
    if (/^[a-z][a-z0-9+.-]*:/iu.test(target) || target.startsWith('/')) return m
    const abs = normalize(join(dirname(old), target)).replace(/\/$/u, '')
    if (abs.startsWith('..')) return m
    let to = abs
    if (abs === 'eval-results' || abs.startsWith('eval-results/')) {
      const rest = abs.slice('eval-results/'.length), [r, ...p] = rest.split('/')
      const kept = r === run ? light.has(p.join('/')) || !p.length : existsSync(join(RESULTS_RECORD, rest))
      if (!kept) return `${label} (\`$SOP_NLU_RUNS/${rest}\`)`
      to = relative(PACKAGE_ROOT, join(RESULTS_RECORD, rest))
    }
    return `${bang}[${label}](${relative(dirname(now), to) || '.'}${target.endsWith('/') ? '/' : ''}${anchor})`
  })
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const args = process.argv.slice(2), dry = args.includes('--dry-run')
  const names = args.includes('--all') ? readdirSync(RUNS).filter(n => statSync(join(RUNS, n)).isDirectory()) : args.filter(a => !a.startsWith('--'))
  if (!names.length) { console.error('Usage: node tools/results-record.mjs <run name>... | --all [--dry-run]'); process.exit(2) }
  let copied = 0
  for (const name of names) {
    const runDir = join(RUNS, name)
    if (!existsSync(runDir)) { console.error(`no run folder ${runDir}`); process.exitCode = 1; continue }
    const files = lightFiles(runDir), light = new Set(files)
    for (const f of files) {
      const to = join(RESULTS_RECORD, name, f)
      if (!dry) {
        mkdirSync(dirname(to), {recursive: true})
        if (f.endsWith('.md')) writeFileSync(to, recordPage(readFileSync(join(runDir, f), 'utf8'), name, f, light))
        else copyFileSync(join(runDir, f), to)
      }
      copied++
      if (dry) console.log(relative(process.cwd(), to))
    }
  }
  console.log(`${dry ? 'would copy' : 'copied'} ${copied} files of ${names.length} runs into ${relative(process.cwd(), RESULTS_RECORD) || RESULTS_RECORD}`)
}
