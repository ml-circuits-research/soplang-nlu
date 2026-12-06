import test from 'node:test'
import assert from 'node:assert/strict'
import {LINK_EXAMPLES, checkExamples, joinWithLinks, readLinks} from '../strategies/cut-then-read/links.mjs'

const ex = LINK_EXAMPLES[0], readings = new Map(ex.pieces.map((p, i) => [p.id, ex.sops[i]]))

test('links: every worked example applies to a valid circuit', () => {
  for (const r of checkExamples()) assert.equal(r.valid, true, `${r.text}: ${r.problems.join('; ')}`)
})

test('links: "If A, B and C, ..." ties the whole coordination to the question', () => {
  const r = joinWithLinks(ex.text, ex.pieces, readings, readLinks(ex.answer))
  assert.match(r.sop, /@lr1 syntax\.relation marker="If" from=\$P4c1 to=\$lk1/u)
  assert.match(r.sop, /@lk1 syntax\.coordination conjunction="and" conjunct=\$P1c1 conjunct=\$P2c1 conjunct=\$P3c1/u)
})

test('links: an unusable answer is refused, so the caller keeps the code join', () => {
  assert.equal(joinWithLinks(ex.text, ex.pieces, readings, readLinks(['P1 to=P1.C1 via=1'])).valid, false)   // one piece
  assert.equal(joinWithLinks(ex.text, ex.pieces, readings, readLinks(['K1 joins=P1,P2 word=10'])).valid, false)   // P3, P4 unanswered
  assert.equal(joinWithLinks(ex.text, ex.pieces, readings, readLinks(['K1 joins=P1.N1,P2.C1 word=10', 'K1 to=P4.C1 via=1', 'P3 alone'])).valid, false)   // mixed
})

test('links: a conjunct that is itself a coordination is opened (one coordination of three)', () => {
  const text = 'Bows are $5, a bottle is $2 and a box is $1.'
  const pieces = [{id: 'P1', kind: 'main', joint: [], words: [1, 2, 3, 4]}, {id: 'P2', kind: 'main', joint: [], words: [5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15]}]
  const r2 = new Map([['P1', '@n1 syntax.nominal head="Bows"\n@c1 syntax.clause form=declarative verb="are" subject=$n1 complement=$n2\n@n2 syntax.nominal dependent="$" head="5"'],
    ['P2', '@n1 syntax.nominal dependent="a" head="bottle"\n@c1 syntax.clause form=declarative verb="is" subject=$n1 complement=$n2\n@n2 syntax.nominal dependent="$" head="2"\n@k1 syntax.coordination conjunct=$c1 conjunction="and" conjunct=$c2\n@n3 syntax.nominal dependent="a" head="box"\n@c2 syntax.clause form=declarative verb="is" subject=$n3 complement=$n4\n@n4 syntax.nominal dependent="$" head="1"']])
  const r = joinWithLinks(text, pieces, r2, readLinks(['K1 joins=P1.C1,P2.K1 word=-']))
  assert.equal(r.valid, true, r.problems.join('; '))
  assert.equal((r.sop.match(/syntax\.coordination/gu) ?? []).length, 1)
  assert.match(r.sop, /@lk1 syntax\.coordination conjunction="and" conjunct=\$P1c1 conjunct=\$P2c1 conjunct=\$P2c2/u)
})
