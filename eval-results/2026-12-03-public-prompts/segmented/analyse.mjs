// Reproduce the baseline reason totals, sentence/item agreement and paired whole-turn scores.
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {resolve, sep} from 'node:path'
import {pathToFileURL} from 'node:url'
import {readerInput, wordsOf, validateSyntax, parseCircuit} from '../../../lib/syntax.mjs'
import {subCircuit} from '../../../tests/benchmark/syntax/longtext/gold-cuts.mjs'
import {normalForm} from '../../../tests/benchmark/syntax/lib.mjs'
import {readingId} from '../pack.mjs'

const load = path => readFileSync(new URL(path, import.meta.url), 'utf8').trim().split('\n').map(JSON.parse)
const replayDirectory = process.env.PUBLIC_REPLAY_DIR ? pathToFileURL(resolve(process.env.PUBLIC_REPLAY_DIR) + sep) : new URL('./', import.meta.url)
const prompts = load('../prompts.jsonl'), readers = ['brainvss', 'spacy', 'rvss']
const oldGrades = new Map(load('../verdicts.jsonl').map(v => [v.n, v.grade]))
const reasons = new Map(load('rejection-classes.jsonl').map(v => [v.n, v.category]))
const rejected = [...oldGrades].filter(([, grade]) => grade !== 'L8').map(([n]) => n)
assert.deepEqual(new Set(rejected), new Set(reasons.keys()))
const totals = values => values.reduce((c, v) => { c[v] = (c[v] ?? 0) + 1; return c }, {})
console.log('Distinct rejected circuits:', totals([...reasons.values()]))

const identity = new Map()
function results(directory, grades) {
  const byReader = {}
  for (const name of readers) {
    const rows = load(new URL(name + '.jsonl', directory))
    const keyed = new Map(rows.map(r => [r.key, r]))
    assert.equal(rows.length, 807)
    assert.equal(keyed.size, rows.length)
    byReader[name] = new Map(prompts.map(({key, text}) => {
      const {readings, error} = keyed.get(key)
      assert.equal(!readings.length, Boolean(error))
      const ids = readings.map(sop => {
        const n = readingId(key, text, sop)
        const previous = identity.get(n)
        if (!previous) identity.set(n, {key, sop})
        else {
          assert.equal(previous.key, key, 'prompt ID collision')
          if (previous.sop !== sop) assert.equal(normalForm(text, previous.sop).core, normalForm(text, sop).core, 'circuit ID collision')
        }
        return n
      })
      assert.equal(new Set(ids).size, ids.length)
      assert.ok(ids.every(n => grades.has(n)), 'unjudged reading')
      return [key, {ids, readings, goal: ids.some(n => grades.get(n) === 'L8')}]
    }))
  }
  return byReader
}

function roles(text, sop) {
  const result = []
  const wires = new Map(parseCircuit(sop).map(w => [w.id, w]))
  for (const {wire, key, first, last} of validateSyntax(text, sop).placements) {
    const w = wires.get(wire)
    const role = w.type + '.' + key + (key === 'verb' ? '.' + w.slots.find(([k]) => k === 'form')[1] : '')
    for (let i = first; i <= last; i++) result[i] = role
  }
  return result
}

function agreement(cases) {
  const counts = {}, multiFailures = []
  let totalWords = 0, sameRoles = 0
  for (const {key, text} of prompts) {
    const b = cases.brainvss.get(key), s = cases.spacy.get(key)
    const candidates = [s.readings[0], b.readings[0]]
    const {segments} = readerInput(text, {segments: true})
    const role = candidates.map(c => c && roles(text, c))
    let first = 0, diff = 0, roleDiff = 0
    for (const {start, end} of segments) {
      const part = text.slice(start, end)
      const stop = first + wordsOf(part).length
      let status = 'missing reader'
      if (candidates.every(Boolean)) {
        const local = candidates.map(c => subCircuit(text, c, first, stop))
        const cores = local.map(c => c && normalForm(part, c)?.core)
        // A local nominal may be owned by a clause outside the segment. Its extraction
        // cannot independently pass the whole-circuit contract.
        status = !cores.every(Boolean) ? 'coupled or incomplete' : cores[0] === cores[1] ? 'same core' : 'different core'
        let same = true
        for (let i = first; i < stop; i++) {
          totalWords++
          if (role[0][i] === role[1][i]) sameRoles++
          else same = false
        }
        if (!same) roleDiff++
      }
      if (status !== 'same core') diff++
      counts[status] = (counts[status] ?? 0) + 1
      first = stop
    }
    assert.equal(first, wordsOf(text).length, key)
    if (segments.length > 1 && !s.goal && !b.goal && candidates.every(Boolean)) multiFailures.push([segments.length, diff, roleDiff])
  }
  console.log('First-reading segment outcomes:', counts, 'Matching word roles:', sameRoles, '/', totalWords)
  console.log('Multi-segment turns rejected for both readers with both readings:', multiFailures.length)
  for (const [i, metric] of ['core', 'word roles'].entries()) {
    console.log(metric, 'nonmatching segments per turn:', totals(multiFailures.map(row => {
      const d = row[i + 1]
      return d === 0 ? 'zero' : d === 1 ? 'one' : d === row[0] ? 'all (2+)' : 'some (2+)'
    })))
  }
}

const old = results(new URL('../', import.meta.url), oldGrades)
for (const name of readers) console.log(name, 'baseline rejected readings:', totals([...old[name].values()].flatMap(r => r.ids.map(n => reasons.get(n)).filter(Boolean))))
agreement(old)

if (!process.argv.includes('--baseline')) {
  const latest = load(new URL('verdicts.jsonl', replayDirectory))
  const grades = new Map(oldGrades)
  for (const {n, grade} of latest) {
    assert.ok(!grades.has(n), 'rejudged or duplicate ID')
    assert.match(grade, /^L[1-68]$/u)
    grades.set(n, grade)
  }
  const replay = results(replayDirectory, grades)
  const ids = new Set(readers.flatMap(name => [...replay[name].values()].flatMap(r => r.ids)))
  assert.deepEqual(new Set([...ids].filter(n => !oldGrades.has(n))), new Set(latest.map(v => v.n)))
  console.log('Distinct readings:', ids.size, 'new:', latest.length, 'reused:', ids.size - latest.length)
  const unchangedInputs = prompts.filter(({text}) => {
    const {segments} = readerInput(text, {segments: true})
    return segments.length === 1 && segments[0].start === segments[0].body && !segments[0].literal
  })
  for (const name of readers) {
    const same = unchangedInputs.filter(({key}) => JSON.stringify(old[name].get(key).ids) === JSON.stringify(replay[name].get(key).ids))
    console.log(name, 'unchanged input, identical ranked cores:', same.length, '/', unchangedInputs.length)
    for (const pool of ['all', ...new Set(prompts.map(p => p.pool))]) {
      let won = 0, lost = 0, goal = 0, first = 0, missing = 0
      for (const {key} of prompts.filter(p => pool === 'all' || pool === p.pool)) {
        const r = replay[name].get(key), was = old[name].get(key).goal
        won += Number(r.goal && !was); lost += Number(!r.goal && was); goal += Number(r.goal)
        first += Number(grades.get(r.ids[0]) === 'L8'); missing += Number(!r.ids.length)
      }
      console.log(name, pool, {goal, won, lost, first, missing})
    }
  }
  agreement(replay)
}
