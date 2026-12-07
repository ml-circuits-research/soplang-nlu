// One-off (2026-12-07): publish as L10 variants the accepted circuits judged by the local Qwen judge alone, which an
// earlier rule of publishVariants left out. Reads the verdict store file by file, keeps accepted local-Qwen lines.
//   node --max-old-space-size=8000 tests/benchmark/syntax/publish-qwen-variants.mjs [--dry]
import {readdirSync, createReadStream} from 'node:fs'
import {join} from 'node:path'
import {createInterface} from 'node:readline'
import {STORE_DIR, qwenOnly, publishVariants} from './verdict-store.mjs'
const dry = process.argv.includes('--dry'), lines = []
for (const f of readdirSync(STORE_DIR).filter(f => f.endsWith('.jsonl')).sort()) {
  for await (const l of createInterface({input: createReadStream(join(STORE_DIR, f))})) {
    if (!l.includes('"accepted"') || !l.includes('local qwen')) continue
    const o = JSON.parse(l)
    if (o.verdict === 'accepted' && qwenOnly(o)) lines.push(o)
  }
}
console.log('accepted local-Qwen lines', lines.length)
console.log(JSON.stringify(publishVariants(lines, {dryRun: dry})))
