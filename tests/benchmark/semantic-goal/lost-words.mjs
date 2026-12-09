// Lost words: words the user said with meaning that no goal circuit holds (the largest cause below the normal level,
// docs/semantic-goal/measures.md; 2026-12-09, docs/results/2026-12-09-lost-words). No LLM.
//   node tests/benchmark/semantic-goal/lost-words.mjs dev <dev.csv> <baseline.jsonl> [--syntax <dir>] [--show 3] [--json out]
//        program check on judged TRAINING rows (dev-a/dev-b of goal-seg-dev.mjs): a content word of the input that no
//        circuit of the reading holds (validateGoals: content-word-missing) while the accepted goals of the row do hold
//        it. Each lost word is classed by its place in the syntax reading of its piece (syntax files beside the reading,
//        or --syntax <dir>)
//   SEMANTIC_GOAL_JUDGED=<store> node tests/benchmark/semantic-goal/lost-words.mjs judged <run> --rules '<rules name>' [--show 3] [--json out]
//        the same classes for the words the judge called missing (goals kept below the normal level by a 'missing' wire
//        whose words are not in the circuit, levels.mjs) of a judged official run. Evaluation data: count classes only,
//        never develop rules example by example on it.
import {readFileSync, readdirSync, existsSync, writeFileSync} from 'node:fs'
import {dirname, join, resolve} from 'node:path'
import {validateGoals} from '../../../lib/semantic-goal.mjs'
import {baseForms, grammarWord, numberOf} from '../../../lib/goal-words.mjs'
import {loadGold} from './gold-metrics.mjs'
import {rowKey} from './sample.mjs'

const args = process.argv.slice(2), named = {}, files = []
for (let i = 0; i < args.length; i++) { if (args[i].startsWith('--')) named[args[i].slice(2)] = args[++i]; else files.push(args[i]) }
const [mode] = files
const jsonl = f => readFileSync(resolve(f), 'utf8').split('\n').filter(Boolean).map(l => JSON.parse(l))
const show = Number(named.show ?? 3)

