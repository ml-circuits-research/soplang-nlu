#!/usr/bin/env node
// Bulk labelling, provisional pick (owner 2026-11-30): every read and scored message that rule b does not label and no
// Codex verdict has reached gets a provisional label right away, so the dataset is fully labelled even if Codex stops.
// Pick rule: the readers agree -> the agreed circuit; they differ -> the circuit with the higher ModernBERT score
// (spaCy's on a tie or a missing score); only one valid circuit -> that one. Written with accepted_by "pick" (source
// spacy+rvss, spacy or rvss) and a provenance line in webmeet-dataset/syntax/verdicts-provisional/
// 2026-11-30-bulk-general-pick-NN.jsonl (parts of at most ~35 MB): {text, sop, pick: agree|spacy|rvss, rule, spacy,
// rvss, spacyScore, rvssScore}. A pick counts as no label for the Codex queue; a Codex verdict replaces it (addVariant:
// a pick has acceptance 0).
//   node tests/benchmark/syntax/bulk/pick.mjs check-draw [--per 150]   a random sample of picks, half where the readers
//        agree (below rule b's threshold), half where they differ -> docs/results/2026-11-29-bulk-general/pick-check/
//   node tests/benchmark/syntax/bulk/pick.mjs check-report             the share Codex accepted per kind
//   node --max-old-space-size=24000 tests/benchmark/syntax/bulk/pick.mjs apply [--dry]   writes the picks
import {appendFileSync, existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync} from 'node:fs'
import {packageRoot, readArguments, readLabels, writeLabels, labelLine, writeCsv, defaultSyntacticDir} from '../lib.mjs'
import {rankOf} from './population.mjs'
import {jeffreys} from './stats.mjs'
import {LOCAL_DATA, RUNS} from '../../../../lib/local-paths.mjs'

const {words, named} = readArguments(process.argv.slice(2))
const dir = LOCAL_DATA + '/bulk-general', check = RUNS + '/2026-11-29-bulk-general/pick-check'
const provisional = packageRoot + '/../webmeet-dataset/syntax/verdicts-provisional'
export const RULE = 'pick (owner 2026-11-30): agreed circuit; else the higher ModernBERT score (spaCy on a tie or a missing score); else the only valid circuit'
const read = file => readFileSync(file, 'utf8').split('\n').filter(Boolean).map(l => JSON.parse(l))
export function pickOf(m) {
  if (m.agree) return {sop: m.spacy, pick: 'agree', source: 'spacy+rvss'}
  if (m.spacy && m.rvss) return (m.rvssScore ?? -1) > (m.spacyScore ?? -1) ? {sop: m.rvss, pick: 'rvss', source: 'rvss'} : {sop: m.spacy, pick: 'spacy', source: 'spacy'}
  if (m.spacy) return {sop: m.spacy, pick: 'spacy', source: 'spacy'}
  if (m.rvss) return {sop: m.rvss, pick: 'rvss', source: 'rvss'}
  return null
}
// the messages that go to Codex (routed, not labelled by rule b), with both circuits and scores
function* candidates() {
  for (const f of readdirSync(dir + '/routed').filter(f => /^codex-\d+\.jsonl$/u.test(f)).sort()) {
    const x = f.slice(6, -6), wanted = new Set(read(`${dir}/routed/${f}`).map(r => r.text))
    for (const m of read(`${dir}/chunks/messages-${x}.jsonl`)) if (wanted.has(m.text)) yield m
  }
}
const inSteps = () => { const s = new Set(); for (const d of readdirSync(dir + '/codex').filter(n => /^step-\d+$/u.test(n))) if (existsSync(`${dir}/codex/${d}/rows.jsonl`)) for (const r of read(`${dir}/codex/${d}/rows.jsonl`)) s.add(r.text); return s }

