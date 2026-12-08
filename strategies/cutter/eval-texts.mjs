// The evaluation texts that cutter training data must never contain, matched by normalised text (letters and digits,
// lower case). Sources: the held-out places of lib/dataset-paths.mjs (heldOutPlaces): every folder named eval of
// webmeet-dataset (syntax/eval: nlu and the real turns; semantic-goal/eval), every run folder (SOP_NLU_RUNS) of an official
// benchmark (*official*), the public prompts (MT-Bench, ARC-Challenge, IFEval), every benchmark folder, the real-segment
// dev set, and the 140 end-to-end rows of docs/results/2026-12-05-qa-formaliser (measure, dev).
// From JSON/JSONL files every string value is taken, from CSV every cell; strings that are circuits ("@c1 syntax.…")
// are skipped.
//   const ev = loadEvalTexts(); ev.excluded(text) -> reason | null
// A text is excluded when its normalised form equals an evaluation string, when it holds or is held by one of the 140
// end-to-end texts, or (texts of 6+ words) when at least half of its 6-word shingles occur in evaluation strings
// (containment either way, near duplicates).
import {readFileSync, readdirSync, statSync, existsSync, writeFileSync, mkdirSync} from 'node:fs'
import {join, dirname} from 'node:path'
import {gunzipSync} from 'node:zlib'
import {createHash} from 'node:crypto'
import {readCsv} from '../../tests/benchmark/syntax/lib.mjs'
import {heldOutPlaces, releasedNorms} from '../../lib/dataset-paths.mjs'
import {LOCAL_DATA, RUNS} from '../../lib/local-paths.mjs'

const nlu = join(import.meta.dirname, '../..')
export const norm = s => s.toLowerCase().replace(/\\n|\\t/gu, ' ').replace(/[^\p{L}\p{N}]+/gu, ' ').trim()
const K = 6
// a circuit line ("@c1 syntax.clause …"), skipped; a text that only starts with "@" ("@Zia bot …") is kept
const circuit = x => /^@[\w.]+ [\w-]+\.[\w.-]+/u.test(x)
const hash = s => { let h1 = 0x811c9dc5, h2 = 0x01000193; for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); h1 = Math.imul(h1 ^ c, 16777619); h2 = Math.imul(h2 ^ c, 2246822519) } return (h1 >>> 0) * 2097152 + ((h2 >>> 0) & 2097151) }
const shingles = n => { const w = n.split(' '), out = []; for (let i = 0; i + K <= w.length; i++) out.push(hash(w.slice(i, i + K).join(' '))); return out }

/** The held-out folders: every eval folder of the dataset and the held-out run folders (SOP_NLU_RUNS) (lib/dataset-paths.mjs). */
export const evalDirs = () => heldOutPlaces().dirs
function files(dir) { if (statSync(dir).isFile()) return [dir]; const o = []; for (const f of readdirSync(dir)) { const p = join(dir, f), s = statSync(p); if (s.isDirectory()) o.push(...files(p)); else o.push(p) } return o }
function stringsOf(x, out) {
  if (typeof x === 'string') { if (!circuit(x) && /\p{L}/u.test(x)) out.push(x) }
  else if (Array.isArray(x)) for (const y of x) stringsOf(y, out)
  else if (x && typeof x === 'object') for (const y of Object.values(x)) stringsOf(y, out)
}

/** What the cache depends on: every file of the dataset's eval folders (path, size, time) and the names of the held-out
 * run folders (a new run folder rebuilds it; files written later inside a run folder do not). */
function fingerprint() {
  const {dirs, files: single} = heldOutPlaces(), h = createHash('sha256')
  h.update('strings v2: circuits by shape\n')   // a change of what is collected rebuilds the cache
  for (const d of dirs) {
    if (d.startsWith(RUNS)) { h.update('run ' + d + '\n'); continue }
    for (const f of files(d).sort()) { const s = statSync(f); h.update(`${f} ${s.size} ${Math.round(s.mtimeMs)}\n`) }
  }
  for (const f of single) h.update('file ' + f + '\n')
  return h.digest('hex').slice(0, 16)
}

/** @param cache a JSON file for the normalised strings ({fingerprint, strings}; rebuilt when missing or when the
 * held-out places changed: a cache that never refreshed missed the fresh pool of 2026-12-08) */
export function loadEvalTexts(cache = join(LOCAL_DATA, 'cutter/from-circuits/eval-texts.json')) {
  let strings
  const fp = fingerprint(), old = existsSync(cache) ? JSON.parse(readFileSync(cache, 'utf8')) : null
  if (old && !Array.isArray(old) && old.fingerprint === fp) strings = old.strings
  else {
    const set = new Set()
    for (const d of evalDirs()) for (const f of files(d)) {
      if (!/\.(json|jsonl|csv|tsv|gz)$/u.test(f)) continue
      let c = readFileSync(f); if (f.endsWith('.gz')) { try { c = gunzipSync(c) } catch { continue } }
      const s = c.toString('utf8'), out = [], name = f.replace(/\.gz$/u, '')
      if (name.endsWith('.csv') || name.endsWith('.tsv')) { try { for (const row of readCsv(s)) for (const cell of row) if (cell && !circuit(cell)) out.push(cell) } catch {} }
      else if (name.endsWith('.json')) { try { stringsOf(JSON.parse(s), out) } catch {} }
      else for (const line of s.split('\n')) { if (!line.trim()) continue; try { stringsOf(JSON.parse(line), out) } catch {} }
      for (const x of out) { const n = norm(x); if (n) set.add(n) }
    }
    strings = [...set]
    mkdirSync(dirname(cache), {recursive: true}); writeFileSync(cache, JSON.stringify({fingerprint: fp, strings}))
  }
  // released texts (lib/dataset-paths.mjs releasedTexts: the old eval rows moved to training on 2026-12-08) are not excluded: their copies in the old run folders are dropped
  const released = releasedNorms(norm)
  strings = strings.filter(s => !released.has(s))
  const whole = new Set(strings), sh = new Set()
  for (const s of strings) for (const h of shingles(s)) sh.add(h)
  const e2e = ['measure.jsonl', 'dev.jsonl'].flatMap(f => readFileSync(join(RUNS, '2026-12-05-qa-formaliser', f), 'utf8').split('\n').filter(Boolean).map(l => norm(JSON.parse(l).text)))
  const excluded = text => {
    const n = norm(text)
    if (!n || released.has(n)) return null
    if (whole.has(n)) return 'same text'
    if (e2e.some(x => x.includes(n) || n.includes(x))) return 'qa-formaliser measure/dev'
    const s = shingles(n)
    if (s.length && s.filter(h => sh.has(h)).length * 2 >= s.length) return 'shares half of its 6-word runs'
    return null
  }
  return {excluded, strings: strings.length, sha: createHash('sha256').update(strings.slice(0, 1000).join('\n')).digest('hex').slice(0, 12)}
}
