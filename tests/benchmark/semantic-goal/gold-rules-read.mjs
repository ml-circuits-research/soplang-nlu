// The current goal rules' circuits of the gold turns (strategies/goal-rules, hints off), from the brainVSS syntax
// readings cached in $SOP_NLU_LOCAL_DATA/semantic-goal/gold/syntax/<model>/ (gold-set.mjs, gold-metrics.mjs).
import {spawnSync} from 'node:child_process'
import {existsSync, readFileSync, realpathSync, rmSync, writeFileSync} from 'node:fs'
import {basename, dirname, join} from 'node:path'
import {fileURLToPath} from 'node:url'
import {rowKey} from './sample.mjs'
import {LOCAL_DATA} from '../../../lib/local-paths.mjs'

const here = dirname(fileURLToPath(import.meta.url))

/** The rules' circuits of the gold turns, from the cached syntax readings: Map rowKey -> [sop]. */
export function rulesOnGold(gold) {
  const model = basename(process.env.SOP_NLU_BRAINVSS_MODEL ?? realpathSync(join(LOCAL_DATA, 'brainvss/model/current')))
  const dir = join(LOCAL_DATA, 'semantic-goal/gold/syntax', model)
  if (!existsSync(dir)) throw Error(`no syntax readings of the gold for ${model}: run run-baseline.mjs read on the gold rows into ${dir}`)
  const tag = `metrics-${process.pid}`, rowsFile = join(dir, `${tag}.rows.jsonl`)
  writeFileSync(rowsFile, gold.map(r => JSON.stringify({context: r.context, input: r.input})).join('\n') + '\n')
  const env = {...process.env}; delete env.SOP_GOAL_HINTS; delete env.SOP_NLU_SEGMENTER_HINTS
  const run = spawnSync(process.execPath, [join(here, 'run-baseline.mjs'), 'goals', rowsFile, dir, '--reader', 'brainvss', '--tag', tag], {env, encoding: 'utf8', maxBuffer: 1 << 28})
  if (run.status !== 0) throw Error('rules run failed: ' + (run.stderr || run.stdout).slice(-800))
  const out = join(dir, `baseline.${tag}.jsonl`), m = new Map()
  for (const l of readFileSync(out, 'utf8').split('\n').filter(Boolean)) { const r = JSON.parse(l); m.set(rowKey(r.context, r.input), r.goals ?? []) }
  for (const f of [rowsFile, out, join(dir, `judge-input.${tag}.jsonl`)]) rmSync(f, {force: true})
  const notRead = Number(/pieces not read (\d+)/u.exec(run.stdout)?.[1] ?? 0)
  return {preds: m, notRead, model}
}

