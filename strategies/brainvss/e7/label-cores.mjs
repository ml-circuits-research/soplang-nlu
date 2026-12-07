// brainVSS E7: the cores of every message's label and its variants (sop2, sop3) for a set, for compare.py --labels
// ("exact": the pick is the label or one of its variants, as B3r counts).
//   node --max-old-space-size=8000 strategies/brainvss/e7/label-cores.mjs <fresh-f|nlu> <inputs.jsonl> <out.jsonl>
import {readFileSync, writeFileSync} from 'node:fs'
const root = '/home/salboaie/work/sopworlds/soplang-nlu/'
const {readLabels, normalForm} = await import(root + 'tests/benchmark/syntax/lib.mjs')
const [mode, inFile, outFile] = process.argv.slice(2)
const labels = mode === 'nlu' ? readLabels(root + '../webmeet-dataset/syntax/eval/nlu') : readLabels()
const out = []
for (const line of readFileSync(inFile, 'utf8').split('\n')) {
  if (!line.trim()) continue
  const {mid, text} = JSON.parse(line)
  for (const l of labels.variants(text)) { const core = normalForm(text, l.label)?.core; if (core) out.push({mid, core}) }
}
writeFileSync(outFile, out.map(o => JSON.stringify(o)).join('\n') + '\n')
console.log(out.length)
