// d21r: the rVSS training set with the data brainVSS c17ns trained on (2026-12-05).
//   SNAP=$SOP_NLU_LOCAL_DATA/brainvss/e1/snap-f634bbd node --max-old-space-size=16000 strategies/rvss/data/build-d21r.mjs
// Inputs (both already hold derived moves, in the format of rVSS's export.mjs):
//   $SOP_NLU_LOCAL_DATA/rvss/model/distill24s.jsonl     the E1 train export (805,173 labelled messages of syntactic/, dataset
//                                               4d613c9; brainVSS v11-v16 records start with it byte for byte)
//   $SOP_NLU_LOCAL_DATA/brainvss/e1/v16ns/real.jsonl    the 64,407 real-segment rows (judged real-segment labels + the pieces
//                                               cut by the tiny cutter, circuits derived from the judged labels) that
//                                               brainVSS c17ns trained on (twice each, K = 2), origin "real-segment"
// Left out, as in d20: texts under E1's dev rule (sha1(text) first 8 hex = 0 mod 100), the fresh-f texts (rVSS's dev
// split, d20f), and any evaluation text (the held-out sets of brainVSS's record build: nlu/, locked dev and fresh-f,
// official-2, official-3, public prompts, the real-segments dev set; plus every text of $SOP_NLU_RUNS/*official*
// (ARC included) and the qa-formaliser measure/dev rows; whole, as a sentence, or contained for 5+ words).
// Writes $SOP_NLU_LOCAL_DATA/rvss/at-d21r/{a,b,c,p,r}.jsonl (prep.py's input; a, b, c = the non-pick labels split by a hash
// of the text as in d20, p = the picks (already d20's 25% sample), r = the real-segment rows, one copy: the K = 2 of
// brainVSS becomes --origin-weight real-segment=2 in train.py), at-d21r/build.json (counts) and
// at-d21r/station-keys.jsonl (every word sequence the training and the dev set need posteriors for).
import {createReadStream, createWriteStream, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync} from 'node:fs'
import {createInterface} from 'node:readline'
import {createHash} from 'node:crypto'
import {join} from 'node:path'
import {gunzipSync} from 'node:zlib'
import {heldOutPlaces, releasedBy} from '../../../lib/dataset-paths.mjs'
import {LOCAL_DATA, RUNS} from '../../../lib/local-paths.mjs'

const nlu = join(import.meta.dirname, '../../..'), data = join(nlu, '../webmeet-dataset')
const M = join(LOCAL_DATA, 'rvss/model'), O = join(LOCAL_DATA, 'rvss/at-d21r')
const {wordsOf} = await import(join(nlu, 'lib/syntax.mjs'))
const {readCsv} = await import(join(nlu, 'tests/benchmark/syntax/lib.mjs'))
const {heldOut, squash} = await import(join(LOCAL_DATA, 'brainvss/e1/v12/held-out.mjs'))
const held = await heldOut(nlu, data)

