// Labels the held-out messages of webmeet-dataset/syntax/eval/nlu/ with Codex only (no spaCy, no rVSS; nlu/ is never trained on):
//   node tests/benchmark/syntax/codex/nlu-label.mjs prepare <work-dir> [--per 500] [--dataset ../webmeet-dataset]
//       nlu/<source>/*.csv -> <work-dir>/parts/<source>-NN.csv (n, text), the messages without a circuit yet
//   (then write-batch.mjs on every part: <part>.circuits.jsonl)
//   node tests/benchmark/syntax/codex/nlu-label.mjs judge-parts <work-dir>
//       <part>.circuits.jsonl -> <part>.judge.csv (n, text, sop) for judge-batch.mjs --mode full
//   (then judge-batch.mjs --mode full on every judge part: <part>.judge.verdicts.jsonl)
//   node tests/benchmark/syntax/codex/nlu-label.mjs publish <work-dir> [--dataset ../webmeet-dataset]
//       the circuits into the nlu/ files, found by text: an accepted circuit (L8) as written, a rejected one replaced by
//       the judge's valid correction; columns source "codex", accepted_by "codex". Rows without a verdict stay empty.
// Writes <work-dir>/summary.json with the counts per source.
import {readFileSync, writeFileSync, mkdirSync, readdirSync, existsSync, statSync} from 'node:fs'
import {join, resolve, dirname} from 'node:path'
import {fileURLToPath} from 'node:url'
import {readCsv} from '../lib.mjs'
import {validateSyntax} from '../../../../lib/syntax.mjs'

const here = dirname(fileURLToPath(import.meta.url)), packageRoot = join(here, '../../../..')
const args = process.argv.slice(2), named = {}, words = []
for (let i = 0; i < args.length; i++) { if (args[i].startsWith('--')) named[args[i].slice(2)] = args[++i]; else words.push(args[i]) }
const [command, workArg] = words
if (!['prepare', 'judge-parts', 'publish'].includes(command) || !workArg) { console.error('Usage: nlu-label.mjs prepare|judge-parts|publish <work-dir> [--per 500] [--dataset dir]'); process.exit(2) }
const work = resolve(workArg), parts = join(work, 'parts'), dataset = resolve(named.dataset ?? join(packageRoot, '../webmeet-dataset')), nlu = join(dataset, 'syntax/eval/nlu')
const quote = cell => /[",\n\r]/u.test(cell ?? '') ? '"' + cell.replaceAll('"', '""') + '"' : (cell ?? '')
const csv = rows => rows.map(r => r.map(quote).join(',')).join('\n') + '\n'
const sources = () => readdirSync(nlu).filter(name => statSync(join(nlu, name)).isDirectory() && readdirSync(join(nlu, name)).some(f => /^\d{4}\.csv$/u.test(f))).sort()
const filesOf = source => readdirSync(join(nlu, source)).filter(f => /^\d{4}\.csv$/u.test(f)).sort().map(f => join(nlu, source, f))
const jsonl = file => existsSync(file) ? readFileSync(file, 'utf8').split('\n').filter(Boolean).map(l => JSON.parse(l)) : []

if (command === 'prepare') {
  const per = Number(named.per ?? 500)
  mkdirSync(parts, {recursive: true})
  for (const source of sources()) {
    const texts = filesOf(source).flatMap(file => { const [h, ...b] = readCsv(readFileSync(file, 'utf8')); return b.filter(r => r[h.indexOf('text')] && !(r[h.indexOf('sop')] ?? '').trim()).map(r => r[h.indexOf('text')]) })
    for (let i = 0, k = 1; i < texts.length; i += per, k++)
      writeFileSync(join(parts, `${source}-${String(k).padStart(2, '0')}.csv`), csv([['n', 'text'], ...texts.slice(i, i + per).map((t, j) => [String(j + 1), t])]))
    console.log(`${source}: ${texts.length} messages in ${Math.ceil(texts.length / per)} parts`)
  }
} else if (command === 'judge-parts') {
  for (const f of readdirSync(parts).filter(f => /^[a-z0-9-]+-\d\d\.csv$/u.test(f))) {
    const circuits = jsonl(join(parts, f.replace(/\.csv$/u, '.circuits.jsonl')))
    if (!circuits.length) continue
    writeFileSync(join(parts, f.replace(/\.csv$/u, '.judge.csv')), csv([['n', 'text', 'sop'], ...circuits.sort((a, b) => a.n - b.n).map(c => [String(c.n), c.text, c.sop])]))
  }
  console.log('judge parts written')
} else {
  const label = new Map(), summary = {}
  for (const f of readdirSync(parts).filter(f => /^[a-z0-9-]+-\d\d\.csv$/u.test(f)).sort()) {
    const source = f.replace(/-\d\d\.csv$/u, ''), s = summary[source] ??= {messages: 0, valid: 0, judged: 0, accepted: 0, corrected: 0, rejectedNoCorrection: 0, labelled: 0}
    const [h, ...b] = readCsv(readFileSync(join(parts, f), 'utf8')), messages = b.filter(r => r[h.indexOf('text')])
    s.messages += messages.length
    const circuits = new Map(jsonl(join(parts, f.replace(/\.csv$/u, '.circuits.jsonl'))).map(c => [c.n, c]))
    s.valid += circuits.size
    const verdicts = new Map(jsonl(join(parts, f.replace(/\.csv$/u, '.judge.verdicts.jsonl'))).map(v => [v.n, v]))
    for (const [n, c] of circuits) {
      const v = verdicts.get(n)
      if (!v) continue
      s.judged++
      if (v.grade === 'L8') { s.accepted++; label.set(c.text, c.sop) }
      else if (typeof v.sop === 'string' && validateSyntax(c.text, v.sop).valid) { s.corrected++; label.set(c.text, v.sop) }
      else s.rejectedNoCorrection++
    }
  }
  const counted = {}
  for (const source of sources()) for (const file of filesOf(source)) {
    const original = readFileSync(file, 'utf8'), [h, ...b] = readCsv(original)
    let changed = false
    const rowsOut = b.filter(r => r.length > 1 || r[0]).map(r => {
      const text = r[h.indexOf('text')], sop = label.get(text)
      if (sop === undefined || (r[h.indexOf('sop')] ?? '').trim()) return r
      changed = true; counted[source] = (counted[source] ?? 0) + 1
      const out = [...r]; out[h.indexOf('sop')] = sop; out[h.indexOf('source')] = 'codex'; out[h.indexOf('accepted_by')] = 'codex'; return out
    })
    if (changed) writeFileSync(file, csv([h, ...rowsOut]))
  }
  for (const [source, n] of Object.entries(counted)) if (summary[source]) summary[source].labelled = n
  writeFileSync(join(work, 'summary.json'), JSON.stringify(summary, null, 1) + '\n')
  console.log(JSON.stringify(summary, null, 1))
}
