// The syntactic-chunk wires (lib/chunks.mjs) and the vote of the readers over them (strategies/syntactic-chunk).
import {mkdtempSync,rmSync,writeFileSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {messagesOf} from '../strategies/syntactic-chunk/list.mjs'
import test from 'node:test'
import assert from 'node:assert/strict'
import {marksOf} from '../strategies/syntactic-chunk/marks.mjs'
import {vote,wiresOf} from '../strategies/syntactic-chunk/vote.mjs'
import {carried,divided} from '../strategies/syntactic-chunk/store.mjs'
import {HEADS,row} from '../strategies/syntactic-chunk/model-data.mjs'
import {validateSyntax,wordsOf} from '../lib/syntax.mjs'
import {sourceOrder} from '../lib/source-order.mjs'

const reading=(text,sop)=>{
  const check=validateSyntax(text,sop);assert(check.valid,JSON.stringify(check.findings))
  return {sop,order:sourceOrder(text,{check}).map(p=>[p.first,p.last,p.wires,(p.boundary?1:0)+(p.symbol?2:0)+(p.literal?4:0)])}
}
const marks=(text,sop)=>marksOf(text,reading(text,sop),{near:true})
const text='Remove First Review; Elowen stays.'
const sop=`@x0 syntax.clause form=imperative verb="Remove" complement=$x1
@x1 syntax.nominal dependent="First" head="Review"
@x2 syntax.nominal head="Elowen"
@x3 syntax.clause form=declarative verb="stays" subject=$x2`

test('a reading as chunks: groups, the verb each belongs to, and its role',()=>{
  assert.equal(wiresOf(text,marks(text,sop)),`@k1 syntactic-chunk text="Remove" kind=verb form=imperative
@k2 syntactic-chunk text="First Review" kind=nominal verb=$k1 role=complement
@k3 syntactic-chunk text="Elowen" kind=nominal verb=$k4 role=subject
@k4 syntactic-chunk text="stays" kind=verb form=declarative`)
})
test('a denied verb and a marker',()=>{
  const said='Do not connect Kiln to Mill.'
  const wires=wiresOf(said,marks(said,`@c syntax.clause form=imperative auxiliary="Do" negation="not" verb="connect" complement=$a
@a syntax.nominal head="Kiln"
@r syntax.relation marker="to" from=$c to=$b
@b syntax.nominal head="Mill"`))
  assert.match(wires,/text="connect" kind=verb negated=true form=imperative/)
  assert.match(wires,/text="Mill" kind=nominal verb=\$k3 marker="to"/)
})
test('a key is settled by all readers, or by two that every model confirms',()=>{
  const n=wordsOf(text).length,a=marks(text,sop),b=marks(text,sop.replace('subject=$x2','complement=$x2'))
  assert.deepEqual(vote(n,[a,a]).open,[])
  const two=vote(n,[a,b]);assert.deepEqual(two.open,['3:role'])
  assert.equal(two.marks[3].kind,'nominal')
  assert.deepEqual(vote(n,[a,b,a]).open,['3:role'])
  assert.deepEqual(vote(n,[a,b,a],[a]).open,[]);assert.deepEqual(vote(n,[a,b,a],[b]).open,['3:role'],'the model does not confirm the two readers')
  assert.deepEqual(vote(n,[a,b,a],[a,b]).open,['3:role'])
  const sure=vote(n,[a,b,a],[a,a]);assert.deepEqual([sure.open,sure.split],[[],['3:role']]);assert.equal(sure.marks[3].role,'subject')
})
test('a question keeps its form, though its subject stands before the verb',()=>{
  const said='Who drew this arrow?'
  assert.match(wiresOf(said,marks(said,`@c syntax.clause form=interrogative verb="drew" subject=$a complement=$b
@a syntax.nominal head="Who"
@b syntax.nominal dependent="this" head="arrow"`)),/text="drew" kind=verb form=interrogative/)
})
test('a hyphenated word stays inside its group',()=>{
  const said='Draw a two-way arrow'
  assert.match(wiresOf(said,marks(said,`@c syntax.clause form=imperative verb="Draw" complement=$a
@a syntax.nominal dependent="a" dependent="two" dependent="way" head="arrow"`)),/text="a two-way arrow" kind=nominal/)
})
test('a group used twice keeps its place outside the clause that describes it',()=>{
  const said='The box we start from is red'
  const wires=wiresOf(said,marks(said,`@r2 syntax.relation from=$c2 to=$a marker="from"
@a syntax.nominal dependent="The" head="box"
@w syntax.nominal head="we"
@c2 syntax.clause form=declarative subject=$w verb="start"
@r1 syntax.relation from=$a to=$c2
@c1 syntax.clause form=declarative subject=$a verb="is" modifier="red"`))
  const verb=wires.match(/@(\w+) syntactic-chunk text="is"/)[1]
  assert.match(wires,new RegExp('text="The box" kind=nominal verb=\\$'+verb+' role=subject'))
})
test('readings are not paired with a list that was sorted or filtered since',()=>{
  const folder=mkdtempSync(join(tmpdir(),'chunks-')),list=join(folder,'messages.jsonl')
  const write=rows=>writeFileSync(list,rows.map(r=>JSON.stringify(r)).join('\n')+'\n')
  write([{text:'one'},{text:'two'}]);messagesOf(list,folder)
  write([{text:'one',held:true},{text:'two'}]);assert.equal(messagesOf(list,folder)[0].held,true)
  write([{text:'two'},{text:'one'}]);assert.throws(()=>messagesOf(list,folder),/not the list/)
  write([{text:'one'}]);assert.throws(()=>messagesOf(list,folder),/not the list/)
  rmSync(folder,{recursive:true})
})

test('the labels of a message with plain names go to the message with its own, a name of several words as one group',()=>{
  const wording='Remove Boston; Vienna stays.',said='Remove First Review; Mill 7 b stays.'
  const plain=marks(wording,`@x1 syntax.clause form=imperative verb="Remove" complement=$a
@a syntax.nominal head="Boston"
@x2 syntax.clause form=declarative verb="stays" subject=$b
@b syntax.nominal head="Vienna"`)
  const own=carried(said,[[7,19],[21,29]],wording,[[7,13],[15,21]],divided(wording,plain,[0,15]))
  assert.equal(wiresOf(said,own),`@k1 syntactic-chunk text="Remove" kind=verb request=1 form=imperative
@k2 syntactic-chunk text="First Review" kind=nominal request=1 verb=$k1 role=complement
@k3 syntactic-chunk text="Mill 7 b" kind=nominal request=2 verb=$k4 role=subject
@k4 syntactic-chunk text="stays" kind=verb request=2 form=declarative`)
})
test('a key that is open on a plain name is open on every word of the true one',()=>{
  const wording='Remove Boston',plain=marks(wording,`@x1 syntax.clause form=imperative verb="Remove" complement=$a
@a syntax.nominal head="Boston"`)
  delete plain[1].role
  const own=carried('Remove First Review',[[7,19]],wording,[[7,13]],plain)
  assert.deepEqual(own.map(m=>m.role),['',undefined,undefined])
})
test('the training rows of syntacticChunker point at words: the verb above a group, the nearest group, the marker; an open key teaches nothing',()=>{
  const text='Remove the arrow from Mill.',sop=`@x1 syntax.clause form=imperative verb="Remove" complement=$a
@a syntax.nominal dependent="the" head="arrow"
@r syntax.relation marker="from" from=$a to=$b
@b syntax.nominal head="Mill"`,near=marks(text,sop),plain=marksOf(text,reading(text,sop),{near:false})
  const r=row(text,near,plain)
  assert.deepEqual(r.words,['Remove','the','arrow','from','Mill'])
  assert.deepEqual(r.near,[0,1,1,0,2]);assert.deepEqual(r.verb,[0,1,1,0,1]);assert.deepEqual(r.marker,[0,0,0,0,4]);assert.deepEqual(r.first,[1,1,0,1,1])
  assert.deepEqual(r.kind.map(k=>HEADS.kind[k]),['verb','nominal','nominal','marker','nominal']);assert.deepEqual(r.request,[-1,-1,-1,-1,-1])
  delete near[4].marker;delete near[4].verb;assert.deepEqual([row(text,near,plain).marker[4],row(text,near,plain).near[4],row(text,near,plain).verb[4]],[-1,-1,1])
})
