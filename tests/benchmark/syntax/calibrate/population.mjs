#!/usr/bin/env node
// Calibration step 1a: the population of webmeet messages whose label no judge has seen, with spaCy's circuit.
//   node tests/benchmark/syntax/calibrate/population.mjs
// Population: every message of webmeet-dataset/syntax/train outside general/ whose label is missing or has
// accepted_by "agreement". Messages are found by text only. spaCy's circuit is the newest spaCy writer output
// (writer at commit 3f13f69 on the parses made at 0f20f16, plus the run of new messages at 3f13f69).
// Writes $SOP_NLU_LOCAL_DATA/calibrate/population.jsonl ({text, file, state, label, spacy, spacyCore, labelCore, labelIsSpacy,
// inTraining}) and rvss-inputs.jsonl (decode.py inputs) and prints the counts.
import {createReadStream, createWriteStream, readFileSync, mkdirSync} from 'node:fs'
import {createInterface} from 'node:readline'
import {createGunzip} from 'node:zlib'
import {readLabels, normalForm, packageRoot} from '../lib.mjs'
import {input} from '../../../../strategies/rvss/model/io.mjs'
import {LOCAL_DATA} from '../../../../lib/local-paths.mjs'

const out = LOCAL_DATA + '/calibrate'
mkdirSync(out, {recursive: true})
const spacyFiles = [LOCAL_DATA + '/rvss/spacy-run-0f20f16/rewritten-3f13f69.jsonl', LOCAL_DATA + '/rvss/spacy-run-new-3f13f69/run.jsonl']
const lines = async function* (file) {
  const stream = createReadStream(file)
  for await (const line of createInterface({input: file.endsWith('.gz') ? stream.pipe(createGunzip()) : stream, crlfDelay: Infinity})) if (line.trim()) yield JSON.parse(line)
}

const labels = readLabels(packageRoot + '/../webmeet-dataset/syntax/train')
const population = new Map()
for (const [text, file] of labels.files) {
  if (file.startsWith('general/')) continue
  const label = labels.get(text)
  if (!label) population.set(text, {text, file, state: 'unlabelled', label: null})
  else if (label.accepted_by === 'agreement') population.set(text, {text, file, state: 'agreement', label: label.label, labelSource: label.source})
}
const spacy = new Map()
for (const file of spacyFiles) for await (const row of lines(packageRoot + '/' + file)) if (population.has(row.text) && row.sop && !spacy.has(row.text)) spacy.set(row.text, row.sop)
// texts the verifier was trained on (any judged circuit of the message): the score of those may be optimistic
const trained = new Set()
for await (const row of lines(LOCAL_DATA + '/verifier/all/train.jsonl')) if (population.has(row.text)) trained.add(row.text)

const counts = {}
const add = key => { counts[key] = (counts[key] ?? 0) + 1 }
const pop = createWriteStream(out + '/population.jsonl'), inputs = createWriteStream(out + '/rvss-inputs.jsonl')
for (const row of population.values()) {
  const sop = spacy.get(row.text) ?? null
  const spacyCore = sop ? normalForm(row.text, sop)?.core ?? null : null
  const labelCore = row.label ? normalForm(row.text, row.label)?.core ?? null : null
  const item = {...row, spacy: sop, spacyCore, labelCore, labelIsSpacy: row.label ? labelCore !== null && labelCore === spacyCore : null, inTraining: trained.has(row.text)}
  add(row.state); add(row.state + (sop ? (spacyCore ? ' spaCy valid' : ' spaCy invalid') : ' no spaCy circuit'))
  if (row.label) add('agreement label ' + (item.labelIsSpacy ? 'equals' : 'differs from') + ' spaCy')
  if (item.inTraining) add(row.state + ' text in verifier training')
  pop.write(JSON.stringify(item) + '\n')
  inputs.write(JSON.stringify({text: row.text, file: row.file, ...input(row.text)}) + '\n')
}
pop.end(); inputs.end()
console.log(JSON.stringify({population: population.size, ...counts}, null, 1))
