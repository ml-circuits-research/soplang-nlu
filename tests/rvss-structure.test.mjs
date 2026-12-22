import test from 'node:test'
import assert from 'node:assert/strict'
import {validateSyntax,parseCircuit} from '../lib/syntax.mjs'
import {writeNodes} from '../strategies/rvss/writer.mjs'

const clause=(words,form,refs=[])=>({type:'clause',words,atoms:[['form',form]],refs,parent:'M'})
function check(text,nodes){
  const before=structuredClone(nodes)
  const sop=writeNodes(text,nodes)
  const result=validateSyntax(text,sop)
  assert.deepEqual(nodes,before)
  assert(result.valid,JSON.stringify(result.findings))
  return parseCircuit(sop)
}
test('verb sharing follows only an existing chain to an explicit verb',()=>{
  const a=clause([[0,'verb'],[1,'modifier']],'imperative')
  const b=clause([[2,'modifier']],'fragment',[['ellipsis',0]])
  const c=clause([[3,'modifier']],'fragment',[['ellipsis',1]])
  const out=check('Go quickly, slowly, quietly.',[a,b,c])
  for(const w of out.slice(1))assert.deepEqual(w.slots.find(([k])=>k==='ellipsis'),['ellipsis','$x0'])
})
test('fragments with no verb or a cyclic reference do not invent an antecedent',()=>{
  const a=clause([[0,'modifier']],'fragment',[['ellipsis',1]])
  const b=clause([[1,'modifier']],'nonfinite',[['ellipsis',0]])
  const out=check('Inside, outside.',[a,b])
  for(const w of out){
    assert(!w.slots.some(([k])=>k==='ellipsis'||k==='verb'))
    assert(w.slots.some(([k,v])=>k==='form'&&v==='fragment'))
  }
})
test('a one-word nominal with no head preserves its span and attachment',()=>{
  const a=clause([[0,'verb']],'imperative')
  const b={type:'nominal',words:[[1,'dependent']],atoms:[],refs:[],parent:0,key:'complement'}
  const out=check('Ask someone.',[a,b])
  assert.deepEqual(out[1].slots,[['head','"someone"']])
  assert(out[0].slots.some(([k,v])=>k==='complement'&&v==='$x1'))
})
test('multiple competing heads or subjects remain rejected',()=>{
  const n=i=>({type:'nominal',words:[[i,'head']],atoms:[],refs:[],parent:0,key:'subject'})
  const sop=writeNodes('We they run.',[clause([[2,'verb']],'declarative'),n(0),n(1)])
  assert(validateSyntax('We they run.',sop).findings.some(r=>r.code==='repeated-key'))
})
