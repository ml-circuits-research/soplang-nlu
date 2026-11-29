// brainVSS B2: a candidate circuit's grouping, replayed: every line {text, sop, ...} of a jsonl gets the words, the marks
// between them, and the moves oracle2.mjs derives from the circuit in its normal form (as rVSS's sets and B1's
// measurement set are made), or moves null with the reason (a circuit that is not valid, or that has no derivation).
//   node strategies/brainvss/b2/to-moves.mjs <in.jsonl> <out.jsonl>
import {createReadStream, createWriteStream} from 'node:fs'
import {createInterface} from 'node:readline'
import {join} from 'node:path'
const root = '/home/salboaie/work/sopworlds/soplang-nlu/'
const {normalForm} = await import(root + 'tests/benchmark/syntax/lib.mjs')
const {derive, replay, Fail} = await import(join(root, 'strategies/rvss/hierarchy-checks/v2/oracle2.mjs'))
const {coreOf, wordsOf, validateSyntax} = await import(root + 'lib/syntax.mjs')
const [inFile, outFile] = process.argv.slice(2)
const out = createWriteStream(outFile); const count = {}
const note = k => { count[k] = (count[k] ?? 0) + 1 }
for await (const line of createInterface({input: createReadStream(inFile)})) {
  if (!line.trim()) continue
  const o = JSON.parse(line)
  const ws = wordsOf(o.text); let prev = 0; const gaps = []
  for (const w of ws) { gaps.push(o.text.slice(prev, w.start).replace(/\s+/gu, '')); prev = w.end }
  gaps.push(o.text.slice(prev).replace(/\s+/gu, ''))
  let moves = null, why = null
  if (!o.sop || !validateSyntax(o.text, o.sop).valid) why = 'invalid'
  else {
    const sop = normalForm(o.text, o.sop)?.sop ?? o.sop
    try {
      const d = derive(o.text, sop, {late: true})
      let same = false
      try { same = coreOf(o.text, replay(o.text, d.moves)) === coreOf(o.text, sop) } catch { same = false }
      if (same) moves = d.moves; else why = 'replay differs'
    } catch (error) { why = 'no derivation: ' + (error instanceof Fail ? error.message : 'error') }
  }
  note(why ?? 'derived')
  out.write(JSON.stringify({...o, words: ws.map(w => w.text), gaps, moves, why}) + '\n')
}
out.end(); console.log(JSON.stringify(count))
