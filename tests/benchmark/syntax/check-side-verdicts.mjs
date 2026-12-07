// Checks that side verdict files are fully contained in the verdict store (verdict-store.mjs): every line that is a
// judge's verdict ({text, sop or core/form, grade}; not a copy of an earlier verdict or a label match) has a line in
// webmeet-dataset/annotations/syntax/v1/judged/ for the same text and normal-form core with the same decision.
//   node --max-old-space-size=16000 check-side-verdicts.mjs <file.jsonl>...   -> one JSON line per file {file, verdicts, contained, missing}
import {existsSync, readFileSync} from 'node:fs'
import {normalForm} from './lib.mjs'
import {readStore, ACCEPTED_GRADES, REJECTED_GRADES} from './verdict-store.mjs'
const files = process.argv.slice(2).filter(existsSync)
const read = f => readFileSync(f, 'utf8').split('\n').filter(l => l.trim()).flatMap(l => { try { return [JSON.parse(l)] } catch { return [] } })
const all = files.map(f => [f, read(f)])
const store = readStore({texts: new Set(all.flatMap(([, rows]) => rows.map(r => r.text)).filter(t => typeof t === 'string'))})
let bad = 0
for (const [file, rows] of all) {
  const c = {file, verdicts: 0, contained: 0, missing: 0}
  for (const v of rows) {
    if (typeof v.text !== 'string' || v.judge === 'earlier' || v.judge === 'label' || v.note === 'NLU label or variant') continue
    const verdict = ACCEPTED_GRADES.has(v.grade) ? 'accepted' : REJECTED_GRADES.has(v.grade) ? 'rejected' : null
    if (!verdict) continue
    const cores = [typeof v.sop === 'string' ? normalForm(v.text, v.sop)?.core : null, v.form, v.core].filter(Boolean)
    if (!cores.length) continue
    c.verdicts++
    const lines = cores.flatMap(core => store.history.get(v.text + '\0' + core) ?? [store.byText.get(v.text)?.get(core)].filter(Boolean))
    if (lines.some(l => l.verdict === verdict)) c.contained++; else c.missing++
  }
  if (c.missing) bad++
  console.log(JSON.stringify(c))
}
process.exitCode = bad ? 1 : 0
