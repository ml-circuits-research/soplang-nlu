// Labels long texts (several sentences, paragraphs) with Codex, cutting a long text into parts only where no wire crosses:
//   node tests/benchmark/syntax/codex/long-label.mjs prepare <work-dir> --dirs <dataset dirs, comma-separated> [--max-words 80] [--part-words 60] [--per 300]
//       the rows without a circuit -> <work-dir>/rows.jsonl {id, text, dir} and, through long-cuts.py (spaCy, CPU), the cut
//       points of each text; a text of more than --max-words words is cut into parts of about --part-words words at those
//       points only (a part grows past it when no cut point comes sooner; a text with no cut point stays whole).
//       -> <work-dir>/parts/<name>-NN.csv (n, text, context): one line per part, `context` the previous part of the same
//       text (read-only for the formalizer), and <work-dir>/parts.jsonl {n, file, id, k, of, start, end}.
//   (then write-batch.mjs on every part file: <part>.circuits.jsonl)
//   node tests/benchmark/syntax/codex/long-label.mjs combine <work-dir>
//       for every text whose parts all have a valid circuit: the parts' circuits concatenated in the order of the text,
//       wire ids renamed so they stay unique, nothing reordered; kept only when validateSyntax(text, circuit).valid.
//       -> <work-dir>/combined.jsonl {id, text, dir, sop, cuts: [{at, before, after}]}: `at` the character offset of the
//       cut, `before`/`after` the last wire of the part before it and the first wire of the part after it, so a later
//       pass can read the two neighbouring parts together and add the ties across the cut. Also <work-dir>/judge/*.csv
//       (n, text, sop) for judge-batch.mjs --mode full (all held-out rows; a seeded sample of --sample training rows);
//       a judge part is never rewritten, later texts go to <name>-late-NN.csv.
//   node tests/benchmark/syntax/codex/long-label.mjs publish <work-dir> [--dataset ../webmeet-dataset]
//       the circuits into the dataset files, found by text (source "codex", accepted_by "codex"); a judged circuit that
//       the judge rejected is replaced by its valid correction, also when it was published before the verdict; the cuts go to cuts.jsonl beside the files
//       ({text, cuts}; only texts that were cut). Rows without a valid circuit stay empty, and so do held-out rows (nlu/)
//       without a verdict.
import {readFileSync, writeFileSync, mkdirSync, readdirSync, existsSync, statSync, appendFileSync} from 'node:fs'
import {join, resolve, dirname, relative} from 'node:path'
import {fileURLToPath} from 'node:url'
import {spawnSync} from 'node:child_process'
import {createHash} from 'node:crypto'
import {readCsv} from '../lib.mjs'
import {validateSyntax, wordsOf} from '../../../../lib/syntax.mjs'
import {isEvalPath} from '../../../../lib/dataset-paths.mjs'

