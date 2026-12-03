import {readFileSync, writeFileSync} from 'node:fs'
const base = '/home/salboaie/work/sopworlds/soplang-nlu/eval-results/2026-12-03-public-prompts/'
const {readings} = await import(base + 'pack.mjs')
const idx = readings()
const verdicts = readFileSync(base + 'verdicts.jsonl', 'utf8').split('\n').filter(Boolean).map(JSON.parse)
let seed = 7; const rnd = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648
const acc = [], rej = []
for (const v of verdicts) { const r = idx.get(v.n); if (!r) continue; (/^L(8|9|10)$/.test(v.grade) ? acc : rej).push({...r, codex: v.grade, note: v.note}) }
const pick = (a, k) => a.map(x => [rnd(), x]).sort((p, q) => p[0] - q[0]).slice(0, k).map(p => p[1])
const sample = [...pick(acc, 100), ...pick(rej, 100)].map(x => [rnd(), x]).sort((p, q) => p[0] - q[0]).map(p => p[1])
writeFileSync('key.jsonl', sample.map(x => JSON.stringify({n: x.n, codex: x.codex, note: x.note})).join('\n') + '\n')
for (let b = 0; b < 4; b++) writeFileSync(`batch-${b}.jsonl`, sample.slice(b * 50, b * 50 + 50).map(x => JSON.stringify({n: x.n, text: x.text, sop: x.sop})).join('\n') + '\n')
console.log(acc.length, rej.length, sample.length)
