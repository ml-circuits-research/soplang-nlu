import test from 'node:test'
import assert from 'node:assert/strict'
import {sourceOrder} from '../lib/source-order.mjs'
import {sourcePartitions} from '../lib/source-partitions.mjs'
import {validateSyntax} from '../lib/syntax.mjs'

function view(text,body=text){
  const sop='@n syntax.nominal head='+JSON.stringify(body)+'\n@c syntax.clause form=fragment complement=$n'
  const check=validateSyntax(text,sop)
  assert(check.valid,JSON.stringify(check))
  return sourceOrder(text,{check})
}
test('both ASCII arrow spellings retain the neighbouring punctuation in a single source slot',()=>{
  for(const symbol of ['<-','->','→','←','<=','=>']){
    for(const gap of ['',' ']){
      const text=['Wind Farm',symbol,'Substation'].join(gap)
      const order=view(text)
      assert.deepEqual(order.map(x=>x.value),['Wind Farm',symbol,'Substation'])
      assert.equal(order[1].symbol,true)
      const parts=sourcePartitions(text,order,[1,2])
      assert.equal(parts[1].original.trim(),symbol)
      assert.equal(parts.map(p=>p.original).join(''),text)
    }
  }
})
test('a signed quantity or literal does not donate a hyphen to the preceding operator',()=>{
  for(const text of ['Load<-12','Load < -12','Load < -12.5']){
    const order=view(text)
    assert.equal(order[1].value,'<')
    assert(order[2].value.startsWith('-'))
    assert.equal(sourcePartitions(text,order,[1,2])[1].original.trim(),'<')
  }
  assert.deepEqual(view('“X <- Y”','X <- Y').map(p=>p.value),['X <- Y'])
})
