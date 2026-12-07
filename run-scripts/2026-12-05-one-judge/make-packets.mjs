// Writes judging packets for the one-judge protocol: the (text, core) pairs of the given pairs files (score-v3.mjs
// --pairs) that are not yet in the skip files, shuffled with a fixed seed, 200 rows per packet file (n, text, sop),
// plus index.jsonl ({file, n, text, core}).
//   node make-packets.mjs <out dir> --pairs a.jsonl[,b.jsonl] [--skip index.jsonl,...] [--only texts.jsonl] [--seed 1]
import {existsSync, mkdirSync, readFileSync, writeFileSync} from 'node:fs'
import {join, resolve} from 'node:path'
import {writeCsv} from '../../tests/benchmark/syntax/lib.mjs'
const args = process.argv.slice(2), named = {}, files = []
for (let i = 0; i < args.length; i++) { if (args[i].startsWith('--')) named[args[i].slice(2)] = args[++i]; else files.push(args[i]) }
const out = resolve(files[0]), jl = f => readFileSync(f, 'utf8').split('\n').filter(Boolean).map(JSON.parse)
const key = p => p.text + '\0' + p.core
const skip = new Set((named.skip ? named.skip.split(',') : []).filter(existsSync).flatMap(f => jl(f).map(key)))
const only = named.only ? new Set(jl(named.only).map(key)) : null
const pairs = new Map()
for (const f of named.pairs.split(',')) for (const p of jl(f)) if (!skip.has(key(p)) && (!only || only.has(key(p)))) pairs.set(key(p), p)
let seed = Number(named.seed ?? 20261205)
const rand = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648
const rows = [...pairs.values()]
for (let i = rows.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [rows[i], rows[j]] = [rows[j], rows[i]] }
mkdirSync(out, {recursive: true})
const index = []
for (let k = 0; k * 200 < rows.length; k++) {
  const file = String(k + 1).padStart(4, '0') + '.csv', part = rows.slice(k * 200, k * 200 + 200)
  writeFileSync(join(out, file), writeCsv(['n', 'text', 'sop'], part.map((r, i) => [i + 1, r.text, r.sop])))
  part.forEach((r, i) => index.push({file, n: i + 1, text: r.text, core: r.core}))
}
writeFileSync(join(out, 'index.jsonl'), index.map(r => JSON.stringify(r)).join('\n') + '\n')
console.log(`${rows.length} circuits -> ${out} (${Math.ceil(rows.length / 200)} files)`)
