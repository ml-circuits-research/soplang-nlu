// Checks the worked examples: every cut covers every word once (checkCut), every attach answer names a word of another
// piece, and the examples join into valid circuits when each piece is held as a plain fragment. --prompts prints the
// two prompts for two sample texts.
//   node strategies/cut-then-read/self-test.mjs [--prompts]
import {EXAMPLES} from './examples.mjs'
import {readCut, checkCut, readAttach, attachItems, pieceText, join, cutPrompt, attachPrompt, numbered} from './core.mjs'
let bad = 0
for (const ex of EXAMPLES) {
  const pieces = readCut(ex.cut), problems = checkCut(ex.text, pieces)
  const att = readAttach(ex.attach, pieces), items = attachItems(pieces)
  if (items.some(p => !att.has(p.id)) || att.size !== ex.attach.length) problems.push('attach answers do not match the items')
  const r = join(ex.text, pieces, new Map(), att)
  if (!r.valid) problems.push('join invalid: ' + JSON.stringify(r.findings))
  if (problems.length) { bad++; console.log('BAD', ex.text, problems) }
  else console.log('ok ', pieces.map(p => `${p.id}[${pieceText(ex.text, p).text}]`).join(' '))
}
console.log(`${EXAMPLES.length - bad}/${EXAMPLES.length} examples good`)
if (process.argv.includes('--prompts')) {
  const t = ['The man who called yesterday wants a refund because the lamp broke.', 'Open the file and tell me what it says.']
  console.log(cutPrompt(t))
  console.log(attachPrompt(t.map(text => ({text, pieces: readCut(['P1 main words=1-2,6-8', 'P2 rel joint=3 words=4-5', 'P3 sub joint=9 words=10-12'])}))).slice(-1500))
}
process.exit(bad ? 1 : 0)
