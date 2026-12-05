// The standalone form of a piece: the piece's own words, in their order and spelling, made into a normal sentence with
// few marked edits, copied from the text: insertions "{the supplies} were procured" (rel piece "were procured" after
// "which"), "Marta posted {the parcel} on Monday"; and replacements of a pronoun or reference word by its referent,
// "[it -> the old printer] was slow". A piece that already reads normally stays as it is ("same"). The marks let code
// map a reading back: inserted words are dropped, a replacement's last word stands for the replaced word, and the piece
// is tied to its attach word as before (core.mjs join). editsOf turns a form into an edit list over text word numbers
// (insert before word k / replace word k, with the text span the words are copied from), for a pointer model later.
//
// Writers: the writer of the cut writes the forms of its own texts (Qwen4 thinking off, DeepSeek Flash thinking low).
// Code checks every form (checkForm): with the edits undone the words are exactly the piece's words, at most 4 edits
// of at most 5 words, a replaced word is one pronoun or reference word; a form that fails is dropped (the piece stays as it is).
//   node strategies/cutter/standalone.mjs <pool.jsonl> <dir> [--name=qwen] [--model=local:qwen4-35b-a3b] [--width=1]
// Reads <dir>/<name>.jsonl; writes <dir>/standalone-<name>.jsonl: {id, forms: {P<n>: form with its marked edits}}.
import {writeFileSync, existsSync} from 'node:fs'
import {join} from 'node:path'
import {fileURLToPath} from 'node:url'
import {numbered, readCut, pieceText, blocks} from '../cut-then-read/core.mjs'
import {ask, pool, readJsonl, ledgerTotals} from '../qa-formaliser/lib.mjs'
import {wordsOf, validateSyntax, parseCircuit, writeCircuit} from '../../lib/syntax.mjs'

/** The pieces that get a standalone form: every piece but literals, when the text has two pieces or more. */
export const formItems = pieces => pieces.length < 2 ? [] : pieces.filter(p => p.kind !== 'literal')

// The marks of a form: {words} = inserted words; [word -> words] = a pronoun or reference word replaced by the noun
// phrase it refers to, copied from the text.
const REFERENCE = new Set(['it', 'its', 'they', 'them', 'their', 'this', 'that', 'these', 'those', 'he', 'him', 'his', 'she', 'her', 'which', 'who', 'whom', 'one', 'there', 'here'])
/** Segments of a form: [{type: 'plain'|'ins'|'rep', text, orig}]; null when the marks are broken. */
export function parseForm(form) {
  const out = []
  for (const part of form.split(/(\{[^{}[\]]*\}|\[[^{}[\]]*?->[^{}[\]]*\])/u)) {
    if (!part) continue
    if (part.startsWith('{')) { if (!part.slice(1, -1).trim()) return null; out.push({type: 'ins', text: part.slice(1, -1).trim()}) }
    else if (part.startsWith('[')) { const [o, n] = part.slice(1, -1).split('->').map(x => x.trim()); if (!o || !n) return null; out.push({type: 'rep', orig: o, text: n}) }
    else { if (/[{}[\]]/u.test(part)) return null; out.push({type: 'plain', text: part}) }
  }
  return out
}

/** Check a form against the piece text: [] when good. */
export function checkForm(ptext, form) {
  if (/[{}[\]]/u.test(ptext)) return ['the piece has braces or brackets of its own']
  const segs = parseForm(form); if (!segs) return ['broken marks']
  const edits = segs.filter(x => x.type !== 'plain')
  if (edits.length > 4) return ['more than 4 edits']
  if (edits.some(x => !wordsOf(x.text).length || wordsOf(x.text).length > 5)) return ['an added part is empty or over 5 words']
  if (segs.some(x => x.type === 'rep' && (wordsOf(x.orig).length !== 1 || !REFERENCE.has(x.orig.toLowerCase())))) return ['a replaced word is not one pronoun or reference word']
  const bare = wordsOf(segs.map(x => x.type === 'ins' ? ' ' : x.type === 'rep' ? ` ${x.orig} ` : x.text).join('')).map(w => w.text), want = wordsOf(ptext).map(w => w.text)
  if (bare.length !== want.length || bare.some((t, i) => t !== want[i])) return ['the piece words changed']
  return []
}

