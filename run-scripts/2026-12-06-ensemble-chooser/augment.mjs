// Adds rVSS's readings to brainVSS candidate pools (decode.mjs lines of ../2026-12-06-reranker), on the CPU:
//   node run-scripts/2026-12-06-ensemble-chooser/augment.mjs <brainVSS model dir> <pools.jsonl> <out.jsonl> [i/n]
// For every text: rVSS (installed model, its beam of 4) reads it and answers every finished hypothesis (worker.py alts).
// Each distinct valid rVSS core is appended as a candidate {core, sop, score} to rvss (best first: rvss[0] is rVSS's
// reading). A core that is not in brainVSS's pool is also scored by brainVSS with forced decoding (worker.py force: the
// reader held to the circuit's oracle2.mjs moves), so it gets a log probability on the pool's scale (null when the
// reader's loop cannot reach it). Output: the input line plus rvss, msRvss, msForce. A text already in out.jsonl is skipped.
import {appendFileSync, existsSync, readFileSync, realpathSync} from 'node:fs'
import {createInterface} from 'node:readline'
import {createReadStream} from 'node:fs'
import {inputOf, openWorker} from '../../strategies/brainvss/index.mjs'
import {openWorker as openRvss} from '../../strategies/rvss/index.mjs'
import {rvssCandidates} from '../../strategies/brainvss/ensemble.mjs'
import {stationPosteriors} from '../../lib/stations.mjs'
import {derive} from '../../strategies/rvss/hierarchy-checks/v2/oracle2.mjs'

const [modelDir, inFile, outFile, shard = '0/1'] = process.argv.slice(2)
const [si, sn] = shard.split('/').map(Number)
const done = new Set(existsSync(outFile) ? readFileSync(outFile, 'utf8').split('\n').filter(Boolean).map(l => JSON.parse(l).text) : [])
const python = process.env.SOP_NLU_RVSS_PYTHON ?? process.env.HOME + '/nlp-venv/bin/python'
let bw = null, rw = null
const open = async () => {
  bw ??= await openWorker({modelPath: realpathSync(modelDir), python, timeoutMs: 120000})
  rw ??= await openRvss({python, timeoutMs: 120000})
}

let i = -1
for await (const line of createInterface({input: createReadStream(inFile)})) {
  if (!line) continue
  i++
  if (i % sn !== si) continue
  const r = JSON.parse(line)
  if (done.has(r.text)) continue
  const t0 = Date.now()
  try {
    await open()
    const input = inputOf(r.text), stations = stationPosteriors(r.text).post
    let res = await rw.ask({...input, stations, alts: true})
    const rvssError = res.error ?? null
    const rc = rvssError ? [] : rvssCandidates(r.text, res.alts)
    const inPool = new Set((r.candidates ?? []).map(c => c.core))
    const add = rc.filter(x => !inPool.has(x.core))
    let msForce = 0
    if (add.length) {
      const moves = add.map(c => { try { return derive(r.text, c.sop, {late: true}).moves } catch { return null } })
      const t = Date.now()
      // the input the pool was read from (decode.mjs retried with the original list gaps when the first had no circuit)
      const fin = r.retried ? inputOf(r.text, {listBoundaries: false}) : input
      const f = await bw.ask({...fin, stations, force: moves, beam: 4})
      if (f.error) throw Error(f.error)
      msForce = Date.now() - t
      add.forEach((c, k) => { c.forced = f.forced?.[k] ?? null })
    }
    appendFileSync(outFile, JSON.stringify({...r, rvss: rc, rvssError, msRvss: res.ms_pilot ?? null, msForce, msAugment: Date.now() - t0}) + '\n')
  } catch (e) {
    const msg = String(e?.message ?? e)
    if (/timed out|exited|another request/u.test(msg)) { await bw?.close(); await rw?.close(); bw = rw = null }
    appendFileSync(outFile, JSON.stringify({...r, rvss: null, augmentError: msg, msAugment: Date.now() - t0}) + '\n')
  }
}
await bw?.close(); await rw?.close()
