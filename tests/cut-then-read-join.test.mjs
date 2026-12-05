import test from 'node:test'
import assert from 'node:assert/strict'
import {join, wholeCut} from '../strategies/cut-then-read/core.mjs'

// one piece read with the "to" gap of eval-results/2026-12-05-c18: the second coordinated verb written as a command
test('join: a coordinated clause after "to" is nonfinite, not imperative', () => {
  const text = 'They invited students to develop ideas and present them'
  const sop = [
    '@n1 syntax.nominal head="They"',
    '@c1 syntax.clause form=declarative verb="invited" subject=$n1 complement=$n2',
    '@n2 syntax.nominal head="students"',
    '@r1 syntax.relation marker="to" from=$c1 to=$k1',
    '@c2 syntax.clause form=nonfinite verb="develop" complement=$n3',
    '@n3 syntax.nominal head="ideas"',
    '@k1 syntax.coordination conjunction="and" conjunct=$c2 conjunct=$c3',
    '@c3 syntax.clause form=imperative verb="present" complement=$n4',
    '@n4 syntax.nominal head="them"'].join('\n')
  const res = join(text, wholeCut(text), new Map([['P1', sop]]), new Map())
  assert.equal(res.valid, true)
  assert.match(res.sop, /form=nonfinite verb="present"/u)
  assert.doesNotMatch(res.sop, /imperative/u)
})

test('join: a bare infinitive after "help" is nonfinite; a command elsewhere stays', () => {
  const text = 'Use the keywords to help rank in search'
  const sop = [
    '@c1 syntax.clause form=imperative verb="Use" complement=$n1',
    '@n1 syntax.nominal dependent="the" head="keywords"',
    '@r1 syntax.relation marker="to" from=$c1 to=$c2',
    '@c2 syntax.clause form=nonfinite verb="help"',
    '@c3 syntax.clause form=imperative verb="rank"',
    '@r2 syntax.relation from=$c2 to=$c3',
    '@r3 syntax.relation marker="in" from=$c3 to=$n2',
    '@n2 syntax.nominal head="search"'].join('\n')
  const res = join(text, wholeCut(text), new Map([['P1', sop]]), new Map())
  assert.equal(res.valid, true)
  assert.match(res.sop, /form=nonfinite verb="rank"/u)
  assert.match(res.sop, /form=imperative verb="Use"/u)
})
