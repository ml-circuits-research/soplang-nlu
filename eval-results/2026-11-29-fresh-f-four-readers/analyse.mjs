// GOAL by area (webmeet / general) and the kinds of rejection per reader, for this run.
//   node eval-results/2026-11-29-fresh-f-four-readers/analyse.mjs
// Levels come from levelOf in tests/benchmark/syntax/lib.mjs, exactly as table.mjs counts them. A message is "general"
// when its id in sample.json.gz starts with "general/", "webmeet" otherwise. A rejected circuit (L1 to L6) takes its
// note from this run's verdict, or else from the registry line that judged it. Kinds: the grade (what rules.md says
// it means) and the topics its note names (a note can name several). Writes analysis.json and analysis.md here.
import {readFileSync, writeFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {join, dirname} from 'node:path'
import {fileURLToPath} from 'node:url'
import {readOutputs, readRegistry, readRunVerdicts, readLabels, readLabelsBefore, levelOf, lookup, LEVELS, GOAL_LEVELS,
  defaultRegistryDir, syntacticDirOf} from '../../tests/benchmark/syntax/lib.mjs'

const runDir = dirname(fileURLToPath(import.meta.url))
const sample = JSON.parse(gunzipSync(readFileSync(join(runDir, 'sample.json.gz'))))
const areaOf = new Map(sample.map(row => [row.id, row.id.startsWith('general/') ? 'general' : 'webmeet']))
const outputs = readOutputs(runDir), registry = readRegistry(defaultRegistryDir)
let present = null
const labelsNow = () => present ??= readLabels(syntacticDirOf(defaultRegistryDir))
const labels = readLabelsBefore(runDir, labelsNow)
const {verdicts} = readRunVerdicts(runDir)

const GRADE_MEANING = {L1: 'a clause is wrong (form, verb, auxiliary, words of another clause, ellipsis missing)', L2: 'a content word held as discourse',
  L3: 'words in the wrong wire or a wrong tie (nominal split or merged, head, subject, relation end, conjunct)', L4: 'states what the message does not say',
  L5: 'a clause of the message is not written', L6: 'something left untied inside a clause'}
const TOPICS = [
  ['head', /\bhead\b/iu], ['nominal split or merged', /\bsplit|merge|one nominal|own nominal|separate nominal|belongs? (?:in|to) the nominal|same nominal/iu],
  ['relation end or start', /\brelation|\bmarker|attach|\bends? |\bstart/iu], ['coordination, conjuncts', /coordinat|conjunct/iu],
  ['subject', /\bsubject/iu], ['clause form', /\bform\b|interrogative|imperative|declarative|fragment|question/iu],
  ['verb or auxiliary', /\bverb\b|auxiliary|negation/iu], ['clause missing or merged', /\bclause/iu], ['complement', /complement/iu],
  ['linking word as modifier or dependent', /modifier|dependent/iu], ['discourse', /discourse/iu], ['ellipsis', /ellipsis/iu],
  ['untied', /untied|tied to nothing|not tied|left loose/iu]]

const result = {}
for (const {strategy, rows} of outputs) {
  const byArea = {webmeet: {messages: 0, goal: 0, waiting: 0, levels: Object.fromEntries(LEVELS.map(l => [l, 0]))}, general: {messages: 0, goal: 0, waiting: 0, levels: Object.fromEntries(LEVELS.map(l => [l, 0]))}}
  const grades = {}, topics = {}, judgedBy = {run: 0, registry: 0}
  for (const row of rows) {
    const area = byArea[areaOf.get(row.id)], level = levelOf(row, registry, verdicts, labels, labelsNow)
    area.messages++
    if (level === 'waiting') { area.waiting++; continue }
    area.levels[level]++
    if (GOAL_LEVELS.includes(level)) area.goal++
    if (!/^L[1-6]$/u.test(level)) continue
    grades[level] = (grades[level] ?? 0) + 1
    const here = verdicts.get(row.text)?.get(row.core), there = here ? null : lookup(registry, row.text, row.core)
    judgedBy[here ? 'run' : 'registry']++
    const note = (here ?? there)?.note ?? ''
    for (const [topic, pattern] of TOPICS) if (pattern.test(note)) topics[topic] = (topics[topic] ?? 0) + 1
  }
  for (const area of Object.values(byArea)) area.goalShare = area.messages ? area.goal / area.messages : null
  result[strategy] = {byArea, rejected: Object.values(grades).reduce((a, b) => a + b, 0), judgedBy, grades, topics}
}
const pct = share => share === null ? '—' : (100 * share).toFixed(1) + '%'
const sorted = counts => Object.entries(counts).sort((a, b) => b[1] - a[1])
let md = '# GOAL by area and rejection kinds\n\n| Reader | webmeet GOAL | webmeet waiting | general GOAL | general waiting |\n| --- | ---: | ---: | ---: | ---: |\n'
for (const [name, r] of Object.entries(result)) md += `| ${name} | ${pct(r.byArea.webmeet.goalShare)} (${r.byArea.webmeet.goal}/${r.byArea.webmeet.messages}) | ${r.byArea.webmeet.waiting} | ${pct(r.byArea.general.goalShare)} (${r.byArea.general.goal}/${r.byArea.general.messages}) | ${r.byArea.general.waiting} |\n`
md += '\n## Rejections per reader\n\nGrades as rules.md defines them: ' + Object.entries(GRADE_MEANING).map(([g, m]) => `${g} ${m}`).join('; ') + '.\n'
for (const [name, r] of Object.entries(result)) {
  md += `\n### ${name}\n\n${r.rejected} rejected circuits (${r.judgedBy.run} judged in this run, ${r.judgedBy.registry} by the registry).\n\n`
  md += '| Grade | Circuits |\n| --- | ---: |\n' + sorted(r.grades).map(([g, c]) => `| ${g} | ${c} |`).join('\n') + '\n\n'
  md += '| Topic the note names | Circuits |\n| --- | ---: |\n' + sorted(r.topics).map(([t, c]) => `| ${t} | ${c} |`).join('\n') + '\n'
}
writeFileSync(join(runDir, 'analysis.json'), JSON.stringify(result, null, 1) + '\n')
writeFileSync(join(runDir, 'analysis.md'), md)
console.log(md)
