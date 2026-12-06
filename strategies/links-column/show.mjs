// Shows the rows-out file of ask.mjs (a pilot): value distribution, per word, and examples.
//   node strategies/links-column/show.mjs <rows.jsonl> [--examples=15] [--seed=1] [--word=<linking word>]
import {readFileSync} from 'node:fs'
import {formatLinks} from './core.mjs'
const args = process.argv.slice(2), opt = n => args.find(a => a.startsWith(`--${n}=`))?.split('=').slice(1).join('=')
const rows = readFileSync(args[0], 'utf8').split('\n').filter(Boolean).map(l => JSON.parse(l))
const last = new Map(); for (const r of rows) if (r.complete || !last.has(r.key)) last.set(r.key, r)
const list = [...last.values()], dist = {}, roleDist = {}, byWord = {}
let links = 0
for (const r of list) for (const l of r.links) {
  const v = r.values[l.id]; if (!v) continue
  links++; dist[v] = (dist[v] ?? 0) + 1
  const role = v.split(/[:+]/u)[0]; roleDist[role] = (roleDist[role] ?? 0) + 1
  const w = l.word.toLowerCase(); (byWord[w] ??= {})[v] = (byWord[w][v] ?? 0) + 1
}
const top = (o, n = 99) => Object.entries(o).sort((a, b) => b[1] - a[1]).slice(0, n)
console.log(`rows ${list.length}, complete ${list.filter(r => r.complete).length}, linking words with a value ${links}`)
console.log('\n| Role | Linking words | Share |\n| --- | --- | --- |')
for (const [k, v] of top(roleDist)) console.log(`| ${k} | ${v} | ${(100 * v / links).toFixed(1)}% |`)
console.log('\nfull values:', top(dist, 40).map(([k, v]) => `${k} ${v}`).join(', '))
console.log('\nper word (top 15 words):')
for (const [w, o] of top(Object.fromEntries(Object.entries(byWord).map(([w, o]) => [w, o])), 999).sort((a, b) => Object.values(b[1]).reduce((s, x) => s + x) - Object.values(a[1]).reduce((s, x) => s + x)).slice(0, 15))
  console.log(`  ${w}: ${top(o, 8).map(([k, v]) => `${k} ${v}`).join(', ')}`)
const n = +(opt('examples') ?? 15); let s = +(opt('seed') ?? 1); const rnd = () => (s = (s * 1103515245 + 12345) % 2147483648) / 2147483648
const pick = list.filter(r => r.complete && r.text.length < 220 && (!opt('word') || r.links.some(l => l.word.toLowerCase() === opt('word')))).map(r => [rnd(), r]).sort((a, b) => a[0] - b[0]).slice(0, n).map(x => x[1])
console.log('\nexamples:')
for (const r of pick) console.log(`\n${r.file}\n  text: ${r.text.replace(/\s+/gu, ' ')}\n  ${r.links.map(l => `${l.id} "${l.word}" (${l.kind === 'relation' ? l.from + ' -> ' + l.to : l.to})`).join('\n  ')}\n  links: ${formatLinks(r.links, r.values)}`)
