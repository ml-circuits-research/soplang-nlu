// brainVSS B2: the judged circuits of fresh sample f (judging/packet-k.jsonl + verdicts-k.jsonl, matched by n), each with
// its verdict (bad = a grade other than L8), whether spaCy and/or rVSS wrote it (same normal-form core as their
// circuit in spacy.jsonl / rvss.jsonl), and whether spaCy and rVSS disagree on the message (the baseline flag).
//   node strategies/brainvss/b2/fresh-judged.mjs [out.jsonl]     (default $SOP_NLU_LOCAL_DATA/brainvss/b2/fresh-judged.jsonl)
import {readdirSync, readFileSync, writeFileSync, mkdirSync} from 'node:fs'
import {dirname, join} from 'node:path'
import {LOCAL_DATA, RUNS} from '../../../lib/local-paths.mjs'
const root = '/home/salboaie/work/sopworlds/soplang-nlu/'
const {normalForm, readJsonl} = await import(root + 'tests/benchmark/syntax/lib.mjs')
const run = RUNS + '/2026-11-28-syntax-benchmark-fresh-f/'
const out = process.argv[2] ?? LOCAL_DATA + '/brainvss/b2/fresh-judged.jsonl'
const core = (text, sop) => (sop ? normalForm(text, sop)?.core : null) ?? null
const by = name => new Map(readJsonl(run + name).map(r => [r.text, {id: r.id, core: core(r.text, r.sop)}]))
const spacy = by('spacy.jsonl'), rvss = by('rvss.jsonl')
const packets = new Map(), verdicts = new Map()
for (const f of readdirSync(run + 'judging')) {
  if (f.startsWith('packet-')) for (const r of readJsonl(run + 'judging/' + f)) packets.set(r.n, r)
  if (f.startsWith('verdicts-')) for (const r of readJsonl(run + 'judging/' + f)) verdicts.set(r.n, r)
}
const rows = []
for (const [n, p] of [...packets].sort((a, b) => a[0] - b[0])) {
  const v = verdicts.get(n); if (!v) continue
  const c = core(p.text, p.sop), s = spacy.get(p.text), r = rvss.get(p.text)
  rows.push({n, text: p.text, sop: p.sop, grade: v.grade, bad: v.grade !== 'L8', id: s?.id ?? r?.id ?? null,
    area: (s?.id ?? r?.id ?? '').startsWith('general/') ? 'general' : 'webmeet', valid: c !== null,
    bySpacy: c !== null && s?.core === c, byRvss: c !== null && r?.core === c, disagree: (s?.core ?? null) !== (r?.core ?? null)})
}
mkdirSync(dirname(out), {recursive: true})
writeFileSync(out, rows.map(r => JSON.stringify(r)).join('\n') + '\n')
const cnt = f => rows.filter(f).length
console.log(JSON.stringify({circuits: rows.length, bad: cnt(r => r.bad), invalid: cnt(r => !r.valid), bySpacy: cnt(r => r.bySpacy), byRvss: cnt(r => r.byRvss), neither: cnt(r => !r.bySpacy && !r.byRvss),
  disagree: cnt(r => r.disagree), badDisagree: cnt(r => r.bad && r.disagree), messages: new Set(rows.map(r => r.text)).size, general: cnt(r => r.area === 'general')}))
