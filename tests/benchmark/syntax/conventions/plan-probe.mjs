import {createHash} from 'node:crypto'
import {readFileSync, writeFileSync, openSync, closeSync, writeSync} from 'node:fs'
import {join, relative} from 'node:path'
import {readCsv, alignedWires} from '../lib.mjs'
import {indexGraph} from './representations.mjs'
import {loadNames, taggedName} from './name-context.mjs'
import {placeNames, specificNames as N} from './probe-specific.mjs'
import {csvFiles} from './csv-files.mjs'
import {choose, sites, revise, named, quoted} from './probe-repair.mjs'

// The two parts read: syntactic = the training messages (syntax/train), nlu = the held-out messages (syntax/eval/nlu).
const folderOf = split => ({syntactic: 'syntax/train', nlu: 'syntax/eval/nlu'})[split]
const [mode, data, out, output = out] = process.argv.slice(2)
if (!['count', 'plan'].includes(mode)) throw Error('Use count or plan')
const read = (name) => JSON.parse(readFileSync(join(out, name), 'utf8'))
const clusters = read('clusters.json'),
  groups = {},
  policy = mode === 'plan' ? read('policy.json') : {}
const logFile = mode === 'plan' ? openSync(join(output, 'plan.jsonl'), 'wx') : null
const holdFile = mode === 'plan' ? openSync(join(output, 'retained.jsonl'), 'wx') : null
const digest = (s) => createHash('sha256').update(s).digest('hex')
const places = new RegExp('(?:' + [...placeNames].map((k) => k.replace(' ', '\\s+')).join('|') + ')', 'iu')
for (const split of mode === 'count' ? ['syntactic'] : ['syntactic', 'nlu']) {
  const names = loadNames(out, split)
  for (const file of csvFiles(join(data, folderOf(split)))) {
    const [header, ...rows] = readCsv(readFileSync(file, 'utf8'))
    const columns = header.flatMap((k, i) => (/^sop[23]?$/u.test(k) ? [i] : []))
    for (const [r, cells] of rows.entries()) {
      const text = cells[0]
      if (
        !names.has(text) &&
        !places.test(text) &&
        !/(?:hi|hey|hello)\s+assistant|(?:called|named|titled)\s|["“]/iu.test(text)
      )
        continue
      for (const col of mode === 'count' ? [1] : columns) {
        const before = cells[col]
        if (!before) continue
        if (mode === 'count') {
          const seen = new Map()
          for (const {name, value} of sites(text, indexGraph(alignedWires(text, before)), names)) {
            const group = (groups[name] ??= {rows: 0, votes: 0, forms: {}})
            const f = (group.forms[value] ??= {rows: 0, votes: 0})
            group.votes++
            f.votes++
            if (!seen.has(name)) {
              seen.set(name, new Set())
              group.rows++
            }
            if (!seen.get(name).has(value)) {
              seen.get(name).add(value)
              f.rows++
            }
          }
          continue
        }
        const {sop, edits, retained} = revise(text, before, names, policy)
        const address = {file: relative(data, file), r: r + 1, label: header[col], text}
        if (edits.length) writeSync(logFile, JSON.stringify({...address, before: digest(before), sop, edits}) + '\n')
        if (retained.length) writeSync(holdFile, JSON.stringify({...address, retained}) + '\n')
      }
    }
  }
}
if (mode === 'count') {
  // Choose the majority separately within mutually exclusive construction frames.
  // Narrow name contexts refine the recurring disagreement on capitalized nominals.
  const parents = {
    [N.fullGreeting]: 'Comma-delimited opening greeting to assistant',
    [N.greeting]: 'Opening greeting + assistant',
    [taggedName]: 'Two-word capitalized nominal',
    [N.city]: 'Two-word capitalized nominal',
    [named]: 'Two-word capitalized nominal',
    [quoted]: 'Two-word capitalized nominal'
  }
  for (const [name, g] of Object.entries(groups)) {
    const {conflict, winner} = choose(g)
    const parent = parents[name]
    policy[name] = {
      ...g,
      parent,
      winner,
      conflict,
      active: conflict && Math.max(clusters[parent]?.occurrences ?? 0, clusters[name]?.occurrences ?? 0) >= 15
    }
  }
  writeFileSync(join(output, 'policy.json'), JSON.stringify(policy, null, 2) + '\n')
} else {
  closeSync(logFile)
  closeSync(holdFile)
}
