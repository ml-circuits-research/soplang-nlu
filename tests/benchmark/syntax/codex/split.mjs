// After a Codex first pass (judge-batch.mjs --mode verdict) over rows taken from Opus packets, splits the rows in two:
//   node tests/benchmark/syntax/codex/split.mjs <dir> <packets-dir> [--per 150]
// <dir> holds the parts (*.csv with columns n,text,sop, n = packet*1000 + row) and their *.verdicts.jsonl.
// - <dir>/accepted/packet-NN.csv + .verdicts.jsonl: the rows Codex accepted (grade L8), ready for
//   vibe/publish-opus.mjs <dir>/accepted --tag ... --judge gpt-6.2-sol. Its acceptances were reliable in the
//   calibration against Opus (4 wrong of 110), its rejections were not (60 of 166 good circuits rejected).
// - <dir>/opus/packet-NN.csv: the rows Codex rejected, with the original packet's columns (n,text,sop,alt,label_state),
//   renumbered, --per rows each, for an Opus judge that writes corrected circuits. Codex's reasons are left out on
//   purpose, so the stronger judge is not anchored on them.
import {readFileSync, writeFileSync, mkdirSync, readdirSync, existsSync} from 'node:fs'
import {join, resolve} from 'node:path'
import {readCsv} from '../lib.mjs'

const args = process.argv.slice(2), per = args.includes('--per') ? Number(args[args.indexOf('--per') + 1]) : 150
const [dir, packets] = args.filter((a, k) => !a.startsWith('--') && args[k - 1] !== '--per').map(a => resolve(a))
if (!dir || !packets) { console.error('Usage: split.mjs <dir> <packets-dir> [--per 150]'); process.exit(2) }
const quote = cell => /[",\n\r]/u.test(cell ?? '') ? '"' + cell.replaceAll('"', '""') + '"' : (cell ?? '')
const csv = rows => rows.map(r => r.map(quote).join(',')).join('\n') + '\n'

const verdicts = new Map()
for (const f of readdirSync(dir).filter(f => f.endsWith('.verdicts.jsonl')))
  for (const line of readFileSync(join(dir, f), 'utf8').split('\n').filter(Boolean)) { const v = JSON.parse(line); verdicts.set(v.n, v) }

const packetRows = new Map(), header = {}
const original = n => {
  const p = Math.floor(n / 1000), r = n % 1000
  if (!packetRows.has(p)) {
    const [h, ...body] = readCsv(readFileSync(join(packets, `packet-${String(p).padStart(2, '0')}.csv`), 'utf8'))
    header.cols = h; packetRows.set(p, new Map(body.filter(x => x.length > 1).map(x => [Number(x[0]), x])))
  }
  return packetRows.get(p).get(r)
}

const accepted = [], rejected = [], open = []
const level = readdirSync(dir).filter(f => /^half-[a-z]\.csv$/u.test(f))
for (const f of level) {
  const [h, ...body] = readCsv(readFileSync(join(dir, f), 'utf8'))
  for (const row of body.filter(x => x.length > 1)) {
    const n = Number(row[h.indexOf('n')]), v = verdicts.get(n), orig = original(n)
    if (!orig || orig[1] !== row[h.indexOf('text')]) throw new Error(`row ${n} does not match its packet`)
    if (!v) open.push(n); else if (v.grade === 'L8') accepted.push({n, orig, v}); else rejected.push({n, orig, v})
  }
}

for (const [name, list] of [['accepted', accepted], ['opus', rejected]]) {
  const out = join(dir, name); mkdirSync(out, {recursive: true})
  for (let i = 0, k = 1; i < list.length; i += per, k++) {
    const part = list.slice(i, i + per), file = join(out, `packet-${String(k).padStart(2, '0')}`)
    if (name === 'accepted') {
      writeFileSync(file + '.csv', csv([['n', 'text', 'sop'], ...part.map((x, j) => [String(j + 1), x.orig[1], x.orig[2]])]))
      writeFileSync(file + '.verdicts.jsonl', part.map((x, j) => JSON.stringify({n: j + 1, grade: 'L8', note: x.v.note, source_n: x.n})).join('\n') + '\n')
    } else {
      writeFileSync(file + '.csv', csv([header.cols, ...part.map((x, j) => [String(j + 1), ...x.orig.slice(1)])]))
      writeFileSync(file + '.key.jsonl', part.map((x, j) => JSON.stringify({n: j + 1, source_n: x.n})).join('\n') + '\n')
    }
  }
}
console.log(`${accepted.length} accepted -> ${join(dir, 'accepted')}, ${rejected.length} rejected -> ${join(dir, 'opus')} (${Math.ceil(rejected.length / per)} packets of ${per}), ${open.length} without a verdict`)
