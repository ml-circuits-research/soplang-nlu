// Fills the further variants of the labels from the registry of judged circuits, once, after the dataset learnt to
// hold several acceptable circuits per message (owner's decision of 2026-11-29: sop, then sop2 and sop3).
//   node --max-old-space-size=24000 tests/benchmark/syntax/backfill-variants.mjs [--dry] [--registry <folder>] [--syntactic <folder>]
// For every message that has a label (a `sop` cell) and whose accepted circuits in the registry (by the newest
// decision of each core, readRegistry) include cores that are no variant of it yet, those circuits are appended as
// further variants while the message has fewer than three (MAX_VARIANTS). The best first:
//   1. a circuit a judge accepted or wrote (a registry line whose judge is not "agreement") before one settled by agreement;
//   2. then the one most strategies wrote (the names of its `source`, joined by +);
//   3. then the newest: the line of the registry file read last (the files are read in the order of their names,
//      which begin with their date).
// A further variant gets accepted_by "written" when a judge wrote it (source "judge"), "agreement" when it was settled
// by agreement, else "judge", as acceptedCircuitsOf says. The primary label never changes, and a circuit the registry
// holds as rejected is never taken. Messages are found by their text only. With --dry nothing is written: the counts
// say what would change.
import {resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
import {readArguments, readRegistry, readLabels, writeLabels, defaultRegistryDir, syntacticDirOf, MAX_VARIANTS} from './lib.mjs'

/**
 * The further variants to append to every labelled message, from the registry.
 * @returns {changes: Map text -> {text, label, source, accepted_by, extra}, counts}
 */
export function backfill(labels, registry) {
  const order = new Map(registry.files.map((name, at) => [name, at]))
  const counts = {labelled: labels.size, withRegistryCircuits: 0, withOtherAcceptedCores: 0, messagesChanged: 0, withOneMore: 0, withTwoMore: 0,
    variantsAdded: 0, byJudge: 0, written: 0, byAgreement: 0, alreadyFull: 0, leftOut: 0, registryMessagesWithoutLabel: 0}
  const changes = new Map()
  const strategiesOf = line => String(line.source ?? '').split('+').filter(Boolean).length
  const judged = line => line.judge !== 'agreement'
  for (const [text, circuits] of registry.byText) {
    const label = labels.get(text)
    const accepted = [...circuits.values()].filter(line => line.verdict === 'accepted')
    if (!accepted.length) continue
    if (!label) { counts.registryMessagesWithoutLabel++; continue }
    counts.withRegistryCircuits++
    const variants = labels.variants(text), cores = new Set(variants.map(line => line.core).filter(Boolean))
    const candidates = accepted.filter(line => !cores.has(line.core))
      .sort((a, b) => Number(judged(b)) - Number(judged(a)) || strategiesOf(b) - strategiesOf(a) || (order.get(b.file) ?? -1) - (order.get(a.file) ?? -1))
    if (!candidates.length) continue
    counts.withOtherAcceptedCores++
    const room = MAX_VARIANTS - variants.length
    if (room <= 0) { counts.alreadyFull++; counts.leftOut += candidates.length; continue }
    const taken = candidates.slice(0, room)
    counts.leftOut += candidates.length - taken.length
    const extra = [...label.extra ?? [], ...taken.map(line => ({label: line.sop, source: line.source ?? '', accepted_by: line.judge === 'agreement' ? 'agreement' : line.source === 'judge' ? 'written' : 'judge'}))]
    for (const variant of extra.slice(label.extra?.length ?? 0)) counts[variant.accepted_by === 'agreement' ? 'byAgreement' : variant.accepted_by === 'written' ? 'written' : 'byJudge']++
    counts.variantsAdded += taken.length
    counts[taken.length === 1 ? 'withOneMore' : 'withTwoMore']++
    counts.messagesChanged++
    changes.set(text, {text, label: label.label, source: label.source, accepted_by: label.accepted_by,
      extra: extra.map(({label: sop, source, accepted_by}) => ({label: sop, source, accepted_by}))})
  }
  return {changes, counts}
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const {named} = readArguments(process.argv.slice(2))
  const registryDir = typeof named.registry === 'string' ? named.registry : defaultRegistryDir
  const syntacticDir = syntacticDirOf(registryDir, named.syntactic)
  const registry = readRegistry(registryDir), labels = readLabels(syntacticDir)
  const {changes, counts} = backfill(labels, registry)
  const files = new Set([...changes.keys()].flatMap(text => [labels.files.get(text), ...labels.also.get(text) ?? []].filter(Boolean)))
  console.log(JSON.stringify({registryFiles: registry.files.length, registryLines: registry.rows, ...counts, filesToWrite: files.size}, null, 1))
  if (named.dry) { console.log('--dry: nothing written.'); process.exit(0) }
  const written = writeLabels(labels, changes)
  console.log(`${written.rows} rows written in ${written.files.length} files of ${syntacticDir}` + (written.missing.length ? `; ${written.missing.length} messages have no row` : '') + '.')
}
