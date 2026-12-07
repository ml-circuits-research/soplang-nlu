// brainVSS dist (distributional word vectors): the words of every message of webmeet-dataset/syntax/train, one message
// per line, words joined by one space, cut by the project's cutter (wordsOf, lib/syntax.mjs), case as typed.
// Only the `text` column is read (no label). Files are read one at a time and the lines are written through a stream.
// Left out: the texts of E1's dev split (dev.jsonl) and of fresh f (fresh-f-inputs.jsonl), compared up to case and
// spaces, so that a vector never comes from a message the probes or the final measures are tested on.
//   node strategies/brainvss/dist/tokens.mjs            -> $SOP_NLU_LOCAL_DATA/brainvss/dist/tokens.txt, tokens.count.json
import {readFileSync, readdirSync, createWriteStream, writeFileSync, mkdirSync} from 'node:fs'
import {once} from 'node:events'
import {LOCAL_DATA} from '../../../lib/local-paths.mjs'
const root = new URL('../../../', import.meta.url).pathname
const {wordsOf} = await import(root + 'lib/syntax.mjs')
const {messagesOfCsv} = await import(root + 'tests/benchmark/syntax/lib.mjs')
const src = root + '../webmeet-dataset/syntax/train/', out = LOCAL_DATA + '/brainvss/dist/'
mkdirSync(out, {recursive: true})
const norm = t => t.toLowerCase().split(/\s+/u).filter(Boolean).join(' ')
const held = new Set()
for (const f of [LOCAL_DATA + '/brainvss/e1/dev.jsonl', LOCAL_DATA + '/rvss/model/fresh-f-inputs.jsonl'])
  for (const l of readFileSync(root + f, 'utf8').split('\n')) if (l) held.add(norm(JSON.parse(l).text))
const files = readdirSync(src, {recursive: true}).filter(f => f.endsWith('.csv')).sort()
const w = createWriteStream(out + 'tokens.txt')
const count = {files: 0, messages: 0, 'left out (dev split or fresh f text)': 0, 'no word': 0, written: 0, words: 0, areas: {}}
for (const f of files) {
  count.files++
  let buf = ''
  for (const {text} of messagesOfCsv(readFileSync(src + f, 'utf8'))) {
    count.messages++
    if (held.has(norm(text))) { count['left out (dev split or fresh f text)']++; continue }
    const ws = wordsOf(text).map(x => x.text)
    if (!ws.length) { count['no word']++; continue }
    buf += ws.join(' ') + '\n'; count.written++; count.words += ws.length
    const area = f.split('/')[0]; count.areas[area] = (count.areas[area] || 0) + 1
  }
  if (!w.write(buf)) await once(w, 'drain')
}
w.end(); await once(w, 'finish')
writeFileSync(out + 'tokens.count.json', JSON.stringify(count, null, 1))
console.log(JSON.stringify(count))
