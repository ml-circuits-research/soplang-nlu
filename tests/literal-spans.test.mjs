import {test} from 'node:test'
import assert from 'node:assert/strict'
import {preserveLiterals, literalSpans} from '../lib/literal-spans.mjs'
import {wordsOf, validateSyntax} from '../lib/syntax.mjs'
import {createReader} from '../lib/reader.mjs'

function read(text, slots, clause='@c syntax.clause form=imperative verb="Make" modifier="blue" complement=$n') {
  const sop=clause+'\n@n syntax.nominal '+slots
  const check=validateSyntax(text,sop)
  assert(check.valid,JSON.stringify(check))
  const result=preserveLiterals(text,{sop,check})
  assert(result.check.valid)
  assert.deepEqual(result.check,validateSyntax(text,result.sop))
  assert.equal(result.check.words,check.words)
  assert.deepEqual(preserveLiterals(text,result),result)
  return result
}

test('Both ordinary and nonbreaking hyphens preserve the spelling and nominal role', () => {
  for (const h of ['-', '‐', '‑']) {
    const text='Make second'+h+'place blue.'
    const slots=wordsOf(text).slice(1,-1).map(({text},i,a)=>(i===a.length-1?'head':'dependent')+'='+JSON.stringify(text)).join(' ')
    assert(read(text,slots).sop.endsWith('head="second'+h+'place"'))
  }
  const slots='dependent="second" head="place"'
  for (const sep of [' ', ' - ', ' — ', ', ']) assert(read('Make second'+sep+'place blue.',slots).sop.endsWith(slots))
  assert(read('Make red-blue-green blue.','dependent="red" dependent="blue" head="green"').sop.endsWith('head="red-blue-green"'))
})

test('A compound modifier stays a modifier and its relation keeps both endpoints', () => {
  const text='Can the second-place node from the right be blue?'
  const clause='@c syntax.clause form=interrogative auxiliary="Can" subject=$n verb="be" modifier="blue"\n@r syntax.relation from=$n marker="from" to=$p\n@p syntax.nominal dependent="the" head="right"'
  const result=read(text,'dependent="the" dependent="second" dependent="place" head="node"',clause)
  assert.equal(result.sop,clause+'\n@n syntax.nominal dependent="the" dependent="second-place" head="node"')
})

test('Balanced quotes retain internal spelling. Apostrophes, numbers and incomplete quotes do not open spurious spans', () => {
  for(const [a,b] of [['"','"'],["'","'"],['“','”'],['‘','’'],['«','»']]){
    const r=read('Make '+a+'second  place'+b+' blue.','dependent="second" head="place"')
    assert(r.sop.endsWith('head="second  place"'))
    assert.equal(r.literals.length,1)
  }
  assert.deepEqual(literalSpans("It's my boss's note about -5 and a - b. “No match"),[])
  assert.deepEqual(literalSpans("Use 'O'Brien Road' and “north-east”.").map(s=>s.text),["O'Brien Road",'north-east'])
  assert.deepEqual(literalSpans('2026-12-22 at 17:02').map(s=>s.text),['2026-12-22'])
})

test('Repeated words keep distinct owners, including across quoted clauses',async()=>{
  const sop='@c syntax.clause form=imperative verb="Move" complement=$n\n@n syntax.nominal dependent="a" head="b"\n@r syntax.relation from=$c marker="to" to=$m\n@m syntax.nominal dependent="a" head="b"'
  const reader=await createReader({strategy:{name:'test',schema:'syntax',open:()=>({analyse:()=>({analyses:[{sop}]})})}})
  try {
    const r=await reader.propose('Move a-b to "a b".')
    assert.equal(r.candidates.length,1)
    assert.deepEqual(r.candidates[0].literals.map(s=>[s.text,s.wires]),[['a-b',['n']],['a b',['m']]])
    assert(r.candidates[0].sop.includes('@n syntax.nominal head="a-b"'))
    assert(r.candidates[0].sop.includes('@m syntax.nominal head="a b"'))
    const split=await reader.propose('Move "a b to a b".')
    assert.equal(split.candidates[0].sop,sop)
    assert.deepEqual(split.candidates[0].literals[0].wires,['n','r','m'])
  } finally {await reader.close()}
})
