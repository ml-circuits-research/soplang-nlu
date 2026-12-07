// The word roles of the 150 rejected c17ns pieces of $SOP_NLU_RUNS/2026-12-05-c17ns-diagnosis/sample.jsonl, for measuring
// the tagger where c17ns goes wrong (tagger.py sample). Per text: the reader's words and gap atoms, the roles that the
// c17ns circuit gives each word, and, where the judge accepted spaCy's reading of the same text (sample field spacy),
// the roles of that accepted reading (readers/spacy-lab.jsonl of official v3): the reference. Roles as build-data.mjs.
// These are evaluation texts: read for measurement only, never for training.
//   node strategies/brainvss/ctxrole/sample-tags.mjs <out.jsonl>
import {readFileSync, writeFileSync} from 'node:fs'
import {join} from 'node:path'
import {readerInput, validateSyntax, parseCircuit} from '../../../lib/syntax.mjs'
import {RUNS} from '../../../lib/local-paths.mjs'

const nlu = join(import.meta.dirname, '../../..')
const run = join(RUNS, '2026-12-04-official-3')
const lines = f => readFileSync(f, 'utf8').split('\n').filter(Boolean).map(l => JSON.parse(l))
const spacy = new Map(lines(join(run, 'readers/spacy-lab.jsonl')).map(o => [o.text, o.sop]))
function roles(text, sop) {
  if (!sop) return null
  let check; try { check = validateSyntax(text, sop) } catch { return null }
  if (!check.valid) return null
  const wires = new Map(parseCircuit(sop).map(x => [x.id, x])), tags = new Array(check.words).fill(null)
  for (const p of check.placements) {
    const w = wires.get(p.wire), type = w.type.replace('syntax.', '')
    let tag = `${type}.${p.key}`
    if (type === 'clause' && p.key === 'verb') tag += '.' + (w.slots.find(s => s[0] === 'form')?.[1] ?? 'declarative')
    for (let i = p.first; i <= p.last; i++) tags[i] = tag
  }
  return tags
}
const out = []
for (const o of lines(join(RUNS, '2026-12-05-c17ns-diagnosis/sample.jsonl'))) {
  const inp = readerInput(o.text)
  out.push({k: o.k, text: o.text, cause: o.cause, prose: o.prose, words: inp.words, gaps: inp.gaps.map(g => g.slice(0, 3)),
    c17ns: roles(o.text, o.sop), spacy: o.spacy === 'accepted' ? roles(o.text, spacy.get(o.text)) : null})
}
writeFileSync(process.argv[2], out.map(r => JSON.stringify(r)).join('\n') + '\n')
console.log(`${out.length} texts; c17ns roles ${out.filter(r => r.c17ns).length}; accepted spaCy roles ${out.filter(r => r.spacy).length}`)
