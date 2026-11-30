// Contractions read as their full words: the cutter (`wordsOf` with contractions: 'expand'), the
// validator and the writer with it, and the tool that rewrites circuits from the split pieces.
import test from 'node:test'
import assert from 'node:assert/strict'
import {wordsOf, validateSyntax, writeCircuit, coreOf, CONTRACTIONS} from '../lib/syntax.mjs'
import {migrateCircuit, migrateCsv, migrateJsonl} from './benchmark/syntax/migrate-contractions.mjs'

const EXPAND = {contractions: 'expand'}, SPLIT = {contractions: 'split'}
const full = text => wordsOf(text, EXPAND).map(word => word.text)
const split = text => wordsOf(text, SPLIT).map(word => word.text)

test('the split cut stays available and is what the default says', () => {
  assert.ok(['split', 'expand'].includes(CONTRACTIONS))
  assert.deepEqual(split("I can't, it's the user's"), ['I', 'ca', "n't", 'it', "'s", 'the', 'user', "'s"])
  assert.deepEqual(wordsOf("I can't").map(word => word.text), wordsOf("I can't", {contractions: CONTRACTIONS}).map(word => word.text))
  assert.ok(wordsOf("I can't", SPLIT).every(word => !word.expanded))
})

test('"n\'t" is "not", and the auxiliary gets its letters back', () => {
  assert.deepEqual(full("can't won't shan't"), ['can', 'not', 'will', 'not', 'shall', 'not'])
  for (const stem of ['do', 'does', 'did', 'is', 'are', 'was', 'were', 'have', 'has', 'had', 'would', 'could', 'should', 'must', 'need', 'might', 'may', 'dare', 'ought'])
    assert.deepEqual(full(`${stem}n't`), [stem, 'not'])
})

test('a form that is no auxiliary with "not" stays one word', () => {
  assert.deepEqual(full("it ain't so"), ['it', "ain't", 'so'])
  assert.deepEqual(full("’tain’t warn't"), ['tain’t', "warn't"])
  assert.equal(wordsOf("ain't", EXPAND)[0].expanded, undefined)
  assert.deepEqual(split("it ain't so"), ['it', 'ai', "n't", 'so'])
})

test('"\'m", "\'re", "\'ve", "\'ll" have one reading', () => {
  assert.deepEqual(full("I'm here, you're late, we've seen it, she'll come"), ['I', 'am', 'here', 'you', 'are', 'late', 'we', 'have', 'seen', 'it', 'she', 'will', 'come'])
  assert.deepEqual(full("would've"), ['would', 'have'])
})

test('"\'s" after a word that takes no possessive is "is", or "has" before "been" and "got"', () => {
  for (const host of ['it', 'that', 'this', 'he', 'she', 'there', 'here', 'what', 'who', 'where', 'how', 'when', 'why', 'everything', 'something', 'nothing', 'anything', 'whatever', 'whoever'])
    assert.deepEqual(full(`${host}'s fine`), [host, 'is', 'fine'])
  assert.deepEqual(full("it's been long"), ['it', 'has', 'been', 'long'])
  assert.deepEqual(full("he's got a dog"), ['he', 'has', 'got', 'a', 'dog'])
  assert.deepEqual(full("it's always been so"), ['it', 'is', 'always', 'been', 'so'], 'only the next word is looked at')
  assert.deepEqual(full("let's go"), ['let', 'us', 'go'])
})

test('"\'s" after any other word stays "\'s"', () => {
  assert.deepEqual(full("the user's phone"), ['the', 'user', "'s", 'phone'])
  assert.deepEqual(full("John's here"), ['John', "'s", 'here'])
  assert.deepEqual(full("someone's phone, one's own, the 70's"), ['someone', "'s", 'phone', 'one', "'s", 'own', 'the', '70', "'s"])
  assert.ok(wordsOf("the user's phone", EXPAND).every(word => !word.expanded))
})

