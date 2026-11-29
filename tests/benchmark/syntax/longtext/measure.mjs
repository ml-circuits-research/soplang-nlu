// Measures of streamed readings (stream.py) against the gold circuits of joined messages (make-texts.mjs) and
// against the same reader's circuits of the messages read one by one (stream.py --mode separate).
//
//   node --max-old-space-size=24000 tests/benchmark/syntax/longtext/measure.mjs --texts <texts.jsonl> --separate <sep.jsonl>
//        --runs <a.jsonl,b.jsonl,...> --out <prefix> [--half dev|test] [--title text]
//   writes <prefix>.json (per configuration and per text) and <prefix>.md (one table row per configuration)
//
// Per configuration:
//   cut precision      emitted cuts that are safe in the gold circuit (texts with a gold circuit)
//   safe-cut recall    emitted safe cuts / safe positions of the gold circuit
//   boundaries found   message junctions emitted as cuts / all junctions
//   junction merges    junctions crossed by a wire of the streamed circuit / all junctions
//   = separate (text)  streamed circuit of the whole text equal (same core) to the per-message circuits concatenated
//   = separate (msg)   messages whose part of the streamed circuit stands alone and equals its per-message circuit
//   = label (msg)      the same against the message's label, for the streamed and for the per-message circuits
//   ms / 1,000 words, peak RSS
import {readFileSync, writeFileSync, mkdirSync} from 'node:fs'
import {dirname} from 'node:path'
import {wordsOf, validateSyntax, coreOf} from '../../../../lib/syntax.mjs'
import {writeNodes} from '../../../../strategies/rvss/writer.mjs'
import {goldCuts, concatCircuits, subCircuit} from './gold-cuts.mjs'

const args = process.argv.slice(2)
const opt = (name, d) => { const i = args.indexOf('--' + name); return i >= 0 ? args[i + 1] : d }
const readJsonl = f => readFileSync(f, 'utf8').split('\n').filter(Boolean).map(l => JSON.parse(l))
const half = opt('half')
const texts = new Map(readJsonl(opt('texts')).filter(t => !half || t.half === half).map(t => [t.id, t]))
const sepRecs = new Map((opt('separate') ? readJsonl(opt('separate')) : []).map(r => [r.id, r]))
const runs = opt('runs').split(',').flatMap(readJsonl).filter(r => texts.has(r.id))
const cfgKey = r => `${r.mode} k=${r.config.k} m=${r.config.m} ctx=${r.config.context} w=${r.config.window}${r.config.alone ? " parts read alone" : ""}${r.config.agree != null ? " agree=" + r.config.agree : ""}`

const core = (text, sop) => { try { return sop ? coreOf(text, sop) : null } catch { return null } }
const write = (text, nodes) => { try { return nodes ? writeNodes(text, nodes) : null } catch { return null } }

// the per-message circuits of the same reader, per text
const sepCache = new Map()
function separateOf(t) {
  if (sepCache.has(t.id)) return sepCache.get(t.id)
  const r = sepRecs.get(t.id)
  let v = null
  if (r) {
    const sops = t.messages.map((m, i) => write(m.text, r.messages[i]?.nodes))
    const whole = sops.every(Boolean) ? concatCircuits(sops.map(sop => ({sop}))) : null
    v = {sops, whole, wholeCore: whole && core(t.text, whole), ms: r.ms}
  }
  sepCache.set(t.id, v)
  return v
}
const goldCache = new Map()
const goldOf = t => { if (!goldCache.has(t.id)) goldCache.set(t.id, t.gold ? goldCuts(t.text, t.gold) : null); return goldCache.get(t.id) }

