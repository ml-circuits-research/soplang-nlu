// Apply or independently verify a reviewed plan against its git baseline. CSV
// record indices start at one after the header. Only circuit cells are rendered.
import {execFileSync} from 'node:child_process'
import {createHash} from 'node:crypto'
import {readFileSync, writeFileSync, renameSync} from 'node:fs'
import {join} from 'node:path'
import {rawRows, readCsv} from '../lib.mjs'
import {replaceCells} from './csv-files.mjs'
import {validateSyntax} from '../../../../lib/syntax.mjs'
const [mode, data, out, baseline] = process.argv.slice(2)
if (!['apply', 'verify'].includes(mode) || !/^[0-9a-f]{7,40}$/u.test(baseline))
  throw Error('Use apply|verify DATA OUT COMMIT')
const digest = (s) => createHash('sha256').update(s).digest('hex')
const files = new Map()
for (const line of readFileSync(join(out, 'plan.jsonl'), 'utf8').split('\n').filter(Boolean)) {
  const change = JSON.parse(line)
  if (!/^(?:syntactic|nlu)\/[\w./-]+\.csv$/u.test(change.file) || change.file.includes('..')) throw Error('Unexpected path')
  if (!files.has(change.file)) files.set(change.file, [])
  files.get(change.file).push(change)
}
// One batch cat-file process avoids spawning a git process for each CSV file.
const paths = [...files.keys()]
for (let at = 0; at < paths.length; at += 64) {
  const batch = paths.slice(at, at + 64)
  const raw = execFileSync('git', ['-C', data, 'cat-file', '--batch'], {
    input: batch.map((p) => baseline + ':' + p + '\n').join(''),
    maxBuffer: 128 * 1024 * 1024
  })
  let offset = 0
  for (const file of batch) {
    const nl = raw.indexOf(10, offset)
    const [, type, length] = raw.subarray(offset, nl).toString().split(' ')
    if (type !== 'blob') throw Error('Missing baseline file ' + file)
    const content = raw.subarray(nl + 1, nl + 1 + Number(length)).toString('utf8')
    offset = nl + Number(length) + 2
    const rows = rawRows(content),
      header = readCsv(rows[0])[0],
      updates = new Map()
    for (const {r, label, text, before, sop} of files.get(file)) {
      const column = header.indexOf(label),
        cells = readCsv(rows[r])[0]
      if (
        !/^sop[23]?$/u.test(label) ||
        column < 0 ||
        cells[0] !== text ||
        digest(cells[column]) !== before ||
        !validateSyntax(text, sop).valid
      )
        throw Error('Plan mismatch ' + file + ' row ' + r)
      if (!updates.has(r)) updates.set(r, new Map())
      if (updates.get(r).has(column)) throw Error('Duplicate plan entry')
      updates.get(r).set(column, sop)
    }
    for (const [r, cells] of updates) rows[r] = replaceCells(rows[r], cells)
    const expected = rows.join(''),
      path = join(data, file),
      actual = readFileSync(path, 'utf8')
    if (actual === expected) continue
    if (mode === 'verify' || actual !== content) throw Error('Unexpected CSV bytes in ' + file)
    const stage = path + '.conventions-' + process.pid
    writeFileSync(stage, expected, {flag: 'wx'})
    renameSync(stage, path)
  }
}
console.log(
  mode + ' checked ' + files.size + ' files and ' + [...files.values()].reduce((n, r) => n + r.length, 0) + ' circuit cells'
)
