// Run from the repository root after make-distill22s.sh.
import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
import {createReadStream, readFileSync, readdirSync} from 'node:fs'
import {join} from 'node:path'
import {createInterface} from 'node:readline'
import {gunzipSync} from 'node:zlib'
import {readerInput, wordsOf} from '../snap-6caec66/lib/syntax.mjs'
import {squash} from '../snap-6caec66/strategies/rvss/eval/common.mjs'
import {messagesOf, readCsv} from '../snap-6caec66/strategies/rvss/data/run-spacy.mjs'

const rvss = '.local-data/rvss', model = join(rvss, 'model'), dataset = join(rvss, 'at-d22/dataset')
const e1 = '.local-data/brainvss/e1'
const git = (...args) => execFileSync('git', ['-C', dataset, ...args], {encoding: 'utf8'})
async function* rows(file) {
    for await (const line of createInterface({input: createReadStream(file), crlfDelay: Infinity})) {
        if (line) yield JSON.parse(line)
    }
}
const key = o => o.file + '#' + o.row
const changed = new Map()
for (const file of git('diff', '--name-only', 'aacf6d843^', 'aacf6d843', '--', 'syntactic').trim().split('\n')) {
    const before = readCsv(git('show', 'aacf6d843^:' + file))
    const after = readCsv(readFileSync(join(dataset, file), 'utf8'))
    assert.equal(before.length, after.length)
    for (let i = 1; i < after.length; i++) {
        const [text, sop] = after[i]
        assert.equal(text, before[i][0])
        if (sop !== before[i][1]) changed.set(file.slice('syntactic/'.length) + '#' + i, text)
    }
}
const changedText = new Set(changed.values())
const held = new Set(messagesOf(join(dataset, 'nlu')).map(o => squash(o.text)))
function addDocumentText(value) {
    if (!value || typeof value !== 'object') return
    for (const [k, v] of Object.entries(value)) {
        if (k === 'text' && typeof v === 'string') {
            held.add(squash(v))
            for (const s of v.split(/(?<=[.!?])\s+|\n+/u)) if (s.trim()) held.add(squash(s))
        } else addDocumentText(v)
    }
}
const nlu = join(dataset, 'nlu')
for (const file of readdirSync(nlu, {recursive: true}).filter(f => f.endsWith('.jsonl'))) {
    for await (const doc of rows(join(nlu, file))) addDocumentText(doc)
}
const fresh = JSON.parse(gunzipSync(readFileSync(join(e1, 'snap-6caec66/eval-results/2026-11-28-syntax-benchmark-fresh-f/sample.json.gz'))))
for (const {text} of fresh) held.add(squash(text))
for await (const {text} of rows(join(e1, 'dev.jsonl'))) held.add(squash(text))
for (const split of ['dev', 'fresh-f']) {
    for await (const row of rows(join(e1, 'v9', split + '.inputs.jsonl'))) {
        assert(!changedText.has(row.text))
        assert.deepEqual(readerInput(row.text), {words: row.words, gaps: row.gaps})
    }
}

const oldChanged = new Map()
async function* originalRows() {
    for await (const row of rows(join(model, 'distill21s.jsonl'))) {
        if (changed.has(key(row))) oldChanged.set(key(row), row)
        else yield row
    }
}
const old = originalRows()
const examples = {}, updated = [], added = [], updatedRows = new Map()
let total = 0, changedGaps = 0, retained = 0
const byNewFolder = {}
function checkPair(prev, row, index) {
    const {gaps, moves, ...other} = row
    const {gaps: oldGaps, moves: oldMoves, ...oldOther} = prev
    assert.deepEqual(other, oldOther)
    retained++
    if (JSON.stringify(gaps) !== JSON.stringify(oldGaps)) {
        changedGaps++
        if (!examples.abbreviation && oldGaps.some((g, i) => g === '.' && gaps[i] === '')) {
            examples.abbreviation = {index, row}
        }
    }
    if (changed.has(key(row))) {
        if (JSON.stringify(moves) !== JSON.stringify(oldMoves)) updated.push(key(row))
        const prevPlace = oldMoves.filter(m => m.op === 'place')
        const place = moves.filter(m => m.op === 'place')
        for (let i = 0; i < row.words.length; i++) {
            const w = row.words[i].toLowerCase()
            if (['um', 'uh'].includes(w) && place[i]?.key === 'discourse' && prevPlace[i]?.key !== 'discourse') {
                if (!examples[w] || row.text.length < examples[w].row.text.length) examples[w] = {index, row}
            }
        }
    } else assert.deepEqual(moves, oldMoves)
}

for await (const row of rows(join(model, 'distill22s.jsonl'))) {
    const index = total++
    assert.equal(row.split, 'train')
    assert(!held.has(squash(row.text)), key(row))
    assert.deepEqual(readerInput(row.text), {words: row.words, gaps: row.gaps}, key(row))
    if (row.text === 'c. n. n.') examples.cnn = {index, row}
    if (!examples.clock && /\d\s*:\s+\d|\d\s+:\s*\d/.test(row.text)) {
        const ws = wordsOf(row.text)
        if (ws.some((w, i) => i > 0 && row.gaps[i] === '' &&
            row.text.slice(ws[i - 1].end, w.start).trim() === ':')) examples.clock = {index, row}
    }
    const folder = /^general\/(banking77-train|massive-train)\//.exec(row.file)?.[1]
    if (folder) {
        assert.equal(row.accepted_by, 'codex')
        assert.equal(row.area, 'general')
        byNewFolder[folder] = (byNewFolder[folder] ?? 0) + 1
        if (folder === 'banking77-train' && /\btop up\b/i.test(row.text)) {
            if (!examples.topup1) examples.topup1 = {index, row}
            else examples.topup2 ??= {index, row}
        }
    } else if (changed.has(key(row))) updatedRows.set(key(row), {index, row})
    else checkPair((await old.next()).value, row, index)
}
assert((await old.next()).done)
for (const [id, {index, row}] of updatedRows) {
    if (!oldChanged.has(id)) { added.push(id); continue }
    checkPair(oldChanged.get(id), row, index)
    oldChanged.delete(id)
}
for (const type of ['topup1', 'topup2', 'um', 'uh', 'clock', 'abbreviation', 'cnn']) assert(examples[type], type)
assert.deepEqual(readerInput('Meet at 10: 30 am').gaps, ['', '', '', '', '', ''])
assert.deepEqual(examples.cnn.row.gaps, ['', '', '', '.'])
console.log(JSON.stringify({total, retained, changedGaps, changedPrimaryLabels: changed.size, updatedMoves: updated.length,
    addedAfterRelabel: added, lostAfterRelabel: [...oldChanged.keys()], byNewFolder,
    examples: Object.fromEntries(Object.entries(examples).map(([name, {index, row}]) => [name, {
        index, source: key(row), text: row.text, words: row.words, gaps: row.gaps,
        keys: row.moves.filter(m => m.op === 'place').map(m => m.key)
    }]))}, null, 2))
