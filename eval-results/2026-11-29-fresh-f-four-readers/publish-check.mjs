// Before judge-publish.mjs: which labels publishing this run's verdicts would change, and who judged them.
//   node eval-results/2026-11-29-fresh-f-four-readers/publish-check.mjs
// judge-publish.mjs writes every circuit accepted in the run as the label of its message, whatever label the message
// had (labelChanges in lib.mjs). This lists, for the messages whose label would change, how the label stands now:
// accepted_by, and the judge of the registry line that holds the label's circuit (an Opus judge, Codex, agreement...).
import {join, dirname} from 'node:path'
import {fileURLToPath} from 'node:url'
import {readRegistry, readItems, readVerdictFiles, readAgreement, runVerdicts, publication, readLabels, labelChanges, lookup,
  defaultRegistryDir, syntacticDirOf} from '../../tests/benchmark/syntax/lib.mjs'

const runDir = dirname(fileURLToPath(import.meta.url))
const registry = readRegistry(defaultRegistryDir), labels = readLabels(syntacticDirOf(defaultRegistryDir))
const items = readItems(runDir), read = readVerdictFiles(runDir)
const verdicts = runVerdicts(items, read.verdicts, readAgreement(runDir))
const {rows, accepted, counts} = publication(items, verdicts, registry, {tag: 'check', judge: 'gpt-6.2-sol'})
const {changes, first, replaced} = labelChanges(labels, accepted)
const kinds = {}
for (const text of changes.keys()) {
  const label = labels.get(text)
  if (!label) { kinds['no label'] = (kinds['no label'] ?? 0) + 1; continue }
  const line = lookup(registry, text, label.core)
  const kind = `accepted_by=${label.accepted_by || '(empty)'}; registry judge=${line ? line.judge : '(no registry line)'}`
  kinds[kind] = (kinds[kind] ?? 0) + 1
}
console.log(JSON.stringify({problems: read.problems.length, rowsToPublish: rows.length, accepted: accepted.length, counts, labelChanges: changes.size, first, replaced, kinds}, null, 1))
