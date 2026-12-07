// The candidates of the real-segment dev texts that the selector may choose (greedy, and every candidate within
// WINDOW nats of the best), as one-judge pairs {text, core (coreOf), sop, form (normalForm core)} for make-packets.mjs.
//   node seg-pairs.mjs <decoded fit files...> > pairs.jsonl
import {readFileSync} from 'node:fs'
import {coreOf} from '../../lib/syntax.mjs'
const WINDOW = 3
const seen = new Set()
for (const f of process.argv.slice(2)) for (const l of readFileSync(f, 'utf8').split('\n').filter(Boolean)) {
  const r = JSON.parse(l)
  if (r.set !== 'seg' || !r.candidates.length) continue
  const best = Math.max(...r.candidates.map(c => c.logp))
  for (const c of r.candidates) if (c.greedy || c.logp >= best - WINDOW) {
    const core = coreOf(r.text, c.sop), k = r.text + '\0' + core
    if (!core || seen.has(k)) continue
    seen.add(k); console.log(JSON.stringify({text: r.text, core, sop: c.sop, form: c.core}))
  }
}
