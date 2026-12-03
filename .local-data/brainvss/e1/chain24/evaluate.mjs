// Run after chain24.sh all. Preserve old item identities and judge only newly added packets.
import assert from 'node:assert/strict'
import {appendFileSync, copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync} from 'node:fs'
import {spawnSync} from 'node:child_process'
import {fileURLToPath} from 'node:url'
import {checkPacket} from '../../../../tests/benchmark/syntax/check.mjs'
import {validateSyntax} from '../../../../lib/syntax.mjs'

const folder = process.argv[2] ?? '.local-data/brainvss/e1/chain24'
// Keep the exact rubric across judging retries, including after the official writer copies live rules.
const rules = process.argv[3] && folder + '/judge-rules.md'
if (rules && !existsSync(rules)) copyFileSync(process.argv[3], rules)
const baseline = process.argv[4] ?? 'v10-ka-c6'
const baselineReader = 'brainvss-' + baseline.replaceAll('-', '') + 'gb'
const script = name => fileURLToPath(new URL(name, import.meta.url))
const official = 'eval-results/2026-11-30-official-1'
const judging = official + '/judging'
const rows = path => readFileSync(path, 'utf8').trimEnd().split('\n').filter(Boolean).map(JSON.parse)
const state = JSON.parse(readFileSync(folder + '/state.json', 'utf8'))
const reader = 'brainvss-' + state.best.replaceAll('-', '') + 'gb'
assert(state.stop_reason && state.epochs.length)
mkdirSync(folder + '/judge-calls', {recursive: true})

function run(command, args, logfile) {
    console.log(new Date().toISOString(), command, args.join(' '))
    const result = spawnSync(command, args, {stdio: ['ignore', 'pipe', 'pipe'], encoding: 'utf8',
        maxBuffer: 1 << 26, env: {...process.env, CUDA_VISIBLE_DEVICES: ''}})
    const output = (result.stdout ?? '') + (result.stderr ?? '')
    if (logfile.endsWith('.log') && existsSync(logfile)) appendFileSync(logfile, '\n' + output)
    else writeFileSync(logfile, output)
    assert.equal(result.status, 0, logfile + ': ' + (result.stderr ?? '').slice(-1000))
    return result.stdout
}
const identity = row => JSON.stringify([row.n, row.text, row.core, row.sop])
const beforePath = folder + '/items-before.jsonl'
if (!existsSync(beforePath)) copyFileSync(official + '/key/items.jsonl', beforePath)
const earlier = rows(beforePath)
const beforeNumbers = new Set(earlier.map(row => row.n))
const judge = label => {
    run('node', ['--max-old-space-size=8000', 'tests/benchmark/syntax/official/run-official.mjs',
        'judge', '--run', official, '--readers', reader, '--combine', '', '--packet', '40'],
        folder + '/judge-' + label + '.log')
    // The official packet writer copies the live rules. Record the version used by the judges.
    if (rules) copyFileSync(rules, judging + '/RULES.md')
}
judge('prepare')
const items = rows(official + '/key/items.jsonl')
const current = new Map(items.map(row => [row.n, identity(row)]))
for (const row of earlier) assert.equal(current.get(row.n), identity(row), 'Earlier item identity changed')
const packets = readdirSync(judging).map(name => /^packet-(\d+)\.jsonl$/u.exec(name)?.[1])
    .filter(Boolean).map(Number).sort((a, b) => a - b)
    .filter(k => rows(judging + '/packet-' + k + '.jsonl').some(row => !beforeNumbers.has(row.n)))
for (const k of packets) {
    const packet = rows(judging + '/packet-' + k + '.jsonl')
    assert(packet.every(row => !beforeNumbers.has(row.n)), 'New packet mixes old item identities')
}
writeFileSync(folder + '/new-packets.json', JSON.stringify({reader, earlierItems: earlier.length,
    newItems: items.length - earlier.length, packets}, null, 2) + '\n')
if (!existsSync(folder + '/counts-before-judging.json')) {
    run('node', ['.local-data/brainvss/v8als-review/extract-many.mjs', baselineReader, reader],
        folder + '/counts-before-judging.json')
}

for (let attempt = 0; attempt < 3; attempt++) {
    let missing = 0
    for (const k of packets) {
        const checked = checkPacket(judging, k)
        assert.equal(checked.problems.length, 0, JSON.stringify(checked.problems))
        if (!checked.missing.length) continue
        run('node', [script('judge-batch.mjs'), judging + '/codex/part-' + k + '.csv',
            '--mode', 'full', '--model', 'gpt-6.2-sol', '--effort', 'medium', '--rows', '40', '--calls-dir', folder + '/judge-calls',
            ...(rules ? ['--rules', rules] : [])],
            folder + '/judge-part-' + k + '-attempt-' + attempt + '.log')
    }
    judge('finalize-' + attempt)
    for (const k of packets) missing += checkPacket(judging, k).missing.length
    if (!missing) break
    assert(attempt < 2, missing + ' new rows still need valid verdicts')
}
let accepted = 0, rejected = 0
for (const k of packets) {
    const checked = checkPacket(judging, k)
    assert.equal(checked.problems.length, 0)
    assert.equal(checked.missing.length, 0)
    accepted += checked.accepted; rejected += checked.rejected
    const packet = new Map(rows(judging + '/packet-' + k + '.jsonl').map(row => [row.n, row]))
    for (const correction of rows(judging + '/corrections-' + k + '.jsonl')) {
        assert(validateSyntax(packet.get(correction.n).text, correction.sop).valid)
    }
}
const outputs = rows(official + '/readers/' + reader + '.sample.jsonl')
assert.equal(outputs.length, 1600)
for (const row of outputs) for (const sop of row.readings ?? []) assert(validateSyntax(row.text, sop).valid)
const estimate = JSON.parse(readFileSync(judging + '/estimate.json', 'utf8'))
assert.equal(estimate.settled[reader + '.sample'].toJudge, 0)
writeFileSync(folder + '/verdict-check.json', JSON.stringify({newItems: items.length - earlier.length,
    packets, accepted, rejected, missing: 0, preservedItems: earlier.length}, null, 2) + '\n')
run('node', ['.local-data/brainvss/v8als-review/extract-many.mjs', baselineReader, reader],
    folder + '/counts-after-judging.json')
copyFileSync('.local-data/brainvss/v8als-review/many-all.jsonl', folder + '/comparison.jsonl')
const scores = JSON.parse(run('node', [script('score.mjs'), folder, baseline], folder + '/scores.json'))
if (process.argv[5]) {
    const prior = JSON.parse(readFileSync(process.argv[5], 'utf8'))
    assert.deepEqual(scores[baseline], prior[baseline])
} else {
    assert.equal(scores[baseline].scores.published.accepted, 1493)
    assert.equal(scores[baseline].scores.first.accepted, 1443)
}
console.log(JSON.stringify({best: state.best, scores, judged: accepted + rejected}, null, 2))
