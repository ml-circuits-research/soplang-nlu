#!/usr/bin/env node
// Bulk labelling: joins, chunk by chunk, the population with spaCy's and rVSS's circuits and the verifier's scores.
//   node tests/benchmark/syntax/bulk/join.mjs circuits    every chunk whose spaCy and rVSS circuits are all there and
//        that has no joined file yet -> joined-XX.jsonl {text, file, corpus, chunk, spacy, spacyError, rvss, rvssError,
//        agree} and score-in-XX.jsonl (the spaCy circuit, and the rVSS circuit where the cores differ, as {text, sop, kind})
//   node tests/benchmark/syntax/bulk/join.mjs scores      joined-XX + scored-XX -> messages-XX.jsonl (adds spacyScore,
//        rvssScore) for every chunk that has both
// agree = both circuits are valid and have the same core (normalForm); a missing or invalid circuit disagrees.
// Files under $SOP_NLU_LOCAL_DATA/bulk-general/chunks/. Messages are matched by text.
import {createReadStream, existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync} from 'node:fs'
import {createInterface} from 'node:readline'
import {normalForm, packageRoot} from '../lib.mjs'
import {LOCAL_DATA} from '../../../../lib/local-paths.mjs'

const dir = LOCAL_DATA + '/bulk-general', chunks = dir + '/chunks'
mkdirSync(chunks, {recursive: true})
const lines = async function* (file) { for await (const line of createInterface({input: createReadStream(file), crlfDelay: Infinity})) if (line.trim()) yield JSON.parse(line) }
const name = c => String(c).padStart(2, '0')
const cmd = process.argv[2]

if (cmd === 'circuits') {
  const population = new Map()
  for await (const m of lines(dir + '/population.jsonl')) {
    if (existsSync(`${chunks}/joined-${name(m.chunk)}.jsonl`)) continue
    if (!existsSync(`${dir}/rvss/outputs-${name(m.chunk)}.jsonl`)) continue
    population.set(m.text, m)
  }
  const spacy = new Map()
  if (population.size) for await (const row of lines(dir + '/spacy-run/run.jsonl')) if (population.has(row.text) && !spacy.has(row.text)) spacy.set(row.text, {sop: row.sop, error: row.error})
  const byChunk = new Map()
  for (const m of population.values()) { if (!byChunk.has(m.chunk)) byChunk.set(m.chunk, []); byChunk.get(m.chunk).push(m) }
  const report = {}
  for (const [c, items] of [...byChunk].sort((a, b) => a[0] - b[0])) {
    if (items.some(m => !spacy.has(m.text))) { report[name(c)] = `waiting for spaCy (${items.filter(m => !spacy.has(m.text)).length} left)`; continue }
    const rvss = new Map()
    for await (const row of lines(`${dir}/rvss/outputs-${name(c)}.jsonl`)) rvss.set(row.text, row)
    const joined = [], scoreIn = [], counts = {messages: items.length, agree: 0, spacyInvalid: 0, rvssInvalid: 0}
    for (const m of items) {
      const s = spacy.get(m.text), r = rvss.get(m.text)
      const sf = s.sop ? normalForm(m.text, s.sop) : null, rf = r?.sop ? normalForm(m.text, r.sop) : null
      const agree = !!(sf && rf && sf.core === rf.core)
      if (agree) counts.agree++
      if (!sf) counts.spacyInvalid++
      if (!rf) counts.rvssInvalid++
      joined.push({text: m.text, file: m.file, corpus: m.corpus, chunk: c, spacy: sf?.sop ?? null, spacyError: sf ? null : s.error ?? 'invalid circuit',
        rvss: rf?.sop ?? null, rvssError: rf ? null : r?.error ?? (r ? 'invalid circuit' : 'not decoded'), agree})
      if (sf) scoreIn.push({text: m.text, sop: sf.sop, kind: 'spacy'})
      if (rf && !agree) scoreIn.push({text: m.text, sop: rf.sop, kind: 'rvss'})
    }
    writeFileSync(`${chunks}/score-in-${name(c)}.jsonl`, scoreIn.map(r => JSON.stringify(r)).join('\n') + '\n')
    writeFileSync(`${chunks}/joined-${name(c)}.jsonl`, joined.map(r => JSON.stringify(r)).join('\n') + '\n')
    report[name(c)] = counts
  }
  console.log(JSON.stringify(report))
} else if (cmd === 'scores') {
  const report = {}
  for (const f of readdirSync(chunks).filter(f => /^joined-\d+\.jsonl$/u.test(f)).sort()) {
    const x = f.slice(7, -6)
    if (existsSync(`${chunks}/messages-${x}.jsonl`) || !existsSync(`${chunks}/scored-${x}.jsonl`)) continue
    const score = {spacy: new Map(), rvss: new Map()}
    for await (const row of lines(`${chunks}/scored-${x}.jsonl`)) score[row.kind].set(row.text, row.score)
    const rows = []
    for await (const m of lines(`${chunks}/${f}`)) {
      const spacyScore = m.spacy ? score.spacy.get(m.text) ?? null : 0
      rows.push({...m, spacyScore, rvssScore: m.agree ? spacyScore : m.rvss ? score.rvss.get(m.text) ?? null : 0})
    }
    writeFileSync(`${chunks}/messages-${x}.jsonl`, rows.map(r => JSON.stringify(r)).join('\n') + '\n')
    report[x] = {messages: rows.length, unscored: rows.filter(r => r.spacyScore === null).length}
  }
  console.log(JSON.stringify(report))
} else { console.error('Usage: node join.mjs circuits|scores'); process.exit(2) }
