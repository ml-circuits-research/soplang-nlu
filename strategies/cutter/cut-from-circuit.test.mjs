// Unit tests of cut-from-circuit.mjs on invented sentences with hand-written circuits (rules.md conventions).
// Each case states the expected cut lines and attachments, and the round trip (derive each piece's circuit, join with
// cut-then-read join) must give back the circuit's core.
//   node strategies/cutter/cut-from-circuit.test.mjs
import {cutFromCircuit, roundTrip, cutLines} from './cut-from-circuit.mjs'

const CASES = [
  {name: 'main clauses joined by "and"',
    text: 'Maria opened the window and the cat jumped out.',
    sop: `@c1 syntax.clause form=declarative verb="opened" subject=$n1 complement=$n2
@n1 syntax.nominal head="Maria"
@n2 syntax.nominal dependent="the" head="window"
@k1 syntax.coordination conjunct=$c1 conjunction="and" conjunct=$c2
@c2 syntax.clause form=declarative verb="jumped" modifier="out" subject=$n3
@n3 syntax.nominal dependent="the" head="cat"`,
    cut: ['P1 main words=1-4', 'P2 main joint=5 words=6-9'], attach: {P2: 2}},
  {name: 'two verbs sharing one subject stay one piece',
    text: 'She opened the window and let the cat out.',
    sop: `@c1 syntax.clause form=declarative verb="opened" subject=$n1 complement=$n2
@n1 syntax.nominal head="She"
@n2 syntax.nominal dependent="the" head="window"
@k1 syntax.coordination conjunct=$c1 conjunction="and" conjunct=$c2
@c2 syntax.clause form=declarative verb="let" modifier="out" subject=$n1 complement=$n3
@n3 syntax.nominal dependent="the" head="cat"`,
    cut: ['P1 main words=1-9'], attach: {}},
  {name: 'subordinate clause with "although", before the main clause',
    text: 'Although it was late, we kept working.',
    sop: `@r1 syntax.relation marker="Although" from=$c2 to=$c1
@c1 syntax.clause form=declarative verb="was" modifier="late" subject=$n1
@n1 syntax.nominal head="it"
@c2 syntax.clause form=declarative verb="kept" subject=$n2 complement=$n3
@n2 syntax.nominal head="we"
@n3 syntax.nominal head="working"`,
    cut: ['P1 sub joint=1 words=2-4', 'P2 main words=5-7'], attach: {P1: 6}},
  {name: 'subordinate clause with "because", after the main clause',
    text: 'The lamp broke because Tom dropped it.',
    sop: `@c1 syntax.clause form=declarative verb="broke" subject=$n1
@n1 syntax.nominal dependent="The" head="lamp"
@r1 syntax.relation marker="because" from=$c1 to=$c2
@c2 syntax.clause form=declarative verb="dropped" subject=$n2 complement=$n3
@n2 syntax.nominal head="Tom"
@n3 syntax.nominal head="it"`,
    cut: ['P1 main words=1-3', 'P2 sub joint=4 words=5-7'], attach: {P2: 3}},
  {name: 'relative clause interrupting the main clause (a gap)',
    text: 'The parcel that Marta posted arrived today.',
    sop: `@c1 syntax.clause form=declarative verb="arrived" modifier="today" subject=$n1
@n1 syntax.nominal dependent="The" head="parcel"
@r1 syntax.relation marker="that" from=$n1 to=$c2
@c2 syntax.clause form=declarative verb="posted" subject=$n2
@n2 syntax.nominal head="Marta"`,
    cut: ['P1 main words=1-2,6-7', 'P2 rel joint=3 words=4-5'], attach: {P2: 2}},
  {name: 'relative word held as the subject of the relative clause stays in the piece',
    text: 'I met a guide who knew the trail.',
    sop: `@c1 syntax.clause form=declarative verb="met" subject=$n1 complement=$n2
@n1 syntax.nominal head="I"
@n2 syntax.nominal dependent="a" head="guide"
@r1 syntax.relation from=$n2 to=$c2
@c2 syntax.clause form=declarative verb="knew" subject=$n3 complement=$n4
@n3 syntax.nominal head="who"
@n4 syntax.nominal dependent="the" head="trail"`,
    cut: ['P1 main words=1-4', 'P2 rel words=5-8'], attach: {P2: 4}},
  {name: 'to-infinitive',
    text: 'Kemal wants to repaint the fence.',
    sop: `@c1 syntax.clause form=declarative verb="wants" subject=$n1
@n1 syntax.nominal head="Kemal"
@r1 syntax.relation marker="to" from=$c1 to=$c2
@c2 syntax.clause form=nonfinite verb="repaint" complement=$n2
@n2 syntax.nominal dependent="the" head="fence"`,
    cut: ['P1 main words=1-2', 'P2 nonfinite joint=3 words=4-6'], attach: {P2: 2}},
  {name: 'participle after a noun, compared to (a nonfinite piece with no joint)',
    text: 'This plan is cheaper compared to other options.',
    sop: `@c1 syntax.clause form=declarative verb="is" modifier="cheaper" subject=$n1
@n1 syntax.nominal dependent="This" head="plan"
@r1 syntax.relation from=$c1 to=$c2
@c2 syntax.clause form=nonfinite verb="compared"
@r2 syntax.relation marker="to" from=$c2 to=$n2
@n2 syntax.nominal dependent="other" head="options"`,
    cut: ['P1 main words=1-4', 'P2 nonfinite words=5-8'], attach: {P2: 3}},
  {name: 'gerund after "by"',
    text: 'You can save time by designing the forms first.',
    sop: `@c1 syntax.clause form=declarative auxiliary="can" verb="save" subject=$n1 complement=$n2
@n1 syntax.nominal head="You"
@n2 syntax.nominal head="time"
@r1 syntax.relation marker="by" from=$c1 to=$c2
@c2 syntax.clause form=nonfinite verb="designing" modifier="first" complement=$n3
@n3 syntax.nominal dependent="the" head="forms"`,
    cut: ['P1 main words=1-4', 'P2 nonfinite joint=5 words=6-9'], attach: {P2: 3}},
  {name: 'a part with no verb, tied to the clause',
    text: 'Send the report, ideally before noon.',
    sop: `@c1 syntax.clause form=imperative verb="Send" complement=$n1
@n1 syntax.nominal dependent="the" head="report"
@r1 syntax.relation from=$c1 to=$c2
@c2 syntax.clause form=fragment modifier="ideally"
@r2 syntax.relation marker="before" from=$c2 to=$n2
@n2 syntax.nominal head="noon"`,
    cut: ['P1 main words=1-3', 'P2 sub words=4-6'], attach: {P2: 1}},
  {name: 'a heading with no verb and a sentence (two untied pieces)',
    text: 'Shopping list. Buy milk.',
    sop: `@c1 syntax.clause form=fragment complement=$n1
@n1 syntax.nominal dependent="Shopping" head="list"
@c2 syntax.clause form=imperative verb="Buy" complement=$n2
@n2 syntax.nominal head="milk"`,
    cut: ['P1 main words=1-2', 'P2 main words=3-4'], attach: {}},
  {name: 'a fragment sharing the verb (ellipsis) stays with its clause',
    text: 'Make the title bold and the subtitle grey.',
    sop: `@c1 syntax.clause form=imperative verb="Make" modifier="bold" complement=$n1
@n1 syntax.nominal dependent="the" head="title"
@k1 syntax.coordination conjunct=$c1 conjunction="and" conjunct=$c2
@c2 syntax.clause form=fragment modifier="grey" complement=$n2 ellipsis=$c1
@n2 syntax.nominal dependent="the" head="subtitle"`,
    cut: ['P1 main words=1-8'], attach: {}},
  {name: 'a list: each item a fragment, its label tied to it',
    text: 'Which is it? A. This B. That',
    sop: `@q syntax.clause form=interrogative verb="is" subject=$it complement=$which
@which syntax.nominal head="Which"
@it syntax.nominal head="it"
@a syntax.nominal head="A"
@f syntax.clause form=fragment complement=$this
@this syntax.nominal head="This"
@ra syntax.relation from=$f to=$a
@b syntax.nominal head="B"
@g syntax.clause form=fragment complement=$that
@that syntax.nominal head="That"
@rb syntax.relation from=$g to=$b`,
    cut: ['P1 main words=1-3', 'P2 main words=4-5', 'P3 main words=6-7'], attach: {}},
  {name: 'a list of three commands joined by one coordination',
    text: 'Wash the cups, dry them and stack them.',
    sop: `@c1 syntax.clause form=imperative verb="Wash" complement=$n1
@n1 syntax.nominal dependent="the" head="cups"
@k1 syntax.coordination conjunct=$c1 conjunct=$c2 conjunction="and" conjunct=$c3
@c2 syntax.clause form=imperative verb="dry" complement=$n2
@n2 syntax.nominal head="them"
@c3 syntax.clause form=imperative verb="stack" complement=$n3
@n3 syntax.nominal head="them"`,
    cut: ['P1 main words=1-3', 'P2 main words=4-5', 'P3 main joint=6 words=7-8'], attach: {P2: 1, P3: 4}},
  {name: 'a parenthetical in brackets',
    text: 'The old mill (now a museum) opens at nine.',
    sop: `@c1 syntax.clause form=declarative verb="opens" subject=$n1
@n1 syntax.nominal dependent="The" dependent="old" head="mill"
@r1 syntax.relation from=$n1 to=$c2
@c2 syntax.clause form=fragment modifier="now" complement=$n2
@n2 syntax.nominal dependent="a" head="museum"
@r2 syntax.relation marker="at" from=$c1 to=$n3
@n3 syntax.nominal head="nine"`,
    cut: ['P1 main words=1-3,7-9', 'P2 paren words=4-6'], attach: {P2: 3}},
  {name: 'a discourse word stays with the clause that holds it (a gap around the nested clause)',
    text: 'Please, if you can, send it today.',
    sop: `@c1 syntax.clause form=imperative discourse="Please" verb="send" modifier="today" complement=$n2
@r1 syntax.relation marker="if" from=$c1 to=$c2
@c2 syntax.clause form=declarative verb="can" subject=$n1
@n1 syntax.nominal head="you"
@n2 syntax.nominal head="it"`,
    cut: ['P1 main words=1,5-7', 'P2 sub joint=2 words=3-4'], attach: {P2: 5}},
  {name: 'subordinate clauses coordinated inside one relation',
    text: 'Call me if the bus is late or the road is closed.',
    sop: `@c1 syntax.clause form=imperative verb="Call" complement=$n1
@n1 syntax.nominal head="me"
@r1 syntax.relation marker="if" from=$c1 to=$k1
@k1 syntax.coordination conjunct=$c2 conjunction="or" conjunct=$c3
@c2 syntax.clause form=declarative verb="is" modifier="late" subject=$n2
@n2 syntax.nominal dependent="the" head="bus"
@c3 syntax.clause form=declarative verb="is" modifier="closed" subject=$n3
@n3 syntax.nominal dependent="the" head="road"`,
    cut: ['P1 main words=1-2', 'P2 sub joint=3 words=4-7', 'P3 main joint=8 words=9-12'], attach: {P2: 1, P3: 6}},
  {name: 'a question-word clause after a verb (tied without a marker)',
    text: 'Tell me what you saw.',
    sop: `@c1 syntax.clause form=imperative verb="Tell" complement=$n1
@n1 syntax.nominal head="me"
@r1 syntax.relation from=$c1 to=$c2
@c2 syntax.clause form=declarative verb="saw" subject=$n3 complement=$n2
@n2 syntax.nominal head="what"
@n3 syntax.nominal head="you"`,
    cut: ['P1 main words=1-2', 'P2 sub words=3-5'], attach: {P2: 1}},
]

let bad = 0, trips = 0
for (const c of CASES) {
  const cut = cutFromCircuit(c.text, c.sop)
  const problems = []
  if (!cut) problems.push('no cut (invalid circuit?)')
  else {
    const lines = cutLines(cut.pieces), att = Object.fromEntries(cut.attach)
    if (JSON.stringify(lines) !== JSON.stringify(c.cut)) problems.push(`cut ${JSON.stringify(lines)} expected ${JSON.stringify(c.cut)}`)
    if (JSON.stringify(att) !== JSON.stringify(c.attach)) problems.push(`attach ${JSON.stringify(att)} expected ${JSON.stringify(c.attach)}`)
    const rt = roundTrip(c.text, c.sop, cut)
    if (rt.exact) trips++; else problems.push(`round trip: ${rt.why}\n${rt.sop ?? ''}`)
  }
  if (problems.length) { bad++; console.log(`BAD ${c.name}: ${c.text}\n  ${problems.join('\n  ')}`) }
  else console.log(`ok  ${c.name}`)
}
console.log(`${CASES.length - bad}/${CASES.length} cases good; round trip exact ${trips}/${CASES.length}`)
process.exit(bad ? 1 : 0)
