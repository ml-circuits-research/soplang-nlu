// Experiment B: the decomposed, hand-held semantic-goal judge. One narrow question per call over all rows of the
// 60-row calibration set (eval-results/2026-12-04-semantic-goal-rules-and-deepseek/judges-60/p60.jsonl, Codex verdicts
// in p60-codex-new.jsonl, rules of commit 0e8c08d). Each question has a short command and worked examples (invented
// sentences); the model answers one letter per item and this script decides whether the goal breaks a rule.
//   node scripts/goal-handheld.mjs <question|all> [rows per call = 20] [effort = low] [--model=...]
// questions: plural (a bare plural needs quantity), known (a thing with the/my/this needs a query wire), lost (a word
//            of the input whose meaning is in no goal)
import {writeFileSync, mkdirSync} from 'node:fs'
import {join} from 'node:path'
const model = (process.argv.find(a => a.startsWith('--model=')) ?? '--model=vibe:deepseek-v4-1-flash-1017').slice(8)
import {here, loadJsonl, ask, pool, chunk, spent} from './lib.mjs'
import {parseGoalCircuit as parseCircuit} from '../../../lib/semantic-goal.mjs'

const [which = 'all', per = '20', effort = 'low'] = process.argv.slice(2).filter(a => !a.startsWith('--'))
const suffix = model.startsWith('vibe:') ? '' : '-' + model.replace(/:/gu, '-')
const src = join(here, '../2026-12-04-semantic-goal-rules-and-deepseek/judges-60')
export const goalRows = loadJsonl(join(src, 'p60.jsonl')).map((r, i) => ({...r, n: i + 1}))
const NOT_THING = new Set(['name', 'text', 'property', 'most', 'more', 'tense', 'aspect', 'modality', 'polarity', 'quantity', 'minimum', 'maximum', 'given', 'depends', 'either'])

// the things of each goal: a wire's concept (with its type and whether it carries quantity) or a plain word in a role
function thingsOf(sop) {
  const wires = parseCircuit(sop), out = []
  for (const w of wires) for (const [key, raw] of w.slots) {
    if (!raw.startsWith('"') || NOT_THING.has(key)) continue
    const word = JSON.parse(raw)
    if (key === 'concept') {
      const q = w.slots.find(s => s[0] === 'quantity')?.[1]
      out.push({word, plain: false, type: w.type.split('.')[1], quantity: q ?? null, desc: `"${word}" has its own wire, type ${w.type.split('.')[1]}${q ? ', quantity=' + q : ', no quantity'}`})
    } else out.push({word, plain: true, type: null, quantity: null, desc: `"${word}" plain word as ${key}= (no wire, no quantity, no type)`})
  }
  return out
}