test('"it\'s" and "its" are different words', () => {
  assert.deepEqual(full("it's on its side"), ['it', 'is', 'on', 'its', 'side'])
})

test('"\'d" is "would", "had" before "better", "been", "got", and "did" between an asking word and a subject', () => {
  assert.deepEqual(full("I'd like tea"), ['I', 'would', 'like', 'tea'])
  assert.deepEqual(full("you'd better go"), ['you', 'had', 'better', 'go'])
  assert.deepEqual(full("we'd been there, they'd got it"), ['we', 'had', 'been', 'there', 'they', 'had', 'got', 'it'])
  assert.deepEqual(full("how'd they do"), ['how', 'did', 'they', 'do'])
  assert.deepEqual(full("who'd like that"), ['who', 'would', 'like', 'that'])
  assert.deepEqual(full("I RSVP'd"), ['I', 'RSVP', "'d"], 'after a word that is no pronoun it is no auxiliary')
})

test('typographic apostrophes are read like the plain one', () => {
  assert.deepEqual(full('I can’t; it’s; we’re; let’s; I’d; the user’s'), ['I', 'can', 'not', 'it', 'is', 'we', 'are', 'let', 'us', 'I', 'would', 'the', 'user', '’s'])
})

test('case: restored letters follow the letters they stand for', () => {
  assert.deepEqual(full("Can't Won't Shan't Don't"), ['Can', 'not', 'Will', 'not', 'Shall', 'not', 'Do', 'not'])
  assert.deepEqual(full("CAN'T WON'T DON'T I'M IT'S LET'S"), ['CAN', 'NOT', 'WILL', 'NOT', 'DO', 'NOT', 'I', 'AM', 'IT', 'IS', 'LET', 'US'])
  assert.deepEqual(full("I'm It's Let's I'd"), ['I', 'am', 'It', 'is', 'Let', 'us', 'I', 'would'])
})

test('every word keeps the place of its letters, and says when its text is not those letters', () => {
  const text = "I can't; it's the user's, isn't it"
  const words = wordsOf(text, EXPAND)
  assert.deepEqual(words.slice(0, 5), [
    {text: 'I', start: 0, end: 1},
    {text: 'can', start: 2, end: 4, expanded: true},
    {text: 'not', start: 4, end: 7, expanded: true},
    {text: 'it', start: 9, end: 11},
    {text: 'is', start: 11, end: 13, expanded: true},
  ])
  assert.deepEqual(words.slice(8, 10), [{text: 'is', start: 26, end: 28}, {text: 'not', start: 28, end: 31, expanded: true}], 'the stem of "isn\'t" is its own letters')
  for (const word of words) assert.equal(text.slice(word.start, word.end) === word.text, !word.expanded)
  // the two cuts hold the same places
  assert.deepEqual(words.map(word => [word.start, word.end]), wordsOf(text, SPLIT).map(word => [word.start, word.end]))
  assert.deepEqual(wordsOf(text, SPLIT).map(word => text.slice(word.start, word.end)), split(text))
})

test('words that only look like contractions are left alone', () => {
  assert.deepEqual(full("at 5 o'clock, rock'n'roll, O'Brien, the users' files, y'all, ma'am"), ['at', '5', "o'clock", "rock'n'roll", "O'Brien", 'the', 'users', 'files', "y'all", "ma'am"])
  assert.deepEqual(full("'tis the cat's"), ['tis', 'the', 'cat', "'s"])
  assert.deepEqual(full('cant wont'), ['cant', 'wont'], 'spelling is not repaired')
})

const CANT = '@n1 syntax.nominal head="I"\n@c1 syntax.clause form=declarative auxiliary="can" negation="not" verb="find" subject=$n1 complement=$n2\n@n2 syntax.nominal head="it"'
const CANT_SPLIT = CANT.replace('"can"', '"ca"').replace('"not"', '"n\'t"')

