// Native checkpoints, separate from the browser's converted tensor archives.
// Unpack once per digest. Concurrent readers can race only to publish the same complete directory.
import {execFileSync} from 'node:child_process'
import {createHash} from 'node:crypto'
import {existsSync, mkdirSync, mkdtempSync, readFileSync, renameSync, rmSync} from 'node:fs'
import {homedir} from 'node:os'
import {join} from 'node:path'
import {LOCAL_DATA, PACKAGE_ROOT} from './local-paths.mjs'

const loaded = new Map()
export function releasePath(name) {
  if (loaded.has(name)) return loaded.get(name)
  const folder = join(PACKAGE_ROOT, 'models/release')
  const file = join(folder, name + '.zip')
  const line = readFileSync(join(folder, 'SHA256SUMS'), 'utf8').split('\n').find(l => l.endsWith('  models/release/' + name + '.zip'))
  if (!line) throw Error('Missing release checksum for ' + name)
  const digest = line.split(' ')[0]
  const cache = join(process.env.XDG_CACHE_HOME || join(homedir(), '.cache'), 'soplang-nlu')
  const path = join(cache, name + '-' + digest)
  if (!existsSync(path)) {
    if (createHash('sha256').update(readFileSync(file)).digest('hex') !== digest) throw Error('Bad checksum for ' + file)
    mkdirSync(cache, {recursive: true})
    const tmp = mkdtempSync(join(cache, 'unpack-'))
    try {
      execFileSync(process.env.SOP_NLU_PYTHON || 'python3', ['-m', 'zipfile', '-e', file, tmp])
      try { renameSync(tmp, path) } catch (e) { if (!existsSync(path)) throw e }
    } finally { rmSync(tmp, {recursive: true, force: true}) }
  }
  loaded.set(name, path)
  return path
}

export function sharedPath(...parts) {
  const local = join(LOCAL_DATA, ...parts)
  return existsSync(local) ? local : join(releasePath('shared'), ...parts)
}
