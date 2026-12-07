// Training data of the contextual word-role tagger (tagger.py): every message of webmeet-dataset syntactic/ with a
// valid circuit (long-texts and real-turns-pending left out, as strategies/cutter/pretrain-data.mjs), the judged
// real-segment rows and the real-segment pieces included. Per word, the role the gold circuit gives it in the syntax
// schema: the type of the wire whose value holds the word and the key ("nominal.head", "relation.marker",
// "clause.auxiliary", ...); a clause's verb also carries the clause form ("clause.verb.nonfinite"). And whether the word
// starts a value (the first word of a quoted value).
// The input is the reader's own: lib/syntax.mjs readerInput (words, and the gap before each word and after the last,
// cut to its first 3 characters as brainVSS's records keep it: prep.py gap_atom).
// Excluded by normalised text: everything pretrain-data.mjs excludes (nlu/, the official benchmarks, the qa-formaliser
// measure/dev rows) and everything strategies/cutter/eval-texts.mjs excludes (public prompts, benchmark folders, near
// duplicates of evaluation strings). The first row of a text wins.
//   node strategies/brainvss/ctxrole/build-data.mjs <out.jsonl>
import {readFileSync, writeFileSync, readdirSync, statSync} from 'node:fs'
import {join} from 'node:path'
import {gunzipSync} from 'node:zlib'
import {readCsv} from '../../../tests/benchmark/syntax/lib.mjs'
import {readerInput, validateSyntax, parseCircuit} from '../../../lib/syntax.mjs'
import {loadEvalTexts} from '../../cutter/eval-texts.mjs'
import {heldOutPlaces} from '../../lib/dataset-paths.mjs'   // every eval folder of the dataset and the held-out run folders (SOP_NLU_RUNS)

const nlu = join(import.meta.dirname, '../../..'), data = join(nlu, '../webmeet-dataset'), syn = join(data, 'syntax/train')
const out = process.argv[2]
const norm = s => ' ' + s.toLowerCase().replace(/\\n|\\t/gu, ' ').replace(/[^\p{L}\p{N}]+/gu, ' ').trim() + ' '
function files(dir) { const o = []; for (const f of readdirSync(dir)) { const p = join(dir, f), s = statSync(p); if (s.isDirectory()) o.push(...files(p)); else o.push(p) } return o }
const excluded = new Set()
for (const d of heldOutPlaces().dirs)
  for (const f of files(d)) { if (!/\.(json|jsonl|csv|gz|tsv)$/u.test(f)) continue; let c = readFileSync(f); if (f.endsWith('.gz')) { try { c = gunzipSync(c) } catch { continue } } const t = c.toString('utf8'); for (const m of t.matchAll(/"((?:[^"\\]|\\.)*)"/gu)) excluded.add(norm(m[1])); for (const line of t.split('\n')) excluded.add(norm(line)); for (const row of readCsv(t)) { excluded.add(norm(row[0] ?? '')); excluded.add(norm(row[1] ?? '')) } }
for (const f of ['measure.jsonl', 'dev.jsonl']) for (const l of readFileSync(join(RUNS, '2026-12-05-qa-formaliser', f), 'utf8').split('\n').filter(Boolean)) excluded.add(norm(JSON.parse(l).text))
const evalTexts = loadEvalTexts()

const lines = [], seen = new Set(), labels = new Map(); let bad = 0, dropped = 0, rows = 0
for (const f of files(syn).filter(f => f.endsWith('.csv') && !/\/(long-texts|real-turns-pending)\//u.test(f)).sort()) {
  const src = f.slice(syn.length + 1).split('/').slice(0, 2).join('/')
  const csv = readCsv(readFileSync(f, 'utf8')); const head = csv[0] ?? []; const si = head.indexOf('sop')
  if (si < 0) continue
  for (const r of csv.slice(1)) {
    const text = r[0], sop = r[si]
    if (!text || !sop) continue
    rows++
    const k = norm(text); if (seen.has(k)) continue
    if (excluded.has(k) || evalTexts.excluded(text)) { dropped++; seen.add(k); continue }
    const inp = readerInput(text); const n = inp.words.length
    if (!n || n > 160) continue
    let check; try { check = validateSyntax(text, sop) } catch { bad++; continue }
    if (!check.valid || check.words !== n) { bad++; continue }
    const wires = new Map(parseCircuit(sop).map(x => [x.id, x]))
    const tags = new Array(n).fill(null), starts = new Array(n).fill(0)
    for (const p of check.placements) {
      const w = wires.get(p.wire), type = w.type.replace('syntax.', '')
      let tag = `${type}.${p.key}`
      if (type === 'clause' && p.key === 'verb') tag += '.' + (w.slots.find(s => s[0] === 'form')?.[1] ?? 'declarative')
      for (let i = p.first; i <= p.last; i++) tags[i] = tag
      starts[p.first] = 1
    }
    if (tags.some(t => t === null)) { bad++; continue }
    seen.add(k)
    lines.push(JSON.stringify({text, words: inp.words, gaps: inp.gaps.map(g => g.slice(0, 3)), tags, starts, src}))
    for (const t of tags) labels.set(t, (labels.get(t) ?? 0) + 1)
  }
}
writeFileSync(out, lines.join('\n') + '\n')
console.log(JSON.stringify({rows, messages: lines.length, excluded_by_text: dropped, not_valid: bad,
  tags: Object.fromEntries([...labels].sort((a, b) => b[1] - a[1]))}))

import {RUNS} from '../../../lib/local-paths.mjs'