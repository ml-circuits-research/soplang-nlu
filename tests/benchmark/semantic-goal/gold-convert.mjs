// Converts the gold labels of the semantic-goal layer to the current form (form.md settled cases of 2026-12-11), by
// program. The old labels stay: the converted gold is a new file beside them.
//   node tests/benchmark/semantic-goal/gold-convert.mjs [--in rows.csv] [--out rows.form-2026-12-11.csv] [--write yes]
// Without --write: prints what would change. The rules read only the gold circuit and the text of the turn (input and
// context); never a reader's output. Each rule is one settled case of docs/semantic-goal/form.md:
//   relgap (case 2)    a relative clause under `property` gets the role of its gap pointing back to the thing: the
//                      gap is found in the input between the thing's word and the clause verb ("X that/which/who
//                      [aux] V" subject gap: agent, or theme for "be" + participle; "X that/which/whom <subject> V" or
//                      "X I/you/he… V" object gap: theme; "X V-ing" agent; "X V-ed" theme; "where" location, "when"
//                      time); anything else, or a role already filled, is left
//   aspects (case 6)   "has/have/had been V-ing": aspect=perfect aspect=progressive
//   identity (case 32) a proper name (a capitalised word value) written in two or more role slots of one goal is one
//                      thing: one query wire `name=…`, pointed at from every slot (common nouns are left: two plain
//                      mentions may be two things)
//   goalor (case 33)   two consecutive gold goals whose clauses the input joins by "or" ("or" then auxiliaries or a
//                      subject pronoun then the second head; the first head within the same or the previous sentence)
//                      become one goal with no head word listing both in `either` (type of the first); identical query
//                      leaves of the two are one wire
//   quantneg (case 35) quantity=none on a thing the input says "not all/every/each" of: quantity=all polarity=negative
//   measure (case 36)  a number with a fractional part written as name, quantity, property or concept: measure=<n>;
//                      the plural's quantity=several on that wire is dropped
//   frames (case 37)   a verb with predicative=object (webmeet-dataset/lexicon/en.goal/verbs.sop) holding recipient
//                      and theme: the old recipient is the theme, the old theme the result
//   dates (case 38)    a wire with a month name as concept and numbers as name: concept="date" year= month= day=
//   said (cases 8, "Said or inferred")  an attachment's concept that is no word of the input outside the attachment
//                      text: dropped (only what is said is written); taken from the context: marked inferred=concept
// Cases 34 (negated linking word) and 37 control=object are checked and reported; the gold needed no change.
// Then the hand fixes (hand-fixes.form-2026-12-11.jsonl beside the gold, one reason each) replace single goals.
// The gold is evaluation only and never trained on; no reader rule is written from it.
import {execFileSync} from 'node:child_process'
import {existsSync, readFileSync, writeFileSync} from 'node:fs'
import {basename, dirname, join, resolve} from 'node:path'
import {fileURLToPath} from 'node:url'
import {writeCsv} from '../syntax/lib.mjs'
import {parseGoalCircuit, ROLE_KEYS} from '../../../lib/semantic-goal.mjs'
import {baseForms} from '../../../lib/goal-words.mjs'
import {DATASET} from '../../../lib/dataset-paths.mjs'
import {GOLD, GOLD_HEADER, GOLD_ROWS, GOLD_ROWS_FORM, goldRows} from './gold-set.mjs'

export const FORM_DATE = '2026-12-11'
export const HAND_FIXES = join(GOLD, `hand-fixes.form-${FORM_DATE}.jsonl`)
const here = dirname(fileURLToPath(import.meta.url))

const LINKS = new Set(['given', 'depends'])
const ROLES = new Set(ROLE_KEYS)
const FAMILY_OK = new Set(['query', 'task', 'suggestion', 'constraint', 'info', 'profile', 'preference', 'desire', 'intention', 'opinion', 'commitment', 'declaration'])
const MONTHS = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december']
const monthOf = w => { const x = w.toLowerCase().replace(/\.$/u, ''); const i = MONTHS.findIndex(m => m === x || (x.length >= 3 && m.startsWith(x) && (x !== 'may' || m === 'may'))); return i < 0 ? 0 : i + 1 }
const BE = new Set(['be', 'is', 'are', 'was', 'were', 'am', 'been', 'being', "'s", "'re", "'m"])
const AUX = new Set([...BE, 'has', 'have', 'had', "'ve", "'d", 'will', 'would', 'can', 'could', 'should', 'shall', 'may', 'might', 'must', 'do', 'does', 'did',
  'not', "n't", 'never', 'also', 'just', 'already', 'still', 'often', 'always', 'usually', 'really', 'only', 'even', 'to', 'get', 'gets', 'got'])
const REL = new Set(['that', 'which', 'who', 'whom'])
const SUBJECT = new Set(['i', 'you', 'he', 'she', 'it', 'we', 'they', 'one', 'people', 'someone'])

// ---- circuits
const unq = raw => { try { return JSON.parse(raw) } catch { return raw.replace(/^"|"$/gu, '') } }
const q = s => JSON.stringify(s)
const write = wires => wires.map(w => ['@' + w.id + ' ' + w.type, ...w.slots.map(([k, v]) => k + '=' + v)].join(' ')).join('\n')
const vals = (w, k) => w.slots.filter(([x]) => x === k).map(([, v]) => v)
const conceptOf = w => { const c = vals(w, 'concept')[0]; return c ? unq(c) : null }
const kindOf = w => w.type.replace(/^semantic-goal\./u, '')
/** Adds a slot before the trailing inferred marks. */
function addSlot(w, k, v) { const at = w.slots.findIndex(([x]) => x === 'inferred'); if (at < 0) w.slots.push([k, v]); else w.slots.splice(at, 0, [k, v]) }

// ---- text
const tokensOf = text => [...String(text).matchAll(/[\p{L}\p{N}]+(?:['’][\p{L}]+)?|[.?!;:,]/gu)].map(m => m[0].toLowerCase().replace(/’/gu, "'"))
const forms = word => { const f = new Set([...baseForms(word)].map(x => x.toLowerCase())); if (BE.has(word)) f.add('be'); return f }
const isWord = (token, lemma) => token === lemma || forms(token).has(lemma)
const lemmaOf = concept => String(concept).toLowerCase().split('-')[0]
const participle = (token, lemma) => token !== lemma && !token.endsWith('ing') && !/s$/u.test(token) || /(ed|en)$/u.test(token) && token !== lemma
const hasCjk = s => /[\p{Script=Han}\p{Script=Arabic}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}\p{Script=Cyrillic}]/u.test(s)

/** case 2: the role of a relative clause's gap, from the input between the thing's word and the clause verb, or null. */
function gapRole(tokens, thing, verb) {
  const lemma = lemmaOf(verb)
  let best = null
  for (let j = 0; j < tokens.length; j++) {
    if (!isWord(tokens[j], lemma)) continue
    for (let i = j - 1; i >= Math.max(0, j - 8); i--) {
      if (/^[.?!;:]$/u.test(tokens[i])) break
      if (!isWord(tokens[i], thing)) continue
      if (!best || j - i < best.j - best.i) best = {i, j}
      break
    }
  }
  if (!best) return null
  const vt = tokens[best.j], mid = tokens.slice(best.i + 1, best.j).filter(t => t !== ',')
  if (!mid.length) return vt.endsWith('ing') ? 'agent' : participle(vt, lemma) ? 'theme' : null
  if (mid[0] === 'where') return 'location'
  if (mid[0] === 'when') return 'time'
  if (REL.has(mid[0])) {
    const rest = mid.slice(1)
    if (rest.every(t => AUX.has(t))) return rest.some(t => BE.has(t)) && participle(vt, lemma) ? 'theme' : 'agent'
    if (!AUX.has(rest[0]) && rest.slice(1).every(t => AUX.has(t)) && mid[0] !== 'who') return 'theme'
    return null
  }
  if (SUBJECT.has(mid[0]) && mid.slice(1).every(t => AUX.has(t))) return 'theme'
  return null
}

// ---- the rules: each takes {wires, row, tokens} of one circuit and returns the number of changes
const verbsSop = readFileSync(join(DATASET, 'lexicon/en.goal/verbs.sop'), 'utf8')
const PREDICATIVE = new Set([...verbsSop.matchAll(/lemma="([\w-]+)"[^\n]*predicative=object/gu)].map(m => m[1]))
const CONTROL = new Set([...verbsSop.matchAll(/lemma="([\w-]+)"[^\n]*control=object/gu)].map(m => m[1]))

const RULES = {
  relgap({wires, tokens}) {
    let n = 0
    const byId = new Map(wires.map(w => [w.id, w]))
    for (const x of wires) for (const [k, v] of x.slots) {
      if (k !== 'property' || !v.startsWith('$')) continue
      const y = byId.get(v.slice(1)), verb = y && conceptOf(y)
      if (!y || !verb || !y.slots.some(([k2]) => ['tense', 'aspect', 'modality', 'agent', 'theme', 'recipient'].includes(k2))) continue
      if (y.slots.some(([, v2]) => v2 === '$' + x.id)) continue
      const thingRaw = conceptOf(x) ?? (vals(x, 'name').length ? unq(vals(x, 'name').at(-1)) : null)
      if (!thingRaw) continue
      const role = gapRole(tokens, String(thingRaw).toLowerCase(), verb)
      if (!role || vals(y, role).length) continue
      addSlot(y, role, '$' + x.id); n++
    }
    return n
  },
  aspects({wires, row}) {
    let n = 0
    for (const w of wires) {
      const a = vals(w, 'aspect'), c = conceptOf(w)
      if (a.length !== 1 || !c) continue
      const re = new RegExp(`\\b(has|have|had|'ve|'s|'d|having)\\s+(\\w+\\s+)?been\\s+(\\w+ing)\\b`, 'giu')
      if (![...row.input.matchAll(re)].some(m => forms(m[3].toLowerCase()).has(lemmaOf(c)))) continue
      w.slots = w.slots.filter(([k]) => k !== 'aspect')
      const at = w.slots.findIndex(([k]) => !['concept', 'name', 'property', 'tense'].includes(k))
      w.slots.splice(at < 0 ? w.slots.length : at, 0, ['aspect', 'perfect'], ['aspect', 'progressive']); n++
    }
    return n
  },
  identity({wires, row}) {
    const where = new Map()
    for (const w of wires) w.slots.forEach(([k, v], i) => {
      if (!ROLES.has(k) || !v.startsWith('"')) return
      const word = unq(v)
      if (!/^\p{Lu}/u.test(word) || !row.input.includes(word)) return
      if (!where.has(v)) where.set(v, []); where.get(v).push([w, i])
    })
    let n = 0, k = 0
    const ids = new Set(wires.map(w => w.id))
    for (const [v, at] of where) {
      if (at.length < 2) continue
      let id; do id = 'n' + ++k; while (ids.has(id))
      ids.add(id)
      for (const [w, i] of at) w.slots[i] = [w.slots[i][0], '$' + id]
      wires.push({id, type: 'semantic-goal.query', slots: [['name', v]]}); n++
    }
    return n
  },
  quantneg({wires, row}) {
    let n = 0
    for (const w of wires) {
      const c = conceptOf(w)
      if (!c || !vals(w, 'quantity').includes('none')) continue
      const re = new RegExp(`\\bnot\\s+(all|every|each)\\s+(of\\s+the\\s+)?(\\w+\\s+)?${lemmaOf(c).slice(0, 4)}`, 'iu')
      if (!re.test(row.input)) continue
      w.slots = w.slots.map(([k2, v]) => k2 === 'quantity' && v === 'none' ? ['quantity', 'all'] : [k2, v]); addSlot(w, 'polarity', 'negative'); n++
    }
    return n
  },
  measure({wires}) {
    let n = 0
    for (const w of wires) {
      let hit = false
      w.slots = w.slots.map(([k, v]) => {
        const s = v.startsWith('"') ? unq(v) : v
        if (['name', 'quantity', 'property', 'concept'].includes(k) && /^\d+\.\d+$/u.test(s)) { hit = true; return ['measure', s] }
        return [k, v]
      })
      if (hit) { w.slots = w.slots.filter(([k, v]) => !(k === 'quantity' && v === 'several')); n++ }
    }
    return n
  },
  frames({wires}) {
    let n = 0
    for (const w of wires) {
      const c = conceptOf(w), r = vals(w, 'recipient'), t = vals(w, 'theme')
      if (!c || !PREDICATIVE.has(c.toLowerCase()) || r.length !== 1 || t.length !== 1 || vals(w, 'result').length) continue
      w.slots = w.slots.map(([k, v]) => k === 'recipient' ? ['theme', r[0]] : k === 'theme' ? ['result', t[0]] : [k, v]); n++
    }
    return n
  },
  dates({wires}) {
    let n = 0
    for (const w of wires) {
      const c = conceptOf(w), m = c ? monthOf(c) : 0, names = vals(w, 'name').map(unq)
      if (!m || !names.length || !names.every(x => /^\d{1,4}$/u.test(x))) continue
      const year = names.find(x => x.length === 4), day = names.find(x => x.length <= 2 && Number(x) >= 1 && Number(x) <= 31)
      if (!year && !day) continue
      const rest = w.slots.filter(([k]) => k !== 'concept' && k !== 'name')
      w.slots = [['concept', '"date"'], ...(year ? [['year', String(Number(year))]] : []), ['month', String(m)], ...(day ? [['day', String(Number(day))]] : []), ...rest]; n++
    }
    return n
  },
  said({wires, row}) {
    let n = 0
    for (const w of wires) {
      if (kindOf(w) !== 'attachment') continue
      const c = conceptOf(w), text = vals(w, 'text')[0]
      if (!c) continue
      const outside = text ? row.input.split(unq(text)).join(' ') : row.input
      const said = s => hasCjk(c) ? s.includes(c) : tokensOf(s).some(t => forms(t).has(c.toLowerCase()))
      if (said(outside) || said(text ? unq(text) : '')) continue
      if (said(row.context ?? '')) { if (!vals(w, 'inferred').includes('concept')) { w.slots.push(['inferred', 'concept']); n++ } continue }
      w.slots = w.slots.filter(([k]) => k !== 'concept'); n++
    }
    return n
  },
}
const PER_CIRCUIT = ['measure', 'dates', 'aspects', 'quantneg', 'frames', 'said', 'identity', 'relgap']
const CASE = {relgap: 2, aspects: 6, identity: 32, goalor: 33, quantneg: 35, measure: 36, frames: 37, dates: 38, said: 8, hand: 'hand', dropped: 'hand'}

/** Checks of cases the gold needed no change for (reported): negated linking words, object-control verbs. */
function checks(row, goals) {
  const out = []
  for (const m of row.input.matchAll(/\bnot\s+(to|for|in|with|from|on|at|by|about|into|through|over)\b/giu)) out.push(`case 34: ${row.id} "${row.input.slice(Math.max(0, m.index - 30), m.index + 25).replace(/\s+/gu, ' ')}"`)
  for (const g of goals) for (const w of safeParse(g.main) ?? []) {
    const c = conceptOf(w)
    if (c && CONTROL.has(c.toLowerCase()) && vals(w, 'theme').some(v => v.startsWith('"') && /^\p{Lu}/u.test(unq(v)))) out.push(`case 37 control: ${row.id} ${c} theme=${vals(w, 'theme').join(',')}`)
  }
  return out
}
const safeParse = sop => { try { return parseGoalCircuit(sop) } catch { return null } }

/** Converts one circuit by the per-circuit rules. -> {sop, applied: {rule: n}} */
function convertCircuit(sop, row) {
  const wires = safeParse(sop)
  if (!wires) return {sop, applied: {}}
  const tokens = tokensOf(row.input), applied = {}
  for (const r of PER_CIRCUIT) { const n = RULES[r]({wires, row, tokens}); if (n) applied[r] = n }
  return {sop: Object.keys(applied).length ? write(wires) : sop, applied}
}

// ---- case 33: "or" between two consecutive goals
const headOfGoal = sop => { const w = safeParse(sop)?.[0]; return w && !vals(w, 'either').length ? {type: kindOf(w), concept: conceptOf(w)} : null }
/** Whether the input joins the clauses of heads a and b by "or": "or" with b's word within 4 words after it, and a's
 * word within 12 words before it (the same or the previous sentence). */
function joinedByOr(tokens, a, b) {
  const la = lemmaOf(a), lb = lemmaOf(b)
  for (let i = 0; i < tokens.length; i++) {
    if (tokens[i] !== 'or') continue
    const after = tokens.slice(i + 1, i + 5), before = tokens.slice(Math.max(0, i - 12), i)
    if (after[0] === 'not') continue
    // b's word follows "or" with only auxiliaries and a subject pronoun between ("or tell", "or should I say", "or are
    // there"): "or" between things ("autism or Down syndrome", "insults, or negative traits must be …") is not this case
    const bi = after.findIndex(t => isWord(t, lb)), afterOk = bi >= 0 && after.slice(0, bi).every(t => AUX.has(t) || SUBJECT.has(t) || t === 'there')
    const stops = before.map((t, k) => /^[.?!]$/u.test(t) ? k : -1).filter(k => k >= 0)
    const from = stops.length > 1 ? stops.at(-2) + 1 : 0
    if (afterOk && before.slice(from).some(t => isWord(t, la))) return true
  }
  return false
}
/** One goal with no head listing two circuits in `either` (form.md case 33). */
function mergeOr(sopA, sopB) {
  const A = parseGoalCircuit(sopA).map(w => ({...w, id: 'a' + w.id, slots: w.slots.map(([k, v]) => [k, v.startsWith('$') ? '$a' + v.slice(1) : v])}))
  const B = parseGoalCircuit(sopB).map(w => ({...w, id: 'b' + w.id, slots: w.slots.map(([k, v]) => [k, v.startsWith('$') ? '$b' + v.slice(1) : v])}))
  // identical query leaves of the two alternatives are one thing (case 32: a pronoun of the second takes it up)
  const leafKey = w => kindOf(w) === 'query' && !w.slots.some(([, v]) => v.startsWith('$')) ? w.type + ' ' + w.slots.map(s => s.join('=')).join(' ') : null
  const aLeaves = new Map(A.map(w => [leafKey(w), w.id]).filter(([k]) => k)), same = new Map()
  for (const w of B) { const k = leafKey(w); if (k && aLeaves.has(k)) same.set('$' + w.id, '$' + aLeaves.get(k)) }
  const B2 = B.filter(w => !same.has('$' + w.id)).map(w => ({...w, slots: w.slots.map(([k, v]) => [k, same.get(v) ?? v])}))
  // links both alternatives hold move up to the goal
  const linksOf = w => w.slots.filter(([k]) => LINKS.has(k)).map(s => s.join('='))
  const shared = linksOf(A[0]).filter(l => linksOf(B2[0]).map(x => x.replace(/=\$b/u, '=$a')).includes(l))
  const strip = (w, pre) => ({...w, slots: w.slots.filter(s => !(LINKS.has(s[0]) && shared.includes(s.join('=').replace(new RegExp(`=\\$${pre}`, 'u'), '=$a'))))})
  const top = {id: 'g1', type: A[0].type, slots: [['either', '$' + A[0].id], ['either', '$' + B2[0].id], ...shared.map(l => l.split('='))]}
  return write([top, strip(A[0], 'a'), ...A.slice(1), strip(B2[0], 'b'), ...B2.slice(1)])
}

// ---- hand fixes: {id, goal (number in the old gold), head (its old head word, checked), sop (new main circuit;
// "text=KEEP" takes the text of the old wire of that id), keep (ids of old wires copied as they are), variants
// (optional: the new variants, [] drops them), case, reason}; or sops: [circuits] with keep: [[ids] per circuit] (the
// goal becomes several), or drop: true (the goal is removed; a dropped goal is counted under hand in the report)
function handSop(fix, oldSop) {
  const old = parseGoalCircuit(oldSop), byId = new Map(old.map(w => [w.id, w]))
  const lines = fix.sop.split('\n').map(l => l.replace(/text=KEEP\b/u, () => { const id = /^@(\S+)/u.exec(l)[1]; return 'text=' + vals(byId.get(id), 'text')[0] }))
  for (const id of fix.keep ?? []) { if (!byId.has(id)) throw Error(`hand fix ${fix.id} goal${fix.goal}: no wire ${id}`); lines.push(write([byId.get(id)])) }
  const sop = lines.join('\n'); parseGoalCircuit(sop)
  return sop
}

export function convertRow(row, hands = []) {
  const goalKeys = Object.keys(row).filter(k => /^goal\d+$/u.test(k) && row[k].trim()).sort((a, b) => Number(a.slice(4)) - Number(b.slice(4)))
  const variants = row.variants ? JSON.parse(row.variants) : {}, by = row.decided_by ? JSON.parse(row.decided_by) : {}
  let goals = goalKeys.map(k => ({old: [k], main: row[k], variants: variants[k] ?? [], by: by[k] ?? '', applied: {}, notes: []}))
  // hand fixes first, on the old numbering: a new main circuit (sop), several goals in its place (sops), or none (drop)
  const replaced = new Map(), dropped = []
  for (const fix of hands.filter(h => h.id === row.id)) {
    const g = goals[fix.goal - 1], first = g && safeParse(g.main)?.[0], oldHead = first && (conceptOf(first) ?? kindOf(first))
    if (!g || (fix.head && oldHead !== fix.head)) throw Error(`hand fix ${fix.id} goal${fix.goal}: the old goal is not "${fix.head}"`)
    const note = `hand (case ${fix.case}): ${fix.reason}`
    if (fix.drop) { replaced.set(g, []); dropped.push(`goal${fix.goal}: ${note}`); continue }
    if (fix.sops) { replaced.set(g, fix.sops.map((sop, k) => ({...g, main: handSop({...fix, sop, keep: fix.keep?.[k] ?? []}, g.main), variants: [], applied: {hand: 1}, notes: [note]}))); continue }
    g.main = handSop(fix, g.main)
    if (fix.variants) g.variants = fix.variants.map(v => handSop({...fix, sop: v}, g.variants[0] ?? row['goal' + fix.goal]))
    g.applied.hand = 1; g.notes.push(note)
  }
  goals = goals.flatMap(g => replaced.get(g) ?? [g])
  // per-circuit rules on every main and variant
  for (const g of goals) {
    const m = convertCircuit(g.main, row)
    g.main = m.sop; for (const [r, n] of Object.entries(m.applied)) g.applied[r] = (g.applied[r] ?? 0) + n
    g.variants = g.variants.map(v => { const c = convertCircuit(v, row); for (const r of Object.keys(c.applied)) g.applied[r] ??= 0; return c.sop })
  }
  // case 33: consecutive goals joined by "or"
  const tokens = tokensOf(row.input), merged = []
  for (let i = 0; i < goals.length; i++) {
    const a = goals[i], b = goals[i + 1], ha = headOfGoal(a.main), hb = b && headOfGoal(b.main)
    const hold = OR_HOLD[row.id]
    if (ha && hb && ha.concept && hb.concept && FAMILY_OK.has(ha.type) && FAMILY_OK.has(hb.type) && joinedByOr(tokens, ha.concept, hb.concept) && !hold) {
      const mains = [a.main, ...a.variants].flatMap((x, ia) => [b.main, ...b.variants].map((y, ib) => ({sop: mergeOr(x, y), main: !ia && !ib})))
      merged.push({old: [...a.old, ...b.old], main: mains.find(x => x.main).sop, variants: mains.filter(x => !x.main).map(x => x.sop), by: [a.by, b.by].filter(Boolean).join(' + '),
        applied: {...a.applied, ...b.applied, goalor: 1}, notes: [...a.notes, ...b.notes]})
      i++
    } else {
      if (ha && hb && hold && joinedByOr(tokens, ha.concept ?? '', hb.concept ?? '')) a.notes.push(`case 33 held: ${hold}`)
      merged.push(a)
    }
  }
  goals = merged
  return {goals, dropped, checks: checks(row, goals)}
}
// Turns where the input joins two gold goals by "or" but case 33 does not say how to write them (one line each).
const OR_HOLD = {
  'gold-200': '"; or we create … and link …": one alternative is two clauses joined by "and", and the "or" restates rather than offers a choice; form.md does not settle it',
}

function main() {
  const args = process.argv.slice(2), named = {}
  for (let i = 0; i < args.length; i++) if (args[i].startsWith('--')) named[args[i].slice(2)] = args[++i]
  const inFile = resolve(named.in ?? GOLD_ROWS), outFile = resolve(named.out ?? GOLD_ROWS_FORM)
  const hands = existsSync(HAND_FIXES) ? readFileSync(HAND_FIXES, 'utf8').split('\n').filter(l => l.trim()).map(l => JSON.parse(l)) : []
  const rows = goldRows(inFile), counts = {}, changedGoals = {}, report = []
  let formSha = ''
  try { formSha = execFileSync('git', ['-C', join(here, '../../..'), 'log', '-1', '--format=%h', '--', 'docs/semantic-goal/form.md'], {encoding: 'utf8'}).trim() } catch {}
  const version = `form.md ${formSha} (${FORM_DATE}, settled cases 1-39)`
  const out = rows.map(row => {
    const {goals, dropped, checks: c} = convertRow(row, hands)
    report.push(...c)
    const conv = dropped.length ? {dropped} : {}
    if (dropped.length) { counts.dropped = (counts.dropped ?? 0) + dropped.length; changedGoals.dropped = counts.dropped }
    goals.forEach((g, i) => {
      const tags = Object.entries(g.applied).filter(([, n]) => n).map(([r]) => r)
      for (const t of tags) { counts[t] = (counts[t] ?? 0) + g.applied[t]; changedGoals[t] = (changedGoals[t] ?? 0) + 1 }
      if (tags.length || g.notes.length) conv['goal' + (i + 1)] = {from: g.old.join('+'), cases: tags.map(t => CASE[t]), ...(g.notes.length ? {notes: g.notes} : {})}
    })
    return {row, goals, conv}
  })
  const max = Math.max(...out.map(o => o.goals.length))
  const header = [...GOLD_HEADER, ...Array.from({length: max}, (_, i) => 'goal' + (i + 1)), 'variants', 'decided_by', 'owner_review', 'form_version', 'conversion']
  const table = out.map(({row, goals, conv}) => {
    const variants = {}, by = {}
    goals.forEach((g, i) => { if (g.variants.length) variants['goal' + (i + 1)] = g.variants; if (g.by) by['goal' + (i + 1)] = g.by })
    return [...GOLD_HEADER.map(h => row[h] ?? ''), ...Array.from({length: max}, (_, i) => goals[i]?.main ?? ''), Object.keys(variants).length ? JSON.stringify(variants) : '',
      JSON.stringify(by), row.owner_review ?? '', version, Object.keys(conv).length ? JSON.stringify(conv) : '']
  })
  const goalsBefore = rows.reduce((s, r) => s + Object.keys(r).filter(k => /^goal\d+$/u.test(k) && r[k].trim()).length, 0), goalsAfter = out.reduce((s, o) => s + o.goals.length, 0)
  console.log(`gold-convert: ${rows.length} turns, ${goalsBefore} -> ${goalsAfter} goals; ${version}`)
  for (const r of Object.keys(CASE)) if (changedGoals[r]) console.log(`  ${r.padEnd(9)} case ${String(CASE[r]).padEnd(4)} ${changedGoals[r]} goals (${counts[r]} changes)`)
  for (const x of report) console.log('  check ' + x)
  if (named.list) writeFileSync(resolve(named.list), out.flatMap(({row, goals, conv}) => goals.map((g, i) => conv['goal' + (i + 1)] ? JSON.stringify({id: row.id, goal: i + 1, ...conv['goal' + (i + 1)], old: g.old.map(k => row[k]), sop: g.main}) : null).filter(Boolean)).join('\n') + '\n')
  if (named.write !== 'yes') return
  writeFileSync(outFile, writeCsv(header, table))
  console.log(`written ${outFile}`)
}
if (import.meta.url === `file://${process.argv[1]}`) main()
