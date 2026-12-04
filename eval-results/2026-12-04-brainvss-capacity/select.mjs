// Capacity diagnosis, step 0: the judged real pieces whose verdict accepts a circuit (L8-L10), as one moves.mjs part
// (evaluation only: these texts are never trained on). Sources: the real-segments dev set and the official benchmark v3
// pieces' verdicts. One circuit per text (the first accepted verdict, highest grade first). Run from the soplang-nlu root.
//   node select.mjs <out part folder>
import {mkdirSync, readFileSync, writeFileSync} from 'node:fs'
import {join, resolve} from 'node:path'
import {gzipSync} from 'node:zlib'
const out = resolve(process.argv[2]), snap = process.env.SNAP
const {normalForm} = await import(join(snap, 'tests/benchmark/syntax/lib.mjs'))
const stripFlag = sop => sop.replace(/"(?:[^"\\]|\\.)*"|[ \t]+attachment=ambiguous(?=\s|$)/gu, t => t.startsWith('"') ? t : '')
const srcs = [['real-segments-dev', 'eval-results/2026-12-04-real-segments-dev/verdicts.jsonl'],
              ['v3-pieces', 'eval-results/2026-12-04-official-3/judging/verdicts.jsonl']]
const rank = {L10: 0, L9: 1, L8: 2}
const best = new Map(), count = {kept: 0, bySet: {}, dropped: {}}
for (const [set, f] of srcs) for (const l of readFileSync(f, 'utf8').split('\n')) {
    if (!l) continue
    const v = JSON.parse(l)
    if (!(v.grade in rank) || !v.sop) continue
    const o = best.get(v.text)
    if (!o || rank[v.grade] < rank[o.grade]) best.set(v.text, {...v, set})
}
const lines = []
for (const v of best.values()) {
    const sop = stripFlag(v.sop)
    let core = null
    try { core = normalForm(v.text, sop)?.core ?? null } catch {}
    if (!core) { count.dropped['fails validateSyntax'] = (count.dropped['fails validateSyntax'] ?? 0) + 1; continue }
    lines.push({text: v.text, file: v.set, row: lines.length + 1, area: 'general/real-segments', split: 'eval', sop, origin: v.set, accepted_by: v.grade, source: v.set})
    count.bySet[v.set] = (count.bySet[v.set] ?? 0) + 1; count.kept++
}
mkdirSync(out, {recursive: true})
const gz = rows => gzipSync(Buffer.from(rows.map(l => JSON.stringify(l) + '\n').join('')))
writeFileSync(join(out, 'distill.jsonl.gz'), gz(lines))
writeFileSync(join(out, 'mixed.jsonl.gz'), gzipSync(Buffer.alloc(0)))
writeFileSync(join(out, 'select.json'), JSON.stringify(count, null, 1) + '\n')
console.log(JSON.stringify(count))