function measureText(t, r) {
  const W = wordsOf(t.text)
  const out = {id: t.id, words: t.words.length, messages: t.messages.length, ms: r.ms, rss_mb: r.rss_mb, error: r.error}
  if (r.error || !r.parts) return out
  const sops = r.parts.map(p => {
    const sub = t.text.slice(W[p.a].start, W[p.b - 1].end)
    return write(sub, p.nodes)
  })
  out.parts = r.parts.length
  out.partWords = r.parts.map(p => p.b - p.a)
  out.badParts = sops.filter(s => !s).length
  out.ties = r.parts.reduce((s, p) => s + (p.ties?.length ?? 0), 0)
  out.readbackDiffers = r.parts.filter(p => p.readback !== 'same').length
  out.stats = r.stats
  const streamed = out.badParts ? null : concatCircuits(sops.map(sop => ({sop})))
  out.valid = !!streamed && validateSyntax(t.text, streamed).valid
  const emitted = r.parts.slice(0, -1).map(p => p.b)
  out.emitted = emitted.length
  const junctions = t.messages.slice(1).map(m => m.a)
  const J = new Set(junctions)
  out.junctions = junctions.length
  out.junctionsCut = emitted.filter(c => J.has(c)).length
  // what became of each junction: cut, or the candidate's rejection (disagree / lookahead / margin), or no candidate
  out.junctionOutcome = {}
  const emittedSet = new Set(emitted)
  for (const c of junctions) {
    const o = emittedSet.has(c) ? 'cut' : (r.stats?.rejected_at?.[String(c)] ?? 'no candidate')
    out.junctionOutcome[o] = (out.junctionOutcome[o] ?? 0) + 1
  }
  const g = goldOf(t)
  if (g?.valid) {
    const safe = new Set(g.safe)
    out.goldSafe = g.safe.length
    out.emittedSafe = emitted.filter(c => safe.has(c)).length
    out.unsafeKinds = {}
    for (const c of emitted) if (!safe.has(c)) { const k = g.cuts[c - 1].first; out.unsafeKinds[k] = (out.unsafeKinds[k] ?? 0) + 1 }
  }
  // messages and junctions are judged on the parts around them (a part's circuit is valid or not on its own)
  const partText = r.parts.map(p => t.text.slice(W[p.a].start, W[p.b - 1].end))
  const partOk = sops.map((s, i) => !!s && validateSyntax(partText[i], s).valid)
  out.invalidParts = partOk.filter(x => !x).length
  const around = (a, b) => {
    const idx = r.parts.map((p, i) => i).filter(i => r.parts[i].b > a && r.parts[i].a < b)
    if (!idx.every(i => partOk[i])) return null
    const A = r.parts[idx[0]].a, B = r.parts[idx.at(-1)].b
    const text = t.text.slice(W[A].start, W[B - 1].end)
    return {A, B, text, sop: concatCircuits(idx.map(i => ({sop: sops[i]})))}
  }
  out.junctionMerges = 0; out.junctionUnknown = 0
  for (const c of junctions) {
    if (emitted.includes(c)) continue
    const u = around(c - 1, c + 1)
    if (!u) { out.junctionUnknown++; continue }
    if (goldCuts(u.text, u.sop).unsafe.includes(c - u.A)) out.junctionMerges++
  }
  const sep = separateOf(t)
  // cuts judged against the same reader's per-message circuits: a cut at a junction is safe, a cut inside a message
  // is safe when that message's own circuit has nothing crossing it
  if (sep) {
    out.emittedSafeReader = 0; out.emittedReaderKnown = 0
    for (const c of emitted) {
      if (J.has(c)) { out.emittedSafeReader++; out.emittedReaderKnown++; continue }
      const i = t.messages.findIndex(m => m.a < c && c < m.b)
      const sop = sep.sops[i]
      if (!sop || !validateSyntax(t.messages[i].text, sop).valid) continue
      out.emittedReaderKnown++
      if (goldCuts(t.messages[i].text, sop).safe.includes(c - t.messages[i].a)) out.emittedSafeReader++
    }
  }
  if (out.valid) {
    const streamedCore = core(t.text, streamed)
    if (sep?.wholeCore) out.equalSeparateText = streamedCore === sep.wholeCore
    if (t.gold) out.equalLabelText = streamedCore === core(t.text, t.gold)
  } else {
    if (sep?.wholeCore) out.equalSeparateText = false
    if (t.gold) out.equalLabelText = false
  }
  let eqSep = 0, nSep = 0, eqLab = 0, nLab = 0, sepLab = 0, eqSepCut = 0, nSepCut = 0
  const bound = new Set([0, t.words.length, ...emitted])
  t.messages.forEach((m, i) => {
    const u = around(m.a, m.b)
    const sub = u ? subCircuit(u.text, u.sop, m.a - u.A, m.b - u.A) : null
    const subCore = sub ? core(m.text, sub) : null
    const sepCore = sep?.sops[i] ? core(m.text, sep.sops[i]) : null
    if (sepCore) { nSep++; if (subCore && subCore === sepCore) eqSep++ }
    if (sepCore && bound.has(m.a) && bound.has(m.b)) { nSepCut++; if (subCore && subCore === sepCore) eqSepCut++ }
    if (m.label) {
      const lab = core(m.text, m.label); nLab++
      if (subCore && subCore === lab) eqLab++
      if (sepCore && sepCore === lab) sepLab++
    }
  })
  Object.assign(out, {eqSep, nSep, eqLab, nLab, sepLab, eqSepCut, nSepCut})
  return out
}

