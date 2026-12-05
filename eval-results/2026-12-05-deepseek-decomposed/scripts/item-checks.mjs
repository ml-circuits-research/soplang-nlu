// Method 1 of the decomposed syntax judge: one narrow check type per call, over many circuits. Every circuit is shown
// as numbered items in plain words (lib.mjs analyse); DeepSeek answers OK or WRONG for each item of the asked type.
//   node scripts/item-checks.mjs <set: written|spacy> <type: clauses|nominals|ties|words> [rows per call = 25] [effort = low] [tag = '']
// Writes raw/<method>/batch-<k>.{prompt,answer}.txt and results/<method>.json: {n: {flags: [{item, why}], missing}}.
import {readFileSync, writeFileSync, mkdirSync} from 'node:fs'
import {join} from 'node:path'
const model = (process.argv.find(a => a.startsWith('--model=')) ?? '--model=vibe:deepseek-v4-1-flash-1017').slice(8)
import {here, loadJsonl, analyse, ask, pool, chunk, parseItemAnswers, spent} from './lib.mjs'

const [set = 'written', type = 'clauses', per = '25', effort = 'low', tag = ''] = process.argv.slice(2).filter(a => !a.startsWith('--'))
const method = `items-${set}-${type}${effort === 'low' ? '' : '-' + effort}${tag ? '-' + tag : ''}${model.startsWith('vibe:') ? '' : '-' + model.replace(/:/gu, '-')}`
const rules = readFileSync(join(here, '../../tests/benchmark/syntax/rules.md'), 'utf8')
const rows = loadJsonl(join(here, `calib-${set}.jsonl`))

const CHECKS = {
  clauses: `Check every CLAUSE item (label C...). For each clause, check only these points:
1. verb: it is a word that is a verb in this message (a finite verb, an infinitive or a participle), and the main verb, not an auxiliary while the main verb stands elsewhere. A clause with a verb is not a fragment; a fragment has no verb.
2. auxiliary and negation: the words belong to this verb, and none of this verb's auxiliary or negation words is held elsewhere.
3. form: imperative (a command), declarative (states; also a clause that opens with a question word inside another clause), interrogative (asks, at the start of a sentence), nonfinite (an infinitive after "to", a participle, an -ing clause, a bare verb after "let"/"make"/"help"), fragment (no verb).
4. subject: when the words show a subject for this verb, it is the subject. A clause has no subject the words do not show. Subject and complement are not swapped.
5. complement: the noun phrases this verb takes; none belongs to another clause.
6. modifier and discourse: each word belongs to this clause. A word that describes a noun belongs in that noun phrase; a linking word belongs in a marker; a verb heads its own clause; discourse holds only words said to the listener (please, thanks, hey, a name addressed).
Also give one line per row with the label MISSING: is there a verb of the message that heads no clause (held as a modifier, a dependent, a head, a marker or discourse), or are the words of two clauses held in one? Answer "<n>.MISSING OK" or "<n>.MISSING WRONG '<words>' <what is lost>".`,
  nominals: `Check every NOUN PHRASE item (label N...). For each noun phrase, check only these points:
1. its words: they form one noun phrase of the message. No word of it belongs elsewhere: a linking word (preposition, "'s" of a possessive, "to", a conjunction that introduces a clause), an adverb or other word that describes a verb or another phrase, a word of another phrase. No word of this phrase is held in another wire, and two phrases are not merged into one.
2. head: the main word of the phrase (the noun the others describe). Possessor and possessed are not swapped ("my friend's motorcycle": the possessor "my friend" is tied to "motorcycle" by "'s").
3. its place: it is the subject or a complement of the right clause, or the end of the right tie. A noun phrase that the words tie to something is not left tied to nothing.`,
  ties: `Check every TIE item (label R...) and every COORDINATION item (label K...). Check only these points:
For a tie: 1. its end is the phrase or clause that the marker introduces, and the whole of it (when the marker governs a coordination, the end is the coordination). 2. its marker is a linking word (a preposition, "'s", "to" of an infinitive, a subordinating conjunction, a relative word). 3. its start is a word or clause that grammar allows the phrase to describe: not a noun phrase of another clause, and for a clause with a marker at the start of a sentence, the clause after it.
For a coordination: its conjuncts are exactly the parts the conjunction joins: none missing, none extra, each conjunct whole. A coordination with a clause between two conjuncts that belongs to none of them is wrong; a command or question cannot be joined with a clause that stands inside another clause; layout alone gives no coordination.`,
  words: `Check every WORD item (label W...): a single word the circuit holds as a clause modifier or a discourse word. Check only this: is the word right where it is?
A modifier must describe its clause or verb (an adverb, a particle, a word that says how the thing should be, a word of time or order). It is WRONG when the word describes a noun or a noun phrase (then it belongs in that noun phrase as a dependent), when it is a determiner, when it is a linking word (a preposition, "to", "if", "that", "for", a relative word), when it is a verb that should head a clause, or when it qualifies another clause or phrase than the one it is held in.
A discourse word must be said to the listener (please, thanks, hey, hi, okay, a name addressed, an opening "so"/"and"/"now"). It is WRONG when it has content in the sentence (a linking word, a word that introduces a clause, a noun or verb of the sentence).`,
}

