// Training rows of the goal scorers (goalscore.mjs; docs/results/2026-12-09-learned-goal-split-type): the judged,
// accepted training rows of webmeet-dataset/semantic-goal/train, with their goals (goal1 … goalN, or their `typed`
// form). TRAINING rows only: never eval/ (fresh, gold), corpus-annotations, legacy/; the gold turns, the held-out
// development half dev-b (goal-seg-dev.mjs select) and every evaluation text (cutter/eval-texts.mjs) are left out.
// texts/ (long dialogue sessions, minutes of reading each) is left out too.
//   node strategies/goal-rules/goalscore-rows.mjs <out-dir> [--dev-b <dev-b.csv>]
//        -> <out>/train.csv (columns as the gold: id, kind, source, source_id, origin, context, input, goal1 …, variants,
//           annotation)
//           <out>/train.rows.jsonl (context, input: the rows run-baseline.mjs reads), <out>/train.stats.json
// Goals per goal (2026-12-11, evaluation audit D2): only the goal columns lib/train-filter.mjs usableGoals allows (a
// goal DeepSeek rejected, marked not-for-training, or not judged on its current circuit is left out; rows made by
// asking give none); before, a row with accepted_by gave every goal column. The stats count what the filter blocks and
// why, over all training rows (census) and over the rows read here.
// Annotation (audit D1): `annotation` = full when the row is fully adjudicated: a route the filter judges, every goal
// judged and usable, and the goals hold every content word of the input (validateGoals coverage); else partial (a goal
// left out, a route not judged goal by goal, or words of the input no goal holds). goalscore-data.mjs takes the absence
// of a goal as a negative only on full rows.
import {createHash} from 'node:crypto'
import {mkdirSync, readFileSync, readdirSync, statSync, writeFileSync} from 'node:fs'
import {join, relative, resolve} from 'node:path'
import {readCsv, writeCsv} from '../../tests/benchmark/syntax/lib.mjs'
import {SG_ROOT} from '../../lib/dataset-paths.mjs'
import {LOCAL_DATA} from '../../lib/local-paths.mjs'
import {goldKeys, kindOf} from '../../tests/benchmark/semantic-goal/gold-set.mjs'
import {rowKey} from '../../tests/benchmark/semantic-goal/sample.mjs'
import {loadEvalTexts} from '../cutter/eval-texts.mjs'
import {dsVerdicts, filtered, goalColumns, goalsExcluded, sopHash, usableGoals} from '../../lib/train-filter.mjs'
import {validateGoals} from '../../lib/semantic-goal.mjs'

const args = process.argv.slice(2), named = {}, files = []
for (let i = 0; i < args.length; i++) { if (args[i].startsWith('--')) named[args[i].slice(2)] = args[++i]; else files.push(args[i]) }
const out = resolve(files[0] ?? join(LOCAL_DATA, 'goal-rules/goalscore'))
const devB = named['dev-b'] ?? join(LOCAL_DATA, 'semantic-goal/goal-seg/dev-b.csv')
const csvFiles = dir => readdirSync(dir).sort().flatMap(f => { const p = join(dir, f); return statSync(p).isDirectory() ? csvFiles(p) : f.endsWith('.csv') ? [p] : [] })

