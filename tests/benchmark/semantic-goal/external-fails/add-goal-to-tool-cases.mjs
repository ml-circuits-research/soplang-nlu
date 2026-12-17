// Adds to the external-fails suite the reader failures recorded in goal-to-tool (the downstream tool planner fed by our
// semantic-goal reader; experiment closed by the owner on 2026-12-11, repository deleted after commit GTT_COMMIT).
// Only cases where the reader's syntax or semantic goal was wrong or lost meaning are cases; downstream material
// (missing tools, missing knowledge, planner eligibility) is recorded in sources.json as "not ours" with a reason.
// Each case is keyed by its text; its source is the goal-to-tool path at GTT_COMMIT. The syntax goal-to-tool captured
// (brainVSS of nlu-demo) is stored as is; a text goal-to-tool kept without a capture is read once here with brainVSS
// (CPU) and stored with syntaxSource. Run after build-cases.mjs / add-reader-cases.mjs. Idempotent: earlier
// goal-to-tool cases are replaced. Reads goal-to-tool only. These are EVALUATION cases: never train on them.
//   node tests/benchmark/semantic-goal/external-fails/add-goal-to-tool-cases.mjs --gtt <goal-to-tool checkout>
// Without --gtt (goal-to-tool deleted) the cases and their sources are kept as stored.
import {existsSync, readFileSync, realpathSync, statSync, readdirSync, writeFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {basename, dirname, join} from 'node:path'
import {fileURLToPath} from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))
const GTT_COMMIT = '9ea294dd70181363d7d95c7817745bc500dcd644'
const i = process.argv.indexOf('--gtt')
const GTT = i > 0 ? process.argv[i + 1] : null
if (!GTT || !existsSync(GTT)) { console.log('goal-to-tool not given or gone: cases and sources kept as stored'); process.exit(0) }
const read = rel => readFileSync(join(GTT, rel), 'utf8')
const sha = rel => statSync(join(GTT, rel)).isDirectory()
  ? createHash('sha256').update(readdirSync(join(GTT, rel)).sort().map(f => f + ':' + sha(rel + '/' + f)).join('\n')).digest('hex')
  : createHash('sha256').update(readFileSync(join(GTT, rel))).digest('hex')
// the attributes of one SOP line of goal-to-tool (key="escaped string"); repeated keys give arrays
const attrs = line => { const out = {}; for (const [, k, v] of line.matchAll(/(\w+)="((?:[^"\\]|\\.)*)"/gu)) { const s = JSON.parse('"' + v + '"'); out[k] = k in out ? [out[k]].flat().concat(s) : s } return out }
const linesOf = rel => new Map(read(rel).split('\n').filter(l => l.startsWith('@')).map(l => [l.slice(1, l.indexOf(' ')), attrs(l)]))

const Q = ['type', 'query', 'task']
const cases = []
const add = c => cases.push({classes: [], context: [], syntax: null, observed: null, proposed: [], limit: null, reader: 'brainvss', ...c,
  id: 'gtt-' + c.id, source: {repo: 'goal-to-tool', commit: GTT_COMMIT, ...c.source}})

