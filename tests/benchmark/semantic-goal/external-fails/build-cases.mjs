// NOTE (nlu-demo 3627681): the fails/ files this script reads were retired upstream; cases.jsonl is now extended by add-reader-cases.mjs. Rebuild only against the commit in sources.json history.
// Builds cases.jsonl of the external-fails regression suite from the failure reports of the nlu-demo session
// (read only: <demo>/fails, <demo>/fail-proposal and <demo>/benchmarks/diagnostics). One case per observed
// reading: input, context, the syntax as captured, the goal observed in nlu-demo, the reviewed meaning (expected,
// finding), the proposed goals (reviewed meanings; other encodings allowed), a limit when the proposal cannot be
// written, and the program checks of run.mjs (checks.mjs). A context text with no captured syntax is read once here
// with brainVSS (CPU) and its syntax stored with syntaxSource, so that run.mjs needs no model.
// These are EVALUATION cases: never train on them, never copy them into a dataset.
//   SOP_NLU_DEMO=<the nlu-demo checkout> node tests/benchmark/semantic-goal/external-fails/build-cases.mjs [--demo <dir>]
import {readFileSync, realpathSync, writeFileSync} from 'node:fs'
import {basename, dirname, join} from 'node:path'
import {fileURLToPath} from 'node:url'
import {createHash} from 'node:crypto'
import {execFileSync} from 'node:child_process'
import {CHECKS, SYNTAX} from './checks.mjs'
import {CONTRASTS} from './contrasts.mjs'
import {readdirSync} from 'node:fs'

const here = dirname(fileURLToPath(import.meta.url))
const arg = name => { const i = process.argv.indexOf(name); return i > 0 ? process.argv[i + 1] : null }
const DEMO = arg('--demo') ?? process.env.SOP_NLU_DEMO
if (!DEMO) throw Error('give the nlu-demo checkout: --demo <dir> or SOP_NLU_DEMO')
const json = rel => JSON.parse(readFileSync(join(DEMO, rel), 'utf8'))
const sha = s => createHash('sha256').update(s).digest('hex')
const demoRev = (() => { try { return execFileSync('git', ['-C', DEMO, 'rev-parse', '--short', 'HEAD'], {encoding: 'utf8'}).trim() } catch { return null } })()

const cases = []
const add = c => cases.push({id: c.id, classes: [], context: [], syntax: null, observed: null, proposed: [], limit: null, ...c})

// ---- the five fixtures of fails/
{
  const f = json('fails/contextual-relation-loss.json')
  add({id: 'coqa-zen-school', source: {file: 'fails/contextual-relation-loss.json', corpus: f.source, conversation: f.conversationId, turn: f.turn, nluRevision: f.nluRevision},
    reader: f.reader, context: f.history.map(h => ({role: h.role, text: h.text})), input: f.text, syntax: f.syntax.join('\n'),
    observed: f.semanticGoals.join('\n\n'), expected: f.expectedMeaning, finding: f.finding, proposed: f.proposedExpectedSemanticGoals})
}
{
  const f = json('fails/operator-loss.json')
  f.evidence.forEach((e, i) => add({id: `operator-${e.id}-${e.reader}`, source: {file: 'fails/operator-loss.json', field: 'evidence', index: i, manifestSha256: f.manifestSha256},
    reader: e.reader, input: e.input, syntax: e.syntax, observed: e.observedSemanticGoal, expected: e.expected, finding: e.expected, proposed: e.proposedExpectedSemanticGoals}))
}
{
  const f = json('fails/conversational-arithmetic.json')
  for (const [i, r] of f.rows.entries()) {
    const first = f.rows.find(x => x.reader === r.reader && x.turn === 1)
    add({id: `convarith-turn${r.turn}-${r.reader}`, source: {file: 'fails/conversational-arithmetic.json', field: 'rows', index: i, release: f.release},
      reader: r.reader, context: r.turn === 1 ? [] : [{role: 'request', text: first.input, syntax: first.syntax}], input: r.input, syntax: r.syntax,
      observed: r.originalSemanticGoal, expected: r.turn === 1 ? 'Add the two operands 1 and 1.' : f.expected, finding: f.observed,
      proposed: f.proposedExpectedSemanticGoalsByTurn[r.turn]})
  }
}
{
  const f = json('fails/singular-noun-in-definition.json')
  f.rows.forEach((r, i) => add({id: `atlas-${r.reader}`, source: {file: 'fails/singular-noun-in-definition.json', field: 'rows', index: i, hostRevision: f.hostRevision},
    reader: r.reader, input: f.input, syntax: r.syntax, observed: r.semanticGoal, expected: f.expected, finding: f.observed, proposed: f.proposedExpectedSemanticGoals}))
}

