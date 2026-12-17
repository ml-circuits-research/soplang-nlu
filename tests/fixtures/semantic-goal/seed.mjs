// The seed rows of the semantic-goal dataset and a stub syntax reader that answers with the syntax the spaCy reader
// wrote for their parts (seed-syntax.sop beside this file, written by read-seed-syntax.mjs). Used by the unit tests
// and by tests/benchmark/semantic-goal/seed.mjs.
import {readFileSync} from 'node:fs'
import {readCsv} from '../../benchmark/syntax/lib.mjs'
export {messagesOf} from '../../../lib/goal-session.mjs'

export const seedFile = new URL('../../../../webmeet-dataset/semantic-goal/examples/0001.csv', import.meta.url)

/** [{row, context, input, goals: [sop]}], row counted from 1. A goal converted to the 20 wire types and accepted by
 * the judge (column `typed`, tests/benchmark/semantic-goal/convert-types.mjs) is read in its converted form. */
export function seedRows(file = seedFile) {
  const [header, ...records] = readCsv(readFileSync(file, 'utf8'))
  const at = name => header.indexOf(name)
  return records.map((cells, i) => {
    const typed = at('typed') >= 0 && cells[at('typed')] ? JSON.parse(cells[at('typed')]) : {}
    return {row: i + 1, context: cells[at('context')], input: cells[at('input')],
      goals: cells.map((cell, k) => [header[k], typed[header[k]] ?? cell]).filter(([name, cell]) => /^goal\d+$/u.test(name) && cell.trim()).map(([, cell]) => cell)}
  })
}

/** Map part text -> syntax circuit, from blocks "> text" followed by wires. */
export function readSyntaxBlocks(source) {
  return new Map(source.split(/^> /mu).slice(1).map(block => {
    const [text, ...lines] = block.split('\n')
    return [text, lines.filter(line => line.startsWith('@')).join('\n')]
  }))
}
export const seedSyntax = () => readSyntaxBlocks(readFileSync(new URL('./seed-syntax.sop', import.meta.url), 'utf8'))

/** A syntax reader with createReader's propose(): it answers from a map of part text -> circuit. change (optional)
 * rewrites both the texts and the circuits, for changed-input tests (renaming a person). */
export function stubReader(syntax = seedSyntax(), change = text => text) {
  const known = new Map([...syntax].map(([text, sop]) => [change(text), change(sop)]))
  return {
    async propose(text) {
      return known.has(text) ? {candidates: [{sop: known.get(text)}], error: null} : {candidates: [], error: 'No syntax for this part in the stub.'}
    },
    async close() {}
  }
}