// ---- skills/evidence-qa/reading-repair-regressions.sop: six actual brainVSS readings of SQuAD 2.0 training questions
// (CC BY-SA 4.0, Rajpurkar, Jia and Liang) that goal-to-tool had to repair before grounding
{
  const F = 'skills/evidence-qa/reading-repair-regressions.sop', L = linesOf(F)
  const spec = {
    case_1: {id: 'squad-parker-year', classes: ['split', 'asked'], expected: 'Ask in what year Parker Brothers acknowledged and apologized for a spelling error in the game: one question, the year asked, both past verbs with the same agent.',
      finding: 'One coordinated question is split into two goals; the second loses the asked year and its past tense (tense=present), and "for a spelling error" becomes purpose.',
      checks: [['valid'], Q, ['goals', 1], ['asked'], ['link', 'acknowledge', 'agent', 'brothers'], ['link', 'apologize', '*', 'error'], ['link', 'apologize', 'tense', 'past']]},
    case_2: {id: 'squad-reason-justification', classes: ['split', 'asked'], expected: 'Ask what was a major reason and justification for the European wars of religion: one question about the coordinated "reason and justification".',
      finding: 'The coordinated subject splits the question into two goals with no asked slot; "Europian wars of religion" keeps religion only as a possessor.',
      checks: [['valid'], Q, ['goals', 1], ['asked'], ['word', 'reason'], ['word', 'justification'], ['link', 'war', '*', 'religion']]},
    case_3: {id: 'squad-three-characteristics', classes: ['asked', 'relative'], expected: 'Ask which three characteristics can be employed to characterize natural features.',
      finding: 'No asked slot: the question becomes a description of characteristics; the relative clause becomes a property.',
      checks: [['valid'], Q, ['asked'], ['word', 'characteristic'], ['link', 'employ', '*', 'characterize'], ['link', 'characterize', '*', 'feature']]},
    case_4: {id: 'squad-ruskin-contribute', classes: ['syntax', 'asked'], expected: 'Ask what, according to Ruskin, looking at architecture should contribute to its viewer (the viewer of the architecture).',
      finding: 'The syntax makes "looking" the verb of the question and "contribute" a nonfinite clause; the goal asks about looking, and "its viewer" is given Ruskin as possessor.',
      checks: [['valid'], Q, ['asked'], ['root', 'contribute'], ['link', 'contribute', '*', 'viewer'], ['word', 'ruskin'], ['noLink', 'viewer', 'possessor', 'ruskin']],
      syntaxChecks: [['wh', 'What', 'contribute']]},
    case_5: {id: 'squad-three-aspects', classes: ['asked', 'relative'], expected: 'Ask which three aspects of the environment of southern Europe can be used to distinguish the region.',
      finding: 'No asked slot; the relative clause "that can be used to distinguish the region" is attached to the environment rather than to the aspects.',
      checks: [['valid'], Q, ['asked'], ['word', 'aspect'], ['link', 'aspect', '*', 'environment'], ['link', 'environment', '*', 'europe'], ['link', 'distinguish', '*', 'region']]},
    case_6: {id: 'squad-double-agent', classes: ['syntax', 'asked'], expected: 'Ask to which country the notable double agent (who provided reporting for The Times during a war in the late 1930s) eventually defected in 1963.',
      finding: 'The long question is read as a fragment with nonfinite clauses; "defected to which country" becomes a property of "1930s" and nothing is asked.',
      checks: [['valid'], Q, ['asked'], ['link', 'defect', 'agent', 'agent'], ['link', 'defect', '*', 'country']]},
  }
  for (const [wire, s] of Object.entries(spec)) {
    const a = L.get(wire)
    add({...s, source: {file: F, wire, squadId: a.id_text, corpus: 'SQuAD 2.0 train (CC BY-SA 4.0)'}, input: a.question, syntax: a.syntax,
      syntaxSource: 'brainVSS capture in goal-to-tool (nlu-demo browser build)', observed: [a.original].flat().join('\n\n'), proposed: []})
  }
}

