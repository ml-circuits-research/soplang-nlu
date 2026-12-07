// Verdicts of judged packets -> {text, core, form, grade, note} lines, keyed by text and core (coreOf) and also by the
// normalForm core (form) that the candidate pools use. Each packet dir holds index.jsonl and NNNN.verdicts.jsonl.
//   node join-verdicts.mjs <pairs.jsonl> <packet dir>... > verdicts.jsonl
import {existsSync, readFileSync} from 'node:fs'
import {join} from 'node:path'
const jl = f => existsSync(f) ? readFileSync(f, 'utf8').split('\n').filter(Boolean).map(JSON.parse) : []
const [pairsFile, ...dirs] = process.argv.slice(2)
const form = new Map(jl(pairsFile).map(p => [p.text + '\0' + p.core, p.form]))
for (const d of dirs) {
  const verdicts = new Map()
  for (const r of jl(join(d, 'index.jsonl'))) {
    if (!verdicts.has(r.file)) verdicts.set(r.file, new Map(jl(join(d, r.file.replace('.csv', '.verdicts.jsonl'))).map(v => [v.n, v])))
    const v = verdicts.get(r.file).get(r.n)
    if (v) console.log(JSON.stringify({text: r.text, core: r.core, form: form.get(r.text + '\0' + r.core) ?? null, grade: v.grade, note: v.note ?? '', judge: 'deepseek-v4-1-flash-1017', packet: d.split('/').pop()}))
  }
}
