// Primary labels under syntax/train/ vote. Count both occurrences and distinct rows.
// Use the same normalized graph and the same feature extractor as the sample.
import {readFileSync, writeFileSync} from 'node:fs'
import {join} from 'node:path'
import {readCsv, alignedWires, normalForm} from '../lib.mjs'
import {csvFiles} from './csv-files.mjs'
import {indexGraph} from './representations.mjs'
import {allFeatures} from './probe-all.mjs'
import {loadNames} from './name-context.mjs'
const [data, out, shard, shards] = process.argv.slice(2)
const names = loadNames(out, 'syntactic')
const groups = {},
  stats = {files: 0, rows: 0, blank: 0, invalid: 0}
let fileNumber = 0
for (const file of csvFiles(join(data, 'syntax/train'))) {
  if (fileNumber++ % Number(shards) !== Number(shard)) continue
  const [header, ...rows] = readCsv(readFileSync(file, 'utf8'))
  if (header[0] !== 'text' || header[1] !== 'sop') throw Error(file)
  stats.files++
  for (const [text, sop] of rows) {
    stats.rows++
    if (!sop) {
      stats.blank++
      continue
    }
    const normal = normalForm(text, sop)
    if (!normal?.core) {
      stats.invalid++
      continue
    }
    const g = indexGraph(alignedWires(text, normal.sop))
    const seen = new Map()
    allFeatures(text, g, names, (name, i, form) => {
      const group = (groups[name] ??= {rows: 0, votes: 0, forms: {}})
      const f = (group.forms[form] ??= {rows: 0, votes: 0, examples: []})
      f.votes++
      group.votes++
      if (!seen.has(name)) {
        group.rows++
        seen.set(name, new Set())
      }
      if (!seen.get(name).has(form)) {
        f.rows++
        seen.get(name).add(form)
        if (f.examples.length < 2) f.examples.push({text, i})
      }
    })
  }
}
writeFileSync(join(out, 'training-' + shard + '.json'), JSON.stringify({stats, groups}) + '\n')
