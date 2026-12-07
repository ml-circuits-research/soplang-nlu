// Select sentences with an ACCEPTED syntax circuit for training rows of the semantic-goal layer (the sentence stream):
// rows with no context whose input holds a linking word whose role the rules cannot decide.
//   node tests/benchmark/semantic-goal/select-sentences.mjs <out.jsonl> [--count 3000] [--skip <written.jsonl> …]
// Source: webmeet-dataset/syntactic/general/<source>/*.csv (training labels), every folder except real-turns-pending;
// a row counts when its `accepted_by` is agreement, judge or written (not pick, plausible or codex).
// Linking words: the rows of worlds/en.goal/linking.sop that have `may=` (the role is chosen among candidates).
// Kept: 5 to 25 words, no credential or contact details, each text once (compared case-insensitively).
// Left out by text: every text found in webmeet-dataset/nlu/, in webmeet-dataset/semantic-goal/benchmark-*/ and
// real-pending-eval/, and in the text files (csv, jsonl, json, tsv, txt) of soplang-nlu/eval-results/ except the run
// folders of this training route (*semantic-goal-train*). The test is a fixed-string search of the sentence, also in
// its JSON and CSV quoted forms, over those files (grep -F), so a sentence inside a longer held-out text is found too.
// Order: the linking words take turns (round-robin), so rare words are not drowned by "in" and "for"; each word gives its
// next candidate: real-segments sentences first, then the others, each ranked by the SHA-256 of a fixed salt and the
// text. --skip files (earlier written rows) and the output's own rows are not drawn again, so more can be drawn later.
// Output: JSON lines {key, source, linking: [words], context: "", input, syntax, accepted_by}.
import {createHash} from 'node:crypto'
import {appendFileSync, existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync} from 'node:fs'
import {spawnSync} from 'node:child_process'
import {dirname, join, resolve} from 'node:path'
import {fileURLToPath} from 'node:url'
import {readCsv} from '../syntax/lib.mjs'
import {rowKey, unsafe, wordCount} from './sample.mjs'

const here = dirname(fileURLToPath(import.meta.url)), packageRoot = join(here, '../../..'), dataset = join(packageRoot, '../webmeet-dataset')
const SALT = 'semantic-goal-sentences-v1', ACCEPTED = new Set(['agreement', 'judge', 'written'])
const sha = text => createHash('sha256').update(SALT + '\0' + text, 'utf8').digest('hex')
const args = process.argv.slice(2), named = {skip: []}, files = []
for (let i = 0; i < args.length; i++) { if (args[i] === '--skip') named.skip.push(resolve(args[++i])); else if (args[i].startsWith('--')) named[args[i].slice(2)] = args[++i]; else files.push(resolve(args[i])) }
const [out] = files
if (!out) { console.error('Usage: node select-sentences.mjs <out.jsonl> [--count 3000] [--skip file]'); process.exit(2) }
const count = Number(named.count ?? 3000)

const linking = [...readFileSync(join(packageRoot, 'worlds/en.goal/linking.sop'), 'utf8').matchAll(/^@\S+ en\.goal\.linking word="([^"]+)"[^\n]*may=/gmu)].map(m => m[1].toLowerCase())
const taken = new Set()
for (const f of [...named.skip, out]) if (existsSync(f)) for (const l of readFileSync(f, 'utf8').split('\n').filter(Boolean)) taken.add(JSON.parse(l).input.toLowerCase())