test('the validator accepts the full words in the mode that cuts them', () => {
  assert.equal(validateSyntax("I can't find it", CANT, EXPAND).valid, true)
  assert.equal(validateSyntax("I can't find it", CANT_SPLIT, SPLIT).valid, true)
  assert.equal(validateSyntax("I can't find it", CANT, SPLIT).valid, false)
  assert.deepEqual(validateSyntax("I can't find it", CANT_SPLIT, EXPAND).findings.map(finding => finding.code), ['words-not-in-message', 'words-not-in-message', 'uncovered-words'])
  assert.equal(coreOf("I can't find it", CANT, EXPAND), coreOf("I can't find it", CANT_SPLIT, SPLIT), 'the core does not change')
  // a possessive is quoted as before, alone or with its noun
  const phone = '@c1 syntax.clause form=imperative verb="Find" complement=$n1\n@n1 syntax.nominal head="phone"\n@r1 syntax.relation marker="\'s" from=$n1 to=$n2\n@n2 syntax.nominal dependent="the" head="user"'
  assert.equal(validateSyntax("Find the user's phone", phone, EXPAND).valid, true)
  // a value of several words may be written with the full words or as the message has it, when it is cut alike
  const say = value => `@c1 syntax.clause form=imperative verb="Say" complement=$n1\n@n1 syntax.nominal head=${JSON.stringify(value)}`
  assert.equal(validateSyntax('Say "it is not so"', say('it is not so'), EXPAND).valid, true)
  assert.equal(validateSyntax('Say "it isn\'t so"', say('it is not so'), EXPAND).valid, true)
  assert.equal(validateSyntax('Say "it isn\'t so"', say("it isn't so"), EXPAND).valid, true)
})

test('the writer writes the full words, and the message as it stands where no word is a full word', () => {
  const wires = [{id: 'n1', type: 'syntax.nominal', slots: [{key: 'head', span: [0, 0]}]},
    {id: 'c1', type: 'syntax.clause', slots: [{key: 'form', value: 'declarative'}, {key: 'auxiliary', span: [1, 1]}, {key: 'negation', span: [2, 2]}, {key: 'verb', span: [3, 3]}, {key: 'subject', ref: 'n1'}, {key: 'complement', ref: 'n2'}]},
    {id: 'n2', type: 'syntax.nominal', slots: [{key: 'head', span: [4, 4]}]}]
  const written = writeCircuit("I can't find it", wires, EXPAND)
  assert.match(written, /auxiliary="can" negation="not" verb="find"/u)
  assert.equal(validateSyntax("I can't find it", written, EXPAND).valid, true)
  assert.match(writeCircuit("I can't find it", wires, SPLIT), /auxiliary="ca" negation="n't" verb="find"/u)
  const title = span => [{id: 'c1', type: 'syntax.clause', slots: [{key: 'form', value: 'imperative'}, {key: 'verb', span: [0, 0]}, {key: 'complement', ref: 'n1'}]}, {id: 'n1', type: 'syntax.nominal', slots: [{key: 'head', span}]}]
  assert.match(writeCircuit("Play Don't Stop", title([1, 3]), EXPAND), /head="Do not Stop"/u)
  assert.match(writeCircuit("Play the user's song, now", title([1, 5]), EXPAND), /head="the user's song, now"/u)
  for (const [text, span] of [["Play Don't Stop", [1, 3]], ["Play the user's song, now", [1, 5]]]) assert.equal(validateSyntax(text, writeCircuit(text, title(span), EXPAND), EXPAND).valid, true)
})

