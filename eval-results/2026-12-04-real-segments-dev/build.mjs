// Freeze the calibration sample of the real segments as a fixed dev set (run once; kept to show where the files
// came from). Reads, in the adjacent webmeet-dataset checkout, the calibration packets and verdicts of
// tools/real-turns/route-segments.mjs sample (imported/_work/real-segments-v1/calibration/<class>-<reader>/<source>/)
// and the spaCy and rVSS readings of the pool (imported/_work/real-segments-v1/read/).
//   node eval-results/2026-12-04-real-segments-dev/build.mjs
// Writes here: segments.csv (n, text, source, class), verdicts.jsonl (every judged circuit, keyed by text and core),
// readings/spacy.jsonl and readings/rvss.jsonl ({text, sop}: each reader's circuit of every segment).
import {existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync} from 'node:fs'
import {dirname, join} from 'node:path'
import {fileURLToPath} from 'node:url'
import {coreOf, validateSyntax} from '../../lib/syntax.mjs'
const here = dirname(fileURLToPath(import.meta.url))
const work = join(here, '../../../webmeet-dataset/imported/_work/real-segments-v1')
const lines = file => existsSync(file) ? readFileSync(file, 'utf8').split('\n').filter(Boolean).map(l => JSON.parse(l)) : []
const csvCell = s => /[",\n\r]/u.test(s) ? '"' + s.replace(/"/gu, '""') + '"' : s
const sources = ['gsm8k', 'oasst2', 'wildchat']
// each reader's circuit of every read segment, by source and text
const read = {spacy: new Map(), rvss: new Map()}
for (const reader of Object.keys(read)) for (const source of sources) {
  const dir = join(work, 'read', reader, source)
  for (const file of existsSync(dir) ? readdirSync(dir).sort() : []) for (const r of lines(join(dir, file))) read[reader].set(source + '\0' + r.text, r.sop)
}
const segments = new Map(), verdicts = new Map()
for (const packet of ['agree-spacy', 'differ-spacy', 'differ-rvss', 'one-spacy', 'one-rvss']) {
  const [kind, reader] = packet.split('-')
  for (const source of sources) {
    const base = join(work, 'calibration', packet, source, '0001')
    const byN = new Map(lines(base + '.circuits.jsonl').map(r => [r.n, r]))
    for (const v of lines(base + '.verdicts.jsonl')) {
      const {text, sop} = byN.get(v.n)
      const seen = segments.get(text)
      if (seen && (seen.source !== source || seen.class !== kind)) throw Error('A text in two classes or sources: ' + text)
      segments.set(text, {text, source, class: kind})
      if (!validateSyntax(text, sop).valid) throw Error('An invalid judged circuit: ' + text)
      const core = coreOf(text, sop)
      verdicts.set(text + '\0' + core, {text, core, sop, grade: v.grade, note: v.note, reader, judge: 'codex gpt-6.2-sol medium', batch: 'calibration'})
    }
  }
}
const list = [...segments.values()].sort((a, b) => a.source.localeCompare(b.source) || ['agree', 'differ', 'one'].indexOf(a.class) - ['agree', 'differ', 'one'].indexOf(b.class))
writeFileSync(join(here, 'segments.csv'), 'n,text,source,class\n' + list.map((s, i) => [i + 1, s.text, s.source, s.class].map(String).map(csvCell).join(',')).join('\n') + '\n')
writeFileSync(join(here, 'verdicts.jsonl'), [...verdicts.values()].map(v => JSON.stringify(v)).join('\n') + '\n')
mkdirSync(join(here, 'readings'), {recursive: true})
for (const reader of Object.keys(read)) {
  const out = list.map(s => {
    const key = s.source + '\0' + s.text
    if (!read[reader].has(key)) throw Error(`No ${reader} reading of: ${s.text}`)
    return JSON.stringify({text: s.text, sop: read[reader].get(key)})
  })
  writeFileSync(join(here, 'readings', reader + '.jsonl'), out.join('\n') + '\n')
}
const count = {}
for (const s of list) count[s.source + ' ' + s.class] = (count[s.source + ' ' + s.class] ?? 0) + 1
console.log(JSON.stringify({segments: list.length, verdicts: verdicts.size, count}))
