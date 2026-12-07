// The fitting data of the first-reading selector and its separation from evaluation texts.
// Fitting data: the brainVSS development messages ($SOP_NLU_LOCAL_DATA/brainvss/e1/v11/dev.inputs.jsonl, the dev set of every
// v11..v16ns build, gold label = the record's moves) that the c7 exclusion kept ($SOP_NLU_LOCAL_DATA/brainvss/first-reading/
// allowed.jsonl), and the real-segment dev set (../2026-12-04-real-segments-dev/segments.csv, judged circuits).
// Both are checked here against every text of official benchmark v3 (read.csv: NLU messages and real pieces) and the
// webmeet-dataset nlu/ messages (via the c7 exclusion), whole and sentence by sentence, and against the training texts
// of the installed model's records (train.texts.json of its build).
//   node run-scripts/2026-12-06-reranker/scope.mjs <train.texts.json> > $SOP_NLU_LOCAL_DATA/brainvss/reranker/scope.json
import {readFileSync} from 'node:fs'
import {readCsv, readJsonl} from '../../tests/benchmark/syntax/lib.mjs'
import {LOCAL_DATA, RUNS} from '../../lib/local-paths.mjs'

const squash = s => s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim()
const R = RUNS + '/2026-12-04-official-3'
const official = new Set()
for (const f of ['read.csv', 'nlu.csv', 'pieces.csv', 'labels.csv']) {
  const [h, ...rows] = readCsv(readFileSync(`${R}/${f}`, 'utf8'))
  const k = h.indexOf('text')
  for (const r of rows) if (r[k]) { official.add(squash(r[k])); for (const s of r[k].split(/(?<=[.!?])\s+|\n+/u)) if (s.split(' ').length >= 4) official.add(squash(s)) }
}
const train = new Set(JSON.parse(readFileSync(process.argv[2], 'utf8')).map(squash))
const allowed = new Set(readJsonl(LOCAL_DATA + '/brainvss/first-reading/allowed.jsonl'))
const dev = readJsonl(LOCAL_DATA + '/brainvss/e1/v11/dev.inputs.jsonl')
const [sh, ...seg] = readCsv(readFileSync(RUNS + '/2026-12-04-real-segments-dev/segments.csv', 'utf8'))
const segTexts = seg.filter(r => r.length > 1).map(r => r[sh.indexOf('text')])
const count = (texts, set) => texts.filter(t => set.has(squash(t))).length
const devAllowed = dev.filter(r => allowed.has(r.id))
const out = {
  dev: {all: dev.length, allowed: devAllowed.length, inOfficialV3: count(devAllowed.map(r => r.text), official), inTraining: count(devAllowed.map(r => r.text), train)},
  realSegmentsDev: {all: segTexts.length, inOfficialV3: count(segTexts, official), inTraining: count(segTexts, train)},
  keepDev: devAllowed.filter(r => !official.has(squash(r.text)) && !train.has(squash(r.text))).map(r => r.id),
  keepSegments: segTexts.filter(t => !official.has(squash(t)) && !train.has(squash(t))),
}
out.dev.kept = out.keepDev.length; out.realSegmentsDev.kept = out.keepSegments.length
console.error(JSON.stringify({dev: out.dev, realSegmentsDev: out.realSegmentsDev}))
console.log(JSON.stringify(out))
