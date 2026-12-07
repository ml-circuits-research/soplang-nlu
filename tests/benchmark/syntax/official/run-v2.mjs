// The archived v1 runner supplies the NLU, concat and long manifests and frozen labels.
import assert from 'node:assert/strict'
import {spawnSync} from 'node:child_process'
import {createHash} from 'node:crypto'
import {cpSync, existsSync, mkdirSync, realpathSync, readFileSync} from 'node:fs'
import {join, dirname, basename} from 'node:path'
import {homedir} from 'node:os'
import {fileURLToPath} from 'node:url'
import {packageRoot,readJsonl,readJson} from '../lib.mjs'
import {REAL_TURNS} from '../../../../lib/dataset-paths.mjs'

const here=dirname(fileURLToPath(import.meta.url))
const reference=dirname(REAL_TURNS)   // the real turns, now in webmeet-dataset/syntax/eval/real-turns
const protocolRevision='c1ca223'
function snapshot(local,revision) {
  const root=join(local,'frozen-'+revision)
  if (existsSync(join(root,'eval-results/2026-12-03-public-prompts/verdicts.jsonl'))) return root
  mkdirSync(root,{recursive:true})
  const archive=spawnSync('git',['-C',packageRoot,'archive',revision,'lib','models','schemas','strategies','tests/benchmark','package.json','eval-results/2026-12-03-public-prompts'],{maxBuffer:128*1024*1024})
  if (archive.status!==0) throw Error('Could not export frozen reader revision')
  const extracted=spawnSync('tar',['-xf','-','-C',root],{input:archive.stdout})
  if (extracted.status!==0) throw Error('Could not unpack frozen reader revision')
  return root
}
export async function runV2({step,named,runDir,local,state,prepare,writeState,run,readers,combos,dataset}) {
  assert.deepEqual([...readers].sort(),['brainvss','rvss','spacy'])
  assert.deepEqual([...combos].sort(),['rvss+brainvss','spacy+brainvss','spacy+rvss+brainvss'])
  if (step==='publish') throw Error('V2 is held out. Judgments belong to the run.')
  const revision=state.readerRevision ?? spawnSync('git',['-C',packageRoot,'rev-parse','--verify',(named['reader-revision']??'HEAD')+'^{commit}'],{encoding:'utf8'}).stdout.trim()
  assert.match(revision,/^[a-f0-9]{7,40}$/u)
  const model=name=>state.models?.[name]??basename(realpathSync(join(packageRoot,'.local-data',name,'model/current')))
  const models={brainvss:model('brainvss'),rvss:model('rvss'),spacy:'en_core_web_trf-3.8.0'}
  const env={OFFICIAL_READER_ROOT:snapshot(local,revision),OFFICIAL_PROTOCOL_ROOT:snapshot(local,protocolRevision),
    SOP_NLU_BRAINVSS_MODEL:join(packageRoot,'.local-data/brainvss/model',models.brainvss),
    SOP_NLU_RVSS_MODEL:join(packageRoot,'.local-data/rvss/model',models.rvss),
    SOP_NLU_RVSS_PYTHON:join(homedir(),'nlp-venv/bin/python'),SOP_NLU_BRAINVSS_PYTHON:join(homedir(),'nlp-venv/bin/python')}
  const hash=path=>createHash('sha256').update(readFileSync(path)).digest('hex')
  if (['prepare','read','all'].includes(step)) {
    const checkpoints={
      brainvss:hash(join(env.SOP_NLU_BRAINVSS_MODEL,'model.pt')),
      selector:hash(join(env.SOP_NLU_BRAINVSS_MODEL,'first-reading.json')),
      rvss:hash(join(env.SOP_NLU_RVSS_MODEL,'model.pt')),
      rvssConfig:hash(join(env.SOP_NLU_RVSS_MODEL,'reading.json'))
    }
    if (state.checkpoints) assert.deepEqual(checkpoints,state.checkpoints,'Installed checkpoints changed')
    else writeState({checkpoints})
  }
  const score = action=>run('node',['--max-old-space-size=8000',join(here,'score-v2.mjs'),runDir,action],{env})
  if (step==='prepare'||step==='all') {
    prepare()
    const real=join(runDir,'real')
    if (!existsSync(join(real,'sample.jsonl'))) cpSync(reference,real,{recursive:true})
    const file=join(real,'sample.jsonl')
    const rows=readJsonl(file)
    assert.equal(rows.length,1600)
    assert.equal(new Set(rows.map(r=>r.id)).size,rows.length)
    for (const r of rows) assert.equal(r.id,createHash('sha256').update(r.text).digest('hex'))
    if (state.realSampleSha256) assert.equal(hash(file),state.realSampleSha256,'REAL panel changed')
    writeState({version:2,streamConfig:undefined,joinedReading:'whole input through the installed public API',judgeRubricSha256:hash(join(env.OFFICIAL_PROTOCOL_ROOT,'tests/benchmark/syntax/rules.md')),readerRevision:revision,realSeed:'official-real-2',realSampleSha256:hash(file),
      selectorSha256:hash(join(env.SOP_NLU_BRAINVSS_MODEL,'first-reading.json')),
      models,
      headline:'default single reading',secondary:'up to three',device:'cpu',realSources:readJson(join(dataset,'syntax/train/general/real-turns-pending/audit.json')).real})
  }
  if (step==='read'||step==='all') {
    for (const name of readers) for (const part of ['sample','real','concat','long','docs']) {
      const shards=name==='brainvss'&&part==='real'?4:1
      for (let i=0;i<shards;i++) run('node',[join(here,'read-v2.mjs'),runDir,name,part,i+'/'+shards],{env})
    }
  }
  if (step==='judge'||step==='all') {
    score('pack')
    if (named.judge) {
      run('python3',['-I',join(here,'judge-v2.py'),runDir])
      score('pack')
    }
  }
  if (step==='report'||step==='all') score('report')
}