// ---- the evaluation check (the same as strategies/cutter/write-pieces.mjs) ----
const norm = s => ' ' + s.toLowerCase().replace(/\\n|\\t/gu, ' ').replace(/[^\p{L}\p{N}]+/gu, ' ').trim() + ' '
const walk = dir => readdirSync(dir).sort().flatMap(f => { const p = join(dir, f); return statSync(p).isDirectory() ? walk(p) : [p] })
const textsOf = (v, acc) => { if (Array.isArray(v)) v.forEach(x => textsOf(x, acc)); else if (v && typeof v === 'object') for (const [k, x] of Object.entries(v)) { if (typeof x === 'string' && /text|message|segment|piece/u.test(k)) acc.push(x); else textsOf(x, acc) } return acc }
const bigParts = []; const whole = new Set()
for (const d of heldOutPlaces().dirs) for (const f of walk(d)) {   // every eval folder of the dataset, the held-out run folders (SOP_NLU_RUNS)
  if (!/\.(json|jsonl|csv|gz|md|txt|tsv)$/u.test(f)) continue
  let c = readFileSync(f); if (f.endsWith('.gz')) { try { c = gunzipSync(c) } catch { continue } }
  const s = c.toString('utf8'); bigParts.push(norm(s.replace(/\\"/gu, '"').replace(/""/gu, '"')))
  if (/\.jsonl(\.gz)?$/u.test(f)) for (const l of s.split('\n')) { try { for (const t of textsOf(JSON.parse(l), [])) whole.add(norm(t)) } catch {} }
  else if (/\.json(\.gz)?$/u.test(f)) { try { for (const t of textsOf(JSON.parse(s), [])) whole.add(norm(t)) } catch {} }
  else if (f.endsWith('.csv')) { try { const [h, ...rs] = readCsv(s); const at = h.findIndex(x => /text/u.test(x)); if (at >= 0) for (const r of rs) if (r[at]) whole.add(norm(r[at])) } catch {} }
}
const bits = new Uint32Array(1 << 25)
const hash = str => { let h = 2166136261; for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619) } return h >>> 2 }
const grams = n => { const w = n.trim().split(' '), out = []; for (let i = 0; i + 4 <= w.length; i++) out.push(hash(w.slice(i, i + 4).join(' '))); return out }
const addGrams = str => { const w = str.split(' '); for (let i = 0; i + 4 <= w.length; i++) { const h = hash(w.slice(i, i + 4).join(' ')); bits[h >>> 5] |= 1 << (h & 31) } }
const maybeInside = n => grams(n).every(h => bits[h >>> 5] & (1 << (h & 31)))
for (const big of bigParts) for (let i = 0; i < big.length; i += 1 << 24) { const a = big.lastIndexOf(' ', i) + 1, b = big.indexOf(' ', Math.min(big.length, i + (1 << 24) + 200)); addGrams(big.slice(a, b < 0 ? big.length : b)) }
for (const t of held.joined.split('\u0001')) addGrams(norm(t).trim())
const qa = ['measure.jsonl', 'dev.jsonl'].flatMap(f => readFileSync(join(RUNS, '2026-12-05-qa-formaliser', f), 'utf8').split('\n').filter(Boolean).map(l => norm(JSON.parse(l).text)))
const qaSet = new Set(qa)
const released = releasedBy(norm)   // released texts (lib/dataset-paths.mjs releasedTexts: the old eval rows moved to training on 2026-12-08) are not excluded
function evaluation(t) {
  if (released(t)) return null
  const s = squash(t), n = norm(t)
  if (held.all.has(s)) return 'held-out set (whole or sentence)'
  if (whole.has(n)) return 'official benchmark folder text'
  if (qaSet.has(n)) return 'qa-formaliser measure/dev'
  if (wordsOf(t).length < 5) return null
  if (qa.some(x => x.includes(n))) return 'contained in qa-formaliser measure/dev'
  if (maybeInside(n) && (held.joined.includes(s) || bigParts.some(big => big.includes(n)))) return 'contained in an evaluation text (5+ words)'
  return null
}

// ---- the rules of d20 (strategies/rvss/data/build-d20.mjs) ----
const e1DevOf = text => parseInt(createHash('sha1').update(text).digest('hex').slice(0, 8), 16) % 100 === 0
const unit = text => parseInt(createHash('sha1').update('d20\0' + text).digest('hex').slice(0, 8), 16) / 2 ** 32
const freshF = new Set()
for (const l of readFileSync(join(M, 'fresh-f-inputs.jsonl'), 'utf8').split('\n')) if (l) freshF.add(squash(JSON.parse(l).text))

mkdirSync(O, {recursive: true})
const outs = Object.fromEntries('abcpr'.split('').map(x => [x, createWriteStream(join(O, x + '.jsonl'))]))
const count = {built: new Date().toISOString(), inputs: {}, left: {}, parts: {}, words: {}, byOrigin: {}, repeatedTexts: 0, repeatedWithOtherMoves: 0}
const inc = (o, k, n = 1) => { o[k] = (o[k] ?? 0) + n }
const seen = new Map()
const keys = new Set()
const write = (s, line) => s.write(line + '\n') || new Promise(r => s.once('drain', r))

for (const [name, file] of [['distill24s', join(M, 'distill24s.jsonl')], ['v16ns real', join(LOCAL_DATA, 'brainvss/e1/v16ns/real.jsonl')]]) {
  for await (const line of createInterface({input: createReadStream(file), crlfDelay: Infinity})) {
    if (!line) continue
    inc(count.inputs, name)
    const o = JSON.parse(line), t = o.text
    if (e1DevOf(t)) { inc(count.left, 'E1 dev rule (not trained, as part e of d20)'); continue }
    const s = squash(t)
    if (freshF.has(s)) { inc(count.left, 'fresh-f text (the dev split)'); continue }
    const why = evaluation(t)
    if (why) { inc(count.left, 'evaluation: ' + why); continue }
    const mv = JSON.stringify(o.moves)
    if (seen.has(s)) { count.repeatedTexts++; if (seen.get(s) !== mv) count.repeatedWithOtherMoves++ } else seen.set(s, mv)
    const part = o.origin === 'real-segment' ? 'r' : o.origin === 'pick' ? 'p' : String.fromCharCode(97 + Math.floor(unit('part\0' + t) * 3))
    o.split = 'train'
    inc(count.parts, part); inc(count.words, part, o.words.length); inc(count.byOrigin, o.origin)
    keys.add(o.words.join('\u0001'))
    const w = write(outs[part], JSON.stringify(o)); if (w !== true) await w
  }
}
await Promise.all(Object.values(outs).map(s => new Promise(r => s.end(r))))
// the dev split's word sequences need posteriors too (d20f.fresh-f.words.json)
for (const ws of JSON.parse(readFileSync(join(M, 'd20f.fresh-f.words.json'), 'utf8'))) keys.add(ws.join('\u0001'))
writeFileSync(join(O, 'station-keys.jsonl'), [...keys].map(k => JSON.stringify({key: k})).join('\n') + '\n')
count.stationKeys = keys.size
count.trainMessages = Object.values(count.parts).reduce((a, b) => a + b, 0)
count.trainWords = Object.values(count.words).reduce((a, b) => a + b, 0)
writeFileSync(join(O, 'build.json'), JSON.stringify(count, null, 1) + '\n')
console.log(JSON.stringify(count, null, 1))