// ---- skills/evidence-qa/reading-repair-probes.sop: authored probes with their actual brainVSS circuits
{
  const F = 'skills/evidence-qa/reading-repair-probes.sop', L = linesOf(F)
  const spec = {
    probe_1: {id: 'probe-cedar-criteria', classes: ['asked'], expected: 'Ask which criteria can be used to distinguish cedar cones.',
      checks: [['valid'], Q, ['asked'], ['word', 'criteria', 'criterion'], ['link', 'use', '*', 'distinguish'], ['link', 'distinguish', '*', 'cone']]},
    probe_2: {id: 'probe-crews-photograph', classes: ['syntax', 'asked'], expected: 'Ask from what elevation the crews photographed and mapped the plateau (two coordinated verbs, one agent, one question).',
      finding: 'The syntax reads "crews photograph and map" as a coordination of nominals (a fragment with no verb); the goals become three bare nouns and nothing is asked.',
      checks: [['valid'], Q, ['asked'], ['link', 'photograph', '*', 'plateau'], ['link', 'map', '*', 'plateau'], ['link', 'photograph', 'agent', 'crew']]},
    probe_3: {id: 'probe-technicians-materials', classes: ['asked'], expected: 'Ask which materials the technicians can use to insulate the pipe.',
      checks: [['valid'], Q, ['asked'], ['link', 'use', 'agent', 'technician'], ['link', 'insulate', '*', 'pipe']]},
    probe_4: {id: 'probe-valve-color-close-drain', classes: ['control'], control: true, expected: 'Two requests: ask the colour of the valve; close the drain.',
      checks: [['valid'], Q, ['goals', 2], ['word', 'valve'], ['link', 'close', '*', 'drain']]},
    probe_6: {id: 'probe-summarize-then-close', classes: ['control'], control: true, expected: 'Two tasks in order: summarize the passage, then close the valve.',
      checks: [['valid'], Q, ['goals', 2], ['link', 'summarize', '*', 'passage'], ['link', 'close', '*', 'valve']]},
    probe_7: {id: 'probe-room-open-now', classes: ['asked'], expected: 'Ask which room can open right now.',
      finding: 'The question keeps the room only as a described noun: no asked slot.',
      checks: [['valid'], Q, ['asked'], ['word', 'room'], ['word', 'open']]},
  }
  for (const [wire, s] of Object.entries(spec)) {
    const a = L.get(wire), syn = [a.syntax].flat()
    add({finding: s.control ? 'control: read right in goal-to-tool, must stay right' : null, ...s, source: {file: F, wire}, input: a.question,
      ...(syn.length === 1 ? {syntax: syn[0]} : {pieces: syn.map(sop => ({text: null, sop}))}),
      syntaxSource: 'brainVSS capture in goal-to-tool (nlu-demo browser build)', observed: [a.original].flat().join('\n\n')})
  }
}

// ---- skills/continuation/observed.sop: 20 captured brainVSS readings of numeric continuations ("Do the same with 5, 9
// and 13.") after a statistics call on 1, 3, 5; the expected meaning is always: repeat the previous operation with the
// new operands, every operand kept with its sign and decimals
{
  const F = 'skills/continuation/observed.sop', L = linesOf(F)
  const nums = t => [...t.matchAll(/-?\d+(?:\.\d+)?/gu)].map(m => m[0])
  const holds = t => nums(t).map(n => ['link', '*', '*', n])
  const spec = {
    case_0: {control: true}, case_1: {control: true}, case_2: {control: true}, case_3: {control: true}, case_4: {control: true},
    case_6: {control: true}, case_7: {control: true}, case_9: {control: true}, case_16: {control: true},
    case_15: {control: true, checks: [['valid'], Q, ['word', 'repeat']]},
    case_8: {control: true, checks: [['valid'], ['link', 'repeat', 'polarity', 'negative'], ...holds('7 9')]},
    case_12: {control: true, checks: [['valid'], Q, ['word', 'value'], ['word', '8'], ['word', '12']]},
    case_5: {classes: ['nogoal', 'operands'], finding: 'A verbless continuation ("Same with ...") gets no goal at all.'},
    case_10: {classes: ['nogoal', 'operands'], finding: 'A verbless continuation ("Again, but with ...") gets no goal at all.'},
    case_11: {classes: ['nogoal', 'operands'], finding: '"What about 9 and 13?" gets no goal at all.'},
    case_13: {classes: ['role', 'operands'], finding: 'The operands after "for" become cause.', extra: [['noLink', 'repeat', 'cause', '9']]},
    case_14: {classes: ['role', 'operands'], finding: 'The unit "in meters" becomes a time.', extra: [['noLink', 'repeat', 'time', 'meter']]},
    case_17: {classes: ['operands', 'literal'], finding: 'The sign of -5 is lost (instrument=5).', extra: [['noLink', '*', '*', '5']]},
    case_18: {classes: ['operands', 'literal'], finding: 'The decimal operands are kept only as quoted words; goal-to-tool rejected them as not preserved.'},
    case_19: {classes: ['operands', 'role'], finding: '"a second time" becomes a task "time" holding 8 and 16 as properties; "it" becomes a recipient.', extra: [['link', 'run', '*', '8'], ['link', 'run', '*', '16']]},
  }
  for (const [wire, s] of Object.entries(spec)) {
    const a = L.get(wire), n = nums(a.text)
    add({id: 'continuation-' + wire.replace('case_', ''), classes: s.control ? ['control'] : s.classes, control: !!s.control,
      source: {file: F, wire, gttStatus: a.status, gttDetail: a.detail}, input: a.text, syntax: a.syntax,
      syntaxSource: 'brainVSS capture in goal-to-tool (nlu-demo browser build)', observed: a.goal || null,
      expected: `Repeat the previous operation (statistics of 1, 3, 5) with the new operands ${n.join(', ') || '(none: the same operands)'}.`,
      finding: s.finding ?? 'control: read right in goal-to-tool, must stay right',
      checks: s.checks ?? [['some'], ['valid'], Q, ...holds(a.text), ...(s.extra ?? [])]})
  }
}

