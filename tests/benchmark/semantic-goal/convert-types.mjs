// Convert the existing semantic-goal labels to the 20 wire types (owner, 2026-12-07; docs/semantic-goal/README.md,
// "The kinds"), by rule, and verify every changed wire with the local Qwen judge.
//   node tests/benchmark/semantic-goal/convert-types.mjs propose <run-dir>          rules only: <run>/proposals.jsonl
//   node tests/benchmark/semantic-goal/convert-types.mjs judge   <run-dir> [--jobs 4]  Qwen, wire by wire: the store of judged circuits
//        (webmeet-dataset/semantic-goal/verdicts/ (run <date>-convert-types), judged-store.mjs)
//   node tests/benchmark/semantic-goal/convert-types.mjs write   <run-dir>          new columns in the dataset CSVs
// Rows: webmeet-dataset/semantic-goal/examples, eval and train (every CSV). A row is found by its text (context and
// input), never by file and row number.
// The rules read the label circuit and the input, with the cue words of lexicon/en.goal/acts.sop (the same table the
// rules baseline uses): the goal wire @g1 of a circuit gets a new type when its concept, its roles and the opening
// words of the input say so (a reaction word; a verb of the user; a description of a pointing word; a fact about the
// user now); a request said as a wish ("I want you to write") becomes the request with a desire wire linked by given.
// Only the types change; values, roles and links stay.
// The judge sees the session, the input, the label circuit and the proposed type of one wire, and answers NEW, OLD or
// UNSURE. NEW: the converted circuit is written; OLD or UNSURE: the old type stays and a note says why.
// Columns added to each CSV (empty where nothing changed): `typed` (JSON: {"goalN": converted circuit} for the goals
// whose new type the judge accepted) and `typed_note` (JSON: {"goalN": "old->new: judge answer"} for the others).
import {httpFetch} from '../../../../external/Ploinky-Worker/lib/http-fetch.mjs' // no fixed 300 s header timeout (Node's fetch drops calls queued behind other work)
import {createHash} from 'node:crypto'
import {appendFileSync, existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync} from 'node:fs'
import {dirname, join, relative, resolve} from 'node:path'
import {fileURLToPath} from 'node:url'
import {localLlmUrl, localLlmHeaders} from '../local-llm-endpoint.mjs'
import {readCsv} from '../syntax/lib.mjs'
import {checkForm, parseGoalCircuit} from '../../../lib/semantic-goal.mjs'
import {messagesOf} from '../../../lib/goal-session.mjs'
import {wordsOf} from '../../../lib/syntax.mjs'
import {degreeOf, one, readTable, usageOf} from '../../../lib/goal-words.mjs'
import {appendJudged, asConversion, conversionRecord, CONVERT_RULES, readJudged} from './judged-store.mjs'
import {SG_ROOT} from '../../../lib/dataset-paths.mjs'
import {LOCAL_DATA} from '../../../lib/local-paths.mjs'
import {readLexicon} from '../../../lib/lexicon.mjs'

