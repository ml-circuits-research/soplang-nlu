// brainVSS E1: invalid circuits by validateSyntax code in a decode (decode.py's decoded.jsonl: the moves are replayed into a
// circuit as write.mjs does), a standing number (job C, E1V2.md). Each finding is listed with the wire's type and key;
// --show N prints N examples per code.
//   node invalid.mjs <decoded.jsonl> [out.json] [--show N]
import {readFileSync, writeFileSync} from 'node:fs'
import {fileURLToPath} from 'node:url'
const root = fileURLToPath(new URL('../../../../', import.meta.url))
const {validateSyntax, parseCircuit} = await import(root + 'lib/syntax.mjs')
const {replay} = await import(root + 'strategies/rvss/hierarchy-checks/v2/oracle2.mjs')
const args = process.argv.slice(2)
const show = args.includes('--show') ? +args[args.indexOf('--show') + 1] : 0
const files = args.filter((a, i) => !a.startsWith('--') && args[i - 1] !== '--show')
const [inp, out] = files
const byCode = {}, detail = {}, examples = {}
let n = 0, invalid = 0, none = 0
for (const line of readFileSync(inp, 'utf8').split('\n')) {
  if (!line.trim()) continue
  const o = JSON.parse(line); n++
  let sop = null
  if (!o.error) try { sop = replay(o.text, o.moves) } catch { sop = null }
  if (!sop) { none++; byCode['no circuit'] = (byCode['no circuit'] ?? 0) + 1; continue }
  o.sop = sop
  const v = validateSyntax(o.text, o.sop)
  if (v.valid) continue
  invalid++
  const wires = new Map(parseCircuit(o.sop).map(w => [w.id, w]))
  const seen = new Set()
  for (const f of v.findings) {
    if (seen.has(f.code)) continue
    seen.add(f.code)
    byCode[f.code] = (byCode[f.code] ?? 0) + 1
    const d = f.code + ' | ' + (wires.get(f.wire)?.type ?? '-') + (f.key ? ' ' + f.key : '')
    detail[d] = (detail[d] ?? 0) + 1
    ;(examples[f.code] ??= []).push({text: o.text, sop: o.sop, finding: f})
  }
}
const res = {outputs: inp, messages: n, invalid, 'no circuit': none, 'messages by code': byCode, 'by code, wire type and key': detail}
console.log(JSON.stringify(res, null, 1))
if (show) for (const [c, ex] of Object.entries(examples)) for (const e of ex.slice(0, show)) console.log('\n#', c, JSON.stringify(e.finding), '\n' + e.text + '\n' + e.sop)
if (out) writeFileSync(out, JSON.stringify({...res, examples}, null, 1))
