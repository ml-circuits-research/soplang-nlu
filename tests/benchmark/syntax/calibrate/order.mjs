#!/usr/bin/env node
// Calibration step 1c: the order in which rVSS decodes the population, so that the sample can be drawn before the
// whole population is decoded (two phases, at most 2 CPU workers).
//   node order.mjs [--candidates 600] [--chunk 20000] [--seed calibration-2026-11-28]
// Every message gets a random rank (sha256 of seed and text). Inside every (spaCy score bin x state) group the first
// --candidates messages by rank are the sample's candidates: chunk 00 holds them all, the other chunks the rest of the
// population. sample.mjs draws a cell (bin x state x agree) as the first messages of its group by rank that fall in the
// cell, which is a simple random sample of the cell. Writes $SOP_NLU_LOCAL_DATA/calibrate/chunks/inputs-XX.jsonl.
import {createReadStream, readFileSync, writeFileSync, mkdirSync} from 'node:fs'
import {createInterface} from 'node:readline'
import {packageRoot, readArguments} from '../lib.mjs'
import {binOf, rankOf} from './sample.mjs'
import {LOCAL_DATA} from '../../../../lib/local-paths.mjs'

const args = readArguments(process.argv.slice(2)).named
const K = Number(args.candidates ?? 600), chunk = Number(args.chunk ?? 20000), seed = args.seed ?? 'calibration-2026-11-28'
const dir = LOCAL_DATA + '/calibrate'
const score = new Map()
for await (const line of createInterface({input: createReadStream(dir + '/scored-spacy-label.jsonl'), crlfDelay: Infinity})) {
  if (!line.trim()) continue
  const row = JSON.parse(line); if (row.kind === 'spacy') score.set(row.text, row.score)
}
const state = new Map()
for await (const line of createInterface({input: createReadStream(dir + '/population.jsonl'), crlfDelay: Infinity})) {
  if (!line.trim()) continue
  const m = JSON.parse(line); state.set(m.text, m.state === 'unlabelled' ? 'unlabelled' : m.labelIsSpacy ? 'agreement-same' : 'agreement-other')
}
const groups = new Map(), inputs = []
for (const line of readFileSync(dir + '/rvss-inputs.jsonl', 'utf8').split('\n')) {
  if (!line.trim()) continue
  const row = JSON.parse(line), key = binOf(score.get(row.text)) + '|' + state.get(row.text)
  const item = {line, rank: rankOf(row.text, seed)}
  if (!groups.has(key)) groups.set(key, []); groups.get(key).push(item); inputs.push(item)
}
const candidates = new Set()
for (const items of groups.values()) items.sort((a, b) => a.rank < b.rank ? -1 : 1).slice(0, K).forEach(item => candidates.add(item))
const rest = inputs.filter(item => !candidates.has(item)).sort((a, b) => a.rank < b.rank ? -1 : 1)
mkdirSync(dir + '/chunks', {recursive: true})
const write = (name, items) => writeFileSync(`${dir}/chunks/inputs-${name}.jsonl`, items.map(item => item.line).join('\n') + '\n')
write('00', [...candidates])
for (let i = 0; i * chunk < rest.length; i++) write(String(i + 1).padStart(2, '0'), rest.slice(i * chunk, (i + 1) * chunk))
console.log(JSON.stringify({groups: groups.size, candidates: candidates.size, rest: rest.length, chunks: 1 + Math.ceil(rest.length / chunk)}))