// ---- fails/convquestions-role-loss.json (2026-12-11): three ConvQuestions turns read by rVSS, with the system replies
// shown before them (those replies are read too: a pronoun may point into them)
{
  const f = json('fails/convquestions-role-loss.json')
  f.cases.forEach((e, i) => add({id: `convq-${e.dialogueId}-t${e.turn}`, source: {file: 'fails/convquestions-role-loss.json', field: 'cases', index: i, corpus: f.source, dialogue: e.dialogueId, turn: e.turn, demoRevision: f.demoRevision},
    reader: e.reader, context: e.precedingDialogue.flatMap(t => [{role: 'request', text: t.question}, {role: 'response', text: t.answer}]), readResponses: true,
    input: e.spelling ?? e.question, syntax: e.syntax, observed: e.semanticGoal, expected: e.preservedConstraint, finding: e.failure, proposed: [e.proposedSemanticGoal]}))
}
// The two dialogue files of 2026-12-11 hold the syntax of every turn, piece by piece, for both readers.
const turnsOf = (context, input, syntaxByTurn) => {
  const msgs = [...context.map(m => ({role: m.role, text: m.text})), {role: 'request', text: input}]
  if (syntaxByTurn.length !== msgs.length) throw Error(`turns ${syntaxByTurn.length} != messages ${msgs.length} for "${input}"`)
  msgs.forEach((m, i) => { m.pieces = syntaxByTurn[i].map(p => ({text: p.text, sop: p.syntax})) })
  const last = msgs.pop()
  return {context: msgs, syntax: last.pieces.length === 1 ? last.pieces[0].sop : null, pieces: last.pieces}
}
// ---- fails/discourse-reference-and-scope.json: 7 authored dialogues that fail, 7 controls that must stay right
{
  const f = json('fails/discourse-reference-and-scope.json')
  for (const [field, prefix] of [['cases', 'discourse'], ['controls', 'discourse-control']]) f[field].forEach((e, i) => {
    for (const [reader, o] of Object.entries(e.observations)) {
      add({id: `${prefix}-${e.id}-${reader}`, source: {file: 'fails/discourse-reference-and-scope.json', field, index: i, case: e.id, bundleRevision: f.bundleRevision, researchGoalRulesRevision: f.researchGoalRulesRevision},
        reader, ...turnsOf(e.context, e.input, o.syntaxByTurn), input: e.input, observed: o.bundledGoalsByTurn.at(-1).goals.join('\n\n'),
        expected: e.expectedMeaning ?? e.checkedRelation, finding: e.observedIssue ?? (field === 'controls' ? 'control: right in nlu-demo, must stay right' : null),
        proposed: e.proposedSemanticGoal ? [e.proposedSemanticGoal] : [], limit: e.unresolved ?? null, control: field === 'controls'})
    }
  })
}
// ---- fails/inherited-scope-and-tentative-source.json: two dialogues, the independent probes of both readers
{
  const f = json('fails/inherited-scope-and-tentative-source.json')
  f.cases.forEach((e, i) => {
    for (const [reader, o] of Object.entries(e.independentReaderProbes)) {
      add({id: `tentative-${e.id}-${reader}`, source: {file: 'fails/inherited-scope-and-tentative-source.json', field: 'cases', index: i, case: e.id, probe: 'research', bundleRevision: f.bundleRevision, researchGoalRulesRevision: f.researchGoalRulesRevision},
        reader, ...turnsOf(e.context, e.input, o.syntaxByTurn), input: e.input, observed: o.research.at(-1).goals.join('\n\n'),
        expected: e.issue, finding: e.secondaryIssue, proposed: [e.proposedSemanticGoal], limit: e.remainingUncertainty})
    }
  })
}
// ---- fails/mintaka-role-and-title-loss.json: six Mintaka questions read by rVSS (independent replay)
{
  const f = json('fails/mintaka-role-and-title-loss.json')
  f.cases.forEach((e, i) => add({id: `mintaka-${e.id}`, source: {file: 'fails/mintaka-role-and-title-loss.json', field: 'cases', index: i, corpus: `${f.source.name} ${f.source.split} (${f.source.license})`, family: e.family, nlu: f.nlu},
    reader: e.actualNode?.reader ?? 'rvss', input: e.input, syntax: e.independentReplay.syntax.map(s => s.detail).join('\n'), observed: e.independentReplay.semanticGoals.join('\n\n'),
    expected: e.meaning, finding: e.family, proposed: e.proposed ? [e.proposed] : []}))
}
// ---- fails/mintaka-reference-exception.json: a question on which the pronoun binder throws (no syntax captured: read
// here with brainVSS)
{
  const f = json('fails/mintaka-reference-exception.json')
  f.cases.forEach((e, i) => add({id: `mintaka-${e.id}`, source: {file: 'fails/mintaka-reference-exception.json', field: 'cases', index: i, corpus: `${f.source.name} ${f.source.split} (${f.source.license})`, family: e.family, readerPackage: e.actual?.readerPackage},
    reader: 'brainvss', input: e.input, observed: e.actual?.probes?.map(p => `${p.reader}: ${p.error?.name}: ${p.error?.message}`).join('\n') ?? null,
    expected: e.meaning, finding: e.location?.detail ?? e.reproduction, proposed: e.proposed ? [e.proposed] : []}))
}
// ---- fails/proper-name-numeral-loss.json: one PopQA question, both readers (independent probes)
{
  const f = json('fails/proper-name-numeral-loss.json')
  for (const [reader, o] of Object.entries(f.independentReaderProbes))
    add({id: `popqa-name-numeral-${reader}`, source: {file: 'fails/proper-name-numeral-loss.json', probe: 'research', corpus: f.source, researchGoalRulesRevision: f.researchGoalRulesRevision},
      reader, ...turnsOf(f.context, f.input, o.syntaxByTurn), input: f.input, observed: o.research.at(-1).goals.join('\n\n'),
      expected: f.expectedMeaning, finding: f.issue, proposed: [f.proposedSemanticGoal]})
}

