// The readings of a reader that still wait for a judge, judged by a vibe judge, and the reader's GOAL with them.
// Input: per-message level files written by the brainVSS review extracts ($SOP_NLU_LOCAL_DATA/brainvss/v8als-review/extract-*.mjs:
// one JSON line per sample message, {text, <reader>: {outcome, all: [{sop, level}]}}, the official run's level logic).
//   node tests/benchmark/syntax/vibe/waiting.mjs pack <outDir> <reader>=<levels.jsonl> …
//     writes <outDir>/waiting.csv (n, text, sop) with every waiting reading of the messages whose outcome is "waiting"
//     (one row per distinct text + core, shared by the readers) and <outDir>/waiting.key.jsonl (n, text, core, readers).
//   node tests/benchmark/syntax/vibe/waiting.mjs goal <outDir> <verdicts.jsonl> [--fa 0.05 --fr 0.10] <reader>=<levels.jsonl> …
//     GOAL per reader over all messages: accepted = equal to a label (L9), accepted by a judge earlier (L10/L8), or
//     accepted by the vibe judge on any waiting reading. --fa/--fr: the judge's measured false-accept rate (share of
//     wrong circuits it accepts) and false-reject rate (share of right circuits it rejects), for the corrected estimate.
import {readFileSync, writeFileSync, mkdirSync} from 'node:fs'
import {join, resolve} from 'node:path'
import {readJsonl, writeCsv, normalForm} from '../lib.mjs'

const [cmd, ...rest] = process.argv.slice(2), named = {}, pos = []
for (let i = 0; i < rest.length; i++) { if (rest[i].startsWith('--')) named[rest[i].slice(2)] = rest[++i]; else pos.push(rest[i]) }
const readersOf = list => list.map(a => { const [reader, file] = a.split('='); return {reader, rows: readJsonl(resolve(file))} })
const coreOf = (text, sop) => normalForm(text, sop)?.core ?? null

if (cmd === 'pack') {
  const [outDir, ...specs] = pos, byKey = new Map()
  for (const {reader, rows} of readersOf(specs)) for (const row of rows) {
    const r = row[reader]
    if (r?.outcome !== 'waiting') continue
    for (const x of r.all.filter(x => x.level === 'waiting')) {
      const core = coreOf(row.text, x.sop), key = row.text + '\0' + core
      if (!byKey.has(key)) byKey.set(key, {text: row.text, sop: x.sop, core, readers: []})
      byKey.get(key).readers.push(reader)
    }
  }
  const list = [...byKey.values()].map((x, k) => ({n: k + 1, ...x}))
  mkdirSync(resolve(outDir), {recursive: true})
  writeFileSync(join(resolve(outDir), 'waiting.csv'), writeCsv(['n', 'text', 'sop'], list.map(x => [x.n, x.text, x.sop])))
  writeFileSync(join(resolve(outDir), 'waiting.key.jsonl'), list.map(({n, text, core, readers}) => JSON.stringify({n, text, core, readers})).join('\n') + '\n')
  console.log(`${list.length} waiting readings to judge`)
} else if (cmd === 'goal') {
  const [outDir, vfile, ...specs] = pos, fa = Number(named.fa ?? 0), fr = Number(named.fr ?? 0)
  const key = readJsonl(join(resolve(outDir), 'waiting.key.jsonl')), verdicts = new Map(readJsonl(resolve(vfile)).map(v => [v.n, v]))
  const verdict = new Map(key.map(k => [k.text + '\0' + k.core, verdicts.get(k.n)?.grade ?? null]))
  console.log('| Reader | Messages | Accepted before (L9/L10/L8) | Waiting messages | Vibe-accepted | Vibe-rejected | No verdict | GOAL before | GOAL with vibe | GOAL corrected |')
  console.log('| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |')
  for (const {reader, rows} of readersOf(specs)) {
    let before = 0, waiting = 0, yes = 0, no = 0, none = 0
    for (const row of rows) {
      const r = row[reader]
      if (r?.outcome === 'accepted') { before++; continue }
      if (r?.outcome !== 'waiting') continue
      waiting++
      const grades = r.all.filter(x => x.level === 'waiting').map(x => verdict.get(row.text + '\0' + coreOf(row.text, x.sop)) ?? null)
      if (grades.includes('L8')) yes++; else if (grades.includes(null)) none++; else no++
    }
    // Corrected: among the waiting messages a share p is truly acceptable; the judge accepts p(1-fr) + (1-p)fa of them.
    // p = (accepted share - fa) / (1 - fr - fa), clipped to [0, 1]; messages without a verdict are left out of p.
    const judged = yes + no, share = judged ? yes / judged : 0
    const p = Math.min(1, Math.max(0, (share - fa) / (1 - fr - fa)))
    const pct = x => (100 * x / rows.length).toFixed(1) + '%'
    console.log(`| ${reader} | ${rows.length} | ${before} | ${waiting} | ${yes} | ${no} | ${none} | ${pct(before)} | ${pct(before + yes)} | ${pct(before + p * judged)} |`)
  }
} else { console.error('Usage: waiting.mjs pack <outDir> <reader>=<levels.jsonl> … | goal <outDir> <verdicts.jsonl> [--fa x --fr y] <reader>=<levels.jsonl> …'); process.exit(2) }
