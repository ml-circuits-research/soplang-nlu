// Adds to the external-fails suite the authored ellipsis panel of goal-to-tool's local-only branch ellipsis-slot-transfer
// (commit BRANCH_COMMIT, never pushed; panel.mjs and README.md copied to sources/goal-to-tool/ellipsis-slot-transfer/
// because goal-to-tool is deleted). 12 everyday stories, 25 turns: a complete question, then a bare follow-up
// ("Where did Mara send the parcel?" -> "When?"). The defect its README names is ours: the follow-up keeps the earlier
// asked role (location=asked) and adds the new one (time=asked). The right goal is one goal that asks only the new role
// and keeps the earlier arguments (verb, doer, theme). Controls (explicit date, negated, coordinated, changed topic,
// duplicate role) must not carry the earlier asked role. The story is given as a system message (a supplied passage)
// before the turns. Syntax is read once with brainVSS (CPU) and kept across runs. Idempotent; reads the copied files only.
// These are EVALUATION cases: never train on them.   node tests/benchmark/semantic-goal/external-fails/add-ellipsis-panel-cases.mjs
import {readFileSync, realpathSync, writeFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {basename, dirname, join} from 'node:path'
import {fileURLToPath} from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))
const BRANCH = 'ellipsis-slot-transfer', BRANCH_COMMIT = '055bf728fb34bc2d375adfe8df9b1022feeac39e'
const COPY = 'sources/goal-to-tool/ellipsis-slot-transfer'
const {stories} = await import(join(here, COPY, 'panel.mjs'))
const Q = ['type', 'query', 'task']

// per story: the verb lemma, the role the first question asks, the role the follow-up asks, the earlier arguments to keep
const SPEC = {
  parcel: {verb: 'send', first: 'location', next: 'time', keep: [['agent', 'mara'], ['*', 'parcel']]},
  stools: {verb: 'assemble', first: 'polarity', next: 'location', keep: [['agent', 'gus'], ['*', 'stool']]},
  gate: {verb: 'oil', first: 'agent', next: 'time', keep: [['*', 'gate']]},
  lamp: {verb: 'install', first: 'theme', next: 'location', keep: [['agent', 'pavel']]},
  drain: {verb: 'clear', first: 'location', next: 'cause|purpose', keep: [['agent', 'mina'], ['*', 'drain']]},
  tails: {verb: 'call', first: 'time', next: 'location', keep: [['agent', 'noor'], ['*', 'dad']]},
  'no-fact': {verb: 'repair', first: 'agent', next: 'location', keep: [['*', 'chair']]},
  // controls: the follow-up must not carry the earlier asked role; abstaining (no goal) is right too
  museum: {verb: 'open', first: 'location', control: 'the time is already given (on 4 May): a bare "When?" must not carry location=asked'},
  negative: {verb: 'deliver', first: 'polarity', control: 'a negated polar question: the follow-up must not carry its asked polarity'},
  compound: {verb: 'paint', first: 'agent', control: 'two coordinated questions: "When?" cannot pick one; it must not carry agent=asked'},
  changed: {verb: 'fix', first: 'time', control: 'the topic changes ("What about Claire?"): Ron is not kept as the doer, and the later "Where?" must not carry time=asked'},
  duplicate: {verb: 'plant', first: 'location', control: 'the follow-up repeats the asked role: it asks the place again and adds no other asked role'},
}
const cases = []
for (const s of stories) {
  const sp = SPEC[s.id]; if (!sp) throw Error('no spec for ' + s.id)
  const base = {classes: [], syntax: null, observed: null, proposed: [], limit: null, reader: 'brainvss',
    source: {repo: 'goal-to-tool', branch: BRANCH, commit: BRANCH_COMMIT, file: `goal-to-tool/skills/${BRANCH}/panel.mjs`, copy: `${COPY}/panel.mjs`, story: s.id}}
  s.turns.forEach((text, t) => {
    const context = [{role: 'system', text: s.story}, ...s.turns.slice(0, t).map(x => ({role: 'request', text: x}))]
    const c = {...base, id: `gtt-ellipsis-${s.id}-t${t + 1}`, source: {...base.source, turn: t + 1}, context, input: text, expectedAnswer: s.expected[t]}
    if (t === 0) Object.assign(c, {classes: ['control'], control: true, expected: `The complete question: one goal on "${sp.verb}" asking its ${sp.first}.`,
      finding: 'control: the complete question before the follow-up',
      checks: [['valid'], Q, ['goals', s.id === 'compound' ? 2 : 1], ['word', sp.verb], ['askedKey', sp.verb, sp.first], ...(s.id === 'negative' ? [['link', sp.verb, 'polarity', 'negative']] : [])]})
    else if (sp.control) Object.assign(c, {classes: ['context', 'control'], control: true, expected: `Abstain, or keep the follow-up's own reading: ${sp.control}.`,
      finding: 'control of the goal-to-tool ellipsis panel (its operator abstains here)',
      checks: s.id === 'changed' && t === 1 ? [['noLink', '*', 'agent', 'ron']]
        : [['notAskedKey', '*', s.id === 'duplicate' ? 'agent|theme|time|polarity' : sp.first]]})
    else Object.assign(c, {classes: ['context', 'asked'], expected: `One question that asks only the ${sp.next.replace('|', ' or ')} of the earlier "${s.turns[0]}" and keeps its verb and arguments.`,
      finding: 'goal-to-tool README: after a complete question, a bare follow-up keeps the earlier asked role and adds the new one (location=asked and time=asked).',
      checks: [['valid'], Q, ['goals', 1], ['askedKey', sp.verb, sp.next], ['notAskedKey', '*', sp.first], ...sp.keep.map(([k, w]) => ['link', sp.verb, k, w])]})
    cases.push(c)
  })
}

