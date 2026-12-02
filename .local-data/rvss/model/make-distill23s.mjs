// Postprocess the frozen rVSS exports in v9 order. All input labels came from syntactic/.
import {execFileSync} from 'node:child_process'
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {createReadStream, readFileSync, openSync, writeSync, closeSync, renameSync} from 'node:fs'
import {createInterface} from 'node:readline'
import {join, resolve} from 'node:path'

const root = process.cwd()
const model = resolve(root, '.local-data/rvss/model')
const work = resolve(root, '.local-data/rvss/at-d23')
const e1 = resolve(root, '.local-data/brainvss/e1')
const {readerInput} = await import(join(process.env.SNAP, 'lib/syntax.mjs'))
async function* rows(file) {
    const input = createReadStream(file)
    for await (const line of createInterface({input, crlfDelay: Infinity})) {
        if (line) yield JSON.parse(line)
    }
}
const emit = (fd, row) => writeSync(fd, JSON.stringify(row) + '\n')
const trainFolders = ['nvbench-train', 'banking77-train', 'massive-train', 'gaps-2026-12-02']
const folderOf = file => file.startsWith('general/') ? file.split('/')[1] : ''

async function joinExports() {
    const path = join(model, 'distill23s.jsonl')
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
    for (const name of ['stations', 'stations-fresh-f', 'stations-d20', 'stations-d21', 'stations-d22']) {
        for await (const row of rows(join(model, name + '.jsonl'))) have.add(row.key)
    }
    const out = openSync(join(work, 'station-inputs.jsonl'), 'w')
    let added = 0
    for await (const row of rows(join(model, 'distill23s.jsonl'))) {
        const key = row.words.join('\u0001')
        if (have.has(key)) continue
        have.add(key)
        emit(out, {text: row.text})
        added++
    }
    closeSync(out)
    console.log(JSON.stringify({newStationKeys: added}))
}

const {readCsv, normalForm} = await import(join(process.env.SNAP, 'tests/benchmark/syntax/lib.mjs'))
const {derive, replay} = await import(join(process.env.SNAP, 'strategies/rvss/hierarchy-checks/v2/oracle2.mjs'))

function changedLabels() {
    const dataset = join(work, 'dataset')
    const old = '7bf6f7dd0d3f32023a0b79393fe4ac1a8af9d172'
    const git = (...args) => execFileSync('git', ['-C', dataset, ...args], {encoding: 'utf8', maxBuffer: 64 << 20})
    const paths = git('diff', '--name-only', '--diff-filter=M', old, 'HEAD', '--', 'syntactic').trim().split('\n')
    const out = openSync(join(work, 'changed-labels.jsonl'), 'w')
    let count = 0
    for (const path of paths.filter(p => p.endsWith('.csv'))) {
        const before = readCsv(git('show', old + ':' + path))
        const after = readCsv(readFileSync(join(dataset, path), 'utf8'))
        assert.equal(before.length, after.length)
        for (let i = 1; i < before.length; i++) {
            const [text, sop] = after[i]
            assert.equal(text, before[i][0])
            if (sop === before[i][1]) continue
            emit(out, {id: path.slice('syntactic/'.length) + '#' + i, text, before: before[i][1], sop})
            count++
        }
    }
    closeSync(out)
    console.log(JSON.stringify({primaryLabelsChanged: count}))
}

async function refreshEval() {
    const changed = new Map()
    for await (const r of rows(join(work, 'changed-labels.jsonl'))) changed.set(r.text, r)

    // Preserve the locked text list and update gold only after replaying the old target.
    for (const [name, src] of [['dev', join(e1, 'dev.jsonl')], ['fresh-f', join(e1, '../b1/fresh-f.jsonl')]]) {
        const path = join(e1, 'v10', name + '.inputs.jsonl')
        const out = openSync(path + '.partial', 'w')
        let kept = 0, changedGaps = 0, changedGold = 0
        for await (const row of rows(src)) {
            const {words, gaps} = readerInput(row.text)
            assert.deepEqual(words, row.words)
            if (JSON.stringify(row.gaps) !== JSON.stringify(gaps)) changedGaps++
            const edit = changed.get(row.text)
            if (edit) {
                assert.equal(normalForm(row.text, replay(row.text, row.moves)).core, normalForm(row.text, edit.before).core)
                const target = normalForm(row.text, edit.sop)
                row.moves = derive(row.text, target.sop, {late: true}).moves
                assert.equal(normalForm(row.text, replay(row.text, row.moves)).core, target.core)
                changedGold++
            }
            emit(out, {...row, words, gaps})
            kept++
        }
        closeSync(out)
        renameSync(path + '.partial', path)
        console.log(JSON.stringify({name, kept, changedGaps, changedGold}))
    }
}

switch (process.argv[2]) {
    case 'join': await joinExports(); break
    case 'stations': await stationInputs(); break
    case 'changes': changedLabels(); break
    case 'eval': await refreshEval(); break
    default: throw Error('Expected join, stations, changes or eval')
}
