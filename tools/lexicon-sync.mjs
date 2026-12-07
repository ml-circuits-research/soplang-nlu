// Installs the lexicon: copies the word tables of webmeet-dataset/lexicon/ (the source of truth, curated next to the
// data) into the local data folder, SOP_NLU_LOCAL_DATA/lexicon/ (lib/lexicon.mjs), beside the installed models. Only the
// .sop tables and the licence files are copied; GENERATED.md (do not edit) and manifest.json (the dataset commit and a
// sha256 per file) are written beside them. The copy is replaced as a whole.
//   npm run lexicon:sync                    (node tools/lexicon-sync.mjs)
//   node tools/lexicon-sync.mjs --check     only compare: exit 1 when the copy differs from the dataset
import {createHash} from 'node:crypto'
import {execFileSync} from 'node:child_process'
import {existsSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, statSync, writeFileSync} from 'node:fs'
import {dirname, join, relative} from 'node:path'
import {DATASET} from '../lib/dataset-paths.mjs'
import {LEXICON} from '../lib/lexicon.mjs'

/** The source of truth: webmeet-dataset/lexicon/. */
export const LEXICON_SOURCE = join(DATASET, 'lexicon')
/** The files that are installed: the tables and the licences (paths relative to the lexicon folder). */
export const installedFile = rel => rel.endsWith('.sop') || /(^|\/)LICENSE[^/]*$/u.test(rel)
const GENERATED = new Set(['GENERATED.md', 'manifest.json'])

function walk(root) {
  const out = []
  const go = dir => {
    for (const name of readdirSync(dir).sort()) {
      const path = join(dir, name)
      if (statSync(path).isDirectory()) go(path)
      else out.push(relative(root, path))
    }
  }
  if (existsSync(root)) go(root)
  return out
}
const sha = text => createHash('sha256').update(text).digest('hex')

/** The installed files of a lexicon folder: Map rel -> sha256 (GENERATED.md and manifest.json left out). */
export function lexiconFiles(root, {source = false} = {}) {
  return new Map(walk(root).filter(rel => source ? installedFile(rel) : !GENERATED.has(rel)).map(rel => [rel, sha(readFileSync(join(root, rel)))]))
}

/** The differences between the dataset's lexicon and the installed copy: {missing, extra, changed} (lists of paths). */
export function lexiconDiff(source = LEXICON_SOURCE, copy = LEXICON) {
  const want = lexiconFiles(source, {source: true}), have = lexiconFiles(copy)
  return {
    missing: [...want.keys()].filter(rel => !have.has(rel)),
    extra: [...have.keys()].filter(rel => !want.has(rel)),
    changed: [...want.keys()].filter(rel => have.has(rel) && have.get(rel) !== want.get(rel)),
  }
}

function datasetCommit() {
  try {
    const head = execFileSync('git', ['-C', DATASET, 'rev-parse', 'HEAD'], {encoding: 'utf8'}).trim()
    const dirty = execFileSync('git', ['-C', DATASET, 'status', '--porcelain', '--', 'lexicon'], {encoding: 'utf8'}).trim() !== ''
    return {commit: head, uncommittedChanges: dirty}
  } catch { return {commit: null, uncommittedChanges: null} }
}

/** Copies the dataset's lexicon into the installed folder; returns the manifest. */
export function syncLexicon(source = LEXICON_SOURCE, target = LEXICON) {
  if (!existsSync(source)) throw Error(`no lexicon source at ${source} (webmeet-dataset beside soplang-nlu, or SOP_DATASET)`)
  const files = lexiconFiles(source, {source: true})
  if (!files.size) throw Error(`no .sop tables under ${source}`)
  const staging = target + '.new', old = target + '.old'
  rmSync(staging, {recursive: true, force: true})
  for (const rel of files.keys()) {
    mkdirSync(dirname(join(staging, rel)), {recursive: true})
    writeFileSync(join(staging, rel), readFileSync(join(source, rel)))
  }
  const manifest = {source: 'webmeet-dataset/lexicon', ...datasetCommit(), synced: new Date().toISOString(),
    files: Object.fromEntries(files)}
  writeFileSync(join(staging, 'manifest.json'), JSON.stringify(manifest, null, 1) + '\n')
  writeFileSync(join(staging, 'GENERATED.md'), [
    '# Generated: do not edit',
    '',
    `This folder is a copy of webmeet-dataset/lexicon/ (commit ${manifest.commit ?? 'unknown'}${manifest.uncommittedChanges ? ', with uncommitted changes' : ''}),`,
    'written by `npm run lexicon:sync` in soplang-nlu (tools/lexicon-sync.mjs). Edit the tables in the dataset and sync',
    'again; soplang-nlu reads only this copy (lib/lexicon.mjs). manifest.json lists every file with its sha256.', ''].join('\n'))
  rmSync(old, {recursive: true, force: true})
  if (existsSync(target)) renameSync(target, old)
  mkdirSync(dirname(target), {recursive: true})
  renameSync(staging, target)
  rmSync(old, {recursive: true, force: true})
  return manifest
}

if (import.meta.url === `file://${process.argv[1]}`) {
  if (process.argv.includes('--check')) {
    const diff = lexiconDiff()
    const n = diff.missing.length + diff.extra.length + diff.changed.length
    console.log(n ? `the installed lexicon differs from ${LEXICON_SOURCE}: ${JSON.stringify(diff)}` : `the installed lexicon (${LEXICON}) equals ${LEXICON_SOURCE}`)
    process.exit(n ? 1 : 0)
  }
  const manifest = syncLexicon()
  console.log(`lexicon: ${Object.keys(manifest.files).length} files of webmeet-dataset/lexicon (commit ${manifest.commit?.slice(0, 9) ?? '?'}) -> ${LEXICON}`)
}
