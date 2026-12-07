// The owner's scheme, first step: a circuit with a verdict in the verdict store of the dataset for the same (text,
// core), or equal to the label or a variant of its row, needs no judge. Since 2026-12-07 this is the shared
// tests/benchmark/syntax/verdict-store.mjs (splitPairs); the verdicts are read from webmeet-dataset
// syntax/verdicts/, never from side files.
//   node todo.mjs <pairs.jsonl[,more]> <out prefix>    -> <out prefix>-todo.jsonl, the pairs left for hybrid-judge.sh
// (Further arguments, the known verdict files of the earlier version, are ignored: the store holds them all.)
import {writeFileSync} from 'node:fs'
import {splitPairs} from '../../tests/benchmark/syntax/verdict-store.mjs'
const [pairsArg, out, ...ignored] = process.argv.slice(2)
if (!pairsArg || !out) { console.error('Usage: node todo.mjs <pairs.jsonl[,more]> <out prefix>'); process.exit(2) }
const {todo, counts} = splitPairs(pairsArg.split(','))
writeFileSync(out + '-todo.jsonl', todo.map(r => JSON.stringify(r)).join('\n') + (todo.length ? '\n' : ''))
console.log(JSON.stringify({...counts, ...ignored.length ? {ignoredFiles: ignored.length} : {}}))
