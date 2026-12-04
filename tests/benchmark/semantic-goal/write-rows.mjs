// Turn hand-written goals into dataset rows (the CSV of webmeet-dataset/semantic-goal) and check them.
//   node tests/benchmark/semantic-goal/write-rows.mjs <written.sop> <sample.jsonl> <out.csv> [--only <key>] [--judge <rows.jsonl>]
// <written.sop> (or several files, separated by commas) holds one block per row, headed by "=== <key>" (the row's key in sample.jsonl: the first 16 hex digits
// of the SHA-256 of context + "\0" + input). A block lists the wires of the row once, with ids unique in the block:
//   - a wire whose id is g followed by a number is a goal; the goals become goal1 … goalN in the order written;
//   - every other wire is a thing; a goal may also stand as a thing of another goal (an attachment, for example);
//   - text=«start…end» in an attachment is the passage of the input (or the context) from the first occurrence of
//     "start" to the end of the first occurrence of "end" after it, copied exactly (\n in start or end is a line
//     break); text=«*» is the whole input.
// Each goal's circuit is written as docs/semantic-goal/goals.md asks: the goal as @g1, then its things, then each goal it
// names in `given` and `depends` with its things and without its own links. Ids are renamed (goals g1, g2 …; things by
// type: i info, q query, t task, c constraint, a attachment, e expressive) and keys are put in schema order.
// Every row is checked with validateGoals; the findings are printed. Lines starting with # are comments.
import {readFileSync, writeFileSync} from 'node:fs'
import {goalSchema, parseGoalCircuit, validateGoals, checkForm} from '../../../lib/semantic-goal.mjs'
import {csvCell} from '../syntax/lib.mjs'

const LINKS = new Set(['given', 'depends'])
const LETTER = {info: 'i', query: 'q', task: 't', constraint: 'c', attachment: 'a', expressive: 'e'}
const isGoal = id => /^g\d+$/u.test(id)
const rankOf = key => { const i = goalSchema.order.indexOf(key); return i < 0 ? 1e6 : i }

/** {key: [line]} from the written file. */
export function readWritten(source) {
  const blocks = new Map()
  let key = null
  for (const line of source.split('\n')) {
    const head = /^===\s+(\S+)/u.exec(line)
    if (head) { key = head[1]; if (blocks.has(key)) throw Error(`Row ${key} written twice`); blocks.set(key, []); continue }
    if (key && line.trim() && !line.trimStart().startsWith('#')) blocks.get(key).push(line.trim())
  }
  return blocks
}

/** Replace text=«start…end» by the exact passage, as a quoted value. */
function fillTexts(line, row) {
  return line.replace(/text=«([^»]*)»/gu, (_, spec) => {
    let passage
    if (spec === '*') passage = row.input.trim()
    else {
      const [start, end] = spec.replaceAll('\\n', '\n').split('…')
      for (const where of [row.input, row.context]) {
        const from = where.indexOf(start)
        if (from < 0) continue
        if (end === undefined) { passage = start; break }
        const to = where.indexOf(end, from + start.length)
        if (to < 0) continue
        passage = where.slice(from, to + end.length)
        break
      }
      if (passage === undefined) throw Error(`Attachment passage not found: «${spec.slice(0, 60)}»`)
    }
    return 'text=' + JSON.stringify(passage)
  })
}

