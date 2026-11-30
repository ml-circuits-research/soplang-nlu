// One-off: the text of webmeet-dataset/syntactic/ (the four WebMeet tabs and general/, never nlu/) as a folder that
// strategies/hmm-rules/train.mjs can read with --dataset and no code change. train.mjs reads the CSV files of four
// fixed folder names (drawing, diagram, document, calendar), first column `text`, and pools every distinct text in one
// set: the folder a text stands in means nothing to the training. So each tab's texts go to <out>/<tab>/webmeet.csv and
// the texts of general/ to <out>/document/general-<source>.csv.
//   node make-corpus.mjs <out folder> [--limit <n>] [--exclude <jsonl of {text}>]
// --limit n: a random subset of n distinct texts (ordered by sha256 of the text, so it is the same on every run).
// --exclude: texts never written (the benchmark sample), so the model cannot have seen the messages it is measured on.
// --without-word w: texts holding the word w are left out. Needed for "constructor": train.mjs (src/habits.mjs line 253,
// learnIng: `kinds[verb.word] ?? [0, 0, 0]`, kinds being a plain object) reads Object.prototype.constructor for that
// word and stops with "TypeError: function is not iterable". One text of general/long-texts holds it.
import {readFileSync, writeFileSync, mkdirSync, readdirSync, statSync} from 'node:fs'
import {join, resolve} from 'node:path'
import {createHash} from 'node:crypto'
const root = '/home/salboaie/work/sopworlds/'
const {readCsv, writeCsv} = await import(root + 'soplang-nlu/tests/benchmark/syntax/lib.mjs')
const syntactic = root + 'webmeet-dataset/syntactic'
const argv = process.argv.slice(2), out = resolve(argv[0])
const option = name => { const at = argv.indexOf('--' + name); return at >= 0 ? argv[at + 1] : null }
const limit = option('limit') ? Number(option('limit')) : null
const excluded = new Set(option('exclude') ? readFileSync(option('exclude'), 'utf8').split('\n').filter(Boolean).map(line => JSON.parse(line).text) : [])
const csvFiles = dir => readdirSync(dir).sort().flatMap(name => { const path = join(dir, name); return statSync(path).isDirectory() ? csvFiles(path) : name.endsWith('.csv') ? [path] : [] })
const seen = new Set(), groups = new Map(), counts = {}
const without = option('without-word') ? new RegExp(`(?<![\\p{L}\\p{N}])${option('without-word')}(?![\\p{L}\\p{N}])`, 'iu') : null
let left = 0, leftForWord = 0
const take = (group, folder, name, dir) => {
  const texts = []
  for (const file of csvFiles(dir)) {
    const [header, ...rows] = readCsv(readFileSync(file, 'utf8'))
    if (header?.[0] !== 'text') continue
    for (const [text] of rows) {
      if (!text?.trim() || seen.has(text)) continue
      if (excluded.has(text)) { left++; continue }
      if (without?.test(text)) { leftForWord++; continue }
      seen.add(text); texts.push(text)
    }
  }
  groups.set(group, {folder, name, texts}); counts[group] = texts.length
}
for (const tab of ['drawing', 'diagram', 'document', 'calendar']) take(tab, tab, 'webmeet.csv', join(syntactic, tab))
for (const source of readdirSync(join(syntactic, 'general')).sort()) if (statSync(join(syntactic, 'general', source)).isDirectory()) take('general/' + source, 'document', `general-${source}.csv`, join(syntactic, 'general', source))
let keep = null
if (limit && limit < seen.size) {
  const order = [...seen].map(text => [createHash('sha256').update(text).digest('hex'), text]).sort((a, b) => a[0] < b[0] ? -1 : 1)
  keep = new Set(order.slice(0, limit).map(pair => pair[1]))
}
const written = {}
for (const tab of ['drawing', 'diagram', 'document', 'calendar']) mkdirSync(join(out, tab), {recursive: true})
for (const [group, {folder, name, texts}] of groups) {
  const kept = keep ? texts.filter(text => keep.has(text)) : texts
  written[group] = kept.length
  writeFileSync(join(out, folder, name), writeCsv(['text'], kept.map(text => [text])))
}
const summary = {made: new Date().toISOString(), from: 'webmeet-dataset/syntactic (drawing, diagram, document, calendar, general/**); nlu/ never read', distinctTexts: seen.size,
  leftOutBecauseInTheSample: left, leftOutForTheWord: option('without-word') ? {[option('without-word')]: leftForWord} : null, limit, written: Object.values(written).reduce((a, b) => a + b, 0), perGroup: written, perGroupBeforeLimit: counts}
writeFileSync(join(out, 'corpus.json'), JSON.stringify(summary, null, 2) + '\n')
console.log(JSON.stringify(summary, null, 2))
