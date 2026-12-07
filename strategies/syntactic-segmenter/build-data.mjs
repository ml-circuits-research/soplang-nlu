// Training data of syntacticSegmenter (segmenter.py): every message of webmeet-dataset syntactic/ with a valid circuit,
// the same messages as the contextual role tagger's data (strategies/brainvss/ctxrole/build-data.mjs): long-texts and
// real-turns-pending left out, the judged real segments and the real-segment pieces included, evaluation texts excluded
// by normalised text (labels.mjs loadExcluded: nlu/, the official benchmarks, the qa-formaliser measure/dev rows; and
// strategies/cutter/eval-texts.mjs: public prompts, benchmark folders, near duplicates). The first row of a text wins.
// Per message the labels of labels.mjs wordLabels (role, start, noun phrases, ties, slots, the circuit cut), all computed
// by code from the gold circuit.
// Each row also carries `split`, the tiny cutter's split of its text (strategies/cutter/build-from-circuits.mjs: by
// source turn for real segments, by file for other messages; a text of the cutter's dev or test rows is dev or test;
// real-segment pieces have none), so a comparison model can be trained exactly beside the cutter's held-out test split.
// Runs in --shards processes over contiguous ranges of the sorted file list, then merges them in order.
//   node strategies/syntactic-segmenter/build-data.mjs <out.jsonl> [--shards=8]
import {readFileSync, writeFileSync, statSync, readdirSync, existsSync, createWriteStream, unlinkSync} from 'node:fs'
import {join, relative} from 'node:path'
import {spawn} from 'node:child_process'
import {readCsv} from '../../tests/benchmark/syntax/lib.mjs'
import {loadEvalTexts} from '../cutter/eval-texts.mjs'
import {splitOf} from '../cutter/build-dataset.mjs'
import {wordLabels, loadExcluded, norm, files} from './labels.mjs'
import {LOCAL_DATA} from '../../lib/local-paths.mjs'

const nlu = join(import.meta.dirname, '../..'), data = join(nlu, '../webmeet-dataset'), syn = join(data, 'syntax/train')
const args = process.argv.slice(2), opt = (n, d) => args.find(a => a.startsWith(`--${n}=`))?.split('=').slice(1).join('=') ?? d
const out = args.find(a => !a.startsWith('--'))
const all = files(syn).filter(f => f.endsWith('.csv') && !/\/(long-texts|real-turns-pending)\//u.test(f)).sort()

if (opt('shard') === undefined) {
  // ---- main: shards by bytes, then the merge ----
  const S = +opt('shards', 8), total = all.reduce((s, f) => s + statSync(f).size, 0)
  const ranges = []; let acc = 0, start = 0
  all.forEach((f, i) => { acc += statSync(f).size; if (acc >= total * (ranges.length + 1) / S && ranges.length < S - 1) { ranges.push([start, i + 1]); start = i + 1 } })
  ranges.push([start, all.length])
  const t0 = Date.now()
  await Promise.all(ranges.map(([a, b], k) => new Promise((ok, bad) => {
    const p = spawn(process.execPath, ['--max-old-space-size=8000', import.meta.filename, out, `--shard=${k}`, `--from=${a}`, `--to=${b}`], {stdio: ['ignore', 'inherit', 'inherit']})
    p.on('exit', c => c ? bad(new Error(`shard ${k} exit ${c}`)) : ok())
  })))
  const seen = new Set(), w = createWriteStream(out), stats = {rows: 0, messages: 0, excluded_by_text: 0, not_valid: 0, no_cut: 0, by_split: {}, tags: {}}
  for (let k = 0; k < ranges.length; k++) {
    const part = `${out}.part${k}`
    const st = JSON.parse(readFileSync(part + '.stats', 'utf8'))
    for (const key of ['rows', 'excluded_by_text', 'not_valid']) stats[key] += st[key]
    for (const line of readFileSync(part, 'utf8').split('\n')) {
      if (!line) continue
      const o = JSON.parse(line), kn = norm(o.text)
      if (seen.has(kn)) continue
      seen.add(kn)
      if (o.excluded) continue
      stats.messages++; if (!o.cut) stats.no_cut++
      stats.by_split[o.split ?? 'none'] = (stats.by_split[o.split ?? 'none'] ?? 0) + 1
      for (const t of o.tags) stats.tags[t] = (stats.tags[t] ?? 0) + 1
      if (!w.write(line + '\n')) await new Promise(r => w.once('drain', r))
    }
    unlinkSync(part); unlinkSync(part + '.stats')
  }
  await new Promise(r => w.end(r))
  stats.seconds = Math.round((Date.now() - t0) / 1000)
  writeFileSync(out.replace(/\.jsonl$/u, '') + '.stats.json', JSON.stringify(stats, null, 1) + '\n')
  console.log(JSON.stringify(stats))
} else {
  // ---- one shard ----
  const k = +opt('shard'), from = +opt('from'), to = +opt('to')
  const excluded = loadExcluded(), evalTexts = loadEvalTexts()
  // the tiny cutter's split: its dev and test texts, and the source ids of real segments
  const cutterSplit = new Map()
  for (const s of ['dev', 'test']) { const f = join(LOCAL_DATA, `cutter/from-circuits/data/${s}.jsonl`); if (existsSync(f)) for (const l of readFileSync(f, 'utf8').split('\n')) if (l) cutterSplit.set(norm(JSON.parse(l).text), s) }
  const seg = join(syn, 'general/real-segments'), src = new Map()
  for (const f of [join(seg, 'sources.jsonl'), join(seg, 'qa-pipeline/sources.jsonl')]) for (const l of readFileSync(f, 'utf8').split('\n')) if (l.trim()) { const o = JSON.parse(l); src.set(o.row, o) }
  const lines = [], seen = new Set(); let rows = 0, dropped = 0, bad = 0
  for (const f of all.slice(from, to)) {
    const rel = relative(syn, f), group = rel.split('/').slice(0, 2).join('/')
    const csv = readCsv(readFileSync(f, 'utf8')); const head = csv[0] ?? []; const si = head.indexOf('sop')
    if (si < 0) continue
    csv.slice(1).forEach((r, i) => {
      const text = r[0], sop = r[si]
      if (!text || !sop) return
      rows++
      const kn = norm(text); if (seen.has(kn)) return
      if (excluded.has(kn) || evalTexts.excluded(text)) { dropped++; seen.add(kn); lines.push(JSON.stringify({text, excluded: 1})); return }
      let L = null
      try { L = wordLabels(text, sop) } catch { L = null }
      if (!L || !L.words.length || L.words.length > 160) { bad += L ? 0 : 1; return }
      seen.add(kn)
      // the cutter's split (build-from-circuits.mjs source ids)
      let sid = `syntactic:${rel}`
      if (rel.startsWith('general/real-segments/')) {
        const [folder, file] = rel.split('/').slice(2), m = src.get(`${folder}/${file}#${i + 1}`)
        const source = folder === 'qa-pipeline' ? m?.source ?? 'qa-pipeline' : folder
        sid = m ? `${source}:${m.source_id}` : `syntactic:${rel}`
      }
      const split = cutterSplit.get(norm(text)) ?? (rel.startsWith('general/real-segments-pieces/') ? null : splitOf(sid))
      lines.push(JSON.stringify({text, ...L, src: group, split}))
    })
  }
  writeFileSync(`${out}.part${k}`, lines.join('\n') + '\n')
  writeFileSync(`${out}.part${k}.stats`, JSON.stringify({rows, excluded_by_text: dropped, not_valid: bad}))
  console.error(`shard ${k}: files ${from}-${to}, ${lines.length} lines`)
}
