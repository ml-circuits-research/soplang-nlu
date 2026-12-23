import test from 'node:test'
import assert from 'node:assert/strict'
import {sourcePartitions} from '../lib/source-partitions.mjs'
import {sourceOrder} from '../lib/source-order.mjs'
import {wordsOf} from '../lib/syntax.mjs'

function input(text){
  const placements=wordsOf(text).map((_,i)=>({wire:'w'+i,first:i,last:i}))
  return sourceOrder(text,{check:{valid:true,placements}})
}
test('cuts at whole quoted labels preserve punctuation, accents, clitics and spaces',()=>{
  const text='  It’s C-42.  “Café d’été” → «Depot 8», then finish!  '
  const order=input(text),cut=order.findIndex(p=>p.literal==='quote')
  const parts=sourcePartitions(text,order,[cut,cut+3])
  assert.deepEqual(parts.map(p=>p.original),['  It’s C-42.  ','“Café d’été” → «Depot 8», ','then finish!  '])
  assert.deepEqual(parts.map(p=>p.low),[0,cut,cut+3])
})
test('protected compounds and arrow spelling move with the selected entry',()=>{
  const text='Draft->second-place. "8-B" or +10?'
  const order=input(text)
  assert.deepEqual(sourcePartitions(text,order,[1,2,3]).map(p=>p.original),
    ['Draft','->','second-place. ','"8-B" or +10?'])
})
test('zero cuts preserves every source byte, including an escaped quotation',()=>{
  const text='   “One”\ntry "two \\"quotes\\"" now.\n'
  assert.equal(sourcePartitions(text,input(text),[])[0].original,text)
})
test('never silently relocate a split or accept another input',()=>{
  const text='Red or green?',order=input(text)
  for(const cuts of [[0],[2,1],[1,1],[1.2],[3],[4]])assert.throws(()=>sourcePartitions(text,order,cuts))
  assert.throws(()=>sourcePartitions('Red or black?',order,[1]))
  assert.throws(()=>sourcePartitions(text,order.slice(1),[1]))
})