// ---- syntax readings by piece text
export function loadSyntax(dir) {
  const m = new Map()
  if (!dir || !existsSync(dir)) return m
  for (const f of readdirSync(dir).filter(f => /^syntax\..*\.jsonl$/u.test(f))) for (const r of jsonl(join(dir, f))) if (r.sop) m.set(r.text, r.sop)
  return m
}
const parseSyntax = sop => sop.split('\n').map(line => /^@(\S+)\s+(\S+)(.*)$/u.exec(line)).filter(Boolean).map(([, id, type, rest]) => ({
  id, type: type.replace('syntax.', ''), slots: [...rest.matchAll(/\s(\w+)=("(?:[^"\\]|\\.)*"|\S+)/gu)].map(([, k, v]) => [k, v])}))
const forms = w => [...baseForms(w)].map(f => f.toLowerCase())
/** Every word of the quoted values of circuits (lower case; hyphen parts too). */
const valueWords = sops => new Set([...sops.matchAll(/="([^"]*)"/gu)].flatMap(m => m[1].toLowerCase().split(/[\s-]+/u)).filter(Boolean))
const QUOTED = text => { const spans = []; for (const m of text.matchAll(/\(([^()]*)\)|"([^"]*)"|“([^”]*)”|'([^']{3,})'/gu)) spans.push([m.index, m.index + m[0].length]); return spans }

/** The place of a lost word in the syntax reading of its row: a class name (a short plain phrase). */
export function classOf(word, pieces, syntax, input, at = -1, kept = null) {
  const w = word.toLowerCase(), tags = []
  if (at >= 0 && QUOTED(input).some(([a, b]) => at > a && at < b)) tags.push('in parentheses or quotes')
  if (numberOf(word)) return {cls: 'number', tags}
  let found = null
  for (const p of pieces) {
    const sop = syntax.get(p); if (!sop) continue
    const ws = parseSyntax(sop), byId = new Map(ws.map(x => [x.id, x]))
    const holders = new Map()
    for (const x of ws) for (const [k, v] of x.slots) if (v.startsWith('$')) (holders.get(v.slice(1)) ?? holders.set(v.slice(1), []).get(v.slice(1))).push([x, k])
    for (const x of ws) for (const [k, v] of x.slots) {
      if (!v.startsWith('"')) continue
      const vs = v.slice(1, -1).toLowerCase().split(/\s+/u)
      if (!vs.includes(w)) continue
      found = {x, k, byId, holders}; break
    }
    if (found) break
  }
  if (!found) return {cls: 'not in the syntax reading', tags, scope: 'not in the syntax reading'}
  const {x, k, holders} = found, up = holders.get(x.id) ?? []
  if (kept) { tags.scope = scopeOf(x, k, w, found, kept); if (found.attach) tags.attach = found.attach }
  if (x.type === 'nominal' && k === 'dependent') return {cls: /^\p{Lu}/u.test(word) && at > 0 ? 'name word before a head (noun phrase dependent, capitalised)' : 'describing word before a head (adjective or noun modifier)', tags}
  if (x.type === 'nominal' && k === 'head') {
    const conj = up.find(([h, hk]) => h.type === 'coordination' && hk === 'conjunct')
    if (conj) {
      const first = conj[0].slots.find(([kk]) => kk === 'conjunct')?.[1] === '$' + x.id
      return {cls: first ? 'noun: first of coordinated things' : 'noun: second or later of coordinated things', tags}
    }
    const clause = up.find(([h]) => h.type === 'clause')
    if (clause && one(clause[0], 'form') === 'nonfinite') return {cls: `noun: ${clause[1]} of a non-finite verb`, tags}
    if (clause) return {cls: `noun: ${clause[1]} of a clause`, tags}
    const rel = up.find(([h, hk]) => h.type === 'relation' && hk === 'to')
    if (rel) return {cls: 'noun after a linking word', tags}
    return {cls: 'noun: alone or other', tags}
  }
  if (x.type === 'clause' && k === 'verb') {
    const form = one(x, 'form'), conj = up.find(([h, hk]) => h.type === 'coordination' && hk === 'conjunct')
    if (conj && conj[0].slots.find(([kk]) => kk === 'conjunct')?.[1] !== '$' + x.id) return {cls: 'verb: second or later of coordinated clauses', tags}
    return {cls: form === 'nonfinite' ? 'verb: non-finite (to-infinitive, -ing, participle)' : 'verb: finite', tags}
  }
  if (x.type === 'clause' && k === 'modifier') return {cls: 'clause modifier (adverb)', tags}
  return {cls: `${x.type} ${k}`, tags}
}
// How much around the lost word is lost too: its whole clause, its whole thing (noun phrase), or only the word.
const isKept = (word, kept) => forms(word).some(f => kept.has(f))
const contentOf = (x, keys, but) => x.slots.filter(([k, v]) => keys.includes(k) && v.startsWith('"')).flatMap(([, v]) => v.slice(1, -1).split(/\s+/u))
  .filter(t => t.toLowerCase() !== but && /\p{L}/u.test(t) && !grammarWord(t))
function clauseOf(x, {byId, holders}, seen = new Set()) {
  if (seen.has(x.id)) return null
  seen.add(x.id)
  for (const [h, hk] of holders.get(x.id) ?? []) {
    if (h.type === 'clause' && (hk === 'complement' || hk === 'subject' || hk === 'modifier')) return h
    if (h.type === 'relation' && hk === 'to') { const from = byId.get(one(h, 'from')?.slice(1)); if (from?.type === 'clause') return from; if (from) return clauseOf(from, {byId, holders}, seen) }
    if (h.type === 'coordination') { const r = clauseOf(h, {byId, holders}, seen); if (r) return r }
  }
  return null
}
// How a lost clause hangs in the syntax reading: what holds it.
function attachOf(c, {byId, holders}) {
  const hs = holders.get(c.id) ?? []
  if (!hs.length) return 'a clause nothing holds (the piece root)'
  const [h, hk] = hs[0]
  if (h.type === 'relation') { const m = one(h, 'marker'); return m ? `held by a linking word ("${m.toLowerCase()}")` : 'held by a relation with no linking word' }
  if (h.type === 'coordination') {
    const firstC = h.slots.find(([kk]) => kk === 'conjunct')?.[1] === '$' + c.id
    return firstC ? 'first of coordinated clauses' + ((holders.get(h.id) ?? []).length ? '' : ' (nothing holds the coordination)') : 'second or later of coordinated clauses'
  }
  if (h.type === 'clause') return `${hk} of a clause`
  if (h.type === 'nominal') return `held by a thing (${hk})`
  return h.type + ' ' + hk
}
function scopeOf(x, k, w, found, kept) {
  const res = scopeOf1(x, k, w, found, kept)
  if (res === 'whole clause lost') {
    const c = x.type === 'clause' ? x : clauseOf(x, found)
    if (c) found.attach = attachOf(c, found)
  }
  return res
}
function scopeOf1(x, k, w, found, kept) {
  if (x.type === 'clause') {
    const things = x.slots.filter(([kk, v]) => (kk === 'complement' || kk === 'subject') && v.startsWith('$')).map(([, v]) => found.byId.get(v.slice(1))).filter(Boolean)
    const words = things.flatMap(t => contentOf(t, ['head', 'dependent'], w))
    if (k !== 'verb') return contentOf(x, ['verb'], w).some(t => isKept(t, kept)) ? 'word lost from a kept clause' : 'whole clause lost'
    return words.some(t => isKept(t, kept)) ? 'verb lost, its things kept' : 'whole clause lost'
  }
  const own = contentOf(x, ['head', 'dependent'], w)
  if (own.some(t => isKept(t, kept))) return 'word lost from a kept thing'
  const clause = clauseOf(x, found)
  const verb = clause ? contentOf(clause, ['verb'], '').filter(t => !/^(be|is|are|was|were|am|been|being|have|has|had|do|does|did)$/iu.test(t)) : []
  if (clause && verb.length && !verb.some(t => isKept(t, kept))) return 'whole clause lost'
  return 'whole thing lost (clause kept)'
}
const one = (x, key) => { const v = x.slots.find(([k]) => k === key)?.[1]; return v?.startsWith('"') ? v.slice(1, -1) : v }

function report(title, classes, total) {
  console.log(title)
  for (const [cls, c] of Object.entries(classes).sort((a, b) => b[1].n - a[1].n)) {
    console.log(`  ${String(c.n).padStart(4)}  ${cls}${c.tags ? `  (${Object.entries(c.tags).map(([t, n]) => `${t} ${n}`).join(', ')})` : ''}${c.scope ? `  [${Object.entries(c.scope).map(([t, n]) => `${t} ${n}`).join(', ')}]` : ''}`)
    for (const e of c.ex) console.log(`          - ${e}`)
  }
  console.log('  by what is lost around the word: ' + Object.entries(scopes).sort((a, b) => b[1] - a[1]).map(([t, n]) => `${t} ${n}`).join(', '))
  console.log('  lost clauses by what holds them: ' + Object.entries(attaches).sort((a, b) => b[1] - a[1]).map(([t, n]) => `${t} ${n}`).join(', '))
  void total
}
const scopes = {}, attaches = {}
const addTo = (classes, {cls, tags}, ex) => {
  const c = classes[cls] ??= {n: 0, ex: [], tags: null}
  c.n++
  if (tags.attach) attaches[tags.attach] = (attaches[tags.attach] ?? 0) + 1
  if (tags.scope) { scopes[tags.scope] = (scopes[tags.scope] ?? 0) + 1; (c.scope ??= {})[tags.scope] = (c.scope[tags.scope] ?? 0) + 1 }
  for (const t of tags) (c.tags ??= {})[t] = (c.tags[t] ?? 0) + 1
  if (c.ex.length < show) c.ex.push(ex)
}

export const keptOf = sops => new Set([...valueWords(sops.join('\n'))].flatMap(v => forms(v)))
/** Lost content words of one row: content words the reading misses that the accepted goals hold. */
export function lostOf(row, preds) {
  const miss = sops => validateGoals({context: row.context, input: row.input, goals: sops}).findings.filter(f => f.code === 'content-word-missing')
  const mine = miss(preds), theirs = new Set(miss(row.goals.map(g => g.main)).map(f => f.at))
  // a word the accepted goals hold as a value (any base form) and the reading misses
  const accepted = valueWords(row.goals.map(g => g.main).join('\n'))
  return mine.filter(f => !theirs.has(f.at) && forms(f.word).some(x => accepted.has(x)))
}

function dev(devFile, predFile) {
  const gold = loadGold(resolve(devFile)), preds = new Map(jsonl(predFile).map(r => [rowKey(r.context ?? '', r.input), r]))
  const syntax = loadSyntax(named.syntax ?? dirname(resolve(predFile)))
  const classes = {}, all = {}
  let lost = 0, rows = 0, rowsWith = 0, missAll = 0
  for (const row of gold) {
    const p = preds.get(rowKey(row.context, row.input)); if (!p) continue
    rows++
    const ls = lostOf(row, p.goals ?? []), kept = keptOf(p.goals ?? [])
    missAll += validateGoals({context: row.context, input: row.input, goals: p.goals ?? []}).findings.filter(f => f.code === 'content-word-missing').length
    if (ls.length) rowsWith++
    for (const f of ls) {
      lost++
      const at = (() => { let n = 0, i = -1; const re = /[\p{L}\p{N}]+/gu; void n; for (const m of row.input.matchAll(re)) if (m[0] === f.word) { i = m.index; break } return i })()
      addTo(classes, classOf(f.word, p.pieces ?? [row.input], syntax, row.input, at, kept), `«${f.word}» in ${JSON.stringify(row.input.replace(/\s+/gu, ' ').slice(0, 130))}`)
    }
  }
  void all
  report(`${devFile}: ${rows} rows; lost content words ${lost} (rows with any ${rowsWith}); content words missing in all ${missAll}`, classes)
  if (named.json) writeFileSync(resolve(named.json), JSON.stringify({dev: devFile, pred: predFile, rows, lost, rowsWith, missAll,
    scopes, attaches, classes: Object.fromEntries(Object.entries(classes).sort((a, b) => b[1].n - a[1].n).map(([k, v]) => [k, {n: v.n, tags: v.tags, scope: v.scope}]))}, null, 1) + '\n')
}

async function judged(run) {
  const {finalGoals} = await import('./judged-store.mjs')
  const {levelOf, wordsInCircuit} = await import('./levels.mjs')
  const {goalCore} = await import('../../../lib/semantic-goal.mjs')
  const finals = finalGoals(named.rules)
  const read = JSON.parse(readFileSync(join(run, 'read.json'), 'utf8'))
  const syntax = loadSyntax(named.syntax ?? resolve(read.cache))
  const classes = {}, goalClasses = {}
  let goals = 0, words = 0
  for (const b of jsonl(join(run, 'baseline.jsonl'))) {
    const seen = new Set(), all = valueWords(b.goals.join('\n'))
    for (const sop of b.goals) {
      let c; try { c = goalCore(sop) } catch { continue }
      if (seen.has(c)) continue
      seen.add(c)
      const e = finals.get(JSON.stringify([b.context ?? '', b.input, c])); if (!e) continue
      const {level, reason} = levelOf({...e.final, sop})
      if (level !== 'flexible' || !reason.startsWith('wire: missing')) continue
      goals++
      const first = []
      for (const w of e.final.wires ?? []) {
        if (w.cause !== 'missing' || wordsInCircuit(w.words, sop)) continue
        for (const word of (w.words ?? '').match(/[\p{L}\p{N}']+/gu) ?? []) {
          if (word.length < 3 && !/\d/u.test(word) || grammarWord(word) && !numberOf(word)) continue
          const own = valueWords(sop)
          if (forms(word).some(f => own.has(f))) continue
          words++
          const at = b.input.indexOf(word), k = classOf(word, b.pieces ?? [b.input], syntax, b.input, at, keptOf([sop]))
          if (forms(word).some(f => all.has(f))) k.tags.push('held by another goal of the row')
          if (at < 0) k.tags.push('not in the input (context or other form)')
          addTo(classes, k, `«${word}» in ${JSON.stringify(b.input.replace(/\s+/gu, ' ').slice(0, 120))}`)
          first.push(k)
        }
      }
      if (first[0]) addTo(goalClasses, first[0], '')
    }
  }
  report(`${run}: ${goals} goals below normal for missing words; ${words} missing content words`, classes)
  if (named.json) writeFileSync(resolve(named.json), JSON.stringify({run, rules: named.rules, goals, words,
    scopes, attaches, classes: Object.fromEntries(Object.entries(classes).sort((a, b) => b[1].n - a[1].n).map(([k, v]) => [k, {n: v.n, tags: v.tags, scope: v.scope}])),
    goalsByFirstClass: Object.fromEntries(Object.entries(goalClasses).sort((a, b) => b[1].n - a[1].n).map(([k, v]) => [k, v.n]))}, null, 1) + '\n')
}

if (import.meta.url === `file://${process.argv[1]}`) {
  if (mode === 'dev') dev(files[1], files[2])
  else if (mode === 'judged') await judged(resolve(files[1]))
  else { console.error('usage: lost-words.mjs dev <dev.csv> <baseline.jsonl> | judged <run> --rules <name>'); process.exit(2) }
}