// ---- the 33 observations of fails/confirmed-formalizations.md, with fails/expected-semantic-proposals.json
const proposals = json('fails/expected-semantic-proposals.json').proposals
const proposalOf = (capture, field, index) => proposals.find(p => p.capture.endsWith(capture) && p.field === field && p.indices.includes(index)) ?? {}
const D = 'benchmarks/diagnostics/'
{
  const f = json(D + 'dialogue.json')
  for (const i of [1, 2, 7, 8, 15, 19]) {
    const e = f.evidence[i], p = proposalOf('dialogue.json', 'evidence', i)
    add({id: `dialogue-${e.id.replace(/\//gu, '-')}-${e.reader}`, source: {file: D + 'dialogue.json', field: 'evidence', index: i, manifestSha256: f.manifestSha256},
      reader: e.reader, context: e.context.flatMap(c => [{role: 'request', text: c.input}, {role: 'response', text: c.answer}]), input: e.input, syntax: e.syntax,
      observed: e.observedSemanticGoal, expected: e.expected, finding: e.expected, proposed: p.proposedExpectedSemanticGoals ?? [], limit: p.limit ?? null})
  }
}
{
  const f = json(D + 'acceptance-v2.json')
  for (const i of [1, 4, 14, 17]) {
    const e = f.candidates[i], p = proposalOf('acceptance-v2.json', 'candidates', i)
    add({id: `acceptance-${e.id.replace(/\//gu, '-')}-${e.reader}`, source: {file: D + 'acceptance-v2.json', field: 'candidates', index: i, nluRevision: f.revisions?.nlu},
      reader: e.reader, input: e.input, syntax: e.syntax, observed: e.observedSemanticGoal,
      expected: `Compute the mean of ${JSON.stringify(e.expected.args?.['0.values'])}.`, finding: 'Mean inputs become possessors or the operation is read as a proper name.',
      proposed: p.proposedExpectedSemanticGoals ?? [], limit: p.limit ?? null})
  }
}
{
  const f = json(D + 'confirmed-source.json'), e = f.evidence[1], p = proposalOf('confirmed-source.json', 'evidence', 1)
  add({id: 'confirmed-source-anthem-brainvss', source: {file: D + 'confirmed-source.json', field: 'evidence', index: 1, nluRevision: f.nluRevision},
    reader: e.reader, input: e.selectedArchiveQuestion, syntax: e.contextualSyntax.join('\n'), observed: e.contextualGoal.join('\n\n'),
    expected: e.expected, finding: 'A contextual authorship question becomes a statement before the confirmed reread.', proposed: p.proposedExpectedSemanticGoals ?? [], limit: p.limit ?? null})
}
{
  const f = json(D + 'encyclopedia-readings.json')
  for (const i of [0, 1]) {
    const e = f.rows[i], p = proposalOf('encyclopedia-readings.json', 'rows', i)
    add({id: `encyclopedia-${i}-${e.reader}`, source: {file: D + 'encyclopedia-readings.json', field: 'rows', index: i, nluRevision: f.revisions?.nlu},
      reader: e.reader, input: e.spellOutput ?? e.input, syntax: e.syntax, observed: e.semanticGoal, expected: e.intended,
      finding: i === 0 ? 'A direct question becomes a statement.' : 'One work title becomes two themes.', proposed: p.proposedExpectedSemanticGoals ?? [], limit: p.limit ?? null})
  }
}
{
  const f = json(D + 'supplied-passage-readings.json')
  for (const i of [0, 1, 3, 5]) {
    const e = f.rows[i], p = proposalOf('supplied-passage-readings.json', 'rows', i)
    add({id: `passage-${i}-${e.reader}`, source: {file: D + 'supplied-passage-readings.json', field: 'rows', index: i, corpus: 'SQuAD', questionId: e.scope?.questionId},
      reader: e.reader, input: e.input, syntax: e.originalReading.syntax.join('\n'), observed: e.originalReading.goals.map(g => g.sop).join('\n\n'),
      expected: e.intended, finding: e.originalFailure, proposed: p.proposedExpectedSemanticGoals ?? [], limit: p.limit ?? null})
  }
}
{
  const f = json(D + 'nq-runtime-readings.json'), texts = new Map(json(D + 'nq-open-validation.json').evidence.map(e => [e.row, e.input]))
  // three routing contrasts have no text in the captures: reconstructed from their syntax and verified by sourceTextSha256
  const rebuilt = {562: "oppo is sponsor of which country's national cricket team", 2725: 'in photosynthesis the carbon in co2 is initially fixed to what molecule', 2866: 'what us state forms the western boundary of montana'}
  for (const [field, rows] of [['cases', [364, 798, 850, 1001, 1408, 1550, 1782, 1821, 1884, 2213, 2694, 2729, 3267, 358, 424, 936, 2839, 3188, 3489, 3490]], ['routingContrasts', [562, 2725, 2866]]]) for (const row of rows) {
    const e = f[field].find(x => x.row === row), p = proposalOf('nq-runtime-readings.json', field, row)
    const input = texts.get(row) ?? rebuilt[row]
    if (sha(input) !== e.sourceTextSha256) throw Error(`NQ row ${row}: text does not match sourceTextSha256`)
    // the spell step of nlu-demo may have changed the text read; the captured syntax is of the corrected text
    // the seven requests with no goal come from fail-proposal/semantic-goal.md ("Seven additional requests yielded no goal")
    add({id: `nq-${row}`, source: {file: D + 'nq-runtime-readings.json', field, row, corpus: 'NQ-Open dev', nluRelease: f.release?.revision, category: e.category,
      ...(e.category === 'no_semantic_goal' ? {via: 'fail-proposal/semantic-goal.md'} : {})},
      reader: f.release?.reader ?? 'brainvss', input, spellCorrected: !!e.spell?.corrected, syntax: e.syntax, observed: e.semanticGoal,
      expected: field === 'cases' ? 'A valid semantic-goal circuit that keeps the question.' : 'The question stays a question; no user deixis invented.',
      finding: `${e.category}: ${JSON.stringify(e.trace?.findings ?? e.trace?.[0]?.tool ?? null)}`, proposed: p.proposedExpectedSemanticGoals ?? [], limit: p.limit ?? null})
  }
}

