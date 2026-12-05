// Calls, tokens, dollars (DeepSeek at $0.30/$1.20 per M), credits (kiro) and summed call seconds per method, from
// raw/ledger.jsonl (DeepSeek through Vibe) and raw/ledger-other.jsonl (agy, kiro). Failed attempts count too.
//   node scripts/costs.mjs [filter]
import {existsSync} from 'node:fs'
import {join} from 'node:path'
import {here, loadJsonl, PRICE_IN, PRICE_OUT} from './lib.mjs'
const filter = process.argv[2] ?? ''
const rows = ['raw/ledger.jsonl', 'raw/ledger-other.jsonl'].filter(f => existsSync(join(here, f))).flatMap(f => loadJsonl(join(here, f)).map(r => ({model: 'vibe:deepseek-v4-1-flash-1017', ...r})))
const by = new Map()
for (const r of rows) if (r.method.includes(filter)) {
  const k = r.method, e = by.get(k) ?? {model: r.model, calls: 0, input: 0, output: 0, credits: 0, seconds: 0}
  e.calls++; e.input += r.input; e.output += r.output; e.credits += r.credits ?? 0; e.seconds += r.seconds; by.set(k, e)
}
let total = {d: 0, c: 0}
for (const [k, e] of [...by].sort()) {
  const d = e.model.startsWith('vibe:') ? (e.input * PRICE_IN + e.output * PRICE_OUT) / 1e6 : 0; total.d += d; total.c += e.credits
  console.log(`${k.padEnd(62)} ${String(e.calls).padStart(3)} calls ${String(e.input).padStart(8)} in ${String(e.output).padStart(8)} out ${e.model.startsWith('vibe:') ? '$' + d.toFixed(2) : e.model.startsWith('kiro:') ? e.credits.toFixed(3) + ' cr' : 'quota'} ${e.seconds} s`)
}
console.log(`DeepSeek total $${total.d.toFixed(2)}, kiro credits ${total.c.toFixed(3)}`)
