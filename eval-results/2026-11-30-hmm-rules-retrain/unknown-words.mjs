// One-off: the share of the words of the seed-1 official sample (1,600 messages of nlu/) that an hmm-rules model does
// not know. Tokens are those of the reader itself (src/observe.mjs, with the model's compounds and spelling variants),
// looked up as the reader looks them up (symbolOf of src/routes.mjs):
//   known     the word is a symbol of the model's vocabulary (seen at least 3 times in training)
//   by stem   not in the vocabulary, read as a known word it is a form of ("transfers" as "transfer")
//   unknown   read only through one of the 16 classes for unseen words (~word, ~ing, ~ed, ~s, ~capital, ~upper, …)
// Punctuation marks and tokens read by their form on purpose (numbers, dates, clock times, codes, quoted text) are not
// words and are counted apart.
//   node unknown-words.mjs [model.json] [inputs.jsonl]
import {readFileSync} from 'node:fs'
const root = '/home/salboaie/work/sopworlds/soplang-nlu/'
const {readLegend} = await import(root + 'strategies/hmm-rules/src/legend.mjs')
const {observe, isFormShape} = await import(root + 'strategies/hmm-rules/src/observe.mjs')
const {symbolOf} = await import(root + 'strategies/hmm-rules/src/routes.mjs')
const modelFile = process.argv[2] ?? root + 'strategies/hmm-rules/model/model.json'
const inputs = process.argv[3] ?? root + '.local-data/official/2026-11-30-official-1/inputs.jsonl'
const model = JSON.parse(readFileSync(modelFile, 'utf8'))
const legend = readLegend(model.legend)
const variants = new Map(Object.entries(model.variants ?? {}))
const index = new Map(model.symbols.map((symbol, id) => [symbol, id]))
const total = {words: 0, known: 0, stem: 0, unknown: 0, marks: 0, forms: 0, messages: 0, messagesWithUnknown: 0}
const bySource = {}, types = {known: new Set(), stem: new Set(), unknown: new Set()}, unknownCounts = new Map(), classes = {}
for (const line of readFileSync(inputs, 'utf8').split('\n').filter(Boolean)) {
  const {id, text} = JSON.parse(line)
  const source = id.split('/')[1]
  const s = bySource[source] ??= {messages: 0, words: 0, known: 0, stem: 0, unknown: 0}
  let any = false
  for (const token of observe(text, legend.compounds, variants)) {
    if (token.shape === 'mark') { total.marks++; continue }
    if (isFormShape(token.shape) && !legend.places.has(token.word)) { total.forms++; continue }
    const symbol = model.symbols[symbolOf(index, legend, token)]
    const kind = index.has(token.word) ? 'known' : symbol.startsWith('~') ? 'unknown' : 'stem'
    total.words++; total[kind]++; s.words++; s[kind]++
    types[kind].add(token.word)
    if (kind === 'unknown') { any = true; unknownCounts.set(token.word, (unknownCounts.get(token.word) ?? 0) + 1); classes[symbol] = (classes[symbol] ?? 0) + 1 }
  }
  total.messages++; s.messages++
  if (any) total.messagesWithUnknown++
}
const pct = (a, b) => (100 * a / b).toFixed(1) + '%'
console.log(JSON.stringify({model: modelFile.replace(root, ''), vocabulary: model.symbols.length, trainedOn: model.trained,
  tokens: {words: total.words, marks: total.marks, readByForm: total.forms},
  words: {known: `${total.known} (${pct(total.known, total.words)})`, byStem: `${total.stem} (${pct(total.stem, total.words)})`, unknown: `${total.unknown} (${pct(total.unknown, total.words)})`},
  distinctWords: {known: types.known.size, byStem: types.stem.size, unknown: types.unknown.size, unknownShare: pct(types.unknown.size, types.known.size + types.stem.size + types.unknown.size)},
  messagesWithAnUnknownWord: `${total.messagesWithUnknown} of ${total.messages} (${pct(total.messagesWithUnknown, total.messages)})`,
  unknownByClass: classes,
  bySource: Object.fromEntries(Object.entries(bySource).map(([k, s]) => [k, `${s.messages} messages, ${s.words} words, unknown ${s.unknown} (${pct(s.unknown, s.words)}), by stem ${s.stem} (${pct(s.stem, s.words)})`])),
  mostFrequentUnknown: [...unknownCounts].sort((a, b) => b[1] - a[1]).slice(0, 40).map(([w, n]) => `${w} ${n}`).join(', ')}, null, 2))
