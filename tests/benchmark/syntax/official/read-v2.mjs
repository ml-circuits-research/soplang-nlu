// Checkpoint whole inputs independently of the judge. A second brainVSS call measures alternatives.
import {appendFileSync, existsSync, mkdirSync, mkdtempSync, readdirSync, rmSync} from 'node:fs'
import {join, resolve} from 'node:path'
import {homedir,tmpdir} from 'node:os'
import {fileURLToPath,pathToFileURL} from 'node:url'
import {readJson, readJsonl, readSample, packageRoot} from '../lib.mjs'
import {LOCAL_DATA} from '../../../../lib/local-paths.mjs'

const [folder, name, part, shard = '0/1'] = process.argv.slice(2)
const [index, count] = shard.split('/').map(Number)
if (!Number.isInteger(index) || !Number.isInteger(count) || index < 0 || index >= count) throw Error('Invalid shard')
const paths = {sample: 'sample.json.gz', real: 'real/sample.jsonl', concat: 'concat/texts.json', docs: 'long/documents.json', long: 'long/rows.json'}
const file = join(folder, paths[part])
const rows = part === 'sample' ? readSample(file) : part === 'real' ? readJsonl(file) : part === 'long' ? readJson(file).rows : readJson(file)
const root = resolve(process.env.OFFICIAL_READER_ROOT ?? packageRoot)
const trf = join(homedir(), 'models/sop-nlu-trf')
Object.assign(process.env, {CUDA_VISIBLE_DEVICES: '', OMP_NUM_THREADS: '1', OPENBLAS_NUM_THREADS: '1', MKL_NUM_THREADS: '1',
  SOP_STATIONS: 'webmeet-2026-11-27', SOP_NLU_BRAINVSS_READINGS: '1',
  SOP_NLU_BRAINVSS_MODEL: process.env.SOP_NLU_BRAINVSS_MODEL ?? join(LOCAL_DATA, 'brainvss/model/v10-ka-c7-slim'),
  SOP_NLU_RVSS_MODEL: process.env.SOP_NLU_RVSS_MODEL ?? join(LOCAL_DATA, 'rvss/model/vsa2k2hmm-d20-e8'),
  SOP_NLU_SYNTAX_PYTHON: join(trf,'python-trf-one'),
  SOP_NLU_SYNTAX_MODEL: join(trf,'venv/lib/python3.12/site-packages/en_core_web_trf/en_core_web_trf-3.8.0')})
if (!existsSync(join(process.env.SOP_NLU_BRAINVSS_MODEL,'first-reading.json'))) throw Error('Installed selector required')
const {createReader} = await import(pathToFileURL(join(root,'lib/index.mjs')))
const strategy = (await import(pathToFileURL(join(root,'strategies',name,'index.mjs'))))[name]
const dir = join(folder,'readers')
mkdirSync(dir,{recursive:true})
const output = join(dir, name + '.' + part + (count === 1 ? '' : '.' + index + '-of-' + count) + '.jsonl')
const related = readdirSync(dir).filter(f=>f===name+'.'+part+'.jsonl'||f.startsWith(name+'.'+part+'.')&&f.endsWith('.jsonl'))
const done = new Map(related.flatMap(f=>readJsonl(join(dir,f))).map(r=>[r.id,r.text]))
const todo=rows.filter(({id,text},i)=>i%count===index && done.get(id)!==text)
if (!todo.length) process.exit(0)
const scratch=mkdtempSync(join(tmpdir(),'official-decoder-'))
process.env.OFFICIAL_DECODE_CACHE=scratch
process.env.SOP_NLU_BRAINVSS_PYTHON??=join(homedir(),'nlp-venv/bin/python')
const options = {strategy, device:'cpu', timeoutMs:600000,
  ...(name==='brainvss'?{python:fileURLToPath(new URL('./worker-cache.mjs',import.meta.url))}:{})}
function slot(options) {
  let instance
  return {
    async get(text) {
      instance??=await createReader(options)
      const {candidates,error}=await instance.propose(text)
      if (error && /timed out/i.test(error)) { await instance.close(); instance=null }
      else if (error && /worker exited|another request|ENOENT|not found/i.test(error)) throw Error(error)
      return {sops:candidates.map(c=>c.sop),error}
    },
    async close() { await instance?.close() }
  }
}
const first=slot(options), extra=name==='brainvss'?slot({...options,readings:3}):null
try {
  for (const {id,text} of todo) {
    const a=await first.get(text)
    if (a.sops.length>1) throw Error('Multiple default readings')
    const b=extra?await extra.get(text):a
    appendFileSync(output,JSON.stringify({id,text,sop:a.sops[0]??null,error:a.error,readings:b.sops,...(b.error?{alternativeError:b.error}:{})})+'\n')
  }
} finally { await first.close(); await extra?.close(); rmSync(scratch,{recursive:true,force:true}) }
