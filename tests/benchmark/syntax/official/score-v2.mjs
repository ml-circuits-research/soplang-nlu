// Replay both budgets, keeping whole-span decisions and the default reading's identity.
import assert from 'node:assert/strict'
import {choose} from './choose-v2.mjs'
import {createHash} from 'node:crypto'
import {existsSync, mkdirSync, readdirSync, writeFileSync} from 'node:fs'
import {join, resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
import {packageRoot, readJson, readJsonl, readSample, writeJson, writeJsonl} from '../lib.mjs'
import {RUNS} from '../../../../lib/local-paths.mjs'

const [run, action] = process.argv.slice(2)
const frozen = resolve(process.env.OFFICIAL_PROTOCOL_ROOT ?? process.env.OFFICIAL_READER_ROOT ?? packageRoot)
const load = file => import(pathToFileURL(join(frozen,'tests/benchmark/syntax',file)))
const {normalForm,isVariant,readLabelsBefore,readRunVerdicts} = await load('lib.mjs')
const {messagesOfJoined,mergedSpans} = await load('official/official-lib.mjs')
// the public-prompt verdicts are read from the runs folder (since 2026-12-07 no frozen copy carries run data)
const previous = RUNS
const publicRun = join(RUNS, '2026-12-03-public-prompts')
const names = ['brainvss','rvss','spacy']
const combos = [['brainvss','rvss'],['brainvss','spacy'],names]
const comboName = members => members.filter(n=>n!=='brainvss').reverse().concat('brainvss').join('+')
const groups = [...names.map(n=>[n]),...combos]
const sha = s => createHash('sha256').update(s).digest('hex')
const idOf = (kind,text,core) => sha(JSON.stringify([kind,text,core]))
const labels = readLabelsBefore(run)
const judgments = new Map()
for (const name of ['2026-11-29-nlu-benchmark','2026-11-30-official-1']) {
  const {items,verdicts} = readRunVerdicts(join(previous,name))
  const spans = new Set(items.filter(i=>i.span).map(i=>i.n))
  for (const [text,vs] of verdicts) for (const [core,v] of vs) {
    if (v.by==='judge') judgments.set(idOf(spans.has(v.n)?'span':'row',text,core),{grade:v.grade,origin:name})
  }
}
const publicTexts = new Map(readJsonl(join(publicRun,'prompts.jsonl')).map(r=>[r.key,r.text]))
const publicGrades = new Map(readJsonl(join(publicRun,'verdicts.jsonl')).map(v=>[v.n,v.grade]))
const used = new Set()
for (const name of names) for (const r of readJsonl(join(publicRun,name+'.jsonl'))) {
  const text = publicTexts.get(r.key)
  for (const sop of r.readings) {
    const {core} = normalForm(text,sop)
    const n = parseInt(sha(r.key+'\n'+core).slice(0,12),16)
    assert(publicGrades.has(n))
    used.add(n)
    judgments.set(idOf('row',text,core),{grade:publicGrades.get(n),origin:'public-prompts'})
  }
}
assert.equal(used.size,publicGrades.size)
const judging = join(run,'judging')
mkdirSync(judging,{recursive:true})
const verdictFile = join(judging,'verdicts.jsonl')
for (const v of existsSync(verdictFile)?readJsonl(verdictFile):[]) {
  assert.equal(v.rubric,'af788036606f')
  assert.match(v.grade,/^L[1-68]$/u)
  judgments.set(v.id,{grade:v.grade,origin:'v2'})
}
const circuits = new Map(), cache = new Map()
function candidate(kind,text,sop) {
  if (!sop) return null
  const key = JSON.stringify([kind,text,sop])
  if (cache.has(key)) return cache.get(key)
  const normal = normalForm(text,sop)
  if (!normal?.core) return null
  const id = idOf(kind,text,normal.core)
  if (!circuits.has(id)) {
    const settled = kind==='row' && isVariant(labels,text,normal.core) ? {grade:'L9',origin:'frozen label'} : judgments.get(id)
    circuits.set(id,{id,kind,text,sop:normal.sop,...settled})
  }
  cache.set(key,id)
  return id
}
const rowsLong = readJson(join(run,'long/rows.json'))
const inputs = {sample:readSample(join(run,'sample.json.gz')),real:readJsonl(join(run,'real/sample.jsonl')),
  concat:readJson(join(run,'concat/texts.json')),long:rowsLong.rows,docs:readJson(join(run,'long/documents.json'))}
const missing = {}
const blank = () => ({first:null,options:[]})
function unpack(name,part) {
  const data = new Map(), rows = new Map(), dir=join(run,'readers')
  const expected = new Map(inputs[part].map(r=>[r.id,r.text]))
  for (const f of readdirSync(dir).filter(f=>f===name+'.'+part+'.jsonl'||f.startsWith(name+'.'+part+'.')&&f.endsWith('.jsonl'))) {
    for (const row of readJsonl(join(dir,f))) {
      assert.equal(expected.get(row.id),row.text,'Input mismatch in '+f)
      assert(!rows.has(row.id),'Duplicate input in '+f)
      rows.set(row.id,row)
    }
  }
  missing[name+'.'+part] = expected.size-rows.size
  for (const input of inputs[part]) {
    const r=rows.get(input.id)
    if (!r) continue
    if (!input.messages) {
      const first = candidate('row',input.text,r.sop)
      const options = [...new Set(r.readings.map(s=>candidate('row',input.text,s)).filter(Boolean))]
      data.set(input.id,{first,options})
      continue
    }
    const ranked = [r.sop,...r.readings]
    input.messages.forEach(m=>data.set(m.id,blank()))
    for (const [rank,sop] of ranked.entries()) {
      if (!sop) continue
      const record = {sop}
      const projection = messagesOfJoined(input,record).map(m=>candidate('row',m.text,m.sop))
      for (const sp of mergedSpans(input,record)) {
        const id = candidate('span',sp.text,sp.sop)
        for (let i=sp.first;i<=sp.last;i++) projection[i]=id
      }
      input.messages.forEach((m,i)=>{
        const entry = data.get(m.id)
        if (rank===0) entry.first=projection[i]
        else if (projection[i]&&!entry.options.includes(projection[i])) entry.options.push(projection[i])
      })
    }
  }
  return data
}
const data = {}
for (const n of names) data[n] = Object.fromEntries(Object.keys(inputs).map(p=>[p,unpack(n,p)]))
const pending = [...circuits.values()].filter(c=>!c.grade)
// DUMP_CIRCUITS=<file>: writes every distinct circuit {id, kind, text, sop, grade?} and stops (the verdict migration maps the v2 verdict ids with it)
if (process.env.DUMP_CIRCUITS) { writeFileSync(process.env.DUMP_CIRCUITS, [...circuits.values()].map(c=>JSON.stringify(c)).join("\n")+"\n"); process.exit(0) }
const sorted = values => values.sort((a,b)=>a.id.localeCompare(b.id))
if (action==='pack') writeJsonl(join(judging,'pending.jsonl'),sorted(pending))
console.log(JSON.stringify({missing,pending:pending.length,known:circuits.size-pending.length}))
if (action==='pack') process.exit(0)
const allRead = Object.values(missing).every(n=>n===0)
const docRows = new Set(inputs.docs.flatMap(d=>d.messages.map(m=>m.id)))
const counts = {}, cases = {}
const accepted = id=>['L8','L9','L10'].includes(circuits.get(id)?.grade)
function add(label,name,r,unread) {
  const c=(counts[label]??={})[name]??={n:0,accepted:0,any:0,waiting:0,anyWaiting:0,empty:0,unread:0}
  c.n++
  if (unread) { c.unread++; return }
  c.accepted+=Number(accepted(r.first))
  c.any+=Number(r.options.some(accepted))
  c.waiting+=Number(Boolean(r.first&&!circuits.get(r.first)?.grade))
  c.anyWaiting+=Number(!r.options.some(accepted)&&r.options.some(id=>!circuits.get(id)?.grade))
  c.empty+=Number(!r.first)
}
for (const part of ['sample','real','concat','long','longSeparate']) {
  const rows=part==='concat'?inputs.concat.flatMap(t=>t.messages):inputs[part==='longSeparate'?'long':part]
  for (const row of rows) {
    const actual=part==='long'&&docRows.has(row.id)?'docs':part==='longSeparate'?'long':part
    for (const members of groups) {
      const name=members.length===1?members[0]:comboName(members)
      const unread=members.some(n=>!data[n][actual].has(row.id))
      const r=choose(members,members.map(n=>data[n][actual].get(row.id)??blank()))
      add(part,name,r,unread)
      if (part==='real') add('REAL / '+row.source,name,r,unread)
      if (part==='sample') add('NLU / '+row.id.split('/')[1],name,r,unread)
      if (part==='long') add('long / '+row.id.split('/')[2],name,r,unread)
      if (part==='sample'||part==='real') add('NLU + REAL',name,r,unread)
      if (part!=='longSeparate') add('all scored parts',name,r,unread)
    }
  }
}
for (const members of groups) {
  const name=members.length===1?members[0]:comboName(members)
  cases[name]={}
  for (const kind of ['paragraph','document']) {
    const units=rowsLong.units.filter(u=>u.kind===kind)
    const c=cases[name][kind]={n:units.length,accepted:0,any:0}
    for (const unit of units) {
      if (unit.rows.some(id=>members.some(n=>!data[n][kind==='document'?'docs':'long'].has(id)))) { c.unread=(c.unread??0)+1; continue }
      const records=unit.rows.map(id=>choose(members,members.map(n=>data[n][kind==='document'?'docs':'long'].get(id))))
      c.accepted+=Number(records.every(r=>accepted(r.first)))
      c.any+=Number(records.every(r=>r.options.some(accepted)))
    }
  }
}
const origins = {}
for (const c of circuits.values()) origins[c.origin??'pending']=(origins[c.origin??'pending']??0)+1
const result={protocol:2,complete:allRead&&pending.length===0,missing,distinctCircuits:circuits.size,origins,parts:counts,longCases:cases}
writeJson(join(run,'results.json'),result)
const lines=['# Official benchmark v2 · seed 2','',!result.complete?'**In progress.** '+Object.values(missing).reduce((a,b)=>a+b,0)+' reader inputs remain and '+pending.length+' available distinct circuits await a verdict. A dash marks a rate whose inputs or verdicts are incomplete.':'All distinct circuits have a verdict or a frozen label match.','',
  'Each reader received a whole input and returned its default single reading. The second percentage measures acceptance with up to three readings. A linked span contributes its verdict to each row it covers. Missing readings count in the denominator. The NLU + REAL total counts each sampled turn once. The all-parts total also counts the concat and long reading tasks.','','Agreement uses the most distinct readers supporting a circuit across their published candidates. Ties follow rank order, then brainVSS, rVSS and spaCy. Without agreement, the selected brainVSS reading wins, followed by the first available peer.','',
  'See [sampling and attribution](real/README.md) and [the benchmark protocol](../../docs/validation/official-benchmark.md).','']
for (const group of [groups.slice(0,3),groups.slice(3)]) {
  const labels=group.map(m=>m.length===1?m[0]:comboName(m))
  lines.push(group[0].length===1?'## Readers':'## Combinations','','Each cell gives single-reading GOAL / up-to-three GOAL.','','| Part or source | Rows | '+labels.join(' | ')+' |','| --- | ---: | ---: | ---: | ---: |')
  for (const p of ['NLU + REAL','sample','real','concat','long','all scored parts','longSeparate',...Object.keys(counts).filter(p=>p.includes(' / ')).sort()]) {
    const fmt=(a,n)=>(100*a/n).toFixed(2)+'%'
    lines.push('| '+p+' | '+counts[p][labels[0]].n+' | '+labels.map(l=>{const c=counts[p][l];return (c.unread||c.waiting?'—':fmt(c.accepted,c.n))+' / '+(c.unread||c.anyWaiting?'—':fmt(c.any,c.n))}).join(' | ')+' |')
  }
  lines.push('')
}
if (result.complete) lines.push('## Whole long cases','','A case passes when every constituent row passes. Each cell gives single-reading / up-to-three accepted cases.','',
  '| Reader | Paragraphs (95) | Documents (5) |','| --- | ---: | ---: |')
if (result.complete) for (const [name,c] of Object.entries(cases)) lines.push('| '+name+' | '+c.paragraph.accepted+' / '+c.paragraph.any+' | '+c.document.accepted+' / '+c.document.any+' |')
lines.push('','[Machine-readable counts and verdict provenance](results.json)','')
writeFileSync(join(run,'README.md'),lines.join('\n'))
