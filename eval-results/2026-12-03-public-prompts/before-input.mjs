// Reproduce the pre-fix reader input without changing the shared checkout or installed readers.
import {execFileSync} from 'node:child_process'
import {fileURLToPath} from 'node:url'
const repo = fileURLToPath(new URL('../../', import.meta.url))
const syntax = new URL('../../lib/syntax.mjs', import.meta.url).href
export async function load(url, context, nextLoad) {
  if (url !== syntax) return nextLoad(url, context)
  const source = execFileSync('git', ['-C', repo, 'show', '004b83a^:lib/syntax.mjs'], {encoding: 'utf8'})
  return {format: 'module', source, shortCircuit: true}
}
