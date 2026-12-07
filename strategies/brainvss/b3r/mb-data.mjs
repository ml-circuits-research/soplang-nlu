// brainVSS B3r: the data of the ModernBERT verifier trained without set A (mb-noA), so that the reranker's training
// groups (set A, b3r/regpool.mjs) are unseen by both verifiers, as they are by B2's route book rb-noA.
// Training rows: B2's registry rows (strategies/brainvss/b2/export.mjs: judged circuits accepted 1 / rejected 0 and
// one-edit corruptions 0, fresh-f texts left out) of set B only, in the verifier's format (verifier/train.py).
// Eval files: every circuits file given (lines {cid, text, sop}), scored by train.py at the end of training.
//   node strategies/brainvss/b3r/mb-data.mjs <out dir> <name>=<circuits.jsonl> ...
import {createReadStream, createWriteStream, mkdirSync} from 'node:fs'
import {createInterface} from 'node:readline'
import {join} from 'node:path'
import {LOCAL_DATA} from '../../../lib/local-paths.mjs'
const root = '/home/salboaie/work/sopworlds/soplang-nlu/'
const {modelInput} = await import(root + 'tests/benchmark/syntax/verifier/represent.mjs')
const [outDir, ...evals] = process.argv.slice(2)
mkdirSync(outDir, {recursive: true})
const lines = async function* (file) { for await (const l of createInterface({input: createReadStream(file)})) if (l.trim()) yield JSON.parse(l) }
const counts = {train: 0, skipped: 0, byKind: {}}
const train = createWriteStream(join(outDir, 'train.jsonl'))
for await (const r of lines(LOCAL_DATA + '/brainvss/b2/registry.jsonl')) {
  if (r.set !== 'B') continue
  const m = modelInput(r.text, r.sop)
  if (!m) { counts.skipped++; continue }
  train.write(JSON.stringify({text: r.text, input: m.input, label: r.label, kind: r.kind, grade: r.grade}) + '\n')
  counts.train++; counts.byKind[r.kind] = (counts.byKind[r.kind] ?? 0) + 1
}
train.end()
for (const spec of evals) {
  const [name, file] = spec.split('=')
  const out = createWriteStream(join(outDir, `eval-${name}.jsonl`)); let k = 0
  for await (const r of lines(file)) {
    const m = modelInput(r.text, r.sop)
    out.write(JSON.stringify({id: r.cid, text: r.text, input: m?.input ?? null, label: null, valid: Boolean(m)}) + '\n'); k++
  }
  out.end(); counts['eval-' + name] = k
}
console.log(JSON.stringify(counts))