const skip = goldKeys(), held = new Set(), heldTexts = [], evalTexts = loadEvalTexts()
const flat = t => (t ?? '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim()
{ const [h, ...b] = readCsv(readFileSync(devB, 'utf8')); const ci = h.indexOf('context'), ii = h.indexOf('input'); for (const r of b) { held.add(rowKey(r[ci] ?? '', r[ii] ?? '')); heldTexts.push(flat(r[ii])) } }
// a piece of a dev-b turn (a sentence of real-segments) is left out too: its words would be seen in training
const inHeld = text => { const t = flat(text); return t.split(' ').length >= 4 && heldTexts.some(h => h.includes(t)) }
const train = join(SG_ROOT, 'train'), rows = [], seen = new Set(), stats = {read: 0, accepted: 0, gold: 0, devB: 0, evalText: 0, dup: 0}
/** What usableGoals does to the goals of rows with accepted_by and an input: allowed, blocked and why. */
const blank = () => ({rows: 0, goals: 0, allowed: 0, allowedUnfilteredRoute: 0, blocked: 0, rejected: 0, notForTraining: 0, notJudged: 0, staleHash: 0, askRoute: 0})
function census(c, r) {
  const goals = goalColumns(r), {cols} = usableGoals(r), v = dsVerdicts(r)
  c.rows++; c.goals += goals.length; c.allowed += cols.size
  if (!filtered(r) && !goalsExcluded(r)) c.allowedUnfilteredRoute += cols.size
  for (const {col, sop} of goals) {
    if (cols.has(col)) continue
    c.blocked++
    const d = v[col]
    if (goalsExcluded(r)) c.askRoute++
    else if (!d) c.notJudged++
    else if (d.sop !== sopHash(sop)) c.staleHash++
    else if (d.verdict === 'rejected') c.rejected++
    else if (d.verdict === 'not-for-training') c.notForTraining++
    else c.notJudged++
  }
}
stats.census = {allTrain: {read: 0, ...blank()}, sources: blank(), annotation: {full: 0, partial: 0}}
for (const file of csvFiles(train)) {
  const source = relative(train, file).split('/').slice(0, -1).join('/')
  const eligible = !/^(texts|legacy|eval)\b/u.test(source)
  const [header, ...body] = readCsv(readFileSync(file, 'utf8'))
  for (const cells of body) {
    const r = Object.fromEntries(header.map((h, i) => [h, cells[i] ?? '']))
    stats.census.allTrain.read++
    if (r.accepted_by && r.input?.trim()) { census(stats.census.allTrain, r); if (eligible) census(stats.census.sources, r) }
    if (!eligible) continue
    stats.read++
    if (!r.accepted_by || !r.input?.trim()) continue
    // the goal columns the per-goal filter allows, in order (typed form first, as goalColumns reads them)
    const use = usableGoals(r), all = goalColumns(r)
    const goals = all.filter(g => use.cols.has(g.col)).map(g => g.sop)
    if (!goals.length) continue
    stats.accepted++
    const key = rowKey(r.context, r.input)
    if (skip.has(key)) { stats.gold++; continue }
    if (held.has(key) || inHeld(r.input)) { stats.devB++; continue }
    if (seen.has(key)) { stats.dup++; continue }
    if (evalTexts.excluded(r.input)) { stats.evalText++; continue }
    seen.add(key)
    const id = createHash('sha256').update(key).digest('hex').slice(0, 12)
    let missing = 1
    try { missing = validateGoals({context: r.context ?? '', input: r.input, goals}).coverage.missing } catch {}
    const annotation = use.judged && use.all && filtered(r) && missing === 0 ? 'full' : 'partial'
    stats.census.annotation[annotation]++
    rows.push({id, kind: kindOf(r.context, r.input), source, source_id: r.source_id, origin: r.written_by ?? '', context: r.context ?? '', input: r.input, goals, annotation})
  }
}
mkdirSync(out, {recursive: true})
const width = Math.max(...rows.map(r => r.goals.length))
const header = ['id', 'kind', 'source', 'source_id', 'origin', 'context', 'input', ...Array.from({length: width}, (_, i) => `goal${i + 1}`), 'variants', 'annotation']
writeFileSync(join(out, 'train.csv'), writeCsv(header, rows.map(r => [r.id, r.kind, r.source, r.source_id, r.origin, r.context, r.input, ...Array.from({length: width}, (_, i) => r.goals[i] ?? ''), '', r.annotation])))
writeFileSync(join(out, 'train.rows.jsonl'), rows.map(r => JSON.stringify({context: r.context, input: r.input})).join('\n') + '\n')
stats.rows = rows.length; stats.goals = rows.reduce((n, r) => n + r.goals.length, 0)
stats.bySource = Object.fromEntries(Object.entries(Object.groupBy(rows, r => r.source)).map(([k, v]) => [k, v.length]))
writeFileSync(join(out, 'train.stats.json'), JSON.stringify(stats, null, 1) + '\n')
console.log(JSON.stringify(stats))
