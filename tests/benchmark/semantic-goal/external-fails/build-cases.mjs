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
  context: (k.context ?? []).map(text => ({role: 'request', text})), input: k.input, expected: null, finding: null, classes: k.classes, checks: k.checks, syntaxChecks: k.syntax ?? [], contrast: true})

// ---- checks (checks.mjs, by case id), classes, open status; then syntax for texts that have none
for (const c of cases) {
  if (!c.contrast) {
    const spec = CHECKS[c.id]
    if (!spec) throw Error('no checks for ' + c.id)
    c.classes = spec.classes; c.checks = spec.checks; c.syntaxChecks = SYNTAX[c.id] ?? []
  }
  // open: the reviewed meaning has no circuit (a limit, or no proposal at all); kept and checked, never dropped
  c.open = !c.contrast && !c.proposed.length
}
const missing = [...cases.flatMap(c => c.context.filter(m => m.role === 'request' && !m.syntax)), ...cases.filter(c => !c.syntax).map(c => ({text: c.input, inputOf: c}))]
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
  'fail-proposal/missing-data.md': 'not ours: knowledge ingestion and source owners (missing data)'}
const files = ['fails', 'fail-proposal'].flatMap(dir => readdirSync(join(DEMO, dir)).sort().map(f => `${dir}/${f}`))
const used = [...new Set(cases.map(c => c.source.file).filter(f => f.startsWith(D)))].sort()
const caseIds = rel => cases.filter(c => c.source.file === rel || c.source.via === rel || rel === 'fail-proposal/syntax.md' && c.syntaxChecks?.length ||
  ['fails/confirmed-formalizations.md', 'fails/expected-semantic-proposals.json'].includes(rel) && c.source.file.startsWith(D) && !c.source.via).map(c => c.id)
const note = {'fails/README.md': 'index of the fixtures', 'fail-proposal/README.md': 'index of the proposals',
  'fail-proposal/syntax.md': 'ours (syntax boundary): operator syntax checks on the reported cases (checks.mjs SYNTAX) and syntax contrast sets (contrasts.mjs)',
  'fail-proposal/semantic-goal.md': 'ours: the 7 no-goal NQ requests (nq-358 …), status classes no-goal/malformed/wrong, circuit validator, contrast sets (contrasts.mjs)'}
const sources = {demoCommit: demoRev, built: new Date().toISOString().slice(0, 10),
  files: [...files, ...used].map(rel => ({file: rel, sha256: sha(readFileSync(join(DEMO, rel))), status: NOT_OURS[rel] ?? 'processed',
    ...(note[rel] ? {note: note[rel]} : {}), cases: NOT_OURS[rel] ? [] : caseIds(rel)}))}
writeFileSync(join(here, 'sources.json'), JSON.stringify(sources, null, 1) + '\n')
console.log(`${cases.length} cases (${cases.filter(c => c.open).length} open) -> cases.jsonl`)
process.exit(0)