const Q = {}
Q.plural = {
  command: `For each item, a thing from a formalisation of the message. Find that thing in the message and say how it is written there. Answer with one letter:
P = plural with no number word ("dogs", "the books", "my friends", "pies")
Q = with a number or quantity word ("3 dogs", "many books", "every day", "all pies", "some water")
S = singular ("a dog", "the book", "my friend")
X = not a thing in the message (a verb, an adjective, a name of a person or place, a mass word like "water" or "money" with no quantity word)`,
  examples: `message: Tom ate 3 burgers and some pies, and his sisters ate the cake.
1.T1 "burger" ...  ->  1.T1 Q
1.T2 "pie" ...  ->  1.T2 Q
1.T3 "sister" ...  ->  1.T3 P
1.T4 "cake" ...  ->  1.T4 S
1.T5 "eat" ...  ->  1.T5 X
message: Write songs about rain for my kids.
2.T1 "song" ...  ->  2.T1 P
2.T2 "rain" ...  ->  2.T2 X
2.T3 "kid" ...  ->  2.T3 P
message: Every student brought two pencils and paper.
3.T1 "student" ...  ->  3.T1 Q
3.T2 "pencil" ...  ->  3.T2 Q
3.T3 "paper" ...  ->  3.T3 X`,
  wrong: (t, a) => a === 'P' ? (t.plain || !t.quantity) : a === 'S' ? (!t.plain && t.quantity === 'several') : false,
}
Q.known = {
  command: `For each item, a thing from a formalisation of the message. Find that thing in the message and say how it is introduced there. Answer with one letter:
K = a known thing: with "the", "my", "your", "our", "his", "her", "its", "their", "this", "that", "these", "those", or with a possessive ("Tom's car": "car" is known)
N = a new or general thing: with "a", "an", "some", a number, "every", "any", or with no word before it
X = not a thing in the message (a verb, an adjective, a name, a word that is not there)
If the thing is said several times, judge the place where the formalisation most likely took it from; when unsure, judge its first mention.`,
  examples: `message: My brother sold the old car and bought a bike.
1.T1 "brother" ...  ->  1.T1 K
1.T2 "car" ...  ->  1.T2 K
1.T3 "bike" ...  ->  1.T3 N
1.T4 "sell" ...  ->  1.T4 X
message: Summarize these reviews in three sentences.
2.T1 "review" ...  ->  2.T1 K
2.T2 "sentence" ...  ->  2.T2 N
message: How many fish are in Lisa's lake this season?
3.T1 "fish" ...  ->  3.T1 N
3.T2 "lake" ...  ->  3.T2 K
3.T3 "season" ...  ->  3.T3 K
message: Give tips for students.
4.T1 "tip" ...  ->  4.T1 N
4.T2 "student" ...  ->  4.T2 N`,
  // a known thing must not stay a plain word or an info wire (the type of a thing a request must deliver may be task)
  wrong: (t, a) => a === 'K' && (t.plain || t.type === 'info'),
}
Q.lost = {
  command: `For each item, a word of the message that does not appear as a value in the formalisation of the message (its goals are listed). Say whether its meaning is kept. Answer with one letter:
G = a grammar word or a filler that carries no content here (an article, an auxiliary, "please", "can you", "just" as a filler, "there" in "there is", "it" in "it is time")
K = its meaning is kept in another form: a base form or a synonym ("ate" kept as "eat"), a standard value (tense, quantity, a number, polarity=negative, modality, focus, certainty, degree, user, assistant, asked), a role, a name, a wire it refers to
L = its meaning is lost: no goal says it
Look at the goals before you answer L or K.`,
  examples: `message: I didn't buy two red apples yesterday.
goals: @g1 info concept="buy" tense=past polarity=negative agent=user theme=$i1 time="yesterday" / @i1 info concept="apple" quantity=2
1.W1 "did"  ->  1.W1 G
1.W2 "n't"  ->  1.W2 K
1.W3 "two"  ->  1.W3 K
1.W4 "red"  ->  1.W4 L
1.W5 "I"  ->  1.W5 K
message: Can you please also tell me the price of the cheapest flight to Rome?
goals: @g1 query concept="price" theme=$q1 / @q1 query concept="flight" most="cheap" destination="Rome"
2.W1 "Can"  ->  2.W1 G
2.W2 "please"  ->  2.W2 G
2.W3 "also"  ->  2.W3 L
2.W4 "cheapest"  ->  2.W4 K
2.W5 "tell"  ->  2.W5 K
message: Maybe the meeting moves to Monday.
goals: @g1 info concept="move" tense=present theme=$q1 destination="monday" / @q1 query concept="meeting"
3.W1 "Maybe"  ->  3.W1 L`,
  wrong: (t, a) => a === 'L',
}
const FUNCTION = new Set(('a an the this that these those it its i me my mine we us our you your he him his she her they them their there here ' +
  'is are was were be been being am do does did have has had will would can could shall should may might must ' +
  'and or but so if then than as of to in on at by for with from into about over under after before up down out off ' +
  'not no what which who whom whose where when why how please').split(' '))
const compact = g => g.replace(/semantic-goal\./gu, '').split('\n').join(' / ')

