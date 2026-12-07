#!/usr/bin/env node
// Calibration: the counts report.py puts in the README (population, Codex use) -> $SOP_NLU_RUNS/2026-11-28-calibration/facts.json
//   node facts.mjs <codex wall minutes>
import {readFileSync, readdirSync, writeFileSync} from 'node:fs'
import {packageRoot} from '../lib.mjs'
import {LOCAL_DATA, RUNS} from '../../../../lib/local-paths.mjs'

const dir = LOCAL_DATA + '/calibrate', res = RUNS + '/2026-11-28-calibration'
const jsonl = file => readFileSync(file, 'utf8').split('\n').filter(Boolean).map(l => JSON.parse(l))
const pop = jsonl(dir + '/population.jsonl')
const sample = jsonl(res + '/sample.jsonl')
const logs = folder => readdirSync(res + '/' + folder).filter(f => f.endsWith('.verdicts.log')).flatMap(f => jsonl(res + '/' + folder + '/' + f))
const verdicts = readdirSync(res + '/parts').filter(f => f.endsWith('.verdicts.jsonl')).flatMap(f => jsonl(res + '/parts/' + f))
const grades = {}
for (const v of verdicts) grades[v.grade] = (grades[v.grade] ?? 0) + 1
const spacyLogs = logs('parts'), rvssLogs = logs('parts-rvss')
const facts = {
  unlabelled: pop.filter(m => m.state === 'unlabelled').length,
  agreement: pop.filter(m => m.state === 'agreement').length,
  agreementSame: pop.filter(m => m.state === 'agreement' && m.labelIsSpacy).length,
  agreementOther: pop.filter(m => m.state === 'agreement' && !m.labelIsSpacy).length,
  inTraining: pop.filter(m => m.inTraining).length,
  inTrainingSample: sample.filter(r => r.inTraining).length,
  // the dataset commit when population.mjs read the labels (2026-11-28 22:38)
  datasetCommit: 'e23c423',
  rvssScored: jsonl(dir + '/scored-rvss.jsonl').length,
  rvssOutputs: (() => { const c = {}; for (const r of jsonl(dir + '/rvss-a19b-outputs.jsonl')) { const k = r.sop ? 'valid' : (r.error ?? 'none').split(':')[0]; c[k] = (c[k] ?? 0) + 1 } return c })(),
  codexCalls: spacyLogs.length + rvssLogs.length,
  codexRowsSpacy: spacyLogs.reduce((s, l) => s + l.rows, 0),
  codexRowsRvss: rvssLogs.reduce((s, l) => s + l.rows, 0),
  codexSecondsSum: [...spacyLogs, ...rvssLogs].reduce((s, l) => s + l.seconds, 0),
  codexMinutes: Number(process.argv[2] ?? 0),
  grades: Object.entries(grades).sort().map(([g, n]) => `${g} ${n}`).join(', '),
}
facts.codexRows = facts.codexRowsSpacy + facts.codexRowsRvss
writeFileSync(res + '/facts.json', JSON.stringify(facts, null, 1) + '\n')
console.log(facts)
