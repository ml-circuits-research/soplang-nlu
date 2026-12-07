// The competing candidates of the real-segment dev texts (ensemble features lines) that no verdict file holds yet, as
// one-judge pairs {text, core (coreOf), sop, form (normalForm core)} for make-packets.mjs.
//   node seg-pairs.mjs <features.jsonl> <verdicts.jsonl[,more]> [all | pick] > pairs.jsonl
// pick: only rVSS's reading (rvssPick); all: every competing candidate.
import {readFileSync} from 'node:fs'
import {coreOf} from '../../lib/syntax.mjs'
const [file, vfiles, which = 'all'] = process.argv.slice(2)
const known = new Set()
for (const f of vfiles.split(',')) for (const l of readFileSync(f, 'utf8').split('\n').filter(Boolean)) { const v = JSON.parse(l); for (const k of [v.form, v.core]) if (k) known.add(v.text + '\0' + k) }
const seen = new Set()
for (const l of readFileSync(file, 'utf8').split('\n').filter(Boolean)) {
  const r = JSON.parse(l)
  if (r.set !== 'seg') continue
  for (const c of r.candidates) {
    if (!c.compete || known.has(r.text + '\0' + c.core) || (which === 'pick' && !c.rvssPick)) continue
    const core = coreOf(r.text, c.sop), k = r.text + '\0' + core
    if (!core || seen.has(k) || known.has(k)) continue
    seen.add(k); console.log(JSON.stringify({text: r.text, core, sop: c.sop, form: c.core}))
  }
}