test('a circuit is rewritten value by value, with the same core', () => {
  const result = migrateCircuit("I can't find it", CANT_SPLIT)
  assert.equal(result.status, 'changed')
  assert.equal(result.sop, CANT)
  assert.deepEqual(result.rewrites, ['ca>can auxiliary', "n't>not negation"])
  assert.equal(migrateCircuit('Find it', '@c1 syntax.clause form=imperative verb="Find" complement=$n1\n@n1 syntax.nominal head="it"').status, 'same')
  // only the occurrence the rule reads as a verb changes; the possessive keeps its "'s"
  const both = '@n1 syntax.nominal head="What"\n@c1 syntax.clause form=interrogative verb="\'s" subject=$n2 complement=$n1\n@n2 syntax.nominal head="email"\n@r1 syntax.relation marker="\'s" from=$n2 to=$n3\n@n3 syntax.nominal head="Leon"'
  const email = migrateCircuit("What's Leon's email", both)
  assert.equal(email.status, 'changed')
  assert.equal(email.sop, both.replace('verb="\'s"', 'verb="is"'))
  assert.deepEqual(email.notes.map(({note}) => note), ['order-decides'])
  assert.equal(coreOf("What's Leon's email", email.sop, EXPAND), coreOf("What's Leon's email", both, SPLIT))
  // "has" where the rule says so; typographic apostrophes; capitals
  const been = migrateCircuit('IT’S been long', '@n1 syntax.nominal head="IT"\n@c1 syntax.clause form=declarative auxiliary="’S" verb="been" modifier="long" subject=$n1')
  assert.match(been.sop, /auxiliary="HAS" verb="been"/u)
})

test('a value of several words keeps everything but the contraction', () => {
  const result = migrateCircuit('Play "Hey Jude, don\'t make it bad"', '@c1 syntax.clause form=imperative verb="Play" complement=$n1\n@n1 syntax.nominal head="Hey Jude, don\'t make it bad"')
  assert.equal(result.status, 'changed')
  assert.match(result.sop, /head="Hey Jude, do not make it bad"/u)
  assert.deepEqual(result.notes.map(({note}) => note), ['several-words'])
  const possessive = '@c1 syntax.clause form=imperative verb="Open" complement=$n1\n@n1 syntax.nominal head="McDonald\'s"\n@c2 syntax.clause form=fragment discourse="it\'s fine"'
  assert.match(migrateCircuit("Open McDonald's it's fine", possessive).sop, /head="McDonald's"\n.*discourse="it is fine"/u)
})

test('circuits that do not migrate cleanly are reported, not guessed', () => {
  const reason = (text, sop) => { const result = migrateCircuit(text, sop); assert.equal(result.sop, sop); return result.status === 'failed' ? result.reason : result.status }
  assert.equal(reason("I can't go", '@c1 syntax.clause form=declarative verb="go"'), 'invalid-before')
  assert.equal(reason("it ain't going", '@n1 syntax.nominal head="it"\n@c1 syntax.clause form=declarative auxiliary="ai" negation="n\'t" verb="going" subject=$n1'), 'word-joined')
  // the wires say the possessive first, so the validator gave it the "'s" of "Where's": the label is wrong already
  const swapped = '@n1 syntax.nominal head="office"\n@r1 syntax.relation marker="\'s" from=$n1 to=$n2\n@n2 syntax.nominal head="Steve"\n@c1 syntax.clause form=interrogative modifier="Where" verb="\'s" subject=$n1'
  assert.equal(reason("Where's Steve's office", swapped), 'order-decides')
  // one wire holds both the new "is" and the old one, the later first: no order of the wires helps
  assert.equal(reason("that's what is", '@c1 syntax.clause form=declarative modifier="is" subject=$n1 verb="\'s" complement=$n2\n@n1 syntax.nominal head="that"\n@n2 syntax.nominal head="what"'), 'changes-places')
  // a word that is one word now, quoted whole or with its neighbours, needs no change
  assert.equal(reason("it ain't so", '@c1 syntax.clause form=fragment discourse="it ain\'t so"'), 'same')
})