// ---- texts goal-to-tool kept without a capture, whose reader failure its documents describe (read here with brainVSS)
{
  const ce = 'skills/contextual-evidence/host-pilot.mjs', ceDoc = 'skills/contextual-evidence/README.md'
  const pilot = read(ce)
  const turn = (first, follow) => { if (!pilot.includes(`'${first}', '${follow}'`)) throw Error(`not in ${ce}: ${first} / ${follow}`) }
  turn('When did Felix Duarte repair the receiver?', 'And where?')
  turn('Where did Ellen Voss measure the water temperature?', 'And when?')
  const why = 'goal-to-tool README (Syntax-only time and place follow-ups): on all eight "And when?" / "And where?" turns brainVSS gave a fragment clause with the question word as modifier and no semantic goal.'
  add({id: 'context-and-where', classes: ['nogoal', 'context'], source: {file: ce, via: ceDoc, panel: 'radio'}, context: [{role: 'request', text: 'When did Felix Duarte repair the receiver?'}],
    input: 'And where?', expected: 'Ask where Felix Duarte repaired the receiver (the event of the previous question, the place asked).', finding: why,
    checks: [['some'], ['valid'], Q, ['link', '*', 'location', 'asked'], ['word', 'repair']]})
  add({id: 'context-and-when', classes: ['nogoal', 'context'], source: {file: ce, via: ceDoc, panel: 'springs'}, context: [{role: 'request', text: 'Where did Ellen Voss measure the water temperature?'}],
    input: 'And when?', expected: 'Ask when Ellen Voss measured the water temperature (the event of the previous question, the time asked).', finding: why,
    checks: [['some'], ['valid'], Q, ['link', '*', 'time', 'asked'], ['word', 'measure']]})

  const pf = 'skills/passage-followup/audit.sop', pfDoc = 'skills/passage-followup/README.md', A = linesOf(pf)
  const copy = 'goal-to-tool README: "an observed semantic error in which the reader copies the previous question\'s named object into a human subject slot" (the organization becomes the person asked about).'
  for (const [wire, org] of [['a01', 'school'], ['a03', 'club']]) {
    const a = A.get(wire), verb = /born/u.test(a.text) ? 'bear' : 'die'
    add({id: `followup-${wire}-${org}`, classes: ['reference', 'context'], source: {file: pf, wire, via: pfDoc}, context: [{role: 'request', text: a.first}], input: a.text,
      expected: `Ask ${/Where/u.test(a.text) ? 'where' : 'when'} the founder asked about in "${a.first}" (a person, not yet named in the text) was ${verb === 'bear' ? 'born' : 'dead'}; the pronoun never stands for the ${org}.`,
      finding: copy, checks: [['valid'], Q, ['asked'], ['word', verb, verb === 'bear' ? 'born' : 'died'], ['noWord', org]]})
  }

  const sd = 'skills/source-dialogue-grammar/pilot.mjs', sdDoc = 'skills/source-dialogue-grammar/README.md', P = read(sd)
  const rec = 'goal-to-tool README: it had to "recover an explicit weekday/month request that the reader encodes as a generic recipient".'
  for (const [first, text, verb, noun, name] of [['Where did Evan Lee wash the paint brushes?', 'Which day did he wash the paint brushes?', 'wash', 'day', 'lee'],
    ['Where did Sofia Hart check the battery seals?', 'What month did she check the battery seals?', 'check', 'month', 'hart']]) {
    if (!P.includes(`'${first}','${text}'`)) throw Error(`not in ${sd}: ${text}`)
    add({id: `asked-${noun}-${verb}`, classes: ['asked', 'role', 'reference'], source: {file: sd, via: sdDoc}, context: [{role: 'request', text: first}], input: text,
      expected: `Ask on which ${noun} ${name === 'lee' ? 'Evan Lee' : 'Sofia Hart'} ${verb}ed the ${verb === 'wash' ? 'paint brushes' : 'battery seals'} (the ${noun} is the asked time; the pronoun is the person of the previous question).`,
      finding: rec, checks: [['valid'], Q, ['asked'], ['link', verb, 'time', noun], ['noLink', verb, 'recipient', noun], ['link', verb, 'agent', name]]})
  }
}

