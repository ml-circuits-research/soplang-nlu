// Compare the pinned exports by source row. Also verify input, provenance and held-out exclusions.
import assert from 'node:assert/strict'
import {createReadStream, readFileSync, readdirSync} from 'node:fs'
import {createInterface} from 'node:readline'
import {join} from 'node:path'
import {gunzipSync} from 'node:zlib'
import {readerInput} from '../snap-f634bbd/lib/syntax.mjs'
import {messagesOf} from '../snap-f634bbd/strategies/rvss/data/run-spacy.mjs'
import {squash} from '../snap-f634bbd/strategies/rvss/eval/common.mjs'
import {replay} from '../snap-f634bbd/strategies/rvss/hierarchy-checks/v2/oracle2.mjs'
import {normalForm} from '../snap-f634bbd/tests/benchmark/syntax/lib.mjs'

const work = '.local-data/rvss/at-d24', model = '.local-data/rvss/model'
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
    'snap-f634bbd/eval-results/2026-11-28-syntax-benchmark-fresh-f/sample.json.gz'))))) held.add(squash(r.text))
for (const split of ['fresh-f', 'dev']) {
    const oldEval = rows(join(e1, 'v10', split + '.inputs.jsonl'))
    for await (const row of rows(join(e1, 'v11', split + '.inputs.jsonl'))) {
        const previous = (await oldEval.next()).value
        assert.equal(previous.id, row.id)
        assert.equal(previous.text, row.text)
        assert.deepEqual(readerInput(row.text), {words: row.words, gaps: row.gaps})
        held.add(squash(row.text))
    }
    assert((await oldEval.next()).done)
}
// For v10 rows outside the convention repairs, removing the flag accounts for
// the whole label delta. Repaired rows must replay to the new dataset primary.
const repaired = new Map()
for await (const r of rows(join(work, 'repaired-primary.jsonl'))) repaired.set(r.id, r)
const key = row => row.file + '#' + row.row
const oldRepaired = new Map(), newRepaired = new Map()
async function* unchangedV10() {
    let unchanged = 0
    for await (const row of rows(join(model, 'distill23s.jsonl'))) {
        if (repaired.has(key(row))) {
            const {moves, ...metadata} = row
            oldRepaired.set(key(row), {unchangedBefore: unchanged, metadata})
        } else {
            unchanged++
            yield row
        }
    }
}
const previous = unchangedV10(), examples = {}
let total = 0, unchanged = 0, flagRows = 0
for await (const row of rows(join(model, 'distill24s.jsonl'))) {
    const id = key(row)
    assert.equal(row.split, 'train')
    assert(!held.has(squash(row.text)), id)
    assert.deepEqual(readerInput(row.text), {words: row.words, gaps: row.gaps})
    assert(!row.moves.some(m => m.atoms?.some(([key]) => key === 'attachment')), id)
    const edit = repaired.get(id)
    if (edit) {
        assert.equal(row.text, edit.text)
        assert.equal(normalForm(row.text, replay(row.text, row.moves)).core, normalForm(row.text, edit.sop).core, id)
        const {moves, ...metadata} = row
        assert(!newRepaired.has(id), id)
        newRepaired.set(id, {unchangedBefore: unchanged, metadata})
        const name = /^(?:hi|hello|hey)\s+assistant\b/iu.test(row.text) ? 'greeting' : 'name'
        if (!examples[name]) examples[name] = {index: total, source: id, text: row.text, words: row.words,
            gaps: row.gaps, keys: row.moves.filter(m => m.op === 'place').map(m => m.key)}
    } else {
        const old = (await previous.next()).value
        assert(old && key(old) === id, id)
        const {moves: oldMoves, ...oldRest} = old
        const {moves, ...rest} = row
        assert.deepEqual(rest, oldRest, id)
        let hadFlag = false
        for (const m of oldMoves) {
            if (m.atoms?.some(([key]) => key === 'attachment')) {
                m.atoms = m.atoms.filter(([key]) => key !== 'attachment')
                hadFlag = true
            }
        }
        if (hadFlag) flagRows++
        if (JSON.stringify(moves) !== JSON.stringify(oldMoves)) {
            assert(hadFlag, id)
            const core = ms => normalForm(row.text, replay(row.text, ms)).core
            assert.equal(core(moves), core(oldMoves), id)
        }
        unchanged++
    }
    total++
}
assert((await previous.next()).done)
const oldCommon = [...oldRepaired].filter(([id]) => newRepaired.has(id))
const newCommon = [...newRepaired].filter(([id]) => oldRepaired.has(id))
assert.deepEqual(newCommon, oldCommon, 'Repaired examples must retain their order and metadata')
const repairedExports = newRepaired.size
const gained = [...newRepaired.keys()].filter(id => !oldRepaired.has(id))
const lost = [...oldRepaired.keys()].filter(id => !newRepaired.has(id))
assert(repairedExports > 0 && flagRows > 0 && examples.greeting && examples.name)
console.log(JSON.stringify({total, unchangedOutsideFlag: unchanged, flagRows, repairedPrimary: repaired.size,
    repairedExports, gained, lost, heldOutMatches: 0, trainAttachmentAtoms: 0, examples}, null, 2))