const here = dirname(fileURLToPath(import.meta.url))
const datasetRoot = SG_ROOT
const PARTS = ['examples', 'eval', 'train']   // folders of webmeet-dataset/semantic-goal
const args = process.argv.slice(2), named = {}, files = []
for (let i = 0; i < args.length; i++) { if (args[i].startsWith('--')) named[args[i].slice(2)] = args[++i]; else files.push(args[i]) }
const [command, runArg] = files
const run = resolve(runArg ?? '.')
mkdirSync(run, {recursive: true})
const jsonl = f => existsSync(f) ? readFileSync(f, 'utf8').split('\n').filter(Boolean).map(l => JSON.parse(l)) : []
const quote = v => /[",\n\r]/u.test(v) ? `"${v.replace(/"/gu, '""')}"` : v
const keyOf = (context, input, goal) => JSON.stringify([context, input, goal])

// ---- the cue words (lexicon/en.goal/acts.sop)
const acts = readTable(readLexicon('en.goal', 'acts.sop'))
const byWord = new Map(acts.filter(r => one(r, 'word')).map(r => [one(r, 'word'), one(r, 'type')]))
const byVerb = new Map(acts.filter(r => one(r, 'verb') && one(r, 'type')).map(r => [one(r, 'verb'), r]))
const opening = acts.filter(r => one(r, 'opens') && one(r, 'type')).map(r => ({type: one(r, 'type'), words: one(r, 'opens').split(' ')}))
const TRUE = new Set(['correct', 'right', 'true']), FALSE = new Set(['wrong', 'incorrect', 'false'])
const POINTING = new Set(['this', 'that', 'it', 'these', 'those'])
const WISH = new Set(['want', 'need', 'wish', 'like'])

const unq = raw => { try { return JSON.parse(raw) } catch { return raw } }
const slot = (w, key) => w.slots.filter(([k]) => k === key).map(([, raw]) => raw)
const first = (w, key) => slot(w, key)[0]
const describing = word => { const w = (word ?? '').toLowerCase(), use = usageOf(degreeOf(w)?.lemma ?? w); return (use.adjective ?? 0) > Math.max(use.noun ?? 0, use.verb ?? 0) }
const lowerWords = text => wordsOf(text).map(w => w.text.toLowerCase()).filter(w => /[\p{L}\p{N}]/u.test(w))
const write = wires => wires.map(w => ['@' + w.id + ' ' + w.type, ...w.slots.map(([k, v]) => k + '=' + v)].join(' ')).join('\n')

/** The proposed conversion of one circuit: {sop, from, to, rule} or null. */
export function proposeCircuit(sop, {context, input, firstGoal}) {
  let wires
  try { wires = parseGoalCircuit(sop) } catch { return null }
  const g = wires[0]
  if (!g) return null
  const byId = new Map(wires.map(w => [w.id, w]))
  const type = g.type.replace('semantic-goal.', '')
  const concept = first(g, 'concept') ? unq(first(g, 'concept')).toLowerCase() : null
  const user = first(g, 'agent') === 'user' || slot(g, 'theme').includes('user') && !first(g, 'agent')
  const tense = first(g, 'tense'), modality = first(g, 'modality'), aspect = first(g, 'aspect'), polarity = first(g, 'polarity')
  const retype = (to, rule) => to && to !== type ? {sop: write([{...g, type: 'semantic-goal.' + to}, ...wires.slice(1)]), from: type, to, rule} : null
  const words = lowerWords(input)
  const opens = firstGoal ? opening.find(o => o.words.every((w, k) => words[k] === w)) : null
  if (type === 'expressive') {
    if (concept && byWord.has(concept)) return retype(byWord.get(concept), 'reaction word')
    if (opens && ['acknowledgement', 'agreement', 'disagreement'].includes(opens.type)) return retype(opens.type, 'opening words')
    return null
  }
  if (type === 'attachment' || type === 'constraint') return null
  if (opens && context.trim() && opens.type === 'correction') return retype('correction', 'opening words')
  if (opens && opens.type === 'suggestion' && (type === 'task' || type === 'query')) return retype('suggestion', 'opening words')
  const verb = concept && byVerb.get(concept)
  if (verb && user) {
    let to = polarity === 'negative' && one(verb, 'negated') ? one(verb, 'negated') : one(verb, 'type')
    if (to === 'desire' && (type === 'task' || type === 'query') && WISH.has(concept)) {
      // A request said as a wish: the wanted action or thing is the goal, the wish its desire wire.
      const inner = slot(g, 'theme').find(v => v.startsWith('$') && byId.get(v.slice(1)))
      const target = inner && byId.get(inner.slice(1))
      if (!target || first(target, 'agent') === 'user') return retype('desire', 'verb of the user')
      const rest = wires.filter(w => w !== g && w !== target)
      const desireId = 'w1', goalId = 'g1'
      const rename = v => v === '$' + target.id ? '$' + goalId : v === '$g1' ? '$' + desireId : v
      const goalWire = {id: goalId, type: g.type, slots: [...target.slots.filter(([k]) => k !== 'tense').map(([k, v]) => [k, rename(v)]), ...g.slots.filter(([k]) => k === 'given' || k === 'depends').map(([k, v]) => [k, rename(v)])]}
      goalWire.slots.splice(goalWire.slots.findIndex(([k]) => k === 'given' || k === 'depends') >>> 0, 0, ['given', '$' + desireId])
      const desire = {id: desireId, type: 'semantic-goal.desire', slots: g.slots.filter(([k]) => k !== 'given' && k !== 'depends').map(([k, v]) => [k, rename(v)])}
      const out = [goalWire, ...rest.filter(w => !w.id.startsWith('g')).map(w => ({...w, slots: w.slots.map(([k, v]) => [k, rename(v)])})), desire,
        ...rest.filter(w => w.id.startsWith('g')).map(w => ({...w, slots: w.slots.map(([k, v]) => [k, rename(v)])}))]
      return {sop: write(out), from: type, to: type + '+desire', rule: 'request said as a wish'}
    }
    if (to === 'preference' && concept !== 'prefer' && (type !== 'info' || modality)) return null
    if (to === 'correction' && !(tense === 'past' && context.trim())) return null
    if (to === 'declaration' && !(type === 'info' && tense === 'present' && !aspect && !modality && polarity !== 'negative')) return null
    if (['intention', 'commitment', 'agreement', 'disagreement', 'suggestion', 'opinion'].includes(to) && type !== 'info') return null
    if (to === 'opinion' && tense === 'past') return null
    return retype(to, 'verb of the user')
  }
  if (type !== 'info') return null
  if (first(g, 'agent') === 'user' && tense === 'future' && !first(g, 'condition')) return retype(['recipient', 'beneficiary'].some(k => slot(g, k).includes('assistant')) ? 'commitment' : 'intention', 'the user and the future')
  // A description said of a pointing word: an opinion (of truth: agreement or disagreement).
  const theme = [...slot(g, 'theme'), ...slot(g, 'agent')].map(v => v.startsWith('$') ? byId.get(v.slice(1)) : null).find(w => w && (w.type === 'semantic-goal.attachment' ||
    w.type === 'semantic-goal.query' && POINTING.has(unq(first(w, 'concept') ?? '""').toLowerCase())))
  if (theme && concept && (describing(concept) || TRUE.has(concept) || FALSE.has(concept))) return retype(TRUE.has(concept) ? (polarity === 'negative' ? 'disagreement' : 'agreement') : FALSE.has(concept) ? 'disagreement' : 'opinion', 'description of a pointing word')
  if (first(g, 'certainty') === 'uncertain' && describing(concept)) return retype('opinion', 'hedged description')
  const mine = slot(g, 'theme').concat(slot(g, 'agent')).some(v => v === 'user' || v.startsWith('$') && slot(byId.get(v.slice(1)) ?? {slots: []}, 'possessor').includes('user'))
  if (mine && tense === 'present' && !aspect && !modality && !first(g, 'mood')) return retype('profile', 'a fact about the user now')
  return null
}

// ---- the rows
function csvFiles(folder) {
  return !existsSync(folder) ? [] : readdirSync(folder, {withFileTypes: true}).flatMap(e => e.isDirectory() ? csvFiles(join(folder, e.name)) : e.name.endsWith('.csv') ? [join(folder, e.name)] : []).sort()
}
function datasetRows() {
  const out = []
  for (const part of PARTS) for (const file of csvFiles(join(datasetRoot, part))) {
    const [header, ...rows] = readCsv(readFileSync(file, 'utf8'))
    for (const cells of rows) {
      if (cells.length < 2) continue
      const at = name => header.indexOf(name)
      const goals = header.map((h, i) => [h, i]).filter(([h, i]) => /^goal\d+$/u.test(h) && cells[i]).map(([h, i]) => ({name: h, sop: cells[i]}))
      out.push({part, file: relative(datasetRoot, file), context: cells[at('context')] ?? '', input: cells[at('input')] ?? '', goals})
    }
  }
  return out
}

// ---- the judge (local Qwen, tools/local-llm.sh; answers cached by the prompt)
const url = localLlmUrl() + '/v1/chat/completions' // SOP_LLM_URL, else LOCAL_LLM_URL, else 8090
const cacheDir = join(LOCAL_DATA, 'semantic-goal/local-judge'); mkdirSync(cacheDir, {recursive: true})
async function ask(prompt, maxTokens = 120) {
  const file = join(cacheDir, createHash('sha256').update('v1\n' + prompt).digest('hex').slice(0, 24) + '.json')
  if (existsSync(file)) return JSON.parse(readFileSync(file, 'utf8')).content
  for (let attempt = 1; attempt <= 3; attempt++) {
    const body = {model: 'qwen4-35b-a3b', messages: [{role: 'user', content: prompt}], temperature: attempt === 1 ? 0 : 0.3, reasoning_effort: 'none', max_tokens: maxTokens}
    try {
      const res = await httpFetch(url, {method: 'POST', headers: localLlmHeaders(), body: JSON.stringify(body), signal: AbortSignal.timeout(1200 * 1000)})
      const e = await res.json(), c = e?.choices?.[0]
      if (c?.finish_reason === 'stop') { writeFileSync(file, JSON.stringify({content: c.message.content, usage: e.usage})); return c.message.content }
    } catch (err) { process.stderr.write(`call error: ${err.message}\n`); await new Promise(r => setTimeout(r, 30000)) }
  }
  return null
}
const TYPES = `info: a statement to keep in mind (a fact about the world, a new thing, an event told).
profile: a fact about the speaker kept for the session ("I'm vegetarian", "I live in Rome", "my boss is Ana").
preference: a soft constraint used to rank ("I prefer window seats", "I'd rather", "I hate long emails").
constraint: a hard rule for the requests that follow ("only", "must", "don't", a role given to the assistant).
desire: what the speaker wants or needs ("I want to learn Spanish").
intention: the speaker's plan ("I'm going to Paris next week", "I plan to", "I will …" about themselves).
opinion: a judgement ("I think it's too formal", "this is great").
query: find it (a question, a thing to look up). task: do it or produce it (a request that needs work).
suggestion: a soft directive, not an order ("maybe try", "you could", "how about").
commitment: a promise or offer by the speaker ("I'll send you the file", "let me check").
declaration: done by being said ("I cancel the order", "I accept the terms").
answer: fills an open question of an earlier turn ("yes", "Tuesday").
correction: replaces an earlier value ("no, I meant Tuesday", "actually make it 3").
agreement: accepts an earlier proposal or claim ("sounds good", "that's correct"). disagreement: rejects one ("no, that's wrong").
acknowledgement: heard or understood, nothing accepted ("ok", "got it", "I see").
topic: opens, closes or switches a topic ("by the way", "anyway").
expressive: a greeting, thanks, apology or reaction. attachment: text handed over, not read.
A request said as a wish ("I want you to write a poem") is the request (task or query) with a separate desire wire
linked by given (the desire's theme is the request).`
const contextBlock = context => { const ms = messagesOf(context); return ms.length ? ms.map((m, k) => `[message ${k + 1}, ${m.role === 'request' ? 'user' : m.role}] ${m.text.slice(0, 1500)}`).join('\n') : '(none)' }
function judgePrompt(p) {
  const what = p.to.endsWith('+desire') ? `The rule proposes to rewrite it as the request with a desire wire (indirect request):\n${p.sop}` : `The rule proposes to change the type of @g1 from ${p.from} to ${p.to}.`
  return `You check the type of one wire of a semantic-goal circuit. The types:
${TYPES}

SESSION (earlier messages):
${contextBlock(p.context)}

INPUT (the user's message):
${p.input.length > 3000 ? p.input.slice(0, 1800) + ' […] ' + p.input.slice(-1000) : p.input}

LABEL CIRCUIT (one goal of the input; @g1 is the goal):
${p.old.length > 1500 ? p.old.slice(0, 1500) + ' …' : p.old}

${what}
Which type is right for what the user meant with this goal? Answer with one line:
NEW <at most 12 words why>     (the proposed type is right and better)
OLD <at most 12 words why>     (the old type ${p.from} is right; the proposal is wrong)
UNSURE <at most 12 words why>  (both are plausible, or you cannot tell)
`
}

if (command === 'propose') {
  const out = [], counts = {rows: 0, goals: 0, proposals: 0, byChange: {}, byPart: {}}
  for (const row of datasetRows()) {
    counts.rows++
    const reactionFirst = row.goals.findIndex(g => !/^@g1 semantic-goal\.(?:expressive|attachment)\b/u.test(g.sop))
    row.goals.forEach((g, k) => {
      counts.goals++
      const p = proposeCircuit(g.sop, {context: row.context, input: row.input, firstGoal: k === reactionFirst})
      if (!p) return
      const form = checkForm(p.sop).filter(f => f.code !== 'key-order')
      out.push({part: row.part, file: row.file, context: row.context, input: row.input, goal: g.name, old: g.sop, ...p, form: form.map(f => f.code)})
      counts.proposals++
      const change = p.from + '->' + p.to
      counts.byChange[change] = (counts.byChange[change] ?? 0) + 1
      counts.byPart[row.part] = (counts.byPart[row.part] ?? 0) + 1
    })
  }
  writeFileSync(join(run, 'proposals.jsonl'), out.map(o => JSON.stringify(o)).join('\n') + '\n')
  writeFileSync(join(run, 'proposals-counts.json'), JSON.stringify(counts, null, 1) + '\n')
  console.log(JSON.stringify(counts, null, 1))
}

if (command === 'judge') {
  const proposals = jsonl(join(run, 'proposals.jsonl')), storeRun = (named.run ?? new Date().toISOString().slice(0, 10) + '-convert-types')
  const done = new Set(readJudged({kind: 'goal'}).filter(r => r.rules === CONVERT_RULES).map(r => keyOf(r.context, r.input, r.conversion.old_sop) + r.conversion.to))
  const todo = proposals.filter(p => !done.has(keyOf(p.context, p.input, p.old) + p.to))
  const jobs = Number(named.jobs ?? 4)
  let next = 0, n = 0
  await Promise.all(Array.from({length: jobs}, async () => {
    while (next < todo.length) {
      const p = todo[next++]
      const answer = await ask(judgePrompt(p))
      if (answer === null) continue
      const m = /\b(NEW|OLD|UNSURE)\b\s*(.*)/u.exec(answer)
      appendJudged(storeRun, [conversionRecord({...p, verdict: m ? m[1].toLowerCase() : 'unsure', why: (m?.[2] ?? answer).trim().slice(0, 200)}, {date: storeRun.slice(0, 10), run: storeRun})])
      if (++n % 50 === 0) console.log(`${n} of ${todo.length}`)
    }
  }))
  console.log(`judged ${n} of ${todo.length}`)
}

if (command === 'write') {
  const verdicts = readJudged({kind: 'goal'}).filter(r => r.rules === CONVERT_RULES).map(asConversion)
  const byRow = new Map()
  for (const v of verdicts) (byRow.get(keyOf(v.context, v.input, '')) ?? byRow.set(keyOf(v.context, v.input, ''), []).get(keyOf(v.context, v.input, ''))).push(v)
  const counts = {files: 0, rowsTyped: 0, rowsNoted: 0, accepted: 0, kept: 0}
  for (const part of PARTS) for (const file of csvFiles(join(datasetRoot, part))) {
    const [header, ...rows] = readCsv(readFileSync(file, 'utf8'))
    const h = [...header]
    for (const name of ['typed', 'typed_note']) if (!h.includes(name)) h.push(name)
    const ti = h.indexOf('typed'), ni = h.indexOf('typed_note'), ci = h.indexOf('context'), ii = h.indexOf('input')
    let touched = false
    const out = rows.filter(cells => cells.length >= 2).map(cells => {
      const c = [...cells, ...Array(Math.max(0, h.length - cells.length)).fill('')]
      const vs = byRow.get(keyOf(c[ci], c[ii], '')) ?? []
      const typed = {}, notes = {}
      for (const v of vs) {
        // the goal column holding this circuit (found by its text)
        const col = h.findIndex((name, i) => /^goal\d+$/u.test(name) && c[i] === v.old)
        if (col < 0) continue
        if (v.verdict === 'new' && !v.form?.length) { typed[h[col]] = v.sop; counts.accepted++ }
        else { notes[h[col]] = `${v.from}->${v.to}: ${v.verdict}${v.form?.length ? ' (form: ' + v.form.join(' ') + ')' : ''}: ${v.why}`; counts.kept++ }
      }
      c[ti] = Object.keys(typed).length ? JSON.stringify(typed) : ''
      c[ni] = Object.keys(notes).length ? JSON.stringify(notes) : ''
      if (c[ti]) counts.rowsTyped++
      if (c[ni]) counts.rowsNoted++
      touched = true
      return c
    })
    if (!touched) continue
    counts.files++
    writeFileSync(file, [h.join(','), ...out.map(cells => cells.map(quote).join(','))].join('\n') + '\n')
  }
  console.log(JSON.stringify(counts))
}