// ---- syntax for texts without a capture: read once with brainVSS (CPU), as build-cases.mjs does; kept across runs
const old = new Map(readFileSync(join(here, 'cases.jsonl'), 'utf8').split('\n').filter(Boolean).map(l => JSON.parse(l)).filter(c => c.source?.repo === 'goal-to-tool' && !c.source.branch).map(c => [c.id, c]))
const missing = []
for (const c of cases) for (const m of [...c.context, c]) {
  const text = m === c ? c.input : m.text
  if (m === c ? (c.syntax || c.pieces?.every(p => p.sop)) : m.pieces) continue
  const prev = old.get(c.id), was = m === c ? prev : prev?.context.find(x => x.text === text)
  if (was?.pieces && was.syntaxSource) { m.pieces = was.pieces; m.syntaxSource = was.syntaxSource; if (m === c) c.syntax = was.syntax ?? null; continue }
  missing.push({m, text, isInput: m === c})
}
const {goalRules} = await import('../../../../strategies/goal-rules/index.mjs')
// captured multi-piece readings: name each piece by its text
for (const c of cases) if (c.pieces?.some(p => p.text === null)) {
  const ps = goalRules.piecesOf(c.input).filter(p => !p.attachment)
  if (ps.length !== c.pieces.length) throw Error(`${c.id}: ${ps.length} pieces, ${c.pieces.length} captured syntaxes`)
  c.pieces = c.pieces.map((p, k) => ({text: ps[k].text, sop: p.sop}))
}
if (missing.length) {
  const {createReader} = await import('../../../../lib/index.mjs')
  const {brainvss} = await import('../../../../strategies/brainvss/index.mjs')
  const {LOCAL_DATA} = await import('../../../../lib/local-paths.mjs')
  const model = basename(realpathSync(join(LOCAL_DATA, 'brainvss/model/current')))
  const reader = await createReader({strategy: brainvss, device: 'cpu', timeoutMs: 300000})
  for (const x of missing) {
    const sops = []
    for (const piece of goalRules.piecesOf(x.text)) { const {candidates = []} = await reader.propose(piece.text); sops.push({text: piece.text, sop: candidates[0]?.sop ?? null}) }
    x.m.pieces = sops; x.m.syntaxSource = `brainvss ${model} (add-goal-to-tool-cases.mjs)`
    if (x.isInput) x.syntax = x.m.syntax = sops.length === 1 ? sops[0].sop : null
  }
  await reader.close()
}
for (const c of cases) c.open = !c.control && !c.proposed.length   // as build-cases.mjs: no proposed circuit was written

const all = readFileSync(join(here, 'cases.jsonl'), 'utf8').split('\n').filter(Boolean).map(l => JSON.parse(l)).filter(c => c.source?.repo !== 'goal-to-tool' || c.source.branch)   // branch panels: add-ellipsis-panel-cases.mjs
const ids = new Set(all.map(c => c.id))
for (const c of cases) if (ids.has(c.id)) throw Error('duplicate id ' + c.id)
writeFileSync(join(here, 'cases.jsonl'), [...all, ...cases].map(c => JSON.stringify(c)).join('\n') + '\n')

