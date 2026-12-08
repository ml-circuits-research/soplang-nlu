// Decision-level labels for a pronoun candidate ranker (offline experiment, 2026-12-08): the rows-by-asking batches
// ($SOP_NLU_LOCAL_DATA/semantic-goal/train-ask/bNNNN) are read again by the CURRENT goal rules, with every 'reference'
// decision recorded with its candidates and the features the rules computed (hook.mjs). Each decision is matched to
// the agreed Qwen answer of the batch (store-preview.jsonl refs: piece, word, n-th use, where, antecedent, means).
//   node --import ./hook.mjs extract.mjs <out.jsonl> [batch dirs...]
// Output, one line per matched decision: {batch, text, piece, word, n, pronoun {words, gaps, index}, cands [{...features,
// words, gaps, index, gold}], chosenIndex, goldOut, where, answer}. No model call.
import {existsSync, readFileSync, readdirSync, writeFileSync} from 'node:fs'
import {join} from 'node:path'
import {readCsv} from '../../tests/benchmark/syntax/lib.mjs'
import {SYNTAX_TRAIN, trainingOnly} from '../../lib/dataset-paths.mjs'
import {LOCAL_DATA} from '../../lib/local-paths.mjs'
import {analyse} from '../../tests/benchmark/semantic-goal/ask-select.mjs'
import {chainOutside} from '../../tests/benchmark/semantic-goal/ask-lib.mjs'
import {nounBase} from '../../lib/goal-words.mjs'
import {readerInput} from '../../lib/syntax.mjs'

const WORK = join(LOCAL_DATA, 'semantic-goal/train-ask')
const [out, ...dirsArg] = process.argv.slice(2)
const dirs = dirsArg.length ? dirsArg : readdirSync(WORK).filter(d => /^b\d{4}$/u.test(d) && existsSync(join(WORK, d, 'store-preview.jsonl'))).sort()
const jsonl = f => existsSync(f) ? readFileSync(f, 'utf8').split('\n').filter(Boolean).map(l => JSON.parse(l)) : []
const lower = s => String(s ?? '').toLowerCase()
const base = t => nounBase(lower(t)).lemma

const folderCache = new Map()
function sopOf(folder, text) {
  if (!folderCache.has(folder)) {
    const dir = trainingOnly(join(SYNTAX_TRAIN, folder)), m = new Map()
    for (const f of readdirSync(dir).filter(f => f.endsWith('.csv')).sort()) {
      const [h, ...rows] = readCsv(readFileSync(join(dir, f), 'utf8')), ti = h.indexOf('text'), si = h.indexOf('sop')
      for (const r of rows) if (r[si]?.trim() && !m.has(r[ti]?.trim())) m.set(r[ti].trim(), r[si])
    }
    folderCache.set(folder, m)
  }
  return folderCache.get(folder).get(text) ?? null
}
/** reader input of a piece and the index of a word in it (the n-th use, or the last use before `before`) */
function locate(piece, word, {n = null, before = null} = {}) {
  const {words, gaps} = readerInput(piece)
  const w = lower(word), occ = words.map((x, i) => lower(x) === w ? i : -1).filter(i => i >= 0)
  let index = -1
  if (n !== null) index = occ[n - 1] ?? -1
  else { const ok = before === null ? occ : occ.filter(i => i < before); index = ok.at(-1) ?? occ.at(-1) ?? -1 }
  return {words, gaps, index}
}

const rows = [], counts = {}
const bump = k => { counts[k] = (counts[k] ?? 0) + 1 }
for (const d of dirs) {
  const dir = join(WORK, d), lines = new Map(jsonl(join(dir, 'rows.jsonl')).map(r => [r.text, r]))
  const extra = new Map()
  if (existsSync(join(dir, 'syntax'))) for (const f of readdirSync(join(dir, 'syntax')).filter(f => /^syntax\.brainvss\.\d+\.jsonl$/u.test(f))) for (const r of jsonl(join(dir, 'syntax', f))) if (r.sop) extra.set(r.text, r.sop)
  for (const st of jsonl(join(dir, 'store-preview.jsonl'))) {
    const refs = JSON.parse(st.refs || '[]').filter(r => r.kind === 'reference')
    if (!refs.length) continue
    const line = lines.get(st.input); if (!line) { bump('line not found'); continue }
    const sop = sopOf(line.folder, line.text); if (!sop) { bump('no syntax'); continue }
    globalThis.__refLog = []
    await analyse(line.text, sop, {extraSyntax: extra})
    const log = globalThis.__refLog.filter(x => x.piece)
    const nth = new Map()
    for (const x of log) { const k = x.piece + '\0' + lower(x.word); nth.set(k, (nth.get(k) ?? 0) + 1); x.n = nth.get(k) }
    for (const r of refs) {
      bump('refs')
      const x = log.find(x => x.piece === r.piece && lower(x.word) === lower(r.word) && x.n === r.n)
      if (!x) { bump('no decision now'); continue }
      if (x.forced !== undefined) { bump('forced decision'); continue }
      const goldOut = r.where === 'outside' || r.where === 'none'
      const answer = r.where === 'same' ? r.antecedent : r.means
      const p = locate(r.piece, r.word, {n: r.n})
      const cands = x.cands.map(c => {
        const head = c.group ? null : String(c.label).split(/\s+/u).at(-1)
        const loc = c.piece && head ? locate(c.piece, head, {before: c.piece === r.piece ? p.index : null}) : {words: [], gaps: [], index: -1}
        const outsideLike = !c.group && chainOutside(c.label)
        const gold = !goldOut && !c.group && !outsideLike && !!answer && (base(head) === base(String(answer).split(/\s+/u).at(-1)) || lower(c.label) === lower(answer))
        return {...c, outsideLike, gold, words: loc.words, gaps: loc.gaps, index: loc.index}
      })
      const mark = c => {
        const head = c.group ? null : String(c.label).split(/\s+/u).at(-1)
        const loc = c.piece && head ? locate(c.piece, head, {before: c.piece === r.piece ? p.index : null}) : {words: [], gaps: [], index: -1}
        const outsideLike = !c.group && chainOutside(c.label)
        return {...c, outsideLike, gold: !goldOut && !c.group && !outsideLike && !!answer && (base(head) === base(String(answer).split(/\s+/u).at(-1)) || lower(c.label) === lower(answer)), words: loc.words, gaps: loc.gaps, index: loc.index}
      }
      const wide = (x.wide ?? []).map(mark)
      const dropped = (x.dropped ?? []).map(c => ({...c, gold: !goldOut && !!answer && !chainOutside(c.label) && (base(String(c.label).split(/\s+/u).at(-1)) === base(String(answer).split(/\s+/u).at(-1)) || lower(c.label) === lower(answer))}))
      const reachable = goldOut || cands.some(c => c.gold)
      if (!reachable && wide.some(c => c.gold)) bump('gold only in the wide list')
      bump(goldOut ? 'gold outside/none' : reachable ? 'gold in list' : 'gold not in list')
      rows.push({batch: d, text: line.text, piece: r.piece, word: r.word, n: r.n, where: r.where, answer, goldOut, reachable, chosenIndex: x.chosenIndex, wide, dropped,
        pronoun: {words: p.words, gaps: p.gaps, index: p.index}, cands})
    }
  }
}
writeFileSync(out, rows.map(r => JSON.stringify(r)).join('\n') + '\n')
console.log(JSON.stringify({batches: dirs, decisions: rows.length, counts}))