/** The reader's text of a form, and map[i] = piece word index (0-based) of reader word i, or null for an added word.
 *  The last word of a replacement stands for the replaced word (it is usually the head of the noun phrase). */
export function formText(form) {
  const segs = parseForm(form); if (!segs) return null
  let out = '', map = [], k = 0
  for (const x of segs) {
    const s = x.type === 'plain' ? x.text : ` ${x.text} `
    out += s
    const n = wordsOf(x.text).length
    if (x.type === 'plain') for (let i = 0; i < n; i++) map.push(k++)
    else if (x.type === 'ins') for (let i = 0; i < n; i++) map.push(null)
    else { for (let i = 0; i < n - 1; i++) map.push(null); map.push(k++) }
  }
  out = out.replace(/\s+([,.;:!?)])/gu, '$1').replace(/\s+/gu, ' ').trim()
  if (wordsOf(out).length !== map.length) return null
  return {text: out, map}
}

/** The edit list of a form, over the text's word numbers: [{op: 'insert', before: k | null (at the end), words,
 *  copy: [i, j] | null}, {op: 'replace', word: k, words, copy}]; copy = the text words i..j that the added words
 *  repeat (case aside), for a pointer model; null when they are not in the text. */
export function editsOf(text, piece, form) {
  const segs = parseForm(form), {map} = pieceText(text, piece), tw = wordsOf(text).map(w => w.text.toLowerCase())
  const copyOf = s => { const ws = wordsOf(s).map(w => w.text.toLowerCase()); for (let i = 0; i + ws.length <= tw.length; i++) if (ws.every((x, k) => tw[i + k] === x)) return [i + 1, i + ws.length]; return null }
  const out = []; let k = 0
  for (const x of segs) {
    const n = wordsOf(x.type === 'rep' ? x.orig : x.text).length
    if (x.type === 'plain') { k += n; continue }
    if (x.type === 'ins') out.push({op: 'insert', before: k < map.length ? map[k] : null, words: x.text, copy: copyOf(x.text)})
    else { out.push({op: 'replace', word: map[k], words: x.text, copy: copyOf(x.text)}); k++ }
  }
  return out
}

/**
 * A reading of the form turned into a reading of the bare piece text: values of added words are dropped, a wire left
 * with no word, no value and nothing pointing to... is dropped with every slot pointing to it.
 * @returns the sop over ptext, or null when it does not validate.
 */
export function backToPiece(ptext, form, sop) {
  const ft = formText(form); if (!ft) return null
  const check = validateSyntax(ft.text, sop); if (!check.valid) return null
  const parsed = parseCircuit(sop)
  const wires = parsed.map(x => ({id: x.id, type: x.type, slots: [], hadWords: false, keep: x.slots.filter(([, v]) => !v.startsWith('"')).map(([key, v]) => v.startsWith('$') ? {key, ref: v.slice(1)} : {key, value: v})}))
  const byId = new Map(wires.map(x => [x.id, x]))
  for (const {wire, key, first, last} of check.placements) {
    const own = []; for (let i = first; i <= last; i++) if (ft.map[i] !== null) own.push(ft.map[i])
    const x = byId.get(wire); x.hadWords = true
    if (!own.length) continue
    // keep the original words; a value broken by an added word keeps its runs (the first as the key, the rest as dependents/modifiers)
    let runs = [], cur = null
    for (const t of own) { if (cur && t === cur[1] + 1) cur[1] = t; else { cur = [t, t]; runs.push(cur) } }
    runs.forEach((span, r) => x.slots.push({key: r && (key === 'head' || key === 'verb') ? (key === 'head' ? 'dependent' : 'modifier') : key, span}))
  }
  // drop wires that only held added words, then refs to dropped wires; repeat
  let dropped = new Set(wires.filter(x => x.hadWords && !x.slots.some(s => s.span)).map(x => x.id))
  for (let changed = true; changed;) {
    changed = false
    for (const x of wires) if (!dropped.has(x.id)) {
      x.keep = x.keep.filter(s => !s.ref || !dropped.has(s.ref))
      if (x.type === 'syntax.relation' && !(x.keep.some(s => s.key === 'from') && x.keep.some(s => s.key === 'to'))) { dropped.add(x.id); changed = true }
      if (x.type === 'syntax.coordination' && x.keep.filter(s => s.key === 'conjunct').length < 2) {
        // a coordination left with one conjunct: drop it; its conjunction words go nowhere, so give up
        return null
      }
    }
  }
  const out = wires.filter(x => !dropped.has(x.id)).map(x => ({id: x.id, type: x.type, slots: [...x.keep.filter(s => s.key === 'form'), ...x.slots, ...x.keep.filter(s => s.key !== 'form')]}))
  let res
  try { res = writeCircuit(ptext, out) } catch { return null }
  return validateSyntax(ptext, res).valid ? res : null
}

const WRITE_RULES = `Each text below was cut into clause pieces; some pieces read badly alone ("were procured", "Marta posted on Monday", "it broke"). Make each listed piece a normal standalone sentence or clause, so that its subject, verb and objects are clear, with as few edits as possible. Two kinds of edit, both marked:
- {words}: INSERT words: the subject or object that a relative word stood for ("which were procured" -> "{the supplies} were procured"; "that Marta posted on Monday" -> "Marta posted {the parcel} on Monday"), or the subject of a clause whose subject is in another piece ("and hired two guides" -> "{we} hired two guides").
- [word -> words]: REPLACE one pronoun or reference word (it, its, they, them, their, this, that, these, those, he, him, his, she, her, which, who, one, there) by the noun phrase it refers to: "it broke" -> "[it -> the old printer] broke".

Rules:
- Copy the inserted or replacing words from the text itself (a short noun phrase, at most 5 words), so they can be found in the text.
- Never change, drop or reorder the piece's own words; keep their spelling and punctuation. Only the two marked edits.
- Do not replace "I", "you", "we", "me", "us", "my", "your", "our"; do not replace a word whose referent is not in the text or is unclear.
- Do not insert the joint (the linking word), do not add a subject to a "to" infinitive, a participle or a gerund ("attach the file", "trained in rescue" stay as they are), do not add an auxiliary, and do not fix grammar or spelling.
- If the piece already reads normally and has no pronoun to resolve, answer "same". Most pieces are "same".

Answer format, for each text: a line "T<k>", then one line per listed piece: "P<n> same" or "P<n> form: <the piece with its marked edits>". Write nothing else.

Examples:
T1 text: The parcel that Marta posted on Monday finally arrived, but the box was crushed.
pieces: P2 rel, joint "that", attaches to "parcel": Marta posted on Monday | P3 main, joint "but": the box was crushed.
answer:
T1
P2 form: Marta posted {the parcel} on Monday
P3 same
T2 text: We ordered the supplies, which were procured in May, and hired two guides trained in rescue to lead the group.
pieces: P2 rel, joint "which", attaches to "supplies": were procured in May | P3 main, joint "and": hired two guides | P4 nonfinite, attaches to "guides": trained in rescue | P5 nonfinite, joint "to", attaches to "guides": lead the group
answer:
T2
P2 form: {the supplies} were procured in May
P3 form: {we} hired two guides
P4 same
P5 same
T3 text: My sister, who lives in Porto, sent me a recipe I had never tried.
pieces: P2 rel, joint "who", attaches to "sister": lives in Porto | P3 rel, attaches to "recipe": I had never tried
answer:
T3
P2 form: {my sister} lives in Porto
P3 form: I had never tried {the recipe}
T4 text: The old printer jammed twice, so we replaced it because it was slow.
pieces: P1 main: The old printer jammed twice | P2 main, joint "so": we replaced it | P3 sub, joint "because", attaches to "replaced": it was slow
answer:
T4
P1 same
P2 form: we replaced [it -> the old printer]
P3 form: [it -> the old printer] was slow`