if (words[0] === 'check-draw') {
  const per = Number(named.per ?? 150), seed = 'bulk-pick-check-2026-11-30', steps = inSteps()
  const labels = readLabels(defaultSyntacticDir), groups = {agree: [], differ: []}
  for (const m of candidates()) {
    const l = labels.get(m.text)
    if (steps.has(m.text) || (l && l.accepted_by !== 'pick')) continue
    const p = pickOf(m); if (!p) continue
    groups[m.agree ? 'agree' : 'differ'].push({text: m.text, corpus: m.corpus, ...p, spacyScore: m.spacyScore, rvssScore: m.rvssScore, rank: rankOf(m.text, seed)})
  }
  const sample = Object.entries(groups).flatMap(([kind, rows]) => rows.sort((a, b) => a.rank < b.rank ? -1 : 1).slice(0, per).map(r => ({...r, kind, population: rows.length})))
  sample.sort((a, b) => a.rank < b.rank ? -1 : 1).forEach((r, i) => { r.n = i + 1; delete r.rank })
  mkdirSync(check, {recursive: true})
  writeFileSync(check + '/sample.jsonl', sample.map(r => JSON.stringify(r)).join('\n') + '\n')
  for (let p = 0; p * 150 < sample.length; p++) writeFileSync(`${check}/packet-${String(p + 1).padStart(2, '0')}.csv`, writeCsv(['n', 'text', 'sop'], sample.slice(p * 150, (p + 1) * 150).map(r => [r.n, r.text, r.sop])))
  console.log(JSON.stringify({agree: groups.agree.length, differ: groups.differ.length, sample: sample.length, picks: Object.fromEntries(['agree', 'spacy', 'rvss'].map(k => [k, sample.filter(r => r.pick === k).length]))}))
} else if (words[0] === 'check-report') {
  const sample = read(check + '/sample.jsonl'), v = new Map()
  for (const f of readdirSync(check).filter(f => f.endsWith('.verdicts.jsonl'))) for (const x of read(check + '/' + f)) v.set(x.n, x)
  const judged = sample.filter(r => v.has(r.n)), ok = r => v.get(r.n).grade === 'L8'
  const pct = x => (100 * x).toFixed(1) + '%'
  const row = (name, rows) => { const u = jeffreys(rows.filter(ok).length, rows.length); return {name, ...u, line: `| ${name} | ${u.n} | ${u.accepted} | ${pct(u.share)} (${pct(u.lo95)}-${pct(u.hi95)}) | ${pct(u.lower5)} |`} }
  const agree = judged.filter(r => r.kind === 'agree'), differ = judged.filter(r => r.kind === 'differ')
  const rows = [row('readers agree (below the rule b threshold)', agree), row('readers differ', differ), row('differ, spaCy picked', differ.filter(r => r.pick === 'spacy')), row('differ, rVSS picked', differ.filter(r => r.pick === 'rvss'))]
  const Na = agree[0]?.population ?? 0, Nd = differ[0]?.population ?? 0
  const pooled = (Na * rows[0].share + Nd * rows[1].share) / (Na + Nd)
  const md = [`Pick check: ${sample.length} picks drawn (${Na.toLocaleString('en')} agreeing and ${Nd.toLocaleString('en')} differing candidates when drawn), ${judged.length} judged by Codex (gpt-6.2-sol, full mode).\n`,
    '| Kind | Judged | Accepted | Share (95%) | One-sided 95% lower bound |', '| --- | --- | --- | --- | --- |', ...rows.map(r => r.line),
    `\nWeighted by the two populations: ${pct(pooled)} of the picks acceptable.`]
  writeFileSync(check + '/summary.md', md.join('\n') + '\n')
  writeFileSync(check + '/summary.json', JSON.stringify({rows: rows.map(({line, ...r}) => r), populations: {agree: Na, differ: Nd}, pooled}, null, 1) + '\n')
  console.log(md.join('\n'))
} else if (words[0] === 'apply') {
  const labels = readLabels(defaultSyntacticDir), changes = new Map(), lines = [], stat = {candidates: 0, picked: 0, labelled: 0, none: 0, byPick: {}}
  for (const m of candidates()) {
    stat.candidates++
    if (labels.get(m.text) || !labels.files.has(m.text)) { stat.labelled++; continue }
    const p = pickOf(m)
    if (!p) { stat.none++; continue }
    changes.set(m.text, labelLine({text: m.text, label: p.sop, source: p.source, accepted_by: 'pick'}))
    lines.push({text: m.text, sop: p.sop, pick: p.pick, rule: RULE, spacy: m.spacy, rvss: m.rvss, spacyScore: m.spacyScore, rvssScore: m.rvssScore})
    stat.picked++; stat.byPick[p.pick] = (stat.byPick[p.pick] ?? 0) + 1
  }
  console.log(JSON.stringify(stat))
  if (named.dry) process.exit(0)
  const w = writeLabels(labels, changes)
  mkdirSync(provisional, {recursive: true})
  const part = extra => {
    const parts = readdirSync(provisional).filter(f => /^2026-11-30-bulk-general-pick-\d+\.jsonl$/u.test(f)).sort(), last = parts.at(-1)
    return last && statSync(`${provisional}/${last}`).size + extra < 35e6 ? `${provisional}/${last}` : `${provisional}/2026-11-30-bulk-general-pick-${String(parts.length + 1).padStart(2, '0')}.jsonl`
  }
  for (let i = 0; i < lines.length;) { let chunk = '', k = i; while (k < lines.length && chunk.length < 5e6) chunk += JSON.stringify(lines[k++]) + '\n'; appendFileSync(part(Buffer.byteLength(chunk)), chunk); i = k }
  console.log(JSON.stringify({rows: w.rows, files: w.files.length, missing: w.missing.length}))
} else { console.error('Usage: node pick.mjs check-draw | check-report | apply [--dry]'); process.exit(2) }