function items(q, r) {
  const goals = r.goals.map(g => ({sop: g, things: thingsOf(g)}))
  if (q === 'lost') {
    const bag = r.goals.flatMap(g => [...g.matchAll(/"([^"]*)"/gu)].map(m => m[1].toLowerCase())).join(' ')
    const seen = new Set(), out = []
    for (const w of r.input.match(/[\p{L}][\p{L}'’]*/gu) ?? []) {
      const lw = w.toLowerCase().replace(/['’].*$/u, '')
      if (FUNCTION.has(lw) || seen.has(lw)) continue
      seen.add(lw)
      if (bag.includes(lw.slice(0, Math.max(3, Math.min(5, lw.length - 2))))) continue
      out.push({label: 'W' + (out.length + 1), line: `"${w}"`, goals: goals.map((_, k) => k)})
    }
    return {head: `goals: ${r.goals.map(compact).join('\n       ')}`, items: out.slice(0, 40)}
  }
  const uniq = new Map()
  goals.forEach((g, k) => g.things.forEach(t => { const key = t.desc; if (!uniq.has(key)) uniq.set(key, {t, goals: new Set()}); uniq.get(key).goals.add(k) }))
  return {head: '', items: [...uniq.values()].map((u, i) => ({label: 'T' + (i + 1), line: u.t.desc, t: u.t, goals: [...u.goals]}))}
}

const prompt = (q, batch) => `You check one thing in each item. Read the instructions and the worked examples, then answer the items.

INSTRUCTIONS
${Q[q].command}

WORKED EXAMPLES (input lines, then "->" and the expected answer line)
${Q[q].examples}

ANSWER FORMAT
One line per item, in order, nothing else: <n>.<label> <letter>
Do not explain. Do not skip items. Do not use tools.

ITEMS
${batch.map(({r, it}) => `message: ${r.input.slice(0, 3000)}\n${it.head ? it.head + '\n' : ''}${it.items.map(x => `${r.n}.${x.label} ${x.line}`).join('\n')}`).join('\n')}
`

async function run(q) {
  const method = `goal-${q}${effort === 'low' ? '' : '-' + effort}${suffix}`
  const prepared = goalRows.map(r => ({r, it: items(q, r)})).filter(x => x.it.items.length)
  const batches = chunk(prepared, Number(per))
  const answers = await pool(batches.map((b, k) => () => ask(method, `batch-${k + 1}`, prompt(q, b), {effort, model})), model.startsWith('vibe:') ? 4 : 1)
  const results = {}
  for (const r of goalRows) results[r.n] = {flags: [], goalFlags: r.goals.map(() => 0), missing: 0, asked: 0}
  batches.forEach((b, k) => {
    const got = new Map()
    for (const line of answers[k].split('\n')) { const x = /^\s*[-*`]*\s*(\d+)\.([A-Z]+\d*)\s*[:\-]?\s*(?:->\s*)?([A-Z])\b/u.exec(line); if (x) got.set(`${x[1]}.${x[2]}`, x[3]) }
    for (const {r, it} of b) for (const x of it.items) {
      results[r.n].asked++
      const a = got.get(`${r.n}.${x.label}`)
      if (!a) { results[r.n].missing++; continue }
      if (Q[q].wrong(x.t ?? {}, a)) {
        results[r.n].flags.push({item: x.label, line: x.line, why: a})
        if (q !== 'lost') for (const g of x.goals) results[r.n].goalFlags[g]++
      }
    }
  })
  mkdirSync(join(here, 'results'), {recursive: true})
  writeFileSync(join(here, 'results', method + '.json'), JSON.stringify(results, null, 1))
  const vals = Object.values(results)
  console.log(method, `items ${vals.reduce((s, x) => s + x.asked, 0)}, unanswered ${vals.reduce((s, x) => s + x.missing, 0)}, rows flagged ${vals.filter(x => x.flags.length).length}`, `DeepSeek spent $${spent().dollars.toFixed(2)}`)
}
if (process.argv[1]?.endsWith('goal-handheld.mjs')) for (const q of which === 'all' ? Object.keys(Q) : which.split(',')) await run(q)
