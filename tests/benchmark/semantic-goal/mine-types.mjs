// Find real user turns for the wire types that have no label yet (declaration, answer, topic) in the OpenAssistant
// oasst2 sessions (webmeet-dataset/imported/_downloads/oasst2, Apache-2.0), by cue words and position:
//   topic        a turn with "by the way", "btw", "anyway(s)", "speaking of", "on another note", "moving on", "back to …";
//   declaration  the user's "accept", "cancel", "confirm", "choose", "select", "pick", … in the plain present ("I choose 2.");
//   answer       a turn right after an assistant reply that ends by asking the user something (a "?" in its last two
//                sentences), of at most 25 words.
// Only the training split is searched: a session (message tree) whose SHA-256 falls in the lowest 10% is held out
// (the rule of webmeet-dataset/tools/semantic-goal/sessions.mjs), and no input of real-pending-eval/ or benchmark-*/ is
// taken. English turns only.
// A row's context: the earlier user turns of the thread, oldest first, then the assistant reply just before the turn as
// a `response:` message (its blank lines made single line breaks, so it stays one message).
//   node tests/benchmark/semantic-goal/mine-types.mjs find <out.jsonl> [--per 60]
//        Output: {context, input, source_id, mined} per row (mined: the type the cue suggests).
//   node tests/benchmark/semantic-goal/mine-types.mjs rows <baseline.jsonl> <sample.jsonl> <run> <rows.jsonl>
//        The rows to add as labels: every goal written by the rules (run-baseline.mjs goals) is accepted in the store of
//        judged circuits under <run>, and one goal is a declaration, an answer or a topic. Output: the rows for
//        append-train.mjs ({source: 'oasst2', context, input, goals, source_id}); counts on the console.
import {createHash} from 'node:crypto'
import {existsSync, readFileSync, readdirSync, writeFileSync} from 'node:fs'
import {join, resolve} from 'node:path'
import {gunzipSync} from 'node:zlib'
import {readCsv} from '../syntax/lib.mjs'
import {datasetRoot} from './sample.mjs'

import {readJudged, goalKey} from './judged-store.mjs'
import {judgeRules} from './judge-rules.mjs'

const [command, ...args] = process.argv.slice(2)
const jsonl = f => readFileSync(resolve(f), 'utf8').split('\n').filter(Boolean).map(l => JSON.parse(l))
if (command === 'rows') {
  const [baselineFile, sampleFile, run, outFile] = args, rules = judgeRules().name
  const verdicts = new Map(readJudged({kind: 'goal'}).filter(r => r.rules === rules).map(r => [goalKey(r), r.verdict]))
  const ids = new Map(jsonl(sampleFile).map(r => [r.context + '\0' + r.input, r]))
  const TYPES = /^@g1 semantic-goal\.(declaration|answer|topic)\b/u
  const counts = {rows: 0, allAccepted: 0, kept: 0, byType: {}, goalsOfTypeAccepted: {}, goalsOfTypeJudged: {}}
  const rows = []
  for (const b of jsonl(baselineFile)) {
    counts.rows++
    const v = b.goals.map(sop => verdicts.get(goalKey({context: b.context, input: b.input, sop, rules})))
    for (const [k, sop] of b.goals.entries()) { const t = TYPES.exec(sop)?.[1]; if (t) { counts.goalsOfTypeJudged[t] = (counts.goalsOfTypeJudged[t] ?? 0) + 1; if (v[k] === 'accepted') counts.goalsOfTypeAccepted[t] = (counts.goalsOfTypeAccepted[t] ?? 0) + 1 } }
    if (!b.goals.length || v.some(x => x !== 'accepted')) continue
    counts.allAccepted++
    const types = [...new Set(b.goals.map(g => TYPES.exec(g)?.[1]).filter(Boolean))]
    if (!types.length) continue
    for (const t of types) counts.byType[t] = (counts.byType[t] ?? 0) + 1
    rows.push({source: 'oasst2', context: b.context, input: b.input, goals: b.goals, source_id: ids.get(b.context + '\0' + b.input)?.source_id ?? ''})
  }
  counts.kept = rows.length
  writeFileSync(resolve(outFile), rows.map(r => JSON.stringify(r)).join('\n') + (rows.length ? '\n' : ''))
  console.log(JSON.stringify(counts))
  process.exit(0)
}
const out = resolve(args[0]), per = Number(args[args.indexOf('--per') + 1] || 60)
const sha = t => createHash('sha256').update(t, 'utf8').digest()
const heldOut = id => sha(id).readUInt32BE(0) < 0.1 * 2 ** 32
const csvFiles = folder => !existsSync(folder) ? [] : readdirSync(folder, {withFileTypes: true})
  .flatMap(e => e.isDirectory() ? csvFiles(join(folder, e.name)) : e.name.endsWith('.csv') ? [join(folder, e.name)] : [])