// ---- the contrast sets (contrasts.mjs): held-out inputs written for this suite, read below with brainVSS
for (const k of CONTRASTS) add({id: k.id, source: {file: 'contrasts.mjs', origin: 'authored contrast set (fail-proposal bulk remedy)'}, reader: 'brainvss',
  context: (k.context ?? []).map(m => typeof m === 'string' ? {role: 'request', text: m} : {...m}), readResponses: true, input: k.input, expected: null, finding: null, classes: k.classes, checks: k.checks, syntaxChecks: k.syntax ?? [], contrast: true})

// ---- checks (checks.mjs, by case id), classes, open status; then syntax for texts that have none
for (const c of cases) {
  if (!c.contrast) {
    const spec = CHECKS[c.id]
    if (!spec) throw Error('no checks for ' + c.id)
    c.classes = spec.classes; c.checks = spec.checks; c.syntaxChecks = SYNTAX[c.id] ?? []
  }
  // open: the reviewed meaning has no circuit (a limit, or no proposal at all); kept and checked, never dropped
  c.open = !c.contrast && !c.control && !c.proposed.length
}
const missing = [...cases.flatMap(c => c.context.filter(m => (m.role === 'request' || c.readResponses) && !m.syntax && !m.pieces)), ...cases.filter(c => !c.syntax && !c.pieces).map(c => ({text: c.input, inputOf: c}))]
// A text read before (the cases.jsonl being replaced) keeps its stored syntax: a rebuild does not read old texts again
// with a newer brainVSS model, so adding cases changes no earlier case.
const stored = new Map()
try {
  for (const old of readFileSync(join(here, 'cases.jsonl'), 'utf8').split('\n').filter(Boolean).map(l => JSON.parse(l)))
    for (const m of [...old.context, {text: old.input, pieces: old.pieces, syntaxSource: old.syntaxSource}]) if (m.pieces && m.syntaxSource) stored.set(m.text, {pieces: m.pieces, syntaxSource: m.syntaxSource})
} catch {}
for (let i = missing.length - 1; i >= 0; i--) {
  const m = missing[i], s = stored.get(m.text)
  if (!s) continue
  m.pieces = s.pieces; m.syntaxSource = s.syntaxSource
  if (m.inputOf) { m.inputOf.pieces = s.pieces; m.inputOf.syntax = s.pieces.length === 1 ? s.pieces[0].sop : null; m.inputOf.syntaxSource = s.syntaxSource; delete m.inputOf }
  missing.splice(i, 1)
}
if (missing.length) {
  const {createReader} = await import('../../../../lib/index.mjs')
  const {brainvss} = await import('../../../../strategies/brainvss/index.mjs')
  const {goalRules} = await import('../../../../strategies/goal-rules/index.mjs')
  const {LOCAL_DATA} = await import('../../../../lib/local-paths.mjs')
  const model = basename(realpathSync(join(LOCAL_DATA, 'brainvss/model/current')))
  const reader = await createReader({strategy: brainvss, device: 'cpu', timeoutMs: 300000})
  for (const m of missing) {
    const sops = []
    for (const piece of goalRules.piecesOf(m.text)) { const {candidates = []} = await reader.propose(piece.text); sops.push({text: piece.text, sop: candidates[0]?.sop ?? null}) }
    m.pieces = sops; m.syntaxSource = `brainvss ${model} (build-cases.mjs)`
    if (m.inputOf) { m.inputOf.pieces = sops; m.inputOf.syntax = sops.length === 1 ? sops[0].sop : null; m.inputOf.syntaxSource = m.syntaxSource; delete m.inputOf }
  }
  await reader.close()
}
writeFileSync(join(here, 'cases.jsonl'), cases.map(c => JSON.stringify({...c, demoRevision: demoRev})).join('\n') + '\n')
// ---- sources.json: every file of nlu-demo/fails and nlu-demo/fail-proposal with its sha256 and the cases it gave
// (check-sources.mjs reports new, changed and unprocessed files)
const NOT_OURS = {'fail-proposal/downstream.md': 'not ours: goal-to-tool and client presentation (downstream); its cited goals reviewed in the results page',
  'fail-proposal/missing-data.md': 'not ours: knowledge ingestion and source owners (missing data)',
  'fail-proposal/planning-hypotheses.md': 'not ours: downstream planning and investigation with a correct goal (goal-to-tool)',
  'fail-proposal/opaque-query-obligations.md': 'not ours: downstream planning proposal (query obligations of the planner)',
  'fail-proposal/planner-iteration-handoff.md': 'not ours: downstream planning proposal (planner iteration handoff)',
  'fail-proposal/source-contract-evidence-gaps.md': 'not ours: downstream source contracts and planning (the file says it is not a semantic-goal error)',
  'fail-proposal/semantic-goal-contract-version.md': 'not ours (consumer adaptation): the toolkit is pinned to an older schema without identity; it asks us to keep our representation'}
