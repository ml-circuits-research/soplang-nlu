// Publishes the corrected circuits that the judges of a run wrote for the circuits they rejected.
//   node tests/benchmark/syntax/publish-corrections.mjs <run-folder> --tag <name> --judge <model> [--dry]
// Run it after judge-publish.mjs. <run-folder>/judging/corrections-<k>.jsonl holds {n, sop[, grade]} for row n of
// packet-<k>.jsonl ({n, text, sop}). Every corrected circuit valid for its text goes into the registry as an accepted
// line (source "judge") in a new file <tag>.jsonl, so training sees it. It is added to the variants of its message
// (accepted_by "written", source "judge"; addVariant in lib.mjs; a message may have up to three acceptable circuits):
// a message with no label gets it as its label; a primary label a judge accepted or wrote (accepted_by judge or
// written) stays and the correction is appended as a variant while the message has fewer than three; a primary label
// settled by agreement is replaced, and stays as a variant unless the registry holds it as rejected.
import {existsSync, readdirSync} from 'node:fs'
import {join, resolve} from 'node:path'
import {readArguments, readJsonl, writeJsonl, readLabels, writeLabels, addVariant, normalForm, readRegistry, lookup, defaultRegistryDir, defaultSyntacticDir} from './lib.mjs'

const {words, named} = readArguments(process.argv.slice(2))
if (!words[0] || typeof named.tag !== 'string' || typeof named.judge !== 'string') { console.error('Usage: publish-corrections.mjs <run-folder> --tag <name> --judge <model> [--dry]'); process.exit(2) }
const judging = join(resolve(words[0]), 'judging'), file = join(defaultRegistryDir, named.tag + '.jsonl')
if (existsSync(file)) { console.error(`${file} exists: choose another --tag.`); process.exit(1) }
const labels = readLabels(defaultSyntacticDir), registry = readRegistry(defaultRegistryDir)
const lines = [], changes = new Map(), seen = new Set()
const stat = {corrections: 0, invalid: 0, gone: 0, inRegistry: 0, newLabels: 0, replacedAgreement: 0, addedAsVariant: 0, same: 0, full: 0}
for (const name of readdirSync(judging).filter(n => /^corrections-\d+\.jsonl$/u.test(n))) {
  const k = name.match(/\d+/u)[0], rows = new Map(readJsonl(join(judging, `packet-${k}.jsonl`)).map(r => [r.n, r]))
  for (const c of readJsonl(join(judging, name))) {
    stat.corrections++
    const row = rows.get(c.n), fix = row && normalForm(row.text, c.sop)
    if (!fix) { stat.invalid++; continue }
    if (!labels.files.has(row.text)) { stat.gone++; continue }
    const key = row.text + '\0' + fix.core
    if (seen.has(key) || lookup(registry, row.text, fix.core)) stat.inRegistry++
    else { seen.add(key); lines.push({text: row.text, sop: fix.sop, core: fix.core, verdict: 'accepted', grade: 'L8', note: 'written by the judge as the corrected circuit of a rejected one', judge: named.judge, run: named.tag, source: 'judge'}) }
    const old = changes.get(row.text) ?? labels.get(row.text)
    const result = addVariant(row.text, old, {label: fix.sop, source: 'judge', accepted_by: 'written'}, {rejected: core => lookup(registry, row.text, core)?.verdict === 'rejected'})
    stat[{first: 'newLabels', replaced: 'replacedAgreement', variant: 'addedAsVariant', confirmed: 'same', same: 'same', full: 'full', unaccepted: 'same'}[result.how]]++
    if (result.line) changes.set(row.text, result.line)
  }
}
console.log(stat)
if (named.dry) process.exit(0)
writeJsonl(file, lines)
const w = writeLabels(labels, new Map([...changes].map(([text, line]) => [text, {...line, extra: line.extra ?? []}])))
console.log(`registry ${lines.length} lines -> ${file}; label rows written ${w.rows} in ${w.files.length} files; missing ${w.missing.length}`)