test('the wires are written in another order when a full word equals a later word', () => {
  const sop = '@n1 syntax.nominal head="it"\n@c2 syntax.clause form=declarative verb="is" subject=$n3\n@n3 syntax.nominal head="it"\n@n2 syntax.nominal head="what"\n@c1 syntax.clause form=declarative verb="\'s" subject=$n1 complement=$n2\n@r1 syntax.relation from=$n2 to=$c2'
  const result = migrateCircuit("it's what it is", sop)
  assert.equal(result.status, 'changed')
  assert.deepEqual(result.notes.map(({note}) => note), ['wires-in-another-order'])
  assert.deepEqual(result.sop.split('\n').sort(), sop.replace('"\'s"', '"is"').split('\n').sort(), 'the same wires')
  assert.equal(coreOf("it's what it is", result.sop, EXPAND), coreOf("it's what it is", sop, SPLIT))
})

test('a label file keeps every row that does not change as it is written', () => {
  const circuit = sop => '"' + sop.replaceAll('"', '""') + '"'
  const plain = '@c1 syntax.clause form=imperative verb=""Find"" complement=$n1\n@n1 syntax.nominal head=""it""'
  const rows = ['text,sop,source,accepted_by,sop2,source2,accepted_by2\r\n',
    `Find it,"${plain}",spacy,judge,,,\n`,
    `I can't find it,${circuit(CANT_SPLIT)},spacy+rvss,agreement,${circuit(CANT_SPLIT)},codex,judge\n`,
    `"it ain't, going",${circuit('@n1 syntax.nominal head="it"\n@c1 syntax.clause form=declarative auxiliary="ai" negation="n\'t" verb="going" subject=$n1')},codex,codex,,,\n`,
    `no label yet,,,,,,\n`]
  const next = migrateCsv(rows.join(''), undefined, {}, 'a.csv')
  assert.equal(next, [rows[0], rows[1], `I can't find it,${circuit(CANT)},spacy+rvss,agreement,${circuit(CANT)},codex,judge\n`, rows[3], rows[4]].join(''))
  assert.equal(migrateCsv(next), next, 'a second run changes nothing')
})

test('a file of judged circuits changes only the circuit of a line, whichever way the line is written', () => {
  const core = coreOf("I can't find it", CANT_SPLIT, SPLIT)
  const compact = JSON.stringify({text: "I can't find it", sop: CANT_SPLIT, core, verdict: 'accepted', note: 'né'})
  const spaced = `{"text": "I can\\u2019t find it", "sop": ${JSON.stringify(CANT_SPLIT.replace("n't", 'n’t')).replace('’', '\\u2019')}, "verdict": "accepted"}`
  const next = migrateJsonl([compact, spaced, '{"text":"Find it","sop":"@c1 syntax.clause form=imperative verb=\\"Find\\" complement=$n1\\n@n1 syntax.nominal head=\\"it\\""}', ''].join('\n'))
  const lines = next.split('\n')
  assert.equal(lines[0], compact.replace(JSON.stringify(CANT_SPLIT), JSON.stringify(CANT)))
  assert.equal(JSON.parse(lines[0]).core, core, 'the stored core is the core of the rewritten circuit')
  assert.equal(coreOf("I can't find it", JSON.parse(lines[0]).sop, EXPAND), core)
  assert.ok(lines[1].startsWith('{"text": "I can\\u2019t find it", "sop": "') && lines[1].endsWith(', "verdict": "accepted"}'))
  assert.equal(JSON.parse(lines[1]).sop, CANT)
  assert.equal(lines[2], '{"text":"Find it","sop":"@c1 syntax.clause form=imperative verb=\\"Find\\" complement=$n1\\n@n1 syntax.nominal head=\\"it\\""}')
})

test('a line with the circuits of several readers rewrites each; a reader\'s circuit that cannot be rewritten stays', () => {
  const broken = '@c1 syntax.clause form=declarative verb="find"'
  const line = JSON.stringify({text: "I can't find it", sop: CANT_SPLIT, pick: 'agree', spacy: CANT_SPLIT, rvss: broken, spacyScore: 0.9})
  const row = JSON.parse(migrateJsonl(line + '\n').split('\n')[0])
  assert.deepEqual([row.sop, row.spacy, row.rvss, row.pick, row.spacyScore], [CANT, CANT, broken, 'agree', 0.9])
})
