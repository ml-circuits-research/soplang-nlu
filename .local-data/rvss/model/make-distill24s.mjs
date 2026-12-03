// Postprocess the frozen rVSS exports in v10 order. All input labels came from syntactic/.
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {createReadStream, readFileSync, openSync, writeSync, closeSync, renameSync} from 'node:fs'
import {createInterface} from 'node:readline'
import {join, resolve} from 'node:path'

const root = process.cwd()
const model = resolve(root, '.local-data/rvss/model')
const work = resolve(root, '.local-data/rvss/at-d24')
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
    const path = join(model, 'distill24s.jsonl')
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
    for (const name of ['stations', 'stations-fresh-f', 'stations-d20', 'stations-d21', 'stations-d22', 'stations-d23']) {
        for await (const row of rows(join(model, name + '.jsonl'))) have.add(row.key)
    }
    const out = openSync(join(work, 'station-inputs.jsonl'), 'w')
    let added = 0
    for await (const row of rows(join(model, 'distill24s.jsonl'))) {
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

const {csvFilesOf} = await import(join(process.env.SNAP, 'strategies/rvss/data/run-spacy.mjs'))
const stripFlag = sop => sop.replace(/"(?:[^"\\]|\\.)*"|[ \t]+attachment=ambiguous(?=\s|$)/gu,
    token => token.startsWith('"') ? token : '')

async function targets() {
    const evalRows = new Map()
    for (const split of ['dev', 'fresh-f']) {
        for await (const row of rows(join(e1, 'v10', split + '.inputs.jsonl'))) {
            assert(!evalRows.has(row.id))
            evalRows.set(row.id, {row, split})
        }
    }
    const baseline = join(work, 'before/syntactic')
    const current = join(work, 'dataset/syntactic')
    const files = csvFilesOf(current)
    assert.deepEqual(files, csvFilesOf(baseline))
    const log = {repairedPrimary: 0, eval: {}}
    const repairs = openSync(join(work, 'repaired-primary.jsonl'), 'w')
    for (const file of files) {
        const old = readCsv(readFileSync(join(baseline, file), 'utf8'))
        const now = readCsv(readFileSync(join(current, file), 'utf8'))
        assert.equal(old.length, now.length)
        for (let i = 1; i < now.length; i++) {
            const [text, sop] = now[i]
            assert.equal(text, old[i][0])
            const id = file + '#' + i
            const repaired = sop !== stripFlag(old[i][1])
            if (repaired) {
                emit(repairs, {id, text, sop})
                log.repairedPrimary++
            }
            const item = evalRows.get(id)
            if (item) {
                assert.equal(item.row.text, text)
                item.before = old[i][1]
                item.after = sop
            }
        }
    }
    closeSync(repairs)
    for (const split of ['dev', 'fresh-f']) {
        const path = join(e1, 'v11', split + '.inputs.jsonl')
        const out = openSync(path + '.partial', 'w')
        const count = log.eval[split] = {kept: 0, repairedGold: 0, flagOnlyGold: 0, independentReadings: []}
        for (const item of evalRows.values()) {
            if (item.split !== split) continue
            const {row, before, after} = item
            assert(after, row.id)
            assert.deepEqual(readerInput(row.text), {words: row.words, gaps: row.gaps})
            const core = sop => normalForm(row.text, sop).core
            const repaired = stripFlag(before) !== after
            const flagged = row.moves.some(m => m.atoms?.some(([key]) => key === 'attachment'))
            if (repaired || flagged) {
                // Some locked targets are independent readings of the same message.
                // Keep their chosen start when the only change is flag removal.
                const gold = stripFlag(replay(row.text, row.moves))
                const matchesPrimary = repaired && core(gold) === core(stripFlag(before))
                if (repaired && !matchesPrimary) count.independentReadings.push(row.id)
                const target = normalForm(row.text, matchesPrimary ? after : gold)
                if (matchesPrimary) {
                    row.moves = derive(row.text, target.sop, {late: true}).moves
                    count.repairedGold++
                } else if (flagged) {
                    for (const m of row.moves) if (m.atoms) m.atoms = m.atoms.filter(([k]) => k !== 'attachment')
                    count.flagOnlyGold++
                }
                assert.equal(core(replay(row.text, row.moves)), target.core, row.id)
            }
            assert(!row.moves.some(m => m.atoms?.some(([key]) => key === 'attachment')), row.id)
            emit(out, row)
            count.kept++
        }
        closeSync(out)
        renameSync(path + '.partial', path)
    }
    console.log(JSON.stringify(log))
}

switch (process.argv[2]) {
    case 'join': await joinExports(); break
    case 'stations': await stationInputs(); break
    case 'targets': await targets(); break
    default: throw Error('Expected join, stations or targets')
}
