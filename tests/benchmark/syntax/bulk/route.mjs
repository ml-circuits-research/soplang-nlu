#!/usr/bin/env node
// Bulk labelling, step 5a: the calibrated rule splits every read and scored message into an auto-label or a Codex row.
//   node tests/benchmark/syntax/bulk/route.mjs route    chunks/messages-XX.jsonl -> routed/auto-XX.jsonl + routed/codex-XX.jsonl
//                                                       (chunks routed already are skipped)
//   node tests/benchmark/syntax/bulk/route.mjs apply [--dry]   writes the labels of every auto row whose message has no
//        label yet (accepted_by "agreement", source "spacy+rvss") and appends it to the provenance file
//        webmeet-dataset/legacy/annotations-syntax-v1/verified/2026-11-29-bulk-general-NN.jsonl (parts of <= ~35 MB) {text, sop, score, rule, calibration}
//        (calibration: the rule's estimated share right and its one-sided 95% lower bound, rule.json)
// The rule is $SOP_NLU_RUNS/2026-11-29-bulk-general/rule.json {name, thresholds: {corpus: minimum score}}: spaCy and rVSS
// write the same core and the verifier's score of that circuit reaches the corpus's threshold (a corpus without a
// threshold is never auto-labelled). Codex rows: {text, sop, alt, score, kind}: sop is spaCy's circuit (kind "spacy"),
// alt rVSS's where it differs; a message without a valid spaCy circuit gets rVSS's as sop (kind "rvss"); a message
// with neither is kind "none" (sop empty). Messages are found by text.
import {appendFileSync, existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync} from 'node:fs'
import {packageRoot, readArguments, readLabels, writeLabels, labelLine, defaultSyntacticDir} from '../lib.mjs'
import {LOCAL_DATA, RUNS} from '../../../../lib/local-paths.mjs'

const dir = LOCAL_DATA + '/bulk-general', routed = dir + '/routed'
const ruleFile = RUNS + '/2026-11-29-bulk-general/rule.json'
const verifiedDir = packageRoot + '/../webmeet-dataset/legacy/annotations-syntax-v1/verified'
// the provenance file is written in parts of at most ~35 MB: 2026-11-29-bulk-general-01.jsonl, -02, ...
const provenancePart = extra => {
  const parts = readdirSync(verifiedDir).filter(f => /^2026-11-29-bulk-general-\d+\.jsonl$/u.test(f)).sort()
  const last = parts.at(-1)
  if (last && statSync(verifiedDir + '/' + last).size + extra < 35e6) return verifiedDir + '/' + last
  return `${verifiedDir}/2026-11-29-bulk-general-${String(parts.length + 1).padStart(2, '0')}.jsonl`
}
const read = file => readFileSync(file, 'utf8').split('\n').filter(Boolean).map(l => JSON.parse(l))
const write = (file, rows) => writeFileSync(file, rows.map(r => JSON.stringify(r)).join('\n') + (rows.length ? '\n' : ''))
const {words, named} = readArguments(process.argv.slice(2))
mkdirSync(routed, {recursive: true})

if (words[0] === 'route') {
  const rule = JSON.parse(readFileSync(ruleFile, 'utf8')), report = {}
  for (const f of readdirSync(dir + '/chunks').filter(f => /^messages-\d+\.jsonl$/u.test(f)).sort()) {
    const x = f.slice(9, -6)
    if (existsSync(`${routed}/codex-${x}.jsonl`)) continue
    const auto = [], codex = []
    for (const m of read(`${dir}/chunks/${f}`)) {
      const t = rule.thresholds[m.corpus]
      if (m.agree && t !== undefined && m.spacyScore !== null && m.spacyScore >= t) auto.push({text: m.text, sop: m.spacy, score: m.spacyScore, rule: rule.name})
      else if (m.spacy) codex.push({text: m.text, sop: m.spacy, alt: m.agree ? '' : m.rvss ?? '', score: m.spacyScore ?? 0, kind: 'spacy', agree: m.agree, corpus: m.corpus})
      else if (m.rvss) codex.push({text: m.text, sop: m.rvss, alt: '', score: m.rvssScore ?? 0, kind: 'rvss', agree: false, corpus: m.corpus})
      else codex.push({text: m.text, sop: '', alt: '', score: 0, kind: 'none', agree: false, corpus: m.corpus})
    }
    write(`${routed}/auto-${x}.jsonl`, auto); write(`${routed}/codex-${x}.jsonl`, codex)
    report[x] = {auto: auto.length, codex: codex.length, rvssOnly: codex.filter(r => r.kind === 'rvss').length, none: codex.filter(r => r.kind === 'none').length}
  }
  console.log(JSON.stringify(report))
} else if (words[0] === 'apply') {
  const labels = readLabels(defaultSyntacticDir), changes = new Map(), lines = []
  const {estimate} = JSON.parse(readFileSync(ruleFile, 'utf8'))
  const calibration = estimate ? {share: Math.round(estimate.share * 1e4) / 1e4, lower5: Math.round(estimate.lower5 * 1e4) / 1e4, judged: estimate.judged} : null
  const stat = {auto: 0, labelled: 0, alreadyLabelled: 0, gone: 0}
  for (const f of readdirSync(routed).filter(f => /^auto-\d+\.jsonl$/u.test(f)).sort()) for (const r of read(`${routed}/${f}`)) {
    stat.auto++
    if (!labels.files.has(r.text)) { stat.gone++; continue }
    if (labels.get(r.text) || changes.has(r.text)) { stat.alreadyLabelled++; continue }
    changes.set(r.text, labelLine({text: r.text, label: r.sop, source: 'spacy+rvss', accepted_by: 'agreement'}))
    lines.push({text: r.text, sop: r.sop, score: Math.round(r.score * 1e6) / 1e6, rule: r.rule, calibration}); stat.labelled++
  }
  console.log(JSON.stringify(stat))
  if (named.dry) process.exit(0)
  const result = writeLabels(labels, changes)
  for (let i = 0; i < lines.length;) {
    let chunk = '', k = i
    while (k < lines.length && chunk.length < 5e6) chunk += JSON.stringify(lines[k++]) + '\n'
    appendFileSync(provenancePart(Buffer.byteLength(chunk)), chunk); i = k
  }
  console.log(JSON.stringify({rows: result.rows, files: result.files.length, missing: result.missing.length}))
} else { console.error('Usage: node route.mjs route | apply [--dry]'); process.exit(2) }
