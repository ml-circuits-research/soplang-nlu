// Small generation test: a flash model writes syntax circuits for 30 long texts of the written calibration set with a
// hand-holding prompt (short schema, a few rules, 10 worked examples: judged long labels of webmeet-dataset
// syntactic/general/real-segments accepted_by judge-codex-written, none a calibration text). Invalid circuits get one
// retry. Writes calib-gen-<writer>.jsonl (n, text, sop, codex_grade of the Codex circuit for reference) and
// calib-gen-codex.jsonl (Codex's circuits for the same texts), so the decomposed judges can grade both, and prints the
// core agreement (lib/syntax.mjs coreOf, F1 of lines) with Codex's circuits that the Codex judge accepted.
//   node scripts/write-test.mjs <writer model> [texts = 30] [rows per call = 10] [effort = low]
import {readFileSync, writeFileSync, globSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {join} from 'node:path'
import {here, loadJsonl, ask, chunk, ok} from './lib.mjs'
import {validateSyntax, coreOf} from '../../../lib/syntax.mjs'

const [model = 'agy:gemini-4-hydrogen-low', count = '30', per = '10', effort = 'low'] = process.argv.slice(2)
const writer = model.replace(/^[a-z]+:/u, '').replace(/[^a-z0-9]+/giu, '-')
const hash = s => createHash('sha256').update('write-test-1\0' + s).digest('hex')
const calib = [...loadJsonl(join(here, 'calib-written.jsonl')), ...loadJsonl(join(here, 'calib-spacy.jsonl'))]
const calibTexts = new Set(calib.map(r => r.text))
// 30 texts: 15 whose Codex circuit the Codex judge accepted, 15 rejected, by a seeded hash
const written = loadJsonl(join(here, 'calib-written.jsonl'))
const half = Number(count) / 2
const texts = [...written.filter(r => ok(r.codex_grade)).sort((a, b) => hash(a.text) < hash(b.text) ? -1 : 1).slice(0, half),
  ...written.filter(r => !ok(r.codex_grade)).sort((a, b) => hash(a.text) < hash(b.text) ? -1 : 1).slice(0, half)].sort((a, b) => a.n - b.n)

// worked examples: judged long labels, 20-45 words, one line of text, not a calibration text
function readCsv(text) {
  const rows = []; let row = [], field = '', q = false
  for (let i = 0; i < text.length; i++) {
    const c = text[i]
    if (q) { if (c === '"' && text[i + 1] === '"') { field += '"'; i++ } else if (c === '"') q = false; else field += c }
    else if (c === '"') q = true; else if (c === ',') { row.push(field); field = '' } else if (c === '\n') { row.push(field); rows.push(row); row = []; field = '' } else if (c !== '\r') field += c
  }
  if (field || row.length) { row.push(field); rows.push(row) }
  return rows
}
const pool = []
for (const f of globSync(join(here, '../../../webmeet-dataset/syntactic/general/real-segments/*/*.csv')).sort()) {
  const [head, ...body] = readCsv(readFileSync(f, 'utf8'))
  const t = head.indexOf('text'), s = head.indexOf('sop'), a = head.indexOf('accepted_by')
  for (const r of body) if (r[a] === 'judge-codex-written' && !r[t].includes('\n') && !calibTexts.has(r[t])) {
    const n = r[t].split(/\s+/u).length
    if (n >= 20 && n <= 45 && validateSyntax(r[t], r[s]).valid) pool.push({text: r[t], sop: r[s]})
  }
}
const shots = pool.sort((a, b) => hash(a.text) < hash(b.text) ? -1 : 1).slice(0, 10)

const prompt = batch => `You write syntax circuits. Follow the commands exactly and copy the style of the worked examples.

WIRES (one per line, "@id type key=value ..."; ids @c1 @n1 @r1 @k1 ...):
- syntax.clause: one verb with what belongs to it, or a group of words with no verb. Keys: form (declarative | imperative | interrogative | nonfinite | fragment), verb, auxiliary, negation, subject=$n, complement=$n (repeatable), modifier, discourse.
- syntax.nominal: the words of one thing. Keys: head (the main word), dependent (each other word: article, adjective, possessive word, number, noun before the head).
- syntax.relation: a tie. Keys: from=$wire, to=$wire, marker (the linking word: a preposition, "'s", "to" before a verb, "that", "who", "which", "if", "when", "because").
- syntax.coordination: parts side by side. Keys: conjunct=$wire (two or more), conjunction ("and", "or", "but").

COMMANDS
1. Every word of the text goes in exactly one quoted value, spelled exactly as in the text. Punctuation goes nowhere.
2. Every verb gets its own clause. A clause with no verb has form=fragment and no verb key.
3. form: declarative = states (also a question-word clause inside another clause); interrogative = asks; imperative = a command; nonfinite = "to" + verb, an -ing or -ed form that describes.
4. A preposition is the marker of a relation from the word or clause it belongs to, to the nominal after it.
5. "to" before a verb: relation from the clause before it, to the nonfinite clause, marker "to".
6. A relative or subordinate clause: relation from the noun or clause it belongs to, to that clause, with the linking word as marker.
7. An adverb is a modifier of its clause. "please", "hi", "thanks" are discourse.
8. Write the wires in the order of the text.

WORKED EXAMPLES
${shots.map(x => `text: ${x.text}\nsop:\n${x.sop}`).join('\n\n')}

ANSWER: JSON lines only, one per row: {"n": <number>, "sop": "<wires joined by \\n>"}. Do not use tools.

ROWS
${batch.map(r => JSON.stringify({n: r.n, text: r.text})).join('\n')}
`
const out = new Map()
const parse = answer => { for (const line of answer.split('\n')) { try { const j = JSON.parse(line.trim().replace(/^```\w*|```$/gu, '')); if (j.n && j.sop) out.set(j.n, j.sop) } catch {} } }
for (const [k, b] of chunk(texts, Number(per)).entries()) parse(await ask(`write-${writer}`, `batch-${k + 1}`, prompt(b), {effort, model}))
const bad = texts.filter(r => !out.has(r.n) || !validateSyntax(r.text, out.get(r.n)).valid)
const firstValid = texts.length - bad.length
if (bad.length) parse(await ask(`write-${writer}`, 'retry-1', prompt(bad), {effort, model}))
const rows = texts.map(r => ({n: r.n, text: r.text, sop: out.get(r.n) ?? '', codex_grade: r.codex_grade, valid: !!out.get(r.n) && validateSyntax(r.text, out.get(r.n)).valid}))
writeFileSync(join(here, `calib-gen-${writer}.jsonl`), rows.filter(r => r.valid).map(r => JSON.stringify(r)).join('\n') + '\n')
writeFileSync(join(here, 'calib-gen-codex.jsonl'), texts.map(r => JSON.stringify({n: r.n, text: r.text, sop: r.sop, codex_grade: r.codex_grade})).join('\n') + '\n')
// core agreement with the Codex circuits the Codex judge accepted
const f1 = (a, b) => { const A = new Set(a.split('\n')), B = new Set(b.split('\n')); const both = [...A].filter(x => B.has(x)).length; return 2 * both / (A.size + B.size) }
const acc = rows.filter(r => r.valid && ok(r.codex_grade))
const scores = acc.map(r => f1(coreOf(r.text, r.sop), coreOf(r.text, texts.find(t => t.n === r.n).sop)))
console.log(`write-${writer}: valid ${firstValid}/${texts.length} first pass, ${rows.filter(r => r.valid).length}/${texts.length} after retry; core F1 with accepted Codex circuits ${(scores.reduce((s, x) => s + x, 0) / (scores.length || 1)).toFixed(3)} over ${scores.length}, identical ${scores.filter(x => x === 1).length}`)
