// Run extract-many for both readers first. Use its official per-circuit levels and preserve reading order.
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {GOAL_LEVELS, normalForm} from '../../../../tests/benchmark/syntax/lib.mjs'
const local = '.local-data/official/2026-11-30-official-1'
const rows = p => readFileSync(p, 'utf8').trimEnd().split('\n').map(JSON.parse)
const folder = process.argv[2] ?? '.local-data/brainvss/e1/chain24'
const sample = rows(process.argv[2] ? folder + '/comparison.jsonl' : '.local-data/brainvss/v8als-review/many-all.jsonl')
assert.equal(sample.length, 1600)
const state = JSON.parse(readFileSync(folder + '/state.json', 'utf8'))
const best = state.best
assert(best && state.epochs.some(row => row.run === best))
const reader = 'brainvss-' + best.replaceAll('-', '') + 'gb'
const result = {}, paired = {}
for (const r of ['brainvss-v10kac6gb', reader]) {
    const model = r === 'brainvss-v10kac6gb' ? 'v10-ka-c6' : best
    const greedy = new Map(rows(local + '/' + model + '-n-outputs.jsonl').map(x => [x.id, x]))
    const scores = {}
    function count(method, levels) {
        const c = scores[method] ??= {accepted: 0, rejected: 0, waiting: 0, noReading: 0, L9: 0, L10: 0, L8: 0}
        const best = ['L9','L10','L8'].find(g => levels.includes(g))
        if (best) { c.accepted++; c[best]++ }
        else if (!levels.length) c.noReading++
        else if (levels.includes('waiting')) c.waiting++
        else c.rejected++
    }
    const widths = [0,0,0,0]
    for (const row of sample) {
        const all = row[r].all, levels = all.map(x => x.level)
        assert(all.length <= 3)
        assert(!levels.includes('waiting'), row.id)
        widths[all.length]++
        count('published', levels)
        count('first', levels.slice(0,1))
        const raw = greedy.get(row.id)
        assert.equal(raw.text, row.text)
        if (raw.sop) assert.equal(normalForm(row.text, raw.sop).core, normalForm(row.text, all[0].sop).core)
        count('greedy', raw.sop ? levels.slice(0,1) : [])
        const flags = paired[row.id] ??= []
        flags.push([levels.some(l => GOAL_LEVELS.includes(l)), GOAL_LEVELS.includes(levels[0])])
    }
    result[model] = {scores, widths}
}
for (const [i, name] of ['published', 'first'].entries()) {
    const flags = Object.values(paired)
    result[name + 'Changes'] = {gained: flags.filter(([a,b]) => !a[i] && b[i]).length,
        lost: flags.filter(([a,b]) => a[i] && !b[i]).length}
}
console.log(JSON.stringify(result,null,2))
