// from-circuits.mjs OUT-PREFIX LANE LANES [EACH]: the syntactic-chunk wires of the circuits that webmeet-dataset/syntax/train
// already holds, made by program. Nothing is stored for training: the wires can be made again from the circuit at any time.
// Writes OUT-PREFIX-LANE.json: rows, circuits, circuits turned into chunks and failures for each way a circuit was accepted, and a
// random sample of EACH rows of every way (the smallest hashes of the texts), to be read by a judge.
import {createHash} from 'node:crypto'
import {readFileSync,readdirSync,writeFileSync} from 'node:fs'
import {join} from 'node:path'
import {trainingOnly} from '../../lib/dataset-paths.mjs'
import {sourceOrder} from '../../lib/source-order.mjs'
import {validateSyntax} from '../../lib/syntax.mjs'
import {readCsv} from '../../tests/benchmark/syntax/lib.mjs'
import {marksOf} from './marks.mjs'
import {wiresOf} from './vote.mjs'
const [out,lane,lanes,each='60']=process.argv.slice(2),root=new URL('../../../webmeet-dataset/syntax/train',import.meta.url).pathname
trainingOnly(root)
const files=dir=>readdirSync(dir,{withFileTypes:true}).sort((a,b)=>a.name<b.name?-1:1).flatMap(e=>e.isDirectory()?files(join(dir,e.name)):e.name.endsWith('.csv')?[join(dir,e.name)]:[])
const hash=s=>createHash('sha256').update('chunks '+s).digest('hex'),counts={},samples={},errors={}
for(const [n,file] of files(root).entries()){
  if(n%lanes!==+lane)continue
  const [head,...rows]=readCsv(readFileSync(file,'utf8')),at=Object.fromEntries(head.map((k,i)=>[k,i])),source=file.slice(root.length+1).split('/').slice(0,-1).join('/')
  for(const r of rows){
    const text=r[at.text],sop=r[at.sop],by=r[at.accepted_by]||'none',c=counts[by]??={rows:0,circuits:0,chunks:0,failed:0}
    c.rows++
    if(!sop)continue
    c.circuits++
    try{
      const check=validateSyntax(text,sop);if(!check.valid)throw Error('circuit no longer valid: '+check.findings[0]?.code)
      const marks=marksOf(text,{sop,order:sourceOrder(text,{check}).map(p=>[p.first,p.last,p.wires,(p.boundary?1:0)+(p.symbol?2:0)+(p.literal?4:0)])},{near:true})
      c.chunks++
      const h=hash(text),s=samples[by]??=[]
      if(s.length<+each||h<s.at(-1).h){s.push({h,text,by,source,readers:r[at.source],chunks:wiresOf(text,marks)});s.sort((a,b)=>a.h<b.h?-1:1);s.length=Math.min(s.length,+each)}
    }catch(e){c.failed++;const k=String(e.message).slice(0,70);errors[k]=(errors[k]??0)+1}
  }
}
writeFileSync(out+'-'+lane+'.json',JSON.stringify({counts,errors,samples}))
