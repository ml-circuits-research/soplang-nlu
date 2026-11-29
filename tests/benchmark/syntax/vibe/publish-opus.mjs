// Publishes the verdicts of a judged packet folder (packet-NN.csv + .verdicts.jsonl) into the dataset.
//   node tests/benchmark/syntax/vibe/publish-opus.mjs <folder> --tag <name> --judge <model> [--keep-judged] [--dry]
// Registry: one new file <tag>.jsonl, one line per judged circuit (accepted or rejected) and, for each rejection,
// the judge's corrected circuit as an accepted line (source "judge").
// Labels: the accepted circuit of every message, the packet's one when L8 (accepted_by "judge", source --source), the
// corrected one otherwise (accepted_by "written", source "judge"), is added to the variants of the message (addVariant
// in lib.mjs; a message may have up to three acceptable circuits: sop, sop2, sop3):
//   - a message with no label gets it as its label;
//   - a primary label a judge already accepted or wrote (accepted_by "judge" or "written") stays, and a different
//     accepted circuit is appended as a variant while the message has fewer than three (else registry only);
//   - a primary label settled by agreement, or a plausible one, is replaced; the old one stays as a variant when it
//     was accepted (agreement) and this judge did not reject it.
// A packet circuit this judge rejects is dropped from the variants when agreement or less accepted it. Without
// --keep-judged this judge overrules earlier ones: a variant a judge accepted before and this judge rejects is dropped
// too (a rejected primary label gives its place to the corrected circuit). --keep-judged: a label a judge already
// accepted or wrote is never dropped (a cheaper first-pass judge, Codex, whose verdicts do not overrule a stronger one);
// its rows only gain variants.
// Rows are matched to dataset messages by text only; texts that are gone are skipped and counted.
// The registry file is split into <tag>-01.jsonl, -02, ... when it would pass ~35 MB.
// --source <name>: the strategy that wrote the packets' circuits (default spacy).
import {existsSync, readFileSync, readdirSync} from 'node:fs'
import {join, resolve} from 'node:path'
import {readArguments, readCsv, readJsonl, writeJsonl, readLabels, writeLabels, addVariant, normalForm, defaultRegistryDir, defaultSyntacticDir, readRegistry, lookup, JUDGED_BY} from '../lib.mjs'

const {words, named} = readArguments(process.argv.slice(2))
if (!words[0] || typeof named.tag !== 'string' || typeof named.judge !== 'string') { console.error('Usage: publish-opus.mjs <folder> --tag <name> --judge <model> [--dry]'); process.exit(2) }
const dir = resolve(words[0]), file = join(defaultRegistryDir, named.tag + '.jsonl')
if (existsSync(file) || existsSync(file.replace(/\.jsonl$/u, '-01.jsonl'))) { console.error(`${file} exists: choose another --tag.`); process.exit(1) }
const labels = readLabels(defaultSyntacticDir), registry = readRegistry(defaultRegistryDir)
const lines = [], changes = new Map(), stat = {rows: 0, accepted: 0, corrected: 0, gone: 0, newLabels: 0, replaced: 0, addedAsVariant: 0, confirmed: 0, same: 0, full: 0, duplicateLines: 0, bad: 0}
const seen = new Set()
const sopSource = typeof named.source === 'string' ? named.source : 'spacy'
const add = line => { const k = line.text + '\0' + line.core; if (seen.has(k) || lookup(registry, line.text, line.core)) { stat.duplicateLines++; return } seen.add(k); lines.push(line) }
for (const name of readdirSync(dir).filter(n => /^packet-\d+\.csv$/u.test(n) && existsSync(join(dir, n.replace('.csv', '.verdicts.jsonl')))).sort()) {
  const [, ...rows] = readCsv(readFileSync(join(dir, name), 'utf8'))
  const verdicts = new Map(readJsonl(join(dir, name.replace('.csv', '.verdicts.jsonl'))).map(v => [v.n, v]))
  for (const [n, text, sop] of rows) {
    const v = verdicts.get(Number(n))
    if (!v) { stat.bad++; continue }
    stat.rows++
    if (!labels.files.has(text)) { stat.gone++; continue }
    const good = v.grade === 'L8'
    const spacy = normalForm(text, sop)
    if (!spacy) stat.unreadableSpacy = (stat.unreadableSpacy ?? 0) + 1
    if (spacy) add({text, sop: spacy.sop, core: spacy.core, verdict: good ? 'accepted' : 'rejected', grade: v.grade, note: v.note, judge: named.judge, run: named.tag, source: sopSource})
    let label = spacy?.sop, source = sopSource, by = 'judge'
    if (good && !spacy) { stat.bad++; continue }
    if (good) stat.accepted++
    else {
      const fix = v.sop && normalForm(text, v.sop)
      if (!fix) { stat.bad++; continue }
      add({text, sop: fix.sop, core: fix.core, verdict: 'accepted', grade: 'L8', note: 'written by the judge as the corrected circuit: ' + v.note, judge: named.judge, run: named.tag, source: 'judge'})
      label = fix.sop; source = 'judge'; by = 'written'; stat.corrected++
    }
    const old = changes.get(text) ?? labels.get(text)
    if (old && named['keep-judged'] && JUDGED_BY.includes(old.accepted_by)) stat.keptJudged = (stat.keptJudged ?? 0) + 1
    // the packet's circuit, when this judge rejects it, and what the registry holds as rejected are no variants to keep
    const rejected = core => (!good && core === spacy?.core) || lookup(registry, text, core)?.verdict === 'rejected'
    const result = addVariant(text, old, {label, source, accepted_by: by}, {rejected, overrule: !named['keep-judged']})
    stat[{first: 'newLabels', replaced: 'replaced', variant: 'addedAsVariant', confirmed: 'confirmed', same: 'same', full: 'full', unaccepted: 'same'}[result.how]]++
    if (result.line) changes.set(text, result.line)
  }
}
console.log(stat)
if (named.dry) process.exit(0)
// files stay under ~35 MB (GitHub refuses files over 100 MB): a large registry part is written as <tag>-01.jsonl, -02, ...
const parts = [[]]; let bytes = 0
for (const line of lines) { const size = Buffer.byteLength(JSON.stringify(line)) + 1; if (bytes + size > 35e6 && parts.at(-1).length) { parts.push([]); bytes = 0 } parts.at(-1).push(line); bytes += size }
const written = parts.length === 1 ? [file] : parts.map((_, k) => file.replace(/\.jsonl$/u, `-${String(k + 1).padStart(2, '0')}.jsonl`))
parts.forEach((part, k) => writeJsonl(written[k], part))
const w = writeLabels(labels, new Map([...changes].map(([text, line]) => [text, {...line, extra: line.extra ?? []}])))
console.log(`registry ${lines.length} lines -> ${written.join(', ')}; labels rows written ${w.rows} in ${w.files.length} files; missing ${w.missing.length}`)
