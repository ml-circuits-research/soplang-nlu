// Read-only join of archived predictions and inputs. No inference or test rewriting.
import {readFileSync,writeFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
import assert from 'node:assert/strict'
import {validateSyntax,wordsOf} from '../../lib/syntax.mjs'
const base=new URL('../../../nlu-demo/benchmarks/webmeet/',import.meta.url)
const hashes={}
function read(path){
  const b=readFileSync(new URL(path,base))
  hashes[path]=createHash('sha256').update(b).digest('hex')
  return path.endsWith('.jsonl')?b.toString().trimEnd().split('\n').map(JSON.parse):JSON.parse(b)
}
const inputs=read('results/context/clutter/reader.jsonl')
const cases=read('cases/context/clutter/requests.jsonl')
const modes=['toolVSS','wireVSS']
const summary={},issues=[]
const targets=c=>[...new Set(c.expected.flatMap(g=>g.op==='connect'?[g.target,g.value]:[g.target]))]
for(const mode of modes){
  const evidence=read('results/context/mass38/strict54/'+mode+'-values.json')
  const path='results/context/stories35/controls/'+mode+'-mass38-relabel54-731/diagram.jsonl'
  const logs=read(path)
  assert.equal(hashes[path],evidence.decisions)
  assert.equal(hashes['results/context/clutter/reader.jsonl'],evidence.cache)
  const stats=summary[mode]={weights:evidence.weights,total:0,errors:0,noValidCircuit:0,missingTarget:0,errorsWithMissingTarget:0,errorsAllNamesAvailable:0,errorsAllNamesQueried:0}
  for(const [i,r] of evidence.records.entries()){
    const a=inputs[i],c=cases[i]
    assert(c.id===a.id&&a.id===r.id&&a.say===c.say&&r.exact===logs[i].pass)
    const check=validateSyntax(a.say,a.syntax)
    const missing=targets(c).filter((x,j)=>!r.keys[j])
    stats.total++
    if(!check.valid||a.readerError)stats.noValidCircuit++
    if(!r.exact)stats.errors++
    if(missing.length){
      stats.missingTarget++
      if(!r.exact)stats.errorsWithMissingTarget++
      if(mode===modes[0])issues.push({id:r.id,text:a.say,syntax:a.syntax,missing,
        presentWords:missing.every(name=>wordsOf(name).every(w=>a.syntax.includes(JSON.stringify(w.text))))})
    }else if(!r.exact)stats.errorsAllNamesAvailable++
    if(!r.exact&&r.full)stats.errorsAllNamesQueried++
  }
}
const body={reader:inputs[0].readerVersion,readerCode:inputs[0].readerCodeSha256,hashes,summary,issues}
writeFileSync(new URL('../../tests/fixtures/webmeet/targets.json',import.meta.url),JSON.stringify(body,null,2)+'\n',{flag:'wx'})
console.log(summary,issues.filter(r=>r.presentWords).length)
