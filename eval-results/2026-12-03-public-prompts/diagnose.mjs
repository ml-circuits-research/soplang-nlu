// Join four independent reader captures by exact prompt digest, checking the archived error.
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {readFileSync, writeFileSync} from 'node:fs'
import {readerInput, wordsOf} from '../../lib/syntax.mjs'
const file = name => new URL(name, import.meta.url)
const load = path => readFileSync(path, 'utf8').trimEnd().split('\n').map(JSON.parse)
const inputs = process.argv.slice(2)
if (inputs.length !== 4) throw Error('Expected before-greedy, before-three, after-greedy and after-three JSONL paths')
const captures = inputs.map(path => {
  const rows = load(path)
  const map = new Map(rows.map(r => [r.key, {count: r.count ?? r.readings.length, error: r.error}]))
  assert.equal(map.size, rows.length, 'duplicate capture')
  return map
})
const diagnoses = []
for (const row of load(file('prompts.jsonl')).filter(r => r.upstream)) {
  const {key, pool, text} = row
  const results = captures.map(c => c.get(key))
  assert.ok(results.every(Boolean), key)
  const [before1, before3, after1, after3] = results
  assert.equal(before1.count, 0)
  assert.equal(createHash('sha256').update(before1.error).digest('hex'), row.upstream.errorDigest)
  for (const {count, error} of results) {
    assert.ok(count >= 0 && count <= 3)
    assert.equal(Boolean(error), !count)
    assert.doesNotMatch(error ?? '', /timed out|worker exited|another request/i)
  }
  const words = wordsOf(text).length
  const flags = {
    newline: /[\n\r]/u.test(text),
    labelGapsChanged: JSON.stringify(readerInput(text)) !== JSON.stringify(readerInput(text.replace(/[\n\r]/gu, ' '))),
    quotation: /"[^"]+"|“[^”]+”|(?:^|\s)'[^'\n]+'(?=\W|$)/u.test(text),
    markdownMarkers: /```|\*|^\s*[-+]\s+/mu.test(text),
    over100Words: words > 100
  }
  diagnoses.push({key, pool, id:row.id, turn:row.turn, words, flags, before1, before3, after1, after3})
}
assert.equal(diagnoses.length, 36)
writeFileSync(file('diagnostics.jsonl'), diagnoses.map(r => JSON.stringify(r) + '\n').join(''))
const stages = ['before1','before3','after1','after3']
const count = filter => stages.map(stage => diagnoses.filter(r => filter(r, stage)).length)
const errors = new Set(diagnoses.flatMap(r => stages.map(stage => r[stage].error)).filter(Boolean))
const lines = ['# Installed brainVSS replay', '',
  'Each column covers the same 36 exact prompts. A multi-reading failure carries the error exposed by the public API. The candidate count and literal error for each call are in [diagnostics.jsonl](diagnostics.jsonl).', '',
  '| Public API outcome | Before · greedy | Before · up to 3 | After · greedy | After · up to 3 |',
  '| --- | ---: | ---: | ---: | ---: |']
for (const error of [...errors].sort()) lines.push('| `' + error + '` | ' + count((r,s) => r[s].error === error).join(' | ') + ' |')
lines.push('| **No reading** | ' + count((r,s) => !r[s].count).join(' | ') + ' |',
  '| One or more readings | ' + count((r,s) => r[s].count > 0).join(' | ') + ' |', '',
  '## Input features', '',
  'The rows overlap. Quotation requires paired straight or curly double quotes or a whitespace-delimited single-quoted span. Markdown indicators are literal backticks in a fence, an asterisk, or a line beginning with a hyphen or plus bullet. Length uses the library word tokenizer. The before/after runs isolate the labelled-line change on the same text and model. The other feature counts describe co-occurrence.', '',
  '| Feature | Prompts | Before · up to 3 missing | After · greedy missing | After · up to 3 missing |',
  '| --- | ---: | ---: | ---: | ---: |')
for (const [flag, label] of [['newline','Physical newline'],['labelGapsChanged','Recognized labelled lines'],
    ['quotation','Quotation'],['markdownMarkers','Markdown indicators'],['over100Words','Over 100 words']]) {
  const rs = diagnoses.filter(r => r.flags[flag])
  lines.push('| ' + [label, rs.length, ...stages.slice(1).map(s => rs.filter(r => !r[s].count).length)].join(' | ') + ' |')
}
writeFileSync(file('diagnostics.md'), lines.join('\n') + '\n')