const groups = new Map()
for (const r of runs) {
  const k = cfgKey(r)
  if (!groups.has(k)) groups.set(k, [])
  groups.get(k).push(measureText(texts.get(r.id), r))
}
const sum = (rows, f) => rows.reduce((s, x) => s + (f(x) ?? 0), 0)
const pct = (a, b) => b ? (100 * a / b).toFixed(1) + '%' : 'n/a'
const table = []
for (const [k, rows] of groups) {
  const ok = rows.filter(x => !x.error)
  const words = sum(ok, x => x.words), ms = sum(ok, x => x.ms)
  const kinds = {}
  for (const x of ok) for (const [kk, v] of Object.entries(x.unsafeKinds ?? {})) kinds[kk] = (kinds[kk] ?? 0) + v
  const withGold = ok.filter(x => x.goldSafe !== undefined)
  table.push({config: k, texts: rows.length, errors: rows.length - ok.length, words,
    emitted: sum(ok, x => x.emitted), emittedGold: sum(withGold, x => x.emitted), emittedSafe: sum(withGold, x => x.emittedSafe), emittedSafeReader: sum(ok, x => x.emittedSafeReader), emittedReaderKnown: sum(ok, x => x.emittedReaderKnown), goldSafe: sum(withGold, x => x.goldSafe),
    junctions: sum(ok, x => x.junctions), junctionsCut: sum(ok, x => x.junctionsCut), junctionMerges: sum(ok, x => x.junctionMerges),
    valid: ok.filter(x => x.valid).length,
    equalSeparateText: ok.filter(x => x.equalSeparateText).length, textsWithSeparate: ok.filter(x => x.equalSeparateText !== undefined).length,
    equalLabelText: ok.filter(x => x.equalLabelText).length, textsWithGold: ok.filter(x => x.equalLabelText !== undefined).length,
    eqSep: sum(ok, x => x.eqSep), nSep: sum(ok, x => x.nSep), eqSepCut: sum(ok, x => x.eqSepCut), nSepCut: sum(ok, x => x.nSepCut), junctionUnknown: sum(ok, x => x.junctionUnknown), eqLab: sum(ok, x => x.eqLab), sepLab: sum(ok, x => x.sepLab), nLab: sum(ok, x => x.nLab),
    unsafeKinds: kinds, ties: sum(ok, x => x.ties), readbackDiffers: sum(ok, x => x.readbackDiffers), parts: sum(ok, x => x.parts),
    msPer1000: words ? Math.round(1000 * ms / words) : null, rssMax: Math.max(0, ...rows.map(x => x.rss_mb ?? 0)),
    maxPart: Math.max(0, ...ok.flatMap(x => x.partWords ?? [])), extends: sum(ok, x => x.stats?.extends), forcedCuts: sum(ok, x => x.stats?.forced_cuts), rereadWords: sum(ok, x => x.stats?.reread_words),
    junctionOutcome: ok.reduce((acc, x) => { for (const [kk, v] of Object.entries(x.junctionOutcome ?? {})) acc[kk] = (acc[kk] ?? 0) + v; return acc }, {}),
    rejected: ok.reduce((acc, x) => { for (const [kk, v] of Object.entries(x.stats?.rejected ?? {})) acc[kk] = (acc[kk] ?? 0) + v; return acc }, {})})
}
// the per-message reading's own time
const sepRows = [...texts.values()].map(t => sepRecs.get(t.id)).filter(Boolean)
const sepWords = sum(sepRows, r => r.words), sepMs = sum(sepRows, r => r.ms)

const md = [`# ${opt('title', 'Streamed reading')}`, '',
  `Texts: ${texts.size}${half ? ` (half ${half})` : ''}; per-message reading of the same texts: ${sepWords ? Math.round(1000 * sepMs / sepWords) : 'n/a'} ms per 1,000 words.`, '',
  '| Configuration | Texts | Words | Cuts | Cut precision | Cut precision vs own per-message reading | Safe-cut recall | Junctions found | Junction merges | = separate (texts) | = separate (messages) | = separate (messages cut on both sides) | = label, streamed / separate (messages) | Unsafe cuts by kind | ms / 1,000 words | Peak RSS MB | Longest part |',
  '| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | --- | ---: | ---: | ---: |']
for (const r of table) md.push(`| ${r.config} | ${r.texts}${r.errors ? ` (${r.errors} failed)` : ''} | ${r.words} | ${r.emitted} | ${pct(r.emittedSafe, r.emittedGold)} | ${pct(r.emittedSafeReader, r.emittedReaderKnown)} | ${pct(r.emittedSafe, r.goldSafe)} | ${pct(r.junctionsCut, r.junctions)} | ${pct(r.junctionMerges, r.junctions)} (${r.junctionMerges}) | ${r.equalSeparateText} / ${r.textsWithSeparate} | ${pct(r.eqSep, r.nSep)} | ${pct(r.eqSepCut, r.nSepCut)} (${r.nSepCut}) | ${pct(r.eqLab, r.nLab)} / ${pct(r.sepLab, r.nLab)} | ${Object.entries(r.unsafeKinds).map(([k, v]) => `${k} ${v}`).join(', ') || '-'} | ${r.msPer1000} | ${Math.round(r.rssMax)} | ${r.maxPart} |`)
const prefix = opt('out')
mkdirSync(dirname(prefix), {recursive: true})
writeFileSync(prefix + '.md', md.join('\n') + '\n')
writeFileSync(prefix + '.json', JSON.stringify({texts: texts.size, half, table, perText: Object.fromEntries([...groups].map(([k, rows]) => [k, rows]))}, null, 1) + '\n')
console.log(md.join('\n'))
