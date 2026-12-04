// Choose the role of a linking word kept as a key in a goal circuit, one choice from a closed list per item, with a
// cheap model (DeepSeek through Mistral Vibe by default), many items per call (docs/semantic-goal/form.md, settled case
// 23; relations.mjs beside this file makes the items).
//   node tests/benchmark/semantic-goal/classify-roles.mjs <items.jsonl> <answers.jsonl> [--part i/n] [--items 40]
//        [--model vibe:deepseek-v4-1-flash-1017] [--effort low] [--guide]
// <items.jsonl>: {id, input, goal, wire, key, value} per line. <answers.jsonl>: {id, role, model, effort} per line.
// Resumable: an item already answered is skipped. Items with no valid answer are asked again once. --guide adds a
// short guide with one example per role. Run with `< /dev/null`; at most 3 Vibe jobs at once (--part i/n).
import {appendFileSync, existsSync, mkdtempSync, readFileSync, rmSync} from 'node:fs'
import {join, resolve} from 'node:path'
import {tmpdir} from 'node:os'
import {llmCall} from '../llm-call.mjs'

export const ROLES = ['agent', 'theme', 'recipient', 'possessor', 'whole', 'location', 'time', 'source', 'destination', 'beneficiary',
  'instrument', 'manner', 'cause', 'concession', 'purpose', 'condition', 'topic', 'duration', 'frequency', 'accompanier', 'standard',
  'exception', 'property', 'unit']
const GUIDE = `agent: who does it, or who is in the state ("written by Tolkien")
theme: what it is done to, or what it is about as its object ("the difference between A and B", "a list of names", "afraid of dogs")
recipient: who receives it or is told ("give it to Ana")
possessor: whose it is ("the roof of the house", "the capital of France")
whole: the whole a part or member is taken from ("one of the actors", "two of my friends")
location: where ("in Rome", "at the station", "on the table")
time: when ("in 2020", "on Monday", "at 5 pm", "for the first time")
source: from where or from whom ("a letter from Tom")
destination: to where or into what ("translate it into French", "move to Berlin")
beneficiary: for whose benefit ("a gift for my mother", "write it for me")
instrument: with what means ("cut it with a knife", "send it by email", "via the API")
manner: in what way, as what, in which language or form ("answer in French", "write it as a poem", "with care", "like a pirate")
cause: because of what ("thanks for your help", "die of hunger")
concession: in spite of what ("while it is cheap, it is slow")
purpose: what for ("a tool for cleaning", "go for a walk")
condition: under what condition ("in case of rain")
topic: about what ("a book on history", "questions about Rome", "an essay on climate")
duration: for how long ("for three hours", "in two weeks" meaning taking that long)
frequency: how often ("twice per week")
accompanier: together with whom or what ("go with Ana", "coffee with milk")
standard: what a comparison is made against ("as tall as his father")
exception: what is left out ("everyone but Tom")
property: a describing feature of the thing ("a man of courage", "a shirt with long sleeves", "a house with a garden")
unit: the thing is measured in the unit of this wire ("8 ounces of milk", "2 cups of flour": the wire is the unit, the value is the substance)`

const args = process.argv.slice(2)
const option = (name, fallback) => { const i = args.indexOf('--' + name); return i >= 0 ? args[i + 1] : fallback }
const [itemsFile, answersFile] = args.filter((a, i) => !a.startsWith('--') && !args[i - 1]?.startsWith('--'))
if (!itemsFile || !answersFile) { console.error('Usage: node classify-roles.mjs <items.jsonl> <answers.jsonl> [--part i/n] [--items 40] [--model …] [--effort low] [--guide]'); process.exit(2) }
const model = option('model', 'vibe:deepseek-v4-1-flash-1017'), effort = option('effort', 'low'), size = Number(option('items', 40))
const guide = args.includes('--guide')
const [part, parts] = (option('part', '0/1')).split('/').map(Number)
const jsonl = f => existsSync(f) ? readFileSync(f, 'utf8').split('\n').filter(Boolean).map(l => JSON.parse(l)) : []

const head = `For each ITEM below, a goal circuit was written for the user's text, and one key of a wire is still a linking word (a preposition or conjunction such as "of", "for", "in", "with"). Choose the ROLE that the thing after the linking word plays for the wire it hangs on, by meaning in the text. Choose exactly one role from this list:
${guide ? GUIDE : ROLES.join(', ')}

Each item gives: input (the user's text), goal (the whole circuit), wire (the wire that holds the key), key (the linking word), value (the value of the key, or the wire it refers to with its things).
Answer with JSON lines only, one per item, nothing else: {"n": <item number>, "role": "<role>"}

ITEMS:
`
const show = (item, n) => JSON.stringify({n, input: item.input, goal: item.goal, wire: item.wire, key: item.key, value: item.value})

const items = jsonl(itemsFile)
const answered = new Set(jsonl(answersFile).map(a => a.id))
const todo = items.filter(i => !answered.has(i.id))
const batches = []
for (let i = 0; i < todo.length; i += size) batches.push(todo.slice(i, i + size))
const mine = batches.filter((_, k) => k % parts === part)
console.log(`${todo.length} items to classify, ${mine.length} batches in part ${part}/${parts}`)

function ask(batch) {
  const dir = mkdtempSync(join(tmpdir(), 'roles-'))
  const started = Date.now()
  try {
    const text = head + batch.map((item, n) => show(item, n + 1)).join('\n') + '\n'
    const run = llmCall(text, {model, effort, dir})
    appendFileSync(answersFile + '.log', JSON.stringify({items: batch.length, prompt: text.length, answer: run.answer.length, seconds: Math.round((Date.now() - started) / 1000), status: run.status, cost: run.cost ?? null}) + '\n')
    if (/usage limit|budget exhausted/iu.test(run.stderr)) { console.error('Usage limit reached'); process.exit(3) }
    const out = new Map()
    for (const line of run.answer.split('\n')) {
      const m = /\{[^{}]*\}/u.exec(line)
      if (!m) continue
      try { const a = JSON.parse(m[0]); const role = String(a.role ?? '').trim().toLowerCase(); if (batch[a.n - 1] && ROLES.includes(role)) out.set(a.n - 1, role) } catch {}
    }
    return out
  } finally { rmSync(dir, {recursive: true, force: true}) }
}

for (const batch of mine) {
  let pending = batch.map((item, k) => k)
  for (let attempt = 0; attempt < 2 && pending.length; attempt++) {
    const sub = pending.map(k => batch[k])
    const out = ask(sub)
    const next = []
    sub.forEach((item, k) => {
      if (out.has(k)) appendFileSync(answersFile, JSON.stringify({id: item.id, role: out.get(k), model, effort, guide}) + '\n')
      else next.push(pending[k])
    })
    pending = next
  }
  if (pending.length) console.error(`${pending.length} items without an answer in a batch`)
}
