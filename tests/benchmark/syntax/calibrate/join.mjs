#!/usr/bin/env node
// Calibration step 1b-2: joins the population with rVSS's circuits and the verifier's scores, by text.
//   node join.mjs rvss     the sample's rVSS circuits -> score-in-rvss.jsonl (rVSS circuits to score)
//   node join.mjs messages population.jsonl + the rVSS outputs decoded so far (chunks/outputs-*.jsonl) + scored-*.jsonl
//                          -> messages.jsonl
// messages.jsonl: {text, file, state, labelIsSpacy, inTraining, spacy, spacyScore, rvss, rvssError, rvssScore, agree,
// labelScore}; agree = spaCy and rVSS write circuits with the same core (normalForm); an rVSS circuit that is missing or
// not valid disagrees and scores 0; agree is null for a message rVSS has not decoded yet (the decoded messages of every
// score bin x state group are a random subset of it, order.mjs).
import {createReadStream, createWriteStream, readdirSync, readFileSync, existsSync} from 'node:fs'
import {createInterface} from 'node:readline'
import {normalForm, packageRoot} from '../lib.mjs'
import {LOCAL_DATA, RUNS} from '../../../../lib/local-paths.mjs'

const dir = LOCAL_DATA + '/calibrate'
const lines = async function* (file) { for await (const line of createInterface({input: createReadStream(file), crlfDelay: Infinity})) if (line.trim()) yield JSON.parse(line) }
const rvss = new Map()
for (const file of readdirSync(dir + '/chunks').filter(f => /^outputs-\d+\.jsonl$/u.test(f)).sort())
  for await (const row of lines(dir + '/chunks/' + file)) if (!rvss.has(row.text)) rvss.set(row.text, row)

const cmd = process.argv[2]
if (cmd === 'rvss') {
  const out = createWriteStream(dir + '/score-in-rvss.jsonl'); let n = 0, missing = 0
  const sample = readFileSync(RUNS + '/2026-11-28-calibration/sample.jsonl', 'utf8').split('\n').filter(Boolean).map(l => JSON.parse(l))
  for (const row of sample) {
    const r = rvss.get(row.text)
    if (!r) missing++
    if (r?.sop) { out.write(JSON.stringify({text: row.text, sop: r.sop, kind: 'rvss'}) + '\n'); n++ }
  }
  out.end(); console.log(JSON.stringify({rvssCircuits: n, notDecoded: missing}))
} else if (cmd === 'messages') {
  const score = {spacy: new Map(), label: new Map(), rvss: new Map()}
  for (const file of ['scored-spacy-label.jsonl', 'scored-rvss.jsonl'].filter(f => existsSync(dir + '/' + f))) for await (const row of lines(dir + '/' + file)) score[row.kind].set(row.text, row.score)
  const out = createWriteStream(dir + '/messages.jsonl'), counts = {}
  const add = key => { counts[key] = (counts[key] ?? 0) + 1 }
  for await (const row of lines(dir + '/population.jsonl')) {
    const r = rvss.get(row.text)
    const rvssCore = r?.sop ? normalForm(row.text, r.sop)?.core ?? null : null
    const agree = r ? rvssCore !== null && rvssCore === row.spacyCore : null
    const item = {text: row.text, file: row.file, state: row.state, labelIsSpacy: row.labelIsSpacy, inTraining: row.inTraining,
      spacy: row.spacy, spacyScore: score.spacy.get(row.text) ?? null, rvss: r?.sop ?? null, rvssError: r?.error ?? (r ? null : 'not decoded'),
      rvssScore: r?.sop ? score.rvss.get(row.text) ?? null : r ? 0 : null, agree, label: row.labelIsSpacy === false ? row.label : null,
      labelScore: row.labelIsSpacy === false ? score.label.get(row.text) ?? null : null}
    const how = agree === null ? 'not decoded' : agree ? 'agree' : 'disagree'
    add(`${row.state} ${how}`)
    if (row.state === 'agreement') add(`agreement label ${row.labelIsSpacy ? '= spaCy' : '!= spaCy'} ${how}`)
    if (item.spacyScore === null) add('spaCy not scored')
    out.write(JSON.stringify(item) + '\n')
  }
  out.end(); console.log(JSON.stringify(counts, null, 1))
} else { console.error('Usage: node join.mjs rvss|messages'); process.exit(2) }