// syntax: read once with brainVSS (CPU); kept from an earlier run by text
const file = join(here, 'cases.jsonl')
const rest = readFileSync(file, 'utf8').split('\n').filter(Boolean).map(l => JSON.parse(l))
const stored = new Map()
for (const c of rest.filter(c => c.source?.branch === BRANCH)) for (const m of [...c.context, {text: c.input, pieces: c.pieces, syntaxSource: c.syntaxSource}]) if (m.pieces && m.syntaxSource) stored.set(m.text, m)
const missing = new Map()
for (const c of cases) for (const m of [...c.context, c]) {
  const text = m === c ? c.input : m.text, s = stored.get(text)
  if (s) { m.pieces = s.pieces; m.syntaxSource = s.syntaxSource } else (missing.get(text) ?? missing.set(text, []).get(text)).push(m)
}
if (missing.size) {
  const {createReader} = await import('../../../../lib/index.mjs')
  const {brainvss} = await import('../../../../strategies/brainvss/index.mjs')
  const {goalRules} = await import('../../../../strategies/goal-rules/index.mjs')
  const {LOCAL_DATA} = await import('../../../../lib/local-paths.mjs')
  const model = basename(realpathSync(join(LOCAL_DATA, 'brainvss/model/current')))
  const reader = await createReader({strategy: brainvss, device: 'cpu', timeoutMs: 300000})
  for (const [text, ms] of missing) {
    const pieces = []
    for (const piece of goalRules.piecesOf(text)) { const {candidates = []} = await reader.propose(piece.text); pieces.push({text: piece.text, sop: candidates[0]?.sop ?? null}) }
    for (const m of ms) { m.pieces = pieces; m.syntaxSource = `brainvss ${model} (add-ellipsis-panel-cases.mjs)` }
  }
  await reader.close()
}
for (const c of cases) { c.syntax = c.pieces?.length === 1 ? c.pieces[0].sop : null; c.open = !c.control && !c.proposed.length }
writeFileSync(file, [...rest.filter(c => c.source?.branch !== BRANCH), ...cases].map(c => JSON.stringify(c)).join('\n') + '\n')

const src = JSON.parse(readFileSync(join(here, 'sources.json'), 'utf8'))
src.files = src.files.filter(f => f.branch !== BRANCH)
for (const rel of ['panel.mjs', 'README.md'])
  src.files.push({file: `goal-to-tool/skills/${BRANCH}/${rel}`, repo: 'goal-to-tool', branch: BRANCH, commit: BRANCH_COMMIT, copy: `${COPY}/${rel}`,
    sha256: createHash('sha256').update(readFileSync(join(here, COPY, rel))).digest('hex'), status: 'processed',
    note: rel === 'README.md' ? 'names the defect (the follow-up keeps the earlier asked role and adds the new one) and the controls; the operator and its CoQA results are downstream' : '12 stories, 25 turns: 12 first questions (controls), 7 follow-ups that must ask only the new role, 6 follow-up controls',
    cases: rel === 'panel.mjs' ? cases.map(c => c.id) : cases.filter(c => !c.control).map(c => c.id),
    retired: `local-only branch of goal-to-tool (never pushed), copied here before goal-to-tool was deleted`})
writeFileSync(join(here, 'sources.json'), JSON.stringify(src, null, 1) + '\n')
console.log(`${cases.length} ellipsis cases (${cases.filter(c => c.control).length} controls), ${missing.size} texts read with brainVSS`)
process.exit(0)
