// The question-answer formaliser, its driver: asks the four questions (clauses, noun phrases, coordination, ties) for
// batches of texts, reads the answers into analyses (core.mjs), assembles and checks each circuit.
// Each question is asked for many texts at once (a batch is filled up to `words` words or `size` texts); a text whose
// block is missing from the answer is asked again alone. Answers are cached on disk (lib.mjs ask), so a run can be
// interrupted and resumed, and a change of one question re-asks only that question and the ones after it.
import {start, prompt, blocks, READ, assemble, tieItems, stageItems} from './core.mjs'
import {ask, pool, DEFAULT_MODEL} from './lib.mjs'

export const STAGES = ['clauses', 'nps', 'coords', 'ties']

function batches(analyses, {size, words}) {
  const out = []; let current = [], count = 0
  for (const a of analyses) {
    const n = a.words.length - 1
    if (current.length && (current.length >= size || count + n > words)) { out.push(current); current = []; count = 0 }
    current.push(a); count += n
  }
  if (current.length) out.push(current)
  return out
}

export const defaultEffort = model => model.startsWith('kiro:') || model.startsWith('local:') ? 'none' : 'low'

/** Asks one question for all analyses with one engine; fills the analyses in place. */
async function askStage(stage, analyses, {cacheDir, model, effort, budget, size, words, width, log}) {
  {
    const started = Date.now()
    const todo = stage === 'coords' ? analyses.filter(a => a.nps.length + a.clauses.length >= 2) : analyses
    for (const a of analyses) if (stage === 'coords' && !todo.includes(a)) READ.coords(a, [])
    const run = async (group) => {
      const answer = await ask(prompt(stage, group), {stage, cacheDir, model, effort, budget})
      const got = blocks(answer, group.length)
      return group.map((a, i) => got.has(i + 1) ? (READ[stage](a, got.get(i + 1)), true) : false)
    }
    const groups = batches(todo, {size, words})
    const done = await pool(groups.map(g => () => run(g)), width)
    const missing = groups.flatMap((g, i) => g.filter((_, j) => !done[i][j]))
    if (missing.length) await pool(missing.map(a => () => run([a])), width)
    for (const a of missing) if (!a[stage === 'clauses' ? 'clauses' : stage === 'nps' ? 'nps' : stage === 'coords' ? 'coords' : 'ties']) READ[stage](a, [])
    log(`${stage} ${model}: ${groups.length} calls, ${missing.length} texts asked again, ${((Date.now() - started) / 1000).toFixed(0)} s`)
  }
}

/**
 * Several engines: each question is asked of every engine on the same input (the combined answers of the questions
 * before), and the answers are combined per text before the next question. Ties: a vote per item (ties broken by the
 * first engine). Clauses, noun phrases, groups: the answer that agrees most with the other engines' answers (counted
 * in identical items), ties broken by engine order. For each text and question, `agreement` is the share of items on
 * which all engines gave the same answer.
 * Options: cacheDir (required), model or models, effort (default per route: low; none for kiro: and local:), budget
 * (dollars of priced routes), size (texts per call), words (words per call), width (calls at once per engine), log.
 * @returns [{text, sop, valid, findings, problems, agreement, analysis}]
 */
export async function formalise(texts, {cacheDir, model = DEFAULT_MODEL, models = null, effort = null, budget = 5, size = 8, words = 220, width = 4, log = () => {}} = {}) {
  const engines = models ?? [model]
  let analyses = texts.map(start)
  const agreement = texts.map(() => ({}))
  for (const stage of STAGES) {
    const copies = engines.map(() => analyses.map(a => structuredClone(a)))
    await Promise.all(engines.map((m, e) => askStage(stage, copies[e], {cacheDir, model: m, effort: effort ?? defaultEffort(m), budget, size, words, width, log})))
    if (engines.length === 1) { analyses = copies[0]; continue }
    analyses = analyses.map((_, t) => {
      const items = copies.map(c => stageItems(stage, c[t]))
      const keys = [...new Set(items.flatMap(m => Object.keys(m)))]
      agreement[t][stage] = keys.length ? keys.filter(k => items.every(m => m[k] === items[0][k])).length / keys.length : 1
      if (stage !== 'ties') {
        const score = items.map((m, e) => items.reduce((s, o, f) => s + (f === e ? 0 : Object.keys(m).filter(k => o[k] === m[k]).length), 0))
        return copies[score.indexOf(Math.max(...score))][t]
      }
      const chosen = copies[0][t]
      for (const it of tieItems(chosen)) {
        const votes = new Map()
        copies.forEach(c => { const v = c[t].ties?.[it.label]; if (v) votes.set(v.toLowerCase().replace(/\s+/gu, ' ').trim(), [...(votes.get(v.toLowerCase().replace(/\s+/gu, ' ').trim()) ?? []), v]) })
        let best = null
        for (const [, vs] of votes) if (!best || vs.length > best.length) best = vs
        if (best) chosen.ties[it.label] = best[0]
      }
      return chosen
    })
  }
  return analyses.map((a, t) => ({text: a.text, ...assemble(a), agreement: agreement[t], analysis: a}))
}

export {tieItems}