const files = ['fails', 'fail-proposal'].flatMap(dir => readdirSync(join(DEMO, dir)).sort().map(f => `${dir}/${f}`))
const used = [...new Set(cases.map(c => c.source.file).filter(f => f.startsWith(D)))].sort()
const caseIds = rel => cases.filter(c => c.source.file === rel || c.source.via === rel || rel === 'fail-proposal/syntax.md' && c.syntaxChecks?.length ||
  ['fails/confirmed-formalizations.md', 'fails/expected-semantic-proposals.json'].includes(rel) && c.source.file.startsWith(D) && !c.source.via).map(c => c.id)
const note = {'fails/README.md': 'index of the fixtures', 'fail-proposal/README.md': 'index of the proposals',
  'fail-proposal/syntax.md': 'ours (syntax boundary): operator syntax checks on the reported cases (checks.mjs SYNTAX) and syntax contrast sets (contrasts.mjs)',
  'fail-proposal/semantic-goal.md': 'ours: the 7 no-goal NQ requests (nq-358 …), status classes no-goal/malformed/wrong, circuit validator, contrast sets (contrasts.mjs); 2026-12-11 paragraphs: ConvQuestions, dialogue references, inherited scope, Mintaka, proper-name numeral (their fails/ files)',
  'fail-proposal/semantic-reference-guidance.md': 'ours (reference binding): guidance for the reference-scorer work (references.mjs, refscore.mjs); its cases are those of fails/discourse-reference-and-scope.json and fails/inherited-scope-and-tentative-source.json'}
const sources = {demoCommit: demoRev, built: new Date().toISOString().slice(0, 10),
  files: [...files, ...used].map(rel => ({file: rel, sha256: sha(readFileSync(join(DEMO, rel))), status: NOT_OURS[rel] ?? 'processed',
    ...(note[rel] ? {note: note[rel]} : {}), cases: NOT_OURS[rel] ? [] : caseIds(rel)}))}
writeFileSync(join(here, 'sources.json'), JSON.stringify(sources, null, 1) + '\n')
console.log(`${cases.length} cases (${cases.filter(c => c.open).length} open) -> cases.jsonl`)
process.exit(0)
