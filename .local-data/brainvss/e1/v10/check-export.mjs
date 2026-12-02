// Compare the pinned exports by source row. Also verify input, provenance and held-out exclusions.
import assert from 'node:assert/strict'
import {createReadStream, readFileSync, readdirSync} from 'node:fs'
import {createInterface} from 'node:readline'
import {join} from 'node:path'
import {gunzipSync} from 'node:zlib'
import {readerInput} from '../snap-1f0a0b3/lib/syntax.mjs'
import {messagesOf} from '../snap-1f0a0b3/strategies/rvss/data/run-spacy.mjs'
import {squash} from '../snap-1f0a0b3/strategies/rvss/eval/common.mjs'

const work = '.local-data/rvss/at-d23', model = '.local-data/rvss/model'
const e1 = '.local-data/brainvss/e1', nlu = join(work, 'dataset/nlu')
async function* rows(path) {
    for await (const line of createInterface({input: createReadStream(path), crlfDelay: Infinity})) {
        if (line) yield JSON.parse(line)
    }
}
const held = new Set(messagesOf(nlu).map(r => squash(r.text)))
function addDocument(v) {
    if (!v || typeof v !== 'object') return
    for (const [key, value] of Object.entries(v)) {
        if (key === 'text' && typeof value === 'string') {
            held.add(squash(value))
            for (const s of value.split(/(?<=[.!?])\s+|\n+/u)) if (s.trim()) held.add(squash(s))
        } else addDocument(value)
    }
}
for (const f of readdirSync(nlu, {recursive: true}).filter(f => f.endsWith('.jsonl'))) {
    for await (const r of rows(join(nlu, f))) addDocument(r)
}
for (const r of JSON.parse(gunzipSync(readFileSync(join(e1,
    'snap-1f0a0b3/eval-results/2026-11-28-syntax-benchmark-fresh-f/sample.json.gz'))))) held.add(squash(r.text))
for (const split of ['fresh-f', 'dev']) {
    const oldEval = rows(join(e1, 'v9', split + '.inputs.jsonl'))
    for await (const row of rows(join(e1, 'v10', split + '.inputs.jsonl'))) {
        const previous = (await oldEval.next()).value
        assert.equal(previous.id, row.id)
        assert.equal(previous.text, row.text)
        assert.deepEqual(readerInput(row.text), {words: row.words, gaps: row.gaps})
        held.add(squash(row.text))
    }
    assert((await oldEval.next()).done)
}
const changed = new Set(), oldChanged = new Map(), key = row => row.file + '#' + row.row
for await (const c of rows(join(work, 'changed-labels.jsonl'))) changed.add(c.id)
async function* unchangedV9() {
    for await (const row of rows(join(model, 'distill22s.jsonl'))) {
        if (changed.has(key(row))) oldChanged.set(key(row), row)
        else yield row
    }
}
const previous = unchangedV9(), changedNew = new Map(), examples = {}, seenGaps = new Set()
let total = 0, preserved = 0, changedMoves = 0, gainedAfterRelabel = 0
const isGap = r => r.file.startsWith('general/gaps-2026-12-02/')
function sample(name, index, row) {
    examples[name] = {index, source: key(row), text: row.text, words: row.words, gaps: row.gaps,
        keys: row.moves.filter(m => m.op === 'place').map(m => m.key)}
}
for await (const row of rows(join(model, 'distill23s.jsonl'))) {
    const index = total++
    assert.equal(row.split, 'train')
    assert(!held.has(squash(row.text)), key(row))
    assert.deepEqual(readerInput(row.text), {words: row.words, gaps: row.gaps})
    if (isGap(row)) {
        assert.equal(row.area, 'general')
        assert.equal(row.accepted_by, 'codex')
        assert(!seenGaps.has(squash(row.text)))
        seenGaps.add(squash(row.text))
        if (!examples['gap-first']) sample('gap-first', index, row)
        sample('gap-last', index, row)
    } else if (changed.has(key(row))) {
        changedNew.set(key(row), {index, row})
    } else {
        assert.deepEqual((await previous.next()).value, row, key(row))
        preserved++
    }
}
assert((await previous.next()).done)
for (const [id, {row, index}] of changedNew) {
    const prev = oldChanged.get(id)
    if (!prev) { gainedAfterRelabel++; continue }
    const {moves, ...rest} = row, {moves: oldMoves, ...oldRest} = prev
    assert.deepEqual(rest, oldRest)
    if (JSON.stringify(moves) !== JSON.stringify(oldMoves)) {
        changedMoves++
        if (!examples['relabelled']) sample('relabelled', index, row)
    }
    oldChanged.delete(id)
}
assert(seenGaps.size > 0 && changedMoves > 0)
console.log(JSON.stringify({total, unchangedLabelRows: preserved, heldOutMatches: 0, changedMoves,
    gainedAfterRelabel, lostAfterRelabel: [...oldChanged.keys()], gapRows: seenGaps.size, examples}, null, 2))
