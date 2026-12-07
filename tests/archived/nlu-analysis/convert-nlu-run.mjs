// Archived 2026-12-07 (it needs the old checker and the sop-knowledge-worlds checkout); the rules it applies stay live
// in tests/benchmark/syntax/convert-nlu.mjs.
// Evaluation only: rewrites the `nlu` circuits that judges accepted into `syntax` circuits and
// writes them as reference circuits, for comparison.
//   node tests/archived/nlu-analysis/convert-nlu-run.mjs [--out <file>] [--nlu <folder>] [--knowledge <folder>] [--report <file>] [--dry]
// It follows the table "How it relates to the `nlu` schema" of docs/syntax-schema.md and the rules of
// that document. A circuit is rewritten only when the rules settle every word; the others are left
// out and counted with the reason. Rejected `nlu` circuits are skipped.
// The file is written beside the registry of judged circuits, not into it: no judge has read these
// circuits in the `syntax` schema, so they are neither accepted nor labels, and no level counts them.
// A line is {text, sop, core, source: "reference", nlu: {judge, run, writtenBy}}.
// This is the one tool of the syntax benchmark that reads the old checker and, through it, the
// knowledge repository: the old checker gives the position of each quoted value in the message.
// No formalizer may depend on this file.
import {existsSync, readdirSync} from 'node:fs'
import {join, resolve, relative} from 'node:path'
import {pathToFileURL} from 'node:url'
import {writeCircuit, validateSyntax} from '../../../lib/syntax.mjs'
import {readArguments, readJsonl, writeJsonl, normalForm, packageRoot} from '../../benchmark/syntax/lib.mjs'
import {NotConverted, parseNlu, convert, placeValues} from '../../benchmark/syntax/convert-nlu.mjs'

const leave = reason => { throw new NotConverted(reason) }

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const {named} = readArguments(process.argv.slice(2))
  const legacy = join(packageRoot, '../webmeet-dataset/legacy')
  const nluDir = resolve(named.nlu ?? join(legacy, 'annotations-nlu-v1/judged'))
  const knowledgeDir = resolve(named.knowledge ?? join(packageRoot, '../sop-knowledge-worlds'))
  const outFile = resolve(typeof named.out === 'string' ? named.out : join(legacy, 'annotations-syntax-v1/reference/reference-nlu-v1.jsonl'))
  // the old checker, loaded here only: it reads the SOP parser of the knowledge repository
  const {createAnalysisValidator, sourceTokenMatches} = await import('../../../lib/check-analysis.mjs')
  const validate = await createAnalysisValidator({knowledgeDir})

  const rows = [], notConverted = [], reasons = new Map(), seenSource = new Set(), seenCore = new Set(), covered = new Set(), texts = new Set()
  let accepted = 0, rejected = 0, repeated = 0, same = 0
  for (const name of readdirSync(nluDir).filter(file => file.endsWith('.jsonl')).sort()) {
    for (const judged of readJsonl(join(nluDir, name))) {
      texts.add(judged.text)
      rejected += (judged.rejected ?? []).length
      for (const reading of judged.accepted ?? []) {
        if (seenSource.has(judged.text + '\0' + reading.sop)) { repeated++; continue }
        seenSource.add(judged.text + '\0' + reading.sop)
        accepted++
        try {
          const check = validate(judged.text, reading.sop, {alignSource: true})
          if (!check.valid) leave('the nlu circuit does not pass the old check')
          const wires = convert(judged.text, placeValues(judged.text, parseNlu(reading.sop), check.placements, sourceTokenMatches(judged.text)))
          let sop
          try { sop = writeCircuit(judged.text, wires) } catch (error) { leave('the writer refused the circuit: ' + (/^Words not covered/u.test(error.message) ? 'a word of the message has no place' : /claimed twice/u.test(error.message) ? 'a word is claimed twice' : /cross between wires/u.test(error.message) ? 'repeated words cross between wires' : error.message)) }
          const found = validateSyntax(judged.text, sop)
          if (!found.valid) leave('the syntax check refused the circuit: ' + [...new Set(found.findings.map(finding => finding.code))].join(', '))
          const normal = normalForm(judged.text, sop)
          if (seenCore.has(judged.text + '\0' + normal.core)) { same++; continue }
          seenCore.add(judged.text + '\0' + normal.core)
          covered.add(judged.text)
          rows.push({text: judged.text, sop: normal.sop, core: normal.core, source: 'reference',
            nlu: {judge: judged.judge ?? 'unknown', run: judged.run ?? name.replace(/\.jsonl$/u, ''), writtenBy: reading.source}})
        } catch (error) {
          if (!(error instanceof NotConverted)) throw error
          reasons.set(error.message, (reasons.get(error.message) ?? 0) + 1)
          notConverted.push({text: judged.text, reason: error.message, nlu: reading.sop})
        }
      }
    }
  }
  const failed = notConverted.length
  console.log(`${accepted} accepted nlu circuits of ${texts.size} messages (${repeated} repeats of the same circuit left aside; ${rejected} rejected circuits skipped).`)
  console.log(`Converted: ${accepted - failed} (${(100 * (accepted - failed) / accepted).toFixed(1)}%). They give ${rows.length} distinct syntax circuits (${same} have the same core as another one of their message), for ${covered.size} of the ${texts.size} messages.`)
  console.log(`Not converted: ${failed} (${(100 * failed / accepted).toFixed(1)}%).\n\n| Reason | Circuits |\n| --- | ---: |`)
  for (const [reason, count] of [...reasons].sort((a, b) => b[1] - a[1])) console.log(`| ${reason} | ${count} |`)
  if (typeof named.report === 'string') { writeJsonl(resolve(named.report), notConverted); console.log(`\nThe circuits that were not converted, with the reason: ${relative(process.cwd(), resolve(named.report))}`) }
  if (named.dry) console.log('\n--dry: nothing written.')
  else {
    const replaced = existsSync(outFile)
    writeJsonl(outFile, rows)
    console.log(`\n${replaced ? 'Written again' : 'Written'}: ${outFile} (${rows.length} lines)`)
  }
}