const here = dirname(fileURLToPath(import.meta.url)), packageRoot = join(here, '../../../..')
const args = process.argv.slice(2), named = {}, words = []
for (let i = 0; i < args.length; i++) { if (args[i].startsWith('--')) named[args[i].slice(2)] = args[++i]; else words.push(args[i]) }
const [command, workArg] = words
if (!['prepare', 'combine', 'publish'].includes(command) || !workArg) { console.error('Usage: long-label.mjs prepare|combine|publish <work-dir> [options]'); process.exit(2) }
const work = resolve(workArg), partsDir = join(work, 'parts'), dataset = resolve(named.dataset ?? join(packageRoot, '../webmeet-dataset'))
const quote = cell => /[",\n\r]/u.test(cell ?? '') ? '"' + cell.replaceAll('"', '""') + '"' : (cell ?? '')
const csv = rows => rows.map(r => r.map(quote).join(',')).join('\n') + '\n'
const jsonl = file => existsSync(file) ? readFileSync(file, 'utf8').split('\n').filter(Boolean).map(l => JSON.parse(l)) : []
const csvFiles = dir => !existsSync(dir) ? [] : readdirSync(dir).flatMap(name => { const p = join(dir, name); return statSync(p).isDirectory() ? csvFiles(p) : /^\d{4}\.csv$/u.test(name) ? [p] : [] }).sort()
const idOf = text => createHash('sha256').update(text).digest('hex').slice(0, 16)

if (command === 'prepare') {
  const dirs = (named.dirs ?? '').split(',').filter(Boolean)
  const maxWords = Number(named['max-words'] ?? 80), partWords = Number(named['part-words'] ?? 60), per = Number(named.per ?? 300)
  mkdirSync(partsDir, {recursive: true})
  const rows = []
  for (const d of dirs) for (const file of csvFiles(join(dataset, d))) {
    const [h, ...b] = readCsv(readFileSync(file, 'utf8'))
    for (const r of b) { const text = r[h.indexOf('text')]; if (text && !(r[h.indexOf('sop')] ?? '').trim()) rows.push({id: idOf(text), text, dir: relative(dataset, dirname(file))}) }
  }
  writeFileSync(join(work, 'rows.jsonl'), rows.map(r => JSON.stringify(r)).join('\n') + '\n')
  const cutsFile = join(work, 'cut-points.jsonl')
  const python = process.env.SOP_NLU_SYNTAX_PYTHON || 'python3'
  const run = spawnSync(python, ['-I', join(here, 'long-cuts.py'), join(work, 'rows.jsonl'), cutsFile, '--model', process.env.SOP_NLU_CUT_MODEL || 'en_core_web_lg'], {stdio: 'inherit'})
  if (run.status !== 0) process.exit(run.status ?? 1)
  const cutPoints = new Map(jsonl(cutsFile).map(c => [c.id, c]))
  const byDir = new Map(), map = []
  for (const r of rows) {
    const total = wordsOf(r.text).length, points = cutPoints.get(r.id)?.cuts ?? []
    const bounds = [0]
    if (total > maxWords) {
      let last = 0
      for (let i = 0; i < points.length; i++) {
        const sinceLast = points[i].words_before - last, left = total - points[i].words_before
        const next = points[i + 1]?.words_before ?? total
        // cut here when the part would grow past partWords by taking the next sentence, and enough is left after it
        if (sinceLast >= 15 && left >= 15 && next - last > partWords) { bounds.push(points[i].at); last = points[i].words_before }
      }
    }
    bounds.push(r.text.length)
    const pieces = []
    for (let k = 0; k + 1 < bounds.length; k++) pieces.push({start: bounds[k], end: bounds[k + 1]})
    const name = r.dir.replaceAll('/', '_')
    if (!byDir.has(name)) byDir.set(name, [])
    pieces.forEach((p, k) => byDir.get(name).push({id: r.id, k: k + 1, of: pieces.length, start: p.start, end: p.end,
      text: r.text.slice(p.start, p.end).trim(), context: k ? r.text.slice(pieces[k - 1].start, pieces[k - 1].end).trim() : ''}))
  }
  let parts = 0
  for (const [name, list] of byDir) for (let i = 0, f = 1; i < list.length; i += per, f++) {
    const file = `${name}-${String(f).padStart(2, '0')}.csv`, chunk = list.slice(i, i + per)
    writeFileSync(join(partsDir, file), csv([['n', 'text', 'context'], ...chunk.map((p, j) => [String(j + 1), p.text, p.context])]))
    chunk.forEach((p, j) => map.push({n: j + 1, file, id: p.id, k: p.k, of: p.of, start: p.start, end: p.end}))
    parts += chunk.length
  }
  writeFileSync(join(work, 'parts.jsonl'), map.map(m => JSON.stringify(m)).join('\n') + '\n')
  const cut = rows.filter(r => map.some(m => m.id === r.id && m.of > 1)).length
  console.log(`${rows.length} texts, ${parts} parts (${cut} texts cut) in ${readdirSync(partsDir).filter(f => /-\d\d\.csv$/u.test(f)).length} files`)
} else if (command === 'combine') {
  const rows = new Map(jsonl(join(work, 'rows.jsonl')).map(r => [r.id, r]))
  const map = jsonl(join(work, 'parts.jsonl'))
  const circuits = new Map()
  for (const f of new Set(map.map(m => m.file))) for (const c of jsonl(join(partsDir, f.replace(/\.csv$/u, '.circuits.jsonl')))) circuits.set(f + '#' + c.n, c.sop)
  const byId = new Map()
  for (const m of map) { if (!byId.has(m.id)) byId.set(m.id, []); byId.get(m.id).push(m) }
  const out = [], stats = {texts: byId.size, complete: 0, valid: 0, invalidCombined: 0}
  for (const [id, list] of byId) {
    list.sort((a, b) => a.k - b.k)
    const sops = list.map(m => circuits.get(m.file + '#' + m.n))
    if (sops.some(s => s === undefined)) continue
    stats.complete++
    // rename: an id <prefix><number> keeps its prefix and continues the numbering of that prefix; any other id gets a suffix
    const used = new Map(), lines = [], cuts = []
    sops.forEach((sop, k) => {
      const rename = new Map(), localMax = new Map()
      const wires = sop.split('\n').filter(l => l.trim())
      for (const line of wires) {
        const old = /^@(\S+)/u.exec(line)[1], m = /^(.*?)(\d+)$/u.exec(old)
        if (k === 0) { rename.set(old, old); if (m) localMax.set(m[1], Math.max(localMax.get(m[1]) ?? 0, Number(m[2]))); continue }
        rename.set(old, m ? m[1] + (Number(m[2]) + (used.get(m[1]) ?? 0)) : `${old}_p${k + 1}`)
        if (m) localMax.set(m[1], Math.max(localMax.get(m[1]) ?? 0, Number(m[2]) + (used.get(m[1]) ?? 0)))
      }
      for (const [p, v] of localMax) used.set(p, Math.max(used.get(p) ?? 0, v))
      const renamed = wires.map(line => line.replace(/^@(\S+)/u, (_, a) => '@' + (rename.get(a) ?? a)).replace(/\$([A-Za-z0-9_.-]+)/gu, (all, a) => rename.has(a) ? '$' + rename.get(a) : all))
      if (k > 0) cuts.push({at: list[k].start, before: /^@(\S+)/u.exec(lines.at(-1))[1], after: /^@(\S+)/u.exec(renamed[0])[1]})
      lines.push(...renamed)
    })
    const sop = lines.join('\n'), row = rows.get(id)
    if (!validateSyntax(row.text, sop).valid) { stats.invalidCombined++; continue }
    stats.valid++
    out.push({id, text: row.text, dir: row.dir, sop, ...(cuts.length ? {cuts} : {})})
  }
  writeFileSync(join(work, 'combined.jsonl'), out.map(o => JSON.stringify(o)).join('\n') + '\n')
  // judge parts: every held-out row (nlu/), and a seeded sample of --sample training rows (ranked over all training
  // texts, so the sample does not depend on which have a circuit yet). A judge part, once written, is never rewritten
  // (its verdicts are keyed by row number): texts not in an existing part go to new parts <name>-late-NN.csv.
  const judgeDir = join(work, 'judge'); mkdirSync(judgeDir, {recursive: true})
  const sample = Number(named.sample ?? 300)
  const rank = id => createHash('sha256').update('judge-sample\0' + id).digest('hex')
  const sampleIds = new Set([...rows.values()].filter(r => !isEvalPath(r.dir)).map(r => r.id).sort((a, b) => rank(a) < rank(b) ? -1 : 1).slice(0, sample))
  const held = out.filter(o => isEvalPath(o.dir)), train = out.filter(o => sampleIds.has(o.id))
  const rowsPer = Number(named.per ?? 100)
  for (const [name, list] of [['heldout', held], ['training-sample', train]]) {
    const existing = readdirSync(judgeDir).filter(f => f.startsWith(name + '-') && f.endsWith('.csv') && !f.includes('.verdicts'))
    const judged = new Set(existing.flatMap(f => { const [h, ...b] = readCsv(readFileSync(join(judgeDir, f), 'utf8')); return b.map(r => r[h.indexOf('text')]) }))
    const rest = list.filter(o => !judged.has(o.text)), prefix = existing.length ? `${name}-late` : name
    let f = 1 + readdirSync(judgeDir).filter(x => new RegExp(`^${prefix}-\\d\\d\\.csv$`, 'u').test(x)).length
    for (let i = 0; i < rest.length; i += rowsPer, f++)
      writeFileSync(join(judgeDir, `${prefix}-${String(f).padStart(2, '0')}.csv`), csv([['n', 'text', 'sop'], ...rest.slice(i, i + rowsPer).map((o, j) => [String(j + 1), o.text, o.sop])]))
  }
  console.log(JSON.stringify({...stats, judgeHeldOut: held.length, judgeTrainingSample: train.length}))
} else {
  const combined = jsonl(join(work, 'combined.jsonl')), label = new Map(combined.map(o => [o.text, o]))
  const judgeDir = join(work, 'judge'), summary = {judged: 0, accepted: 0, corrected: 0, rejectedNoCorrection: 0, labelled: 0, byDir: {}}
  if (existsSync(judgeDir)) for (const f of readdirSync(judgeDir).filter(f => /-\d\d\.csv$/u.test(f))) {
    const [h, ...b] = readCsv(readFileSync(join(judgeDir, f), 'utf8'))
    const verdicts = new Map(jsonl(join(judgeDir, f.replace(/\.csv$/u, '.verdicts.jsonl'))).map(v => [v.n, v]))
    for (const r of b.filter(r => r.length > 1)) {
      const v = verdicts.get(Number(r[h.indexOf('n')])), o = label.get(r[h.indexOf('text')])
      if (!v || !o) continue
      summary.judged++
      o.judged = v.grade
      if (v.grade === 'L8') summary.accepted++
      else if (typeof v.sop === 'string' && validateSyntax(o.text, v.sop).valid) { summary.corrected++; o.written = o.sop; o.sop = v.sop; o.corrected = true; delete o.cuts }
      else { summary.rejectedNoCorrection++; o.reject = true }
    }
  }
  const dirs = new Set(combined.map(o => o.dir))
  for (const d of dirs) {
    const cutLines = [], uncut = new Set()
    for (const file of csvFiles(join(dataset, d))) {
      const [h, ...b] = readCsv(readFileSync(file, 'utf8'))
      let changed = false
      const rowsOut = b.filter(r => r.length > 1 || r[0]).map(r => {
        const o = label.get(r[h.indexOf('text')])
        const current = (r[h.indexOf('sop')] ?? '').trim()
        const replace = o?.corrected && current === o.written                     // published earlier, corrected by the judge since
        if (!o || o.reject || (isEvalPath(o.dir) && !o.judged) || (current && !replace)) return r   // held out: judged rows only
        if (replace) { summary.replaced = (summary.replaced ?? 0) + 1; uncut.add(o.text) }
        changed = true; summary.labelled++; summary.byDir[d] = (summary.byDir[d] ?? 0) + 1
        if (o.cuts) cutLines.push({text: o.text, cuts: o.cuts})
        const x = [...r]; x[h.indexOf('sop')] = o.sop; x[h.indexOf('source')] = 'codex'; x[h.indexOf('accepted_by')] = 'codex'; return x
      })
      if (changed) writeFileSync(file, csv([h, ...rowsOut]))
    }
    const cutsFile = join(dataset, d, 'cuts.jsonl')
    if (uncut.size && existsSync(cutsFile)) writeFileSync(cutsFile, jsonl(cutsFile).filter(c => !uncut.has(c.text)).map(c => JSON.stringify(c) + '\n').join(''))   // a corrected circuit has no cuts
    if (cutLines.length) appendFileSync(cutsFile, cutLines.map(c => JSON.stringify(c)).join('\n') + '\n')
  }
  writeFileSync(join(work, 'publish-summary.json'), JSON.stringify(summary, null, 1) + '\n')
  console.log(JSON.stringify(summary, null, 1))
}
