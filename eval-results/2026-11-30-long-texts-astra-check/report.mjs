// Counts the Astra verdicts of the check (judging/part-1.verdicts.jsonl, judge-batch.mjs --mode full) by source and
// by length band, and writes corrections.jsonl ({n, id, source, words, grade, note, text, sop, corrected}) for the
// coordinator; nothing is published. Prints the tables as Markdown.
//   node eval-results/2026-11-30-long-texts-astra-check/report.mjs
import {readFileSync, writeFileSync, existsSync} from 'node:fs'
import {join, dirname} from 'node:path'
import {fileURLToPath} from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))
const jsonl = f => existsSync(f) ? readFileSync(f, 'utf8').split('\n').filter(Boolean).map(l => JSON.parse(l)) : []
const sample = jsonl(join(here, 'sample.jsonl')), verdicts = new Map(jsonl(join(here, 'judging/part-1.verdicts.jsonl')).map(v => [v.n, v]))
const band = w => w < 100 ? '40-99 words' : w < 200 ? '100-199 words' : w < 300 ? '200-299 words' : '300-400 words'
const BANDS = ['40-99 words', '100-199 words', '200-299 words', '300-400 words']
const outcome = r => { const v = verdicts.get(r.n); return !v ? 'none' : v.grade === 'L8' ? 'accepted' : 'corrected' }
const table = (title, keyOf, keys) => {
  const rows = keys.map(k => { const of = sample.filter(r => keyOf(r) === k); return [k, of.length, ...['accepted', 'corrected', 'none'].map(o => of.filter(r => outcome(r) === o).length)] })
  const total = ['All', sample.length, ...['accepted', 'corrected', 'none'].map(o => sample.filter(r => outcome(r) === o).length)]
  return [`| ${title} | Rows | Accepted | Corrected | No verdict |`, '| --- | ---: | ---: | ---: | ---: |', ...[...rows, total].map(r => `| ${r.join(' | ')} |`)].join('\n')
}
console.log(table('Source', r => r.source, [...new Set(sample.map(r => r.source))]), '\n')
console.log(table('Length', r => band(r.words), BANDS.filter(b => sample.some(r => band(r.words) === b))), '\n')
const corrections = sample.filter(r => outcome(r) === 'corrected').map(r => { const v = verdicts.get(r.n); return {n: r.n, id: r.id, source: r.source, words: r.words, accepted_by: r.accepted_by, grade: v.grade, note: v.note, text: r.text, sop: r.sop, corrected: v.sop} })
writeFileSync(join(here, 'corrections.jsonl'), corrections.map(c => JSON.stringify(c)).join('\n') + (corrections.length ? '\n' : ''))
console.log(`| n | Source | Words | Grade | Note |\n| ---: | --- | ---: | --- | --- |\n` + corrections.map(c => `| ${c.n} | ${c.source} | ${c.words} | ${c.grade} | ${c.note.replace(/\|/gu, '\\|')} |`).join('\n'))
