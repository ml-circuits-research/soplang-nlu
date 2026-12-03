import {readFileSync, writeFileSync, readdirSync} from 'node:fs'
import {join} from 'node:path'
const [dir, shardCount] = process.argv.slice(2)
const read = (name) => JSON.parse(readFileSync(join(dir, name), 'utf8'))
const stats = {},
  groups = {}
const inputs = readdirSync(dir)
  .filter((f) => /^training-\d+\.json$/u.test(f))
  .sort()
if (inputs.length !== Number(shardCount)) throw Error('Missing training census shards')
for (const file of inputs) {
  const shard = read(file)
  const totals = (stats.census ??= {})
  for (const [k, n] of Object.entries(shard.stats)) totals[k] = (totals[k] ?? 0) + n
  for (const [name, b] of Object.entries(shard.groups)) {
    const group = (groups[name] ??= {rows: 0, votes: 0, forms: {}})
    group.rows += b.rows
    group.votes += b.votes
    for (const [value, f] of Object.entries(b.forms)) {
      const dest = (group.forms[value] ??= {rows: 0, votes: 0, examples: []})
      dest.rows += f.rows
      dest.votes += f.votes
      dest.examples.push(...f.examples.slice(0, 2 - dest.examples.length))
    }
  }
}
if (stats.census.invalid) throw Error('Invalid training circuits')
writeFileSync(join(dir, 'training-counts.json'), JSON.stringify({stats, groups}) + '\n')
