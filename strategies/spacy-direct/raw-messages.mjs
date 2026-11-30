// The raw text of the dataset's messages, for the learners of word lists (learn-openers.mjs, learn-describing.mjs,
// learn-discourse.mjs): the first cell of every row of every syntactic file of a folder (subfolders too), each message
// once, read one file at a time: the folder holds over a million rows with their circuits, too many to hold at once.
// Only the text is read: no label, no annotation, no parse. The held-out nlu/ folder is no syntactic folder.
import {readFileSync, readdirSync} from 'node:fs'
import {join} from 'node:path'
import {defaultSyntacticDir, readCsv} from '../../tests/benchmark/syntax/lib.mjs'

const csvFiles = dir => readdirSync(dir, {withFileTypes: true}).sort((a, b) => a.name < b.name ? -1 : a.name > b.name ? 1 : 0)
  .flatMap(entry => entry.isDirectory() ? csvFiles(join(dir, entry.name)) : entry.name.endsWith('.csv') ? [join(dir, entry.name)] : [])

/** Every message of the syntactic files of `dir` (default: the dataset's syntactic folder), each once, in file order. */
export function* rawMessages(dir = defaultSyntacticDir) {
  const seen = new Set()
  for (const file of csvFiles(dir)) {
    const [header, ...rows] = readCsv(readFileSync(file, 'utf8'))
    if (header?.[0] !== 'text') continue
    for (const [text] of rows) if (text && !seen.has(text)) { seen.add(text); yield text }
  }
}
