// Reading one external-fails case with the goal rules (run.mjs and tests/goal-external-fails.test.mjs).
import {readFileSync} from 'node:fs'
import {dirname, join} from 'node:path'
import {fileURLToPath} from 'node:url'
import {createGoalSession} from '../../../../lib/goal-session.mjs'
import {goalRules} from '../../../../strategies/goal-rules/index.mjs'

const here = dirname(fileURLToPath(import.meta.url))
/** The cases of cases.jsonl. */
export const loadCases = () => readFileSync(join(here, 'cases.jsonl'), 'utf8').split('\n').filter(Boolean).map(l => JSON.parse(l))

/** A reader that returns the stored syntax: by piece text, or the message's one syntax for its only piece. */
export function capturedReader(c) {
  const byText = new Map()
  const note = (text, syntax, pieces) => {
    if (pieces) for (const p of pieces) if (p.sop) byText.set(p.text, p.sop)
    if (syntax) { const ps = goalRules.piecesOf(text).filter(p => !p.attachment); if (ps.length === 1) byText.set(ps[0].text, syntax); byText.set(text, syntax) }
  }
  for (const m of c.context) note(m.text, m.syntax, m.pieces)
  note(c.input, c.syntax, c.pieces)
  return {async propose(text) { return byText.has(text) ? {candidates: [{sop: byText.get(text)}], error: null} : {candidates: [], error: 'no captured syntax'} }, async close() {}}
}

/** The goals of a case: its context sent first, then the input. -> {goals: [sop], error} */
export async function readCase(c, reader = capturedReader(c)) {
  const session = await createGoalSession({strategy: goalRules, reader})
  try {
    for (const m of c.context) await session.send({role: m.role, text: m.text})
    const {goals, error} = await session.send({role: 'request', text: c.input})
    return {goals: goals.map(g => g.sop), error}
  } catch (e) { return {goals: [], error: 'crash: ' + e.message} }
}