const held = new Set(readdirSync(datasetRoot).filter(n => /^benchmark-|^real-pending-eval$|^official-eval$/u.test(n)).flatMap(n => csvFiles(join(datasetRoot, n)))
  .flatMap(f => { const [h, ...rows] = readCsv(readFileSync(f, 'utf8')); return rows.map(r => (r[h.indexOf('input')] ?? '').trim()) }))

const messages = new Map()
for (const line of gunzipSync(readFileSync(join(datasetRoot, '../imported/_downloads/oasst2/2023-11-05_oasst2_ready.messages.jsonl.gz'))).toString().split('\n')) {
  if (!line) continue
  const m = JSON.parse(line)
  messages.set(m.message_id, {id: m.message_id, parent: m.parent_id, role: m.role, text: m.text, lang: m.lang, tree: m.message_tree_id})
}
const TOPIC = /(?:^|[.!?\n]\s*)(?:(?:oh|ok|okay|so|well|and|but|also),?\s+)?(?:by the way|btw|anyway|anyways|on another note|on a different note|speaking of|moving on|back to (?:the|my|our|your|what))\b/iu
const DECLARATION = /(?:^|[.!?]\s+)I (?:hereby |now |officially )?(?:accept|cancel|decline|confirm|approve|refuse|withdraw|quit|forgive|resign|choose|select|pick)\b/iu
const words = t => (t.match(/[\p{L}\p{N}']+/gu) ?? []).length
const oneMessage = t => t.trim().replace(/\n[ \t]*\n+/gu, '\n')

function contextOf(m) {
  const chain = []
  for (let p = messages.get(m.parent); p; p = messages.get(p.parent)) chain.unshift(p)
  const reply = chain.at(-1)?.role === 'assistant' ? chain.at(-1) : null
  const users = chain.filter(x => x.role === 'prompter').map(x => oneMessage(x.text))
  return {context: [...users, ...(reply ? ['response: ' + oneMessage(reply.text)] : [])].join('\n\n'), reply}
}

const found = {topic: [], declaration: [], answer: []}
for (const m of [...messages.values()].sort((a, b) => sha(a.id).compare(sha(b.id)))) {
  if (m.role !== 'prompter' || m.lang !== 'en' || heldOut(m.tree) || held.has(m.text.trim()) || m.text.length > 800) continue
  const {context, reply} = contextOf(m)
  const last = reply ? reply.text.trim().split(/(?<=[.!?])\s+/u).slice(-2).join(' ') : ''
  const mined = TOPIC.test(m.text) ? 'topic' : DECLARATION.test(m.text) ? 'declaration' : reply && /\?/u.test(last) && words(m.text) <= 25 ? 'answer' : null
  if (!mined || found[mined].length >= per || context.length > 6000) continue
  found[mined].push({context, input: m.text.trim(), source_id: m.id, mined})
}
const rows = Object.values(found).flat()
writeFileSync(out, rows.map(r => JSON.stringify(r)).join('\n') + '\n')
console.log(Object.fromEntries(Object.entries(found).map(([k, v]) => [k, v.length])))