function itemLine(text, pieces, attach, p) {
  const w = wordsOf(text), at = attach?.[p.id]
  return `${p.id} ${p.kind}${p.joint.length ? `, joint "${p.joint.map(i => w[i - 1].text).join(' ')}"` : ''}${typeof at === 'number' ? `, attaches to "${w[at - 1].text}"` : ''}: ${pieceText(text, p).text}`
}
export const writePrompt = cases => `${WRITE_RULES}

Now these texts.

${cases.map(({text, pieces, attach}, i) => `T${i + 1} text: ${text.replace(/\s*\n\s*/gu, ' ⏎ ')}\npieces: ${formItems(pieces).map(p => itemLine(text, pieces, attach, p)).join(' | ')}`).join('\n\n')}
`
/** Read answer lines: Map(id -> null (same) | form string | 'OK'). */
export function readForms(lines) {
  const out = new Map()
  for (const raw of lines) {
    const l = raw.replace(/[`*]/gu, '').trim()
    let m = /^(P\d+)\s*:?\s*(same|OK)\b\.?\s*$/iu.exec(l); if (m) { out.set(m[1], /ok/iu.test(m[2]) ? 'OK' : null); continue }
    m = /^(P\d+)\s*:?\s*form\s*:\s*(.+)$/u.exec(l); if (m) out.set(m[1], m[2].trim())
  }
  return out
}

/** Standalone forms of the pieces of many texts with one model: Map(textKey -> {P<n>: form | null}); bad forms are null. */
export async function writeForms(cases, {cacheDir, model = 'local:qwen4-35b-a3b', per = 8, width = 1, stage = 'standalone'}) {
  const todo = cases.filter(c => formItems(c.pieces).length), res = new Map()
  const groups = []; for (let i = 0; i < todo.length; i += per) groups.push(todo.slice(i, i + per))
  let bad = 0, inserted = 0, total = 0
  await pool(groups.map(g => async () => {
    const b = blocks(await ask(writePrompt(g), {stage, cacheDir, model, effort: model.startsWith('vibe:') ? 'low' : 'none', budget: 95}))
    g.forEach((c, i) => {
      const got = readForms(b.get(i + 1) ?? []), forms = {}
      for (const p of formItems(c.pieces)) {
        const f = got.get(p.id); total++
        if (typeof f === 'string' && f !== 'OK') { if (checkForm(pieceText(c.text, p).text, f).length) { bad++; forms[p.id] = null } else { const edited = /[{[]/u.test(f); forms[p.id] = edited ? f : null; if (edited) inserted++ } }
        else forms[p.id] = null
      }
      res.set(c.key, forms)
    })
  }), width)
  return {forms: res, stats: {pieces: total, inserted, bad}}
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2), opt = (n, d) => args.find(a => a.startsWith(`--${n}=`))?.split('=')[1] ?? d
  const [poolFile, dir] = args.filter(a => !a.startsWith('--'))
  const name = opt('name', 'qwen'), model = opt('model', 'local:qwen4-35b-a3b'), cacheDir = join(dir, 'cache'), t0 = Date.now()
  const ans = new Map(readJsonl(join(dir, `${name}.jsonl`)).map(o => [o.id, o]))
  let rows = readJsonl(poolFile).filter(r => ans.get(r.id)?.cut); if (opt('limit')) rows = rows.slice(0, +opt('limit'))
  const cases = rows.map(r => ({key: r.id, text: r.text, pieces: readCut(ans.get(r.id).cut), attach: ans.get(r.id).attach}))
  const {forms, stats} = await writeForms(cases, {cacheDir, model, width: +opt('width', 1)})
  writeFileSync(join(dir, `standalone-${name}.jsonl`), rows.map(r => JSON.stringify({id: r.id, forms: Object.fromEntries(Object.entries(forms.get(r.id) ?? {}).filter(([, f]) => f))})).join('\n') + '\n')
  const t = ledgerTotals(join(cacheDir, 'ledger.jsonl'), e => e.stage === 'standalone' && e.model === model)
  console.log(`standalone ${name}: ${rows.length} texts, ${stats.pieces} listed pieces; with insertions ${stats.inserted}; a form failing the code check (dropped) ${stats.bad}; ${t.calls} calls, est. $${t.dollars.toFixed(2)}; ${((Date.now() - t0) / 60000).toFixed(1)} min`)
}