/** The goal circuits of one block: [sop]. */
export function circuitsOf(lines, row) {
  const wires = parseGoalCircuit(lines.map(line => fillTexts(line, row)).join('\n'))
  const byId = new Map(wires.map(w => [w.id, w]))
  for (const w of wires) for (const [, raw] of w.slots) if (raw.startsWith('$') && !byId.has(raw.slice(1))) throw Error(`$${raw.slice(1)} is not a wire of the block`)
  const things = id => {   // the wire and every wire reached through non-link references, in breadth-first order
    const seen = [], queue = [id]
    while (queue.length) {
      const next = queue.shift()
      if (seen.includes(next)) continue
      seen.push(next)
      for (const [key, raw] of byId.get(next).slots) if (raw.startsWith('$') && !LINKS.has(key)) queue.push(raw.slice(1))
    }
    return seen
  }
  return wires.filter(w => isGoal(w.id)).map(goal => {
    const own = things(goal.id)
    const linked = goal.slots.filter(([key]) => LINKS.has(key)).map(([, raw]) => raw.slice(1))
    const order = [...own]
    for (const id of linked) for (const t of things(id)) if (!order.includes(t)) order.push(t)
    const name = new Map([[goal.id, 'g1']]), counters = {}
    let next = 2
    for (const id of linked) if (!name.has(id)) name.set(id, 'g' + next++)
    for (const id of order) if (!name.has(id)) {
      const letter = LETTER[byId.get(id).type.split('.').at(-1)] ?? 'w'
      counters[letter] = (counters[letter] ?? 0) + 1
      name.set(id, letter + counters[letter])
    }
    return order.map(id => {
      const w = byId.get(id)
      const slots = w.slots.filter(([key]) => id === goal.id || !LINKS.has(key))
        .map(([key, raw], i) => [key, raw.startsWith('$') ? '$' + name.get(raw.slice(1)) : raw, i])
        .sort((a, b) => rankOf(a[0]) - rankOf(b[0]) || a[2] - b[2])
      return ['@' + name.get(id) + ' ' + w.type, ...slots.map(([key, raw]) => key + '=' + raw)].join(' ')
    }).join('\n')
  })
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const args = process.argv.slice(2), named = {}, files = []
  for (let i = 0; i < args.length; i++) { if (args[i].startsWith('--')) named[args[i].slice(2)] = args[++i]; else files.push(args[i]) }
  const [writtenFile, sampleFile, outFile] = files
  const sample = readFileSync(sampleFile, 'utf8').split('\n').filter(Boolean).map(l => JSON.parse(l))
  const written = readWritten(writtenFile.split(',').map(f => readFileSync(f, 'utf8')).join('\n'))
  const rows = [], problems = []
  let accepted = 0, goals = 0
  for (const row of sample) {
    if (named.only && row.key !== named.only) continue
    if (!written.has(row.key)) continue
    let circuits
    try { circuits = circuitsOf(written.get(row.key), row) } catch (e) { problems.push(`${row.key}: ${e.message}`); continue }
    goals += circuits.length
    const {valid, findings} = validateGoals({context: row.context, input: row.input, goals: circuits})
    if (valid) accepted++
    else problems.push(`${row.key} (${row.input.slice(0, 50).replace(/\s+/gu, ' ')}): ` + findings.map(f => `${f.check}/${f.code}${f.goal !== undefined ? ' g' + (f.goal + 1) : ''}${f.wire ? ' @' + f.wire : ''}${f.key ? ' ' + f.key : ''}${f.word ?? f.value ? ' "' + (f.word ?? f.value) + '"' : ''}`).join('; '))
    rows.push({row, circuits})
  }
  if (outFile && !named.only) {
    const width = Math.max(1, ...rows.map(r => r.circuits.length))
    const header = ['context', 'input', ...Array.from({length: width}, (_, i) => 'goal' + (i + 1))]
    const lines = [header, ...rows.map(({row, circuits}) => [row.context, row.input, ...Array.from({length: width}, (_, i) => circuits[i] ?? '')])]
    writeFileSync(outFile, lines.map(cells => cells.map(csvCell).join(',')).join('\n') + '\n')
  }
  // --judge <file>: the rows as judge.mjs reads them ({context, input, goals}).
  if (named.judge) writeFileSync(named.judge, rows.map(({row, circuits}) => JSON.stringify({context: row.context, input: row.input, goals: circuits})).join('\n') + '\n')
  if (named.only) for (const {circuits} of rows) console.log(circuits.map((c, i) => `-- goal ${i + 1}\n${c}`).join('\n'))
  console.log(problems.join('\n'))
  console.log(`${rows.length} rows written (${goals} goals); the checker accepts ${accepted}; ${sample.length - rows.length - problems.filter(p => !p.includes('(')).length} rows of the sample not written yet`)
}
