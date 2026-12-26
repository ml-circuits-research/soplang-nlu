import {test} from 'node:test'
import assert from 'node:assert/strict'
import {createReader} from '../lib/reader.mjs'
import {sourceOrder} from '../lib/source-order.mjs'
import {validateSyntax} from '../lib/syntax.mjs'
const one=value=>'@n syntax.nominal head='+JSON.stringify(value)+'\n@c syntax.clause form=fragment complement=$n'
const view=(text,sop=one(text))=>{
  const check=validateSyntax(text,sop)
  assert(check.valid,JSON.stringify(check))
  return sourceOrder(text,{sop,check})
}
test('source order separates operators and punctuation even inside a single learned slot',()=>{
  for(const join of [' -> ','->',' → ','→',' => ','=',' = ',':',': ',' - ','—',' – ']){
    const pieces=view('North Pier'+join+'East End')
    assert.deepEqual(pieces.filter(x=>!x.symbol).map(x=>x.value),['North Pier','East End'],join)
    assert(pieces.every(x=>x.wires.length===1&&x.wires[0]==='n'))
    assert(pieces.at(-1).boundary,join)
  }
})
test('preserve quoted symbols, punctuation in numerals, apostrophes and lexical hyphens',()=>{
  for(const value of ['A=B','x → y','Work: Now','a - b']){
    const pieces=view('“'+value+'”',one(value))
    assert.deepEqual(pieces.map(x=>x.value),[value])
  }
  for(const value of ['Second-Place','2026-12-22','19:22','-12','13.25',"Marina’s"]){
    assert.deepEqual(view(value).map(x=>x.value),[value])
  }
})
test('the end of a line divides a slot and marks a boundary, a space does not',()=>{
  const parts=view('Kiln -> Glaze Room\nGlaze Room -> Oven',one('Kiln -> Glaze Room\nGlaze Room -> Oven'))
  assert.deepEqual(parts.map(p=>p.value),['Kiln','->','Glaze Room','Glaze Room','->','Oven'])
  assert.deepEqual(parts.map(p=>!!p.boundary),[false,true,true,true,true,true])
  assert.deepEqual(view('Glaze Room',one('Glaze Room')).map(p=>p.value),['Glaze Room'])
})
test('the sequence is the placement order, including values on repeated wires',()=>{
  const sop='@c syntax.clause form=imperative verb="Make" modifier="blue" complement=$n\n@n syntax.nominal dependent="Old" head="Town"'
  const parts=view('Make Old Town blue.',sop)
  assert.deepEqual(parts.map(p=>p.value),['Make','Old','Town','blue'])
  assert.deepEqual(parts.map(p=>p.wires[0]),['c','n','n','c'])
  assert.deepEqual(parts.map(p=>p.first),[0,1,2,3])
})
test('readers expose source order without changing the predicted circuit or its coverage',async()=>{
  const sop=one('Tower=>Port')
  const strategy={name:'fixed input',schema:'syntax',open:()=>({analyse:()=>({analyses:[{sop}]})})}
  const read=async includeSourceOrder=>{
    const r=await createReader({strategy,includeSourceOrder})
    try{return (await r.propose('Tower=>Port')).candidates[0]}finally{await r.close()}
  }
  const original=await read(false)
  const {sourceOrder:order,...after}=await read(true)
  assert.deepEqual(after,original)
  assert.deepEqual(order.map(p=>p.value),['Tower','=>','Port'])
  assert.throws(()=>sourceOrder('Tower=>Port',{sop,check:{valid:false}}))
})
