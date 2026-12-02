// Postprocess the frozen rVSS exports in v8 order. All input labels came from syntactic/.
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {createReadStream, openSync, writeSync, closeSync, renameSync} from 'node:fs'
import {createInterface} from 'node:readline'
import {join, resolve} from 'node:path'

const root = process.cwd()
const model = resolve(root, '.local-data/rvss/model')
const work = resolve(root, '.local-data/rvss/at-d22')
const e1 = resolve(root, '.local-data/brainvss/e1')
const {readerInput} = await import(join(process.env.SNAP, 'lib/syntax.mjs'))
async function* rows(file) {
    const input = createReadStream(file)
    for await (const line of createInterface({input, crlfDelay: Infinity})) {
        if (line) yield JSON.parse(line)
    }
}
const emit = (fd, row) => writeSync(fd, JSON.stringify(row) + '\n')
const trainFolders = ['nvbench-train', 'banking77-train', 'massive-train']
const folderOf = file => file.startsWith('general/') ? file.split('/')[1] : ''

async function joinExports() {
    const path = join(model, 'distill22s.jsonl')
    const out = openSync(path + '.partial', 'w')
    const seen = new Set()
    const append = new Map(trainFolders.map(folder => [folder, []]))
    const counts = {base: 0, ePicksSkipped: 0, appended: {}}
    for (const part of ['a', 'b', 'c', 'p', 'e']) {
        for await (const row of rows(join(work, part, 'export.jsonl'))) {
            assert.equal(row.split, 'train')
            if (part === 'e' && row.origin === 'pick') {
                const hash = createHash('sha1').update('d20\0' + row.text).digest().readUInt32BE()
                if (hash >= 2 ** 30) { counts.ePicksSkipped++; continue }
            }
            row.accepted_by = row.origin
            if (row.file.startsWith('general/')) row.area = 'general'
            const group = append.get(folderOf(row.file))
            if (group) { group.push(row); continue }
            seen.add(row.text)
            emit(out, row)
            counts.base++
        }
    }
    // d20 kept repeated source rows. d21 appended the new folder in CSV and row
    // order, keeping the first derivable occurrence whose exact text was new.
    for (const [folder, group] of append) {
        const count = counts.appended[folder] = {derived: group.length, duplicate: 0, kept: 0}
        group.sort((a, b) => a.file < b.file ? -1 : a.file > b.file ? 1 : a.row - b.row)
        for (const row of group) {
            assert.equal(row.origin, 'codex')
            if (seen.has(row.text)) { count.duplicate++; continue }
            seen.add(row.text)
            emit(out, row)
            count.kept++
        }
    }
    closeSync(out)
    renameSync(path + '.partial', path)
    console.log(JSON.stringify(counts))
}

async function stationInputs() {
    const have = new Set()
    for (const name of ['stations', 'stations-fresh-f', 'stations-d20', 'stations-d21']) {
        for await (const row of rows(join(model, name + '.jsonl'))) have.add(row.key)
    }
    const out = openSync(join(work, 'station-inputs.jsonl'), 'w')
    let added = 0
    for await (const row of rows(join(model, 'distill22s.jsonl'))) {
        const key = row.words.join('\u0001')
        if (have.has(key)) continue
        have.add(key)
        emit(out, {text: row.text})
        added++
    }
    closeSync(out)
    console.log(JSON.stringify({newStationKeys: added}))
}

async function refreshEval() {
    // The aacf6d843 primary-label diff has no texts in either locked eval set.
    // Preserve the archived gold and its ordering. Change only reader input.
    for (const [name, src] of [['dev', join(e1, 'dev.jsonl')], ['fresh-f', join(e1, '../b1/fresh-f.jsonl')]]) {
        const path = join(e1, 'v9', name + '.inputs.jsonl')
        const out = openSync(path + '.partial', 'w')
        let kept = 0, changedGaps = 0
        for await (const row of rows(src)) {
            const {words, gaps} = readerInput(row.text)
            assert.deepEqual(words, row.words)
            if (JSON.stringify(row.gaps) !== JSON.stringify(gaps)) changedGaps++
            emit(out, {...row, words, gaps})
            kept++
        }
        closeSync(out)
        renameSync(path + '.partial', path)
        console.log(JSON.stringify({name, kept, changedGaps}))
    }
}

switch (process.argv[2]) {
    case 'join': await joinExports(); break
    case 'stations': await stationInputs(); break
    case 'eval': await refreshEval(); break
    default: throw Error('Expected join, stations or eval')
}
