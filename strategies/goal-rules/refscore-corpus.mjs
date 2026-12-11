// Texts and gold coreference of the reference scorer's corpus rows (refscore.mjs; docs/results/2026-12-09-reference-scorer).
// TRAINING folders only: webmeet-dataset/corpus-annotations/train/{gum,litbank,gap}; never corpus-annotations/eval.
//   GUM (CC BY 4.0 annotations, CC BY / CC BY 2.5 texts) and LitBank (CC BY 4.0): documents cut into windows of up to
//     4 consecutive sentences (at most 700 characters); each window is one text read by the rules. Mentions keep their
//     chain; a chain's earlier mention inside the window is an antecedent; a mention whose chain was said in an earlier
//     window is marked `before` (its antecedent was cut off: no "outside the text" label is made from it).
//   GAP (Apache-2.0): each snippet is one text, with its one pronoun and the two names (A, B) the source labels.
//   WinoGrande is not used: its "_" is a blank, not a pronoun the reader meets, and the choice between its two
//   candidates rests on knowledge of the nouns and verbs, which the scorer's features leave out by design.
// A window whose sentence is an evaluation text (cutter/eval-texts.mjs) is left out.
//   node strategies/goal-rules/refscore-corpus.mjs <out-dir>
//     -> <out>/rows.jsonl ({context, input}: run-baseline.mjs read), <out>/gold.jsonl ({id, src, doc, text, mentions, gap})
import {mkdirSync, readFileSync, readdirSync, writeFileSync} from 'node:fs'
import {join, resolve} from 'node:path'
import {readCsv} from '../../tests/benchmark/syntax/lib.mjs'
import {loadEvalTexts} from '../cutter/eval-texts.mjs'

const out = resolve(process.argv[2] ?? '.')
const root = join(import.meta.dirname, '../../../webmeet-dataset/corpus-annotations/train')
const evalTexts = loadEvalTexts()
const MAX_SENT = 4, MAX_CHARS = 700
const rowsOf = src => readdirSync(join(root, src)).filter(f => f.endsWith('.csv')).sort().flatMap(f => {
  const [h, ...b] = readCsv(readFileSync(join(root, src, f), 'utf8'))
  return b.filter(r => r.length > 1).map(r => Object.fromEntries(h.map((k, i) => [k, r[i] ?? ''])))
})
const rows = [], gold = [], stats = {}
const bump = k => { stats[k] = (stats[k] ?? 0) + 1 }

for (const src of ['gum', 'litbank']) {
  const docs = new Map()
  for (const r of rowsOf(src)) {
    const o = JSON.parse(r.original)
    ;(docs.get(o.doc) ?? docs.set(o.doc, []).get(o.doc)).push({text: r.input, sentence: o.sentence, mentions: o.mentions})
  }
  for (const [doc, sents] of docs) {
    sents.sort((a, b) => a.sentence - b.sentence)
    let win = []
    const seenChains = new Set()   // chains said in an earlier window of the document
    const flush = () => {
      if (!win.length) return
      let text = '', mentions = []
      for (const s of win) {
        const off = text ? text.length + 1 : 0
        text = text ? text + ' ' + s.text : s.text
        for (const m of s.mentions) if (m.chain !== undefined && m.chain !== null) mentions.push({s: m.start + off, e: m.end + off, chain: String(m.chain), text: m.text})
          else mentions.push({s: m.start + off, e: m.end + off, chain: null, text: m.text})
      }
      for (const m of mentions) if (m.chain !== null && seenChains.has(m.chain)) m.before = true
      for (const m of mentions) if (m.chain !== null) seenChains.add(m.chain)
      const id = src + ':' + doc + ':' + win[0].sentence
      rows.push({context: '', input: text}); gold.push({id, src, doc, text, mentions})
      bump(src + ' windows'); win = []
    }
    for (const s of sents) {
      if (!s.text.trim() || evalTexts.excluded(s.text)) { flush(); bump(src + ' sentences left out'); continue }
      const len = win.reduce((n, x) => n + x.text.length + 1, 0)
      if (win.length >= MAX_SENT || win.length && len + s.text.length > MAX_CHARS) flush()
      win.push(s)
    }
    flush()
  }
}
for (const r of rowsOf('gap')) {
  const o = JSON.parse(r.original)
  if (evalTexts.excluded(r.input)) { bump('gap left out'); continue }
  const text = r.input
  if (text.slice(o.pronoun_offset, o.pronoun_offset + o.pronoun.length).toLowerCase() !== o.pronoun.toLowerCase()) { bump('gap offset mismatch'); continue }
  rows.push({context: '', input: text})
  gold.push({id: 'gap:' + o.id, src: 'gap', doc: o.id, text, mentions: [], gap: {pronoun: o.pronoun, at: o.pronoun_offset,
    A: {text: o.A, s: o.A_offset, e: o.A_offset + o.A.length, coref: !!o.A_coref}, B: {text: o.B, s: o.B_offset, e: o.B_offset + o.B.length, coref: !!o.B_coref}}})
  bump('gap texts')
}
mkdirSync(out, {recursive: true})
writeFileSync(join(out, 'rows.jsonl'), rows.map(r => JSON.stringify(r)).join('\n') + '\n')
writeFileSync(join(out, 'gold.jsonl'), gold.map(r => JSON.stringify(r)).join('\n') + '\n')
writeFileSync(join(out, 'corpus.stats.json'), JSON.stringify(stats, null, 1) + '\n')
console.log(JSON.stringify(stats))