// ---- sources.json: the goal-to-tool files read, with their sha256 at GTT_COMMIT, status and cases
const NOT = 'not ours'
const files = {
  'skills/evidence-qa/reading-repair-regressions.sop': ['processed', 'six actual brainVSS readings of SQuAD 2.0 train questions (CC BY-SA 4.0) that goal-to-tool repaired before grounding'],
  'skills/evidence-qa/reading-repair-probes.sop': ['processed', 'authored probes with brainVSS circuits; probe_5 ("Which bracket was removed and erase the file?") left out: an ungrammatical eligibility probe of the downstream repair, not a reading to judge'],
  'skills/continuation/observed.sop': ['processed', '20 captured brainVSS readings of numeric continuations; 12 kept as controls; case_8 (negation) and case_15 (no operands) were abstentions of the downstream adapter with a right reading'],
  'skills/contextual-evidence/host-pilot.mjs': ['processed', 'the "And where?" / "And when?" follow-ups (no goal from a fragment clause); the other turns are downstream passage grounding'],
  'skills/contextual-evidence/README.md': ['processed', 'describes the fragment reading of "And when?" / "And where?" (no semantic goal)'],
  'skills/passage-followup/audit.sop': ['processed', 'founder follow-ups; two turns kept as reference cases for the organization-copy error the README reports'],
  'skills/passage-followup/README.md': ['processed', 'reports the reader copying the previous question\'s organization into the human subject of "When was she born?"'],
  'skills/source-dialogue-grammar/pilot.mjs': ['processed', 'two "Which day / What month did he ..." turns (asked time read as recipient); the "What about X?" actor replacements are downstream ellipsis grounding over a passage'],
  'skills/source-dialogue-grammar/README.md': ['processed', 'reports the weekday/month request encoded as a generic recipient'],
  'skills/structured-table/transfer/RESULTS.md': [NOT + ': table schema mismatch ("pages of the stapled booklet": singular concept vs declared plural projection) and binder coverage; no per-case readings kept'],
  'skills/dialogue/workspace-read-controls.sop': [NOT + ': workspace-read projection controls (expected tool intents, no readings); the README\'s two missed positives are projection coverage'],
  'skills/dialogue/grounding.test.mjs': [NOT + ': authored mutations of goals to test the downstream grounder; the one observed reader loss ("so far" read as manner=far) is already the sofar class (dialogue-workspace-inspection-3-brainvss)'],
  'skills/local-transition/README.md': [NOT + ': 26 "missed scoped readings" of generated rVSS requests are reported as totals only; the readings were not kept (capture-original.mjs writes outside the repository)'],
  'skills/world-facts/HELDOUT.sop': [NOT + ': world-knowledge lookup cases (expected values), no readings'],
  'skills/agenda-routing/README.md': [NOT + ': routing of validated goals to tools; observed misses are tool and knowledge coverage'],
  'skills/conversation-reader/COQA-SHADOW.md': [NOT + ': a downstream answer model (conversation-reader) measured on CoQA, not our reader'],
  'skills/polar-entailment-v2/COQA-SHADOW.md': [NOT + ': downstream polar-answer model (NLI) on CoQA'],
}
const src = JSON.parse(readFileSync(join(here, 'sources.json'), 'utf8'))
src.files = src.files.filter(f => f.repo !== 'goal-to-tool' || f.branch)
const deleted = `goal-to-tool deleted after ${GTT_COMMIT.slice(0, 7)} (experiment closed by the owner, 2026-12-11): kept with its recorded sha`
for (const [rel, [status, note]] of Object.entries(files))
  src.files.push({file: 'goal-to-tool/' + rel, repo: 'goal-to-tool', commit: GTT_COMMIT, sha256: sha(rel), status, ...(note ? {note} : {}),
    cases: status === 'processed' ? cases.filter(c => c.source.file === rel || c.source.via === rel).map(c => c.id) : [], retired: deleted})
writeFileSync(join(here, 'sources.json'), JSON.stringify(src, null, 1) + '\n')
console.log(`${cases.length} goal-to-tool cases (${cases.filter(c => c.control).length} controls, ${missing.length} texts read with brainVSS); ${Object.keys(files).length} sources (${Object.values(files).filter(([s]) => s.startsWith(NOT)).length} not ours)`)
process.exit(0)
