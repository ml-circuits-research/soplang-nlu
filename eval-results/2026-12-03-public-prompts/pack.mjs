// Write a blind, resumable verdict packet. Run from anywhere; argument is a scratch CSV path.
import {existsSync, readFileSync, writeFileSync} from 'node:fs'
import {resolve, join} from 'node:path'
import {pathToFileURL} from 'node:url'
import {createHash} from 'node:crypto'
import {normalForm} from '../../tests/benchmark/syntax/lib.mjs'

const local = name => new URL(name, import.meta.url)
const load = (name, directory) => {
  const path = directory ? join(directory, name) : local(name)
  return existsSync(path) ? readFileSync(path, 'utf8').split('\n').filter(Boolean).map(JSON.parse) : []
}
const prompts = new Map(load('prompts.jsonl').map(r => [r.key, r.text]))
export function readingId(key, text, sop) {
  const form = normalForm(text, sop)
  if (typeof form?.core !== 'string') throw Error('Invalid published circuit for ' + key)
  return Number.parseInt(createHash('sha256').update(key + '\n' + form.core).digest('hex').slice(0, 12), 16)
}
export function readings(directory) {
  const index = new Map()
  for (const reader of ['spacy','rvss','brainvss']) {
    for (const {key, readings} of load(reader + '.jsonl', directory)) {
      const text = prompts.get(key)
      for (const sop of readings) {
        const n = readingId(key, text, sop)
        const old = index.get(n)
        if (old && (old.key !== key || normalForm(text, old.sop).core !== normalForm(text, sop).core)) throw Error('Judge ID collision')
        index.set(n, old ?? {n, key, text, sop})
      }
    }
  }
  return index
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [out, limit] = process.argv.slice(2)
  const directory = process.env.PUBLIC_REPLAY_DIR && resolve(process.env.PUBLIC_REPLAY_DIR)
  const done = new Set([...load('verdicts.jsonl'), ...(directory ? load('verdicts.jsonl', directory) : [])].map(r => r.n))
  const todo = [...readings(directory).values()].filter(r => !done.has(r.n)).slice(0, limit === undefined ? Infinity : Number(limit))
  const quote = value => '"' + String(value).replaceAll('"','""') + '"'
  writeFileSync(out, 'n,text,sop\n' + todo.map(r => [r.n,r.text,r.sop].map(quote).join(',') + '\n').join(''))
  console.log(todo.length + ' distinct readings in packet')
}