// ---- candidates
const general = join(dataset, 'syntactic/general'), seen = new Set(), byWord = new Map(linking.map(w => [w, []]))
function walk(folder, source) {
  for (const entry of readdirSync(folder, {withFileTypes: true}).sort((a, b) => a.name.localeCompare(b.name))) {
    const path = join(folder, entry.name)
    if (entry.isDirectory()) { walk(path, source); continue }
    if (!entry.name.endsWith('.csv')) continue
    const [header, ...rows] = readCsv(readFileSync(path, 'utf8'))
    const [t, s, a] = ['text', 'sop', 'accepted_by'].map(c => header.indexOf(c))
    for (const r of rows) {
      const text = (r[t] ?? '').trim(), sop = r[s] ?? '', how = r[a] ?? ''
      if (!text || !sop || !ACCEPTED.has(how)) continue
      const n = wordCount(text), lower = text.toLowerCase()
      if (n < 5 || n > 25 || seen.has(lower) || taken.has(lower) || unsafe(text)) continue
      seen.add(lower)
      const words = new Set(lower.split(/[^\p{L}\p{N}']+/u))
      const found = linking.filter(w => w.includes(' ') ? lower.includes(w) : words.has(w))
      if (!found.length) continue
      const c = {source, text, sop, accepted_by: how, linking: found, real: source.startsWith('real-segments') ? 0 : 1, rank: sha(text)}
      for (const w of found) byWord.get(w).push(c)
    }
  }
}
for (const entry of readdirSync(general, {withFileTypes: true})) {
  if (!entry.isDirectory() || entry.name === 'real-turns-pending') continue
  if (entry.name === 'real-segments') { for (const sub of readdirSync(join(general, entry.name), {withFileTypes: true})) if (sub.isDirectory()) walk(join(general, entry.name, sub.name), `real-segments/${sub.name}`) }
  else walk(join(general, entry.name), entry.name)
}
for (const list of byWord.values()) list.sort((a, b) => a.real - b.real || (a.rank < b.rank ? -1 : 1))

// ---- round-robin draw of a pool, then the held-out text test on the pool, then the final draw
function roundRobin(limit, bad) {
  const picked = [], used = new Set(), at = new Map(linking.map(w => [w, 0]))
  let progress = true
  while (picked.length < limit && progress) {
    progress = false
    for (const w of linking) {
      const list = byWord.get(w)
      let i = at.get(w)
      while (i < list.length && (used.has(list[i].text) || bad.has(list[i].text))) i++
      at.set(w, i + 1)
      if (i < list.length) { picked.push({...list[i], word: w}); used.add(list[i].text); progress = true }
      if (picked.length >= limit) break
    }
  }
  return picked
}
const heldOutFolders = [join(dataset, 'nlu'), join(dataset, 'semantic-goal/real-pending-eval'),
  ...readdirSync(join(dataset, 'semantic-goal')).filter(n => /^benchmark-|^official-eval$/u.test(n)).map(n => join(dataset, 'semantic-goal', n)), join(packageRoot, 'eval-results')]
function heldOut(texts) {
  const dir = join(dirname(out), '.select'); mkdirSync(dir, {recursive: true})
  const patterns = join(dir, 'patterns.txt'), forms = new Map()
  for (const t of texts) for (const f of new Set([t, JSON.stringify(t).slice(1, -1), t.replace(/"/gu, '""')])) forms.set(f, t)
  writeFileSync(patterns, [...forms.keys()].join('\n') + '\n')
  // Each found text once (a common sentence can occur many times in the held-out files).
  const q = p => `'${p.replace(/'/gu, `'\\''`)}'`
  const run = spawnSync('sh', ['-c', `grep -rhoF --include='*.csv' --include='*.jsonl' --include='*.json' --include='*.tsv' --include='*.txt' --exclude-dir='*semantic-goal-train*' -f ${q(patterns)} ${heldOutFolders.map(q).join(' ')} | sort -u`], {encoding: 'utf8', maxBuffer: 1 << 29})
  return new Set((run.stdout ?? '').split('\n').filter(Boolean).map(m => forms.get(m)).filter(Boolean))
}
const bad = new Set()
for (let round = 0; round < 4; round++) {
  const pool = roundRobin(Math.ceil(count * 1.3), bad)
  const found = heldOut(pool.map(c => c.text).filter(t => !bad.has(t)))
  for (const t of found) bad.add(t)
  if (!found.size) break
}
let picked = roundRobin(count, bad)
const late = heldOut(picked.map(c => c.text))   // the last draw may reach past the tested pool
picked = picked.filter(c => !late.has(c.text))
for (const t of late) bad.add(t)
for (const c of picked) appendFileSync(out, JSON.stringify({key: rowKey('', c.text), source: c.source, linking: c.linking, word: c.word, context: '', input: c.text, syntax: c.sop, accepted_by: c.accepted_by}) + '\n')
const perWord = Object.fromEntries(linking.map(w => [w, picked.filter(c => c.word === w).length]))
console.log(`${picked.length} sentences -> ${out}; ${bad.size} left out as held-out text; drawn for each linking word: ${JSON.stringify(perWord)}; real-segments: ${picked.filter(c => !c.real).length}`)
