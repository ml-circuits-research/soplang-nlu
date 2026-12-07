// brainVSS B3c v2: who accepted each message's label (readLabels: judge, agreement, written, plausible), by text,
// for the training weights (judged circuits weigh 3, DESIGN section 6, as rVSS d19s).
//   node strategies/brainvss/b3c/accepted-by.mjs [out.json]   (default $SOP_NLU_LOCAL_DATA/brainvss/b3c/v2/accepted-by.json)
import {writeFileSync} from 'node:fs'
import {LOCAL_DATA} from '../../../lib/local-paths.mjs'
const root = '/home/salboaie/work/sopworlds/soplang-nlu/'
const {readLabels} = await import(root + 'tests/benchmark/syntax/lib.mjs')
const out = process.argv[2] ?? LOCAL_DATA + '/brainvss/b3c/v2/accepted-by.json'
const labels = readLabels(), map = {}
for (const [text, row] of labels) map[text] = row.accepted_by
writeFileSync(out, JSON.stringify(map))
console.log(Object.keys(map).length)