function itemsOf(r) {
  const a = analyse(r.text, r.sop), lines = a.wires.map(w => a.describe(w)), asked = []
  if (type === 'clauses') asked.push(...a.wires.filter(w => w.kind === 'clause').map(w => w.label), 'MISSING')
  if (type === 'nominals') asked.push(...a.wires.filter(w => w.kind === 'nominal').map(w => w.label))
  if (type === 'ties') asked.push(...a.wires.filter(w => w.kind === 'relation' || w.kind === 'coordination').map(w => w.label))
  if (type === 'words') {
    let k = 0
    a.at.forEach((p, i) => { if (p && p.wire.kind === 'clause' && (p.key === 'modifier' || p.key === 'discourse')) {
      const label = 'W' + (++k); asked.push(label); lines.push(`${label} word "${a.words[i]}" (word ${i + 1} of the message) is a ${p.key} of ${a.phrase(p.wire)}`) } })
  }
  return {lines, asked}
}

const prompt = batch => `You are a careful judge of syntactic circuits. First the judges' RULES, then a TASK with ONE narrow check, then ROWS.

RULES
${rules}

TASK
Each row gives a message and its circuit, written as numbered items in plain words. You do not grade the whole circuit: you answer one narrow check for each asked item. Judge by the rules above ("Where several readings pass" and the settled cases still apply: a reading that grammar allows passes). Look at each asked item on its own and compare it with the words of the message. Do not assume the circuit is right: about half of these circuits contain an error.

${CHECKS[type]}

ANSWER
One line for every asked item, in row order, nothing else:
<n>.<label> OK
<n>.<label> WRONG '<quoted words of the message>' <one short reason>

ROWS
${batch.map(({r, it}) => `--- row ${r.n}
message: ${r.text}
circuit items:
${it.lines.join('\n')}
asked: ${it.asked.join(' ')}`).join('\n\n')}
`

const prepared = rows.map(r => ({r, it: itemsOf(r)})).filter(x => x.it.asked.length)
const batches = chunk(prepared, Number(per))
const answers = await pool(batches.map((b, k) => () => ask(method, `batch-${k + 1}`, prompt(b), {effort, model})), model.startsWith('vibe:') ? 4 : 1)
const results = {}
let asked = 0, missing = 0
for (const r of rows) results[r.n] = {flags: [], missing: 0, asked: 0}
batches.forEach((b, k) => {
  const m = parseItemAnswers(answers[k])
  for (const {r, it} of b) for (const label of it.asked) {
    asked++; results[r.n].asked++
    const v = m.get(`${r.n}.${label}`)
    if (!v) { missing++; results[r.n].missing++ } else if (v.answer === 'WRONG') results[r.n].flags.push({item: label, why: v.why})
  }
})
mkdirSync(join(here, 'results'), {recursive: true})
writeFileSync(join(here, 'results', method + '.json'), JSON.stringify(results, null, 1))
console.log(method, `items asked ${asked}, unanswered ${missing}, rows flagged ${Object.values(results).filter(x => x.flags.length).length}`, `spent so far $${spent().dollars.toFixed(2)}`)
