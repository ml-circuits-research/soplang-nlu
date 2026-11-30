// Checks by exact text that no text of webmeet-dataset/nlu/ (the held-out benchmark pool) is in the training text of
// a station model, and the same for the texts of the official run's work folder.
//   node check-overlap.mjs <training text folder> [<official run folder>] > overlap.json
// Training text: read exactly as strategies/hmm-rules/train.mjs reads it (src/corpus.mjs readMessages).
// nlu texts: the `text` column of every CSV, the `text` of every jsonl line, and every paragraph of documents.jsonl.
// Also counted, for information: the same after lower-casing and collapsing white space, and sentences of 6 words or
// more of the nlu texts that are also a sentence of a training text (a cut of the same source in both).
import {readFileSync, readdirSync, statSync, existsSync} from 'node:fs'
import {join, resolve} from 'node:path'
const root = '/home/salboaie/work/sopworlds/'
const {readMessages} = await import(root + 'soplang-nlu/strategies/hmm-rules/src/corpus.mjs')
const {readCsv} = await import(root + 'soplang-nlu/tests/benchmark/syntax/lib.mjs')
const [folder, official] = process.argv.slice(2)
const training = readMessages(resolve(folder))
const exact = new Set(training)
const loose = text => text.toLowerCase().replace(/\s+/gu, ' ').trim()
const looseSet = new Set(training.map(loose))
const sentences = text => text.split(/(?<=[.!?])\s+/u).map(loose).filter(s => s.split(' ').length >= 6)
const trainingSentences = new Set(training.flatMap(sentences))

const files = dir => readdirSync(dir).sort().flatMap(name => { const path = join(dir, name); return statSync(path).isDirectory() ? files(path) : [path] })
function textsOf(path) {
  if (path.endsWith('.csv')) {
    const [header, ...rows] = readCsv(readFileSync(path, 'utf8'))
    const at = header.indexOf('text')
    return at < 0 ? [] : rows.map(row => row[at]).filter(text => text?.trim())
  }
  if (path.endsWith('.jsonl')) return readFileSync(path, 'utf8').split('\n').filter(Boolean).flatMap(line => {
    const row = JSON.parse(line)
    return [row.text, ...(row.paragraphs ?? []).map(p => p.text)].filter(text => typeof text === 'string' && text.trim())
  })
  return []
}
function check(label, paths) {
  const texts = [...new Set(paths.flatMap(textsOf))]
  const found = texts.filter(text => exact.has(text))
  const foundLoose = texts.filter(text => looseSet.has(loose(text)))
  const nluSentences = [...new Set(texts.flatMap(sentences))]
  const sharedSentences = nluSentences.filter(s => trainingSentences.has(s))
  return {label, files: paths.length, distinctTexts: texts.length, exactInTraining: found.length, examples: found.slice(0, 5),
    sameAfterLowerCaseAndSpaces: foundLoose.length, looseExamples: foundLoose.slice(0, 5),
    sentencesOf6WordsOrMore: nluSentences.length, sentencesAlsoInTraining: sharedSentences.length, sentenceExamples: sharedSentences.slice(0, 5)}
}
const nlu = root + 'webmeet-dataset/nlu'
const report = {trainingFolder: resolve(folder), trainingTexts: training.length, trainingSentencesOf6WordsOrMore: trainingSentences.size, checks: []}
report.checks.push(check('webmeet-dataset/nlu (all)', files(nlu).filter(p => /\.(csv|jsonl)$/.test(p))))
for (const source of readdirSync(nlu).sort()) if (statSync(join(nlu, source)).isDirectory())
  report.checks.push(check('nlu/' + source, files(join(nlu, source)).filter(p => /\.(csv|jsonl)$/.test(p))))
if (official) for (const name of ['inputs.jsonl', 'long-texts.jsonl', 'concat-texts.jsonl', 'long-documents.jsonl'])
  if (existsSync(join(official, name))) report.checks.push(check('official run: ' + name, [join(official, name)]))
console.log(JSON.stringify(report, null, 1))
