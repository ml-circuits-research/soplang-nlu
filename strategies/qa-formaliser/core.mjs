// The question-answer formaliser, its pure part: how a text is shown to the model at each question, how each answer
// is read, and how code assembles the syntax circuit from the answers. No model call here (see formalise.mjs).
//
// An analysis grows question by question (word numbers count from 1 over wordsOf of lib/syntax.mjs):
//   clauses  [{id: 'C1', verb, aux: [], neg: [], form} | {id: 'F1', first, last}]   question 1 (clauses)
//   discourse [n]                                                                     question 1
//   nps      [{id: 'N1', words: [n], head}]                                           question 2 (noun phrases)
//   coords   [{id: 'K1', word: [n], joins: [id]}]                                     question 3 (coordination)
//   ties     {label: answer}  label w<n> | N<k> | K<k> | C<k> | F<k>                  question 4 (ties)
import {wordsOf, writeCircuit, validateSyntax} from '../../lib/syntax.mjs'
import {EXAMPLES} from './examples.mjs'

export const FORMS = ['imperative', 'declarative', 'interrogative', 'nonfinite']
const list = s => (s ?? '').split(/[,\s]+/u).flatMap(p => { const r = /^(\d+)-(\d+)$/u.exec(p); if (r) { const out = []; for (let i = +r[1]; i <= +r[2] && out.length < 200; i++) out.push(i); return out } return /^\d+$/u.test(p) ? [+p] : [] })

/** A fresh analysis of a text: its words, 1-based; glued[i] says that word i follows word i-1 with no space ("$8",
 *  "3/5", "P.T.O."). */
export function start(text) {
  const w = wordsOf(text)
  return {text, words: [null, ...w.map(x => x.text)], glued: [false, ...w.map((x, i) => i > 0 && !/\s/u.test(text.slice(w[i - 1].end, x.start)))]}
}

// ---------- normalising: ids by position ----------
export function setClauses(a, clauses, discourse = []) {
  const n = a.words.length - 1, seen = new Set()
  const withVerb = clauses.filter(c => c.verb >= 1 && c.verb <= n && !seen.has(c.verb) && seen.add(c.verb))
    .map(c => ({verb: c.verb, aux: (c.aux ?? []).filter(i => i >= 1 && i <= n && !seen.has(i) && seen.add(i)), neg: (c.neg ?? []).filter(i => i >= 1 && i <= n && !seen.has(i) && seen.add(i)), form: FORMS.includes(c.form) ? c.form : 'declarative'}))
    .sort((x, y) => x.verb - y.verb)
  withVerb.forEach((c, i) => { c.id = 'C' + (i + 1) })
  const fragments = clauses.filter(c => !(c.verb >= 1) && c.first >= 1 && c.last >= c.first && c.first <= n).map(c => ({first: c.first, last: Math.min(c.last, n)}))
    .sort((x, y) => x.first - y.first)
  fragments.forEach((c, i) => { c.id = 'F' + (i + 1) })
  a.clauses = [...withVerb, ...fragments]
  a.discourse = [...new Set(discourse)].filter(i => i >= 1 && i <= n && !seen.has(i))
  return a
}
export const taken = a => { const t = new Map(); for (const c of a.clauses ?? []) { if (c.verb) t.set(c.verb, `${c.id} verb`); for (const i of c.aux ?? []) t.set(i, `${c.id} auxiliary`); for (const i of c.neg ?? []) t.set(i, `${c.id} negation`) } return t }

export function setNps(a, nps) {
  const n = a.words.length - 1, verbs = taken(a), used = new Set()
  const kept = []
  for (const np of nps) {
    const words = [...new Set(np.words)].filter(i => i >= 1 && i <= n && !verbs.has(i) && !used.has(i)).sort((x, y) => x - y)
    if (!words.length) continue
    words.forEach(i => used.add(i))
    // head: one word, or a run of words (a name or title held whole): [first, last]
    let [h1, h2] = Array.isArray(np.head) ? np.head : [np.head, np.head]
    if (!(h1 <= h2) || !Array.from({length: h2 - h1 + 1}, (_, k) => h1 + k).every(i => words.includes(i))) h1 = h2 = words.includes(h2) ? h2 : words.includes(h1) ? h1 : words.at(-1)
    // a head written glued to its neighbours in the phrase is held whole, as the text writes it ("$8", "3/5")
    // (not across a sign such as "$" or "%", which labels mostly hold as a dependent of the number)
    const alnum = i => /[\p{L}\p{N}]/u.test(a.words[i] ?? '')
    if (a.glued) { while (words.includes(h1 - 1) && a.glued[h1] && alnum(h1 - 1)) h1--; while (words.includes(h2 + 1) && a.glued[h2 + 1] && alnum(h2 + 1)) h2++ }
    kept.push({words, head: [h1, h2]})
  }
  kept.sort((x, y) => x.words[0] - y.words[0]).forEach((np, i) => { np.id = 'N' + (i + 1) })
  a.nps = kept
  a.discourse = a.discourse.filter(i => !used.has(i))
  return a
}
export function setCoords(a, coords) {
  const ids = new Set([...a.clauses.map(c => c.id), ...a.nps.map(x => x.id)]), free = new Set(freeWords(a)), used = new Set()
  const kept = []
  for (const k of coords) {
    const joins = [...new Set(k.joins)].filter(id => ids.has(id))
    const kinds = new Set(joins.map(id => id[0] === 'N' ? 'N' : 'C'))
    if (joins.length < 2 || kinds.size > 1) continue
    kept.push({word: (k.word ?? []).filter(i => free.has(i) && !used.has(i) && used.add(i)), joins})
  }
  kept.sort((x, y) => (x.word[0] ?? 1e9) - (y.word[0] ?? 1e9)).forEach((k, i) => { k.id = 'K' + (i + 1) })
  a.coords = kept
  return a
}
/** Words in no verb group, no noun phrase and no conjunction: each gets an item in the tie question. */
export function freeWords(a) {
  const t = taken(a), inNp = new Set((a.nps ?? []).flatMap(x => x.words)), inK = new Set((a.coords ?? []).flatMap(k => k.word))
  const out = []
  for (let i = 1; i < a.words.length; i++) if (!t.has(i) && !inNp.has(i) && !inK.has(i)) out.push(i)
  return out
}

// ---------- showing a text ----------
const q = s => JSON.stringify(s)
const numbered = a => a.words.slice(1).map((w, i) => `${i + 1}:${w}`).join(' ')
const clauseLine = a => a.clauses.map(c => c.verb
  ? `${c.id} = verb ${c.verb} ${q(a.words[c.verb])}${c.aux.length ? `, aux ${c.aux.map(i => `${i} ${q(a.words[i])}`).join(' ')}` : ''}${c.neg.length ? `, neg ${c.neg.map(i => `${i} ${q(a.words[i])}`).join(' ')}` : ''} (${c.form})`
  : `${c.id} = words ${c.first}-${c.last} ${q(a.words.slice(c.first, c.last + 1).join(' '))} (no verb)`).join('; ') || '-'
/** The text with its wires marked: <C1 send> [N2 the file] w8:that */
function marked(a) {
  const t = taken(a), npOf = new Map(), kOf = new Map()
  for (const np of a.nps ?? []) for (const i of np.words) npOf.set(i, np)
  for (const k of a.coords ?? []) for (const i of k.word) kOf.set(i, k)
  const out = []
  for (let i = 1; i < a.words.length; i++) {
    const np = npOf.get(i)
    if (np) { if (np.words[0] === i) out.push(`[${np.id} ${np.words.map(j => a.words[j]).join(' ')}]`); continue }
    if (t.has(i)) { const [id, role] = t.get(i).split(' '); out.push(`<${id}${role === 'verb' ? '' : '-' + (role === 'auxiliary' ? 'aux' : 'neg')} ${a.words[i]}>`); continue }
    if (kOf.has(i)) { out.push(`{${kOf.get(i).id} ${a.words[i]}}`); continue }
    out.push(`w${i}:${a.words[i]}`)
  }
  return out.join(' ')
}
const npLine = a => (a.nps ?? []).map(x => `${x.id} = ${q(x.words.map(i => a.words[i]).join(' '))} (head ${q(a.words.slice(x.head[0], x.head[1] + 1).join(' '))})`).join('; ') || '-'
const kLine = a => (a.coords ?? []).map(k => `${k.id} = ${k.word.length ? k.word.map(i => q(a.words[i])).join(' ') : 'no word'} joins ${k.joins.join(' + ')}`).join('; ') || '-'

/** The items of the tie question, in text order of their first word, wires with no words of their own last. */
export function tieItems(a) {
  const items = []
  const disc = new Set(a.discourse)
  for (const i of freeWords(a)) items.push({label: 'w' + i, at: i, say: `${q(a.words[i])}${disc.has(i) ? ' (said to the listener)' : ''}`})
  for (const np of a.nps) items.push({label: np.id, at: np.words[0], say: q(np.words.map(i => a.words[i]).join(' '))})
  for (const k of a.coords) items.push({label: k.id, at: 1e6 + items.length, say: `group ${k.joins.join(' + ')}`})
  for (const c of a.clauses) items.push({label: c.id, at: 2e6 + items.length, say: c.verb ? `clause of ${q(a.words[c.verb])}` : `part with no verb ${q(a.words.slice(c.first, c.last + 1).join(' '))}`})
  return items.sort((x, y) => x.at - y.at)
}

export const SHOW = {
  clauses: a => `text: ${a.text}\nwords: ${numbered(a)}`,
  nps: a => `text: ${a.text}\nwords: ${numbered(a)}\nclauses: ${clauseLine(a)}`,
  coords: a => `text: ${a.text}\nmarked: ${marked(a)}\nclauses: ${clauseLine(a)}\nnoun phrases: ${npLine(a)}`,
  ties: a => `text: ${a.text}\nmarked: ${marked(a)}\nclauses: ${clauseLine(a)}\nnoun phrases: ${npLine(a)}\ngroups: ${kLine(a)}\nitems:\n${tieItems(a).map(it => `${it.label} ${it.say}`).join('\n')}`,
}

// ---------- the expected answers of the examples ----------
export function exampleAnalysis(e, upTo = 'ties') {
  const a = start(e.text)
  setClauses(a, e.clauses, e.discourse ?? [])
  if (upTo === 'clauses') return a
  setNps(a, e.nps)
  if (upTo === 'nps') return a
  setCoords(a, e.coords ?? [])
  if (upTo === 'coords') return a
  a.ties = {...e.ties}
  return a
}
const ANSWER = {
  clauses: a => [...a.clauses.map(c => c.verb ? `${c.id} verb=${c.verb} aux=${c.aux.join(',') || '-'} neg=${c.neg.join(',') || '-'} form=${c.form}` : `${c.id} words=${c.first}-${c.last}`),
    `D ${a.discourse.join(',') || '-'}`].join('\n'),
  nps: a => a.nps.map(x => `N words=${x.words.join(',')} head=${x.head[0] === x.head[1] ? x.head[0] : x.head.join('-')}`).join('\n') || 'none',
  coords: a => a.coords.map(k => `${k.id} word=${k.word.join(',') || '-'} joins=${k.joins.join(',')}`).join('\n') || 'none',
  ties: a => tieItems(a).map(it => `${it.label} ${a.ties[it.label]}`).join('\n'),
}

// ---------- the questions ----------
const QUESTION = {
  clauses: {
    command: `Split each message into clauses. A clause is one verb with what belongs to it.
For each message write its id line (T1, T2, ...) and then:
- one line per verb that makes a clause: C<k> verb=<n> aux=<n,n or -> neg=<n or -> form=<form>
- one line per part with no verb that stands by itself (a title, a list item, a heading, "Thanks", a question with no verb): F<k> words=<first>-<last>
- one line with the words said to the listener: D <n,n or ->`,
    rules: `1. Every verb makes a clause: main verbs, a verb after "to", a verb after "if", "when", "because", "that", "which", "who", "how", "what", a participle or gerund that has words of its own ("stored on my phone", "using Python", "facing left"), a gerund after a verb ("stop gossiping", "keep running"), and a participle right after the noun it describes ("the work done", "the file attached").
1b. "based on", "according to", "due to", "compared to", "given" before a noun are linking words, not verbs.
1c. "to" before a verb is never an auxiliary and never the verb: leave it out of every C line (the tie question makes it a linking word).
2. verb = the main verb. aux = helping verbs before it: can, could, will, would, shall, should, may, might, must, do, does, did, am, is, are, was, were, be, been, being, have, has, had, 's, 're, 'll, 'd, 've, 'm when another verb follows. neg = not, n't, never.
3. A form of "be", "have" or "do" that is the only verb of its clause is the verb.
4. form: imperative = a command with no subject ("send it", "please explain"). declarative = a statement with a subject; also a clause inside another clause that opens with how, what, why, where, whether, if ("tell me what it is": "is" is declarative). interrogative = a direct question ("could you send", "what is", "is there"). nonfinite = a verb after "to", a participle or gerund, and a bare verb after "let", "make", "help" ("let me know": "know" is nonfinite).
5. A noun or an adjective is no verb: "the report", "a run", "shorter", "broken" before a noun.
6. A part with no verb is F with its word range. A message with no verb at all is one F over all its words (or one F per separate item).
6b. An item number or letter before a list item ("(1)", "2.", "b)") is no part of its own and is not said to the listener: leave it out of F and D lines (it becomes a noun phrase).
7. D lists words said to the listener and outside the sentence: please, thanks, thank you, hi, hey, hello, ok, okay, yes, no, sorry, a name of the person addressed, and "so", "and", "now", "well" opening the message. An opening "then" that orders the action is no listener word.`,
  },
  nps: {
    command: `Find the noun phrases of each message. The clauses are already found.
For each message write its id line (T1, T2, ...) and then one line per noun phrase: N words=<n,n,...> head=<n>
Write "none" when the message has no noun phrase.`,
    rules: `1. A noun phrase is a noun with the words before it that describe it: the, a, an, this, that, these, my, your, his, her, our, their, its, some, any, every, each, all, no, which, what, how many, numbers, adjectives, and nouns that describe ("the sales team").
2. A pronoun (I, you, me, it, we, they, them, this, that, something, everything, anyone, one), a name, a number alone, "what", "who" or "which" standing alone is a noun phrase of one word.
3. A noun phrase never holds a verb of the clauses, a linking word (of, in, on, at, for, to, with, from, by, about, into, between, than, as, like, per, "such as", "'s"), a conjunction (and, or, but), or "that", "which", "who" opening a clause that describes a noun.
4. A linking word splits: "the capital of Peru" is "the capital" and "Peru"; "Anna's answer" is "Anna" and "answer".
5. head = the main noun, usually the last noun of the phrase. In a name of several words the last word is the head. A title in quotes, a code snippet or a quoted passage mentioned as one thing is one noun phrase whose head is the whole run: head=<first>-<last>. A number or a letter right after a noun labels it and stays in the phrase with the noun as head ("block 7", "chapter 3").
6. An adjective after the noun, after "is" or after a verb like "make" or "keep" is not in a noun phrase ("the box is red", "make it bigger").
7. Nouns joined by "and" or "or" are separate noun phrases ("apples and pears"). Two describing words joined by "and" before one noun stay in one phrase ("a red and white flag").
8. A quantity phrase with "as many", "as much", "more", "fewer" before a noun keeps all its words in that noun's phrase: "half as many cups", "twice as much water", "three times as many votes" (head = the noun). The "as" or "than" after the noun ("as plates") is a linking word, not in the phrase.
9. The words of a linking phrase of several words never stand in a noun phrase: "as well as", "such as", "such that", "in which", "of which", "rather than", "so that", "in order to", "because of", "instead of", "even though", "as soon as".
10. An item number or letter ("(1)", "2.", "b)") is a noun phrase of one word.`,
  },
  coords: {
    command: `Find the conjunctions that join wires side by side. The clauses (C, F) and the noun phrases (N) are already found.
For each message write its id line (T1, T2, ...) and then one line per group: K<k> word=<n or -> joins=<id,id,...>
Write "none" when there is no group.`,
    rules: `1. A group joins two or more noun phrases, or two or more clauses (C or F), never a mix. The joining word is a conjunction: and, or, but, nor, then, plus, "as well as", "either", "or else"; its number goes in word=. A conjunction of several words gives all its numbers ("as well as": word=8,9,10).
2. A list "A, B and C" is one group with all its members in order. Members joined only by commas, with no conjunction, are a group with word=-.
3. Join the members that the conjunction really puts side by side: the wire just before it (or the one that holds it) and the wire just after it.
4. Write no group for "and", "so" or "then" opening the message, nor for "and" between two describing words of one noun phrase.`,
  },
  ties: {
    command: `Say how each item is tied in its message. The clauses (C, F), noun phrases (N) and groups (K) are found; the free words are w<n>.
For each message write its id line (T1, T2, ...) and then one line for every listed item, in the listed order: <item> <answer>`,
    rules: `Answers for a free word w<n>:
  marker from=<id> to=<id>   a linking word (preposition, "'s", "to" before a verb, if, because, when, that, which, who, than, as): from = the wire it starts at, to = the wire after it
  modifier of=<C or F>       a word that describes a clause (not, very, too, also, again, up, left, now, here, where, how, why, an adjective after "is" or after the thing it describes)
  discourse of=<C or F>      a word said to the listener (please, thanks, hi, ok, so at the start)
  dependent of=<N>           a word that belongs inside that noun phrase
Answers for a noun phrase N or a group K:
  subject of=<C>             the subject of that clause
  complement of=<C or F>     an object or complement of the verb; in a part with no verb (F) every noun phrase that ends no tie
  after marker               it is the "to" end of a linking word
  tie from=<id>              it stands next to that wire with no linking word ("x 120", "my friend Bob")
  member                     it is a member of a group K (the group answers for it)
  none                       it has no role and ends no tie (rare: only ties start at it)
Answers for a clause C or a part F:
  main                       a clause that stands by itself (or a member-less top clause)
  after marker               it is the "to" end of a linking word ("to", "if", "that", "which")
  tie from=<id>              it is tied to that wire with no linking word: a clause describing a noun phrase ("the photos stored on my phone", "the book I read"), or a clause that a verb takes ("tell me what you saw")
  member                     a member of a group K
  shares=<C>                 (F only) the part repeats the verb of that clause ("make A blue and B green": "B green" shares C1)
Rules:
1. "of" after a noun phrase starts at that noun phrase. For "'s" the start is the thing owned and the end is the owner.
2. A preposition after a verb and its object starts at the clause when it says where, when, how or why of the action; at the noun phrase before it when it says which thing.
3. "to" before a verb is always a marker, never a modifier: from = the clause or noun phrase before it, to = the clause of that verb ("how to use it": "to" is marker from=<the clause of "how", or the clause before> to=<the clause of "use">).
3b. A linking word of several words ("such as", "such that", "so that", "in which", "of which", "rather than", "as well as", "in order to", "next to", "due to", "because of", "instead of", "in front of", "according to", "even though", "as soon as"): every word of it gets the same marker line, with the same from and to. None of its words is a modifier or a dependent.
3c. "to" before a verb is a marker even when nothing stands before it in the message: from = the clause it belongs to, or the main clause.
4. "that", "which", "who" opening a clause that describes a noun: marker from=<that noun phrase> to=<the clause>.
5. if, because, when, while, so that, unless: marker from=<the main clause> to=<the clause it opens>.
6. A member of a group has no role of its own: the group answers (K1 complement of=C1).
7. A question word in a clause: "where", "how", "why", "when" are modifiers; "what" or "which" alone is a noun phrase (subject or complement).
8. A noun phrase of time standing in a clause with no linking word ("the next week", "every 5 years", "last night") is tie from=<that clause>.
9. A conjunction between two modifier words of one clause ("more solid and convincing") is discourse of that clause. An opening "then" that orders the action is a modifier.
10. A noun phrase that only starts ties and has no role of its own (for example the first noun of a heading followed by "of") answers none.
11. An item number or letter ("(1)", "2.", "b)") is tied to the clause or part of its item: tie from=<that C or F>. Never discourse, never none.
12. A part in brackets that explains a noun ("the chef (once a baker)") is tied to that noun phrase (tie from=<the N>), not to the main clause.`,
  },
}

function examplesFor(stage) {
  return EXAMPLES.map((e, i) => {
    const input = exampleAnalysis(e, {clauses: null, nps: 'clauses', coords: 'nps', ties: 'coords'}[stage] ?? 'clauses')
    const full = exampleAnalysis(e, {clauses: 'clauses', nps: 'nps', coords: 'coords', ties: 'ties'}[stage])
    if (stage === 'clauses') { input.clauses = []; input.discourse = [] }
    const notes = (e.wrong?.[stage] ?? []).map(w => '  ' + w).join('\n')
    return `Example ${i + 1}\n${SHOW[stage](input)}\nanswer:\n${ANSWER[stage](full)}${notes ? '\n' + notes : ''}`
  }).join('\n\n')
}

/** The prompt of one question for a batch of analyses. */
export function prompt(stage, analyses) {
  const Q = QUESTION[stage]
  return `${Q.command}

${Q.rules}

Worked examples (the input, then the exact answer):

${examplesFor(stage)}

Now the messages. Answer every message, in order, in exactly the format of the examples, with no other text.

${analyses.map((a, i) => `T${i + 1}\n${SHOW[stage](a)}`).join('\n\n')}
`
}

// ---------- reading the answers ----------
/** Splits an answer into blocks by id line T<k>: Map k -> [lines]. An answer with no id line is taken as blocks
 *  separated by blank lines when their number equals `expected` (a model that left out the id lines). */
export function blocks(answer, expected = 0) {
  if (!/^\s*[>*`#-]*\s*T\d+\b/mu.test(answer) && expected) {
    const parts = answer.split(/\n\s*\n/u).map(p => p.split('\n').map(l => l.trim()).filter(l => l && !/^answer:?$/iu.test(l) && !/^WRONG/u.test(l))).filter(p => p.length)
    if (parts.length === expected) return new Map(parts.map((p, i) => [i + 1, p]))
    return new Map()
  }
  const out = new Map(); let current = null
  for (const raw of answer.split('\n')) {
    const line = raw.replace(/^[\s>*`#-]+|[\s*`]+$/gu, '').trim()
    const head = /^T(\d+)\b[:.]?\s*(.*)$/u.exec(line)
    if (head) { current = +head[1]; out.set(current, []); if (head[2]) out.get(current).push(head[2]); continue }
    if (current !== null && line && !/^answer:?$/iu.test(line) && !/^WRONG/u.test(line)) out.get(current).push(line)
  }
  return out
}
export const READ = {
  clauses(a, lines) {
    const clauses = [], discourse = []
    for (const line of lines) {
      let m = /^C\d*\s+verb=(\d+)(?:\s+aux=([\d,\s-]*?))?(?:\s+neg=([\d,\s-]*?))?\s+form=(\w+)/iu.exec(line)
      if (m) { clauses.push({verb: +m[1], aux: list(m[2]), neg: list(m[3]), form: m[4].toLowerCase()}); continue }
      m = /^F\d*\s+words=(\d+)\s*-\s*(\d+)/iu.exec(line) ?? /^F\d*\s+words=(\d+)()/iu.exec(line)
      if (m) { clauses.push({first: +m[1], last: +(m[2] || m[1])}); continue }
      m = /^D\b\s*:?\s*(.*)$/u.exec(line)
      if (m) discourse.push(...list(m[1]))
    }
    return setClauses(a, clauses, discourse)
  },
  nps(a, lines) {
    const nps = []
    for (const line of lines) {
      const m = /^N\d*\s+words=([\d,\s-]+?)\s+head=(\d+)(?:\s*-\s*(\d+))?/iu.exec(line)
      if (m) nps.push({words: list(m[1]), head: [+m[2], +(m[3] ?? m[2])]})
    }
    return setNps(a, nps)
  },
  coords(a, lines) {
    const coords = []
    for (const line of lines) {
      const m = /^K\d*\s+word=([\d,\s-]*?)\s+joins=([A-Z0-9,\s+]+)/iu.exec(line)
      if (m) coords.push({word: list(m[1]), joins: m[2].split(/[,\s+]+/u).filter(Boolean).map(s => s.toUpperCase())})
    }
    return setCoords(a, coords)
  },
  ties(a, lines) {
    const ties = {}, labels = new Set(tieItems(a).map(it => it.label))
    for (const line of lines) {
      const m = /^([wW]\d+|[NKCF]\d+)\b[:\s]+(.+)$/u.exec(line)
      if (m && labels.has(m[1].replace(/^W/u, 'w'))) ties[m[1].replace(/^W/u, 'w')] ??= m[2].trim().replace(/\s*\(.*\)\s*$/u, '')
    }
    a.ties = ties
    return a
  },
}

// ---------- assembling the circuit ----------
/**
 * Builds the circuit from a complete analysis. Code settles what the answers leave open: a free word with no usable
 * answer becomes a modifier of the nearest clause, a noun phrase with none becomes a complement of the nearest clause
 * before it (or of a fragment made for it). Returns {sop, valid, findings, problems: [{label, why}]}: problems name
 * the items whose answer could not be used (the input of the repair question).
 */
export function assemble(a) {
  const problems = [], ties = a.ties ?? {}
  if (!a.clauses?.length) { a = {...a, clauses: [{id: 'F1', first: 1, last: a.words.length - 1}]}; problems.push({label: 'F1', why: 'no clause found: one part with no verb made for the whole text'}) }
  const wireIds = new Set([...a.clauses.map(c => c.id), ...a.nps.map(x => x.id), ...a.coords.map(k => k.id)])
  const clauses = new Map(a.clauses.map(c => [c.id, {id: c.id, form: c.verb ? c.form : 'fragment', verb: c.verb, aux: c.aux ?? [], neg: c.neg ?? [], first: c.first, last: c.last, subject: [], complement: [], modifier: [], discourse: [], ellipsis: null}]))
  const nps = new Map(a.nps.map(x => [x.id, {id: x.id, head: x.head, dependent: x.words.filter(i => i < x.head[0] || i > x.head[1])}]))
  const coords = new Map(a.coords.map(k => [k.id, {id: k.id, conjunct: [...k.joins], conjunction: [...k.word]}]))
  const memberOf = new Map(); for (const k of a.coords) for (const id of k.joins) memberOf.set(id, k.id)
  const relations = []  // {from, to, marker: [n]}
  const anchor = id => { const c = a.clauses.find(x => x.id === id); if (c) return c.verb ?? c.first; const n = a.nps.find(x => x.id === id); if (n) return n.words[0]; const k = a.coords.find(x => x.id === id); return k ? anchor(k.joins[0]) : 1e9 }
  const nearestClause = (at, before = false) => {
    let best = null, dist = 1e9
    for (const c of a.clauses) { const p = c.verb ?? c.first; const d = before && p > at ? 1e6 + p - at : Math.abs(p - at); if (c.verb === undefined && at >= c.first && at <= c.last) return c.id; if (d < dist) { dist = d; best = c.id } }
    return best
  }
  // a member named where its group was meant: only when the group itself got no answer
  const lift = id => memberOf.has(id) && !ties[memberOf.get(id)] ? memberOf.get(id) : id
  const isClause = id => clauses.has(id), isWire = id => wireIds.has(id)
  const ended = new Set()
  // free words first: markers make the relations
  const byMarker = new Map()
  for (const i of freeWords(a)) {
    const label = 'w' + i, ans = ties[label] ?? ''
    let m
    if ((m = /^marker\s+from=([NKCF]\d+)\s+to=([NKCF]\d+)/iu.exec(ans)) && isWire(m[1]) && isWire(m[2]) && m[1] !== m[2]) {
      const from = m[1], to = lift(m[2]), key = from + '>' + to
      const previous = byMarker.get(key)
      if (previous && previous.marker.at(-1) === i - 1) previous.marker.push(i)
      else { const r = {from, to, marker: [i]}; relations.push(r); byMarker.set(key, r) }
      ended.add(to); continue
    }
    if ((m = /^dependent\s+of=(N\d+)/iu.exec(ans)) && nps.has(m[1])) { nps.get(m[1]).dependent.push(i); continue }
    if ((m = /^(modifier|discourse)\s+of=([CF]\d+)/iu.exec(ans)) && isClause(m[2])) { clauses.get(m[2])[m[1].toLowerCase()].push(i); continue }
    if (ans) problems.push({label, why: `answer "${ans}" cannot be used`})
    else problems.push({label, why: 'no answer'})
    clauses.get(nearestClause(i))?.[a.discourse.includes(i) ? 'discourse' : 'modifier'].push(i)
  }
  // noun phrases and groups
  for (const id of [...nps.keys(), ...coords.keys()]) {
    const ans = ties[id] ?? ''
    let m
    if ((m = /^(subject|complement)\s+of=([CF]\d+)/iu.exec(ans)) && isClause(m[2])) {
      const c = clauses.get(m[2]), key = m[1].toLowerCase()
      if (key === 'subject' && (c.subject.length || !c.verb)) c.complement.push(lift(id)); else c[key].push(lift(id))
      continue
    }
    if (/^after marker/iu.test(ans) && ended.has(lift(id))) continue
    if (/^member/iu.test(ans) && memberOf.has(id)) continue
    if (/^main/iu.test(ans) && coords.has(id) && a.coords.find(k => k.id === id).joins[0][0] !== 'N') continue
    if ((m = /^tie\s+from=([NKCF]\d+)/iu.exec(ans)) && isWire(m[1]) && m[1] !== id) { relations.push({from: m[1], to: lift(id), marker: []}); continue }
    if (/^none/iu.test(ans)) continue
    if (ended.has(lift(id)) || (memberOf.has(id) && lift(id) !== id)) continue
    if (memberOf.has(id)) continue
    problems.push({label: id, why: ans ? `answer "${ans}" cannot be used` : 'no answer'})
    const c = nearestClause(anchor(id), true)
    if (c) clauses.get(c).complement.push(id)
  }
  // clauses
  for (const c of a.clauses) {
    const ans = ties[c.id] ?? ''
    let m
    if ((m = /^tie\s+from=([NKCF]\d+)/iu.exec(ans)) && isWire(m[1]) && m[1] !== c.id) { relations.push({from: m[1], to: lift(c.id), marker: []}); continue }
    if ((m = /shares=(C\d+)/iu.exec(ans)) && !c.verb && clauses.get(m[1])?.verb) clauses.get(c.id).ellipsis = m[1]
    if (/^after marker/iu.test(ans) && !ended.has(lift(c.id))) problems.push({label: c.id, why: 'answered "after marker" but no linking word ends at it'})
  }
  // drop wires referred to twice as subject/complement, and self ties
  const sop = (() => {
    const wires = []
    const span = i => ({span: [i - 1, i - 1]})
    for (const c of clauses.values()) {
      const slots = [{key: 'form', value: c.form}]
      if (c.verb) slots.push({key: 'verb', ...span(c.verb)})
      for (const i of c.aux) slots.push({key: 'auxiliary', ...span(i)})
      for (const i of c.neg) slots.push({key: 'negation', ...span(i)})
      for (const i of c.modifier) slots.push({key: 'modifier', ...span(i)})
      for (const i of c.discourse) slots.push({key: 'discourse', ...span(i)})
      for (const r of [...new Set(c.subject)].slice(0, 1)) slots.push({key: 'subject', ref: r.toLowerCase()})
      for (const r of [...new Set(c.complement)].filter(r => !c.subject.includes(r))) slots.push({key: 'complement', ref: r.toLowerCase()})
      if (c.ellipsis) slots.push({key: 'ellipsis', ref: c.ellipsis.toLowerCase()})
      wires.push({id: c.id.toLowerCase(), type: 'syntax.clause', slots})
    }
    for (const n of nps.values()) wires.push({id: n.id.toLowerCase(), type: 'syntax.nominal', slots: [{key: 'head', span: [n.head[0] - 1, n.head[1] - 1]}, ...n.dependent.map(i => ({key: 'dependent', ...span(i)}))]})
    for (const k of coords.values()) wires.push({id: k.id.toLowerCase(), type: 'syntax.coordination', slots: [...k.conjunct.map(r => ({key: 'conjunct', ref: r.toLowerCase()})), ...k.conjunction.map(i => ({key: 'conjunction', ...span(i)}))]})
    let r = 0
    const seenTie = new Set()
    for (const rel of relations) {
      if (rel.from === rel.to) continue
      const key = rel.from + '>' + rel.to + '>' + rel.marker.join(',')
      if (seenTie.has(key)) continue
      seenTie.add(key)
      const slots = [{key: 'from', ref: rel.from.toLowerCase()}, {key: 'to', ref: rel.to.toLowerCase()}]
      if (rel.marker.length) slots.push({key: 'marker', span: [rel.marker[0] - 1, rel.marker.at(-1) - 1]})
      wires.push({id: 'r' + (++r), type: 'syntax.relation', slots})
    }
    if (!clauses.size) wires.push({id: 'f0', type: 'syntax.clause', slots: [{key: 'form', value: 'fragment'}, ...[...nps.keys()].map(id => ({key: 'complement', ref: id.toLowerCase()}))]})
    try { return writeCircuit(a.text, wires) } catch (error) { problems.push({label: '-', why: error.message}); return null }
  })()
  const check = sop ? validateSyntax(a.text, sop) : {valid: false, findings: [{code: 'not-written'}]}
  return {sop, valid: check.valid, findings: check.findings, problems}
}

// ---------- the answers a circuit implies (for measuring each question alone) ----------
/**
 * Reads an accepted circuit back into an analysis: the answers each question should give for it. Used to give each
 * question correct inputs (the answers of the earlier questions taken from the label) and to score its answer item by
 * item. Returns null when the circuit uses what the questions cannot express (a coordination of relations, a relation
 * that starts or ends at a relation, a relation with negation).
 */
import {parseCircuit} from '../../lib/syntax.mjs'
export function fromCircuit(text, sop) {
  const check = validateSyntax(text, sop)
  if (!check.valid) return null
  const wires = parseCircuit(sop), byId = new Map(wires.map(w => [w.id, w]))
  const pos = new Map()  // wire id -> key -> [word numbers, 1-based]
  for (const p of check.placements) { const m = pos.get(p.wire) ?? pos.set(p.wire, {}).get(p.wire); for (let i = p.first; i <= p.last; i++) (m[p.key] ??= []).push(i + 1) }
  const P = (id, key) => pos.get(id)?.[key] ?? []
  const refs = (w, key) => w.slots.filter(s => s[0] === key).map(s => s[1].slice(1))
  const val = (w, key) => w.slots.find(s => s[0] === key)?.[1]
  const a = start(text)
  if (wires.some(w => w.type === 'syntax.relation' && (P(w.id, 'negation').length || [...refs(w, 'from'), ...refs(w, 'to')].some(r => byId.get(r)?.type === 'syntax.relation')))) return null
  if (wires.some(w => w.type === 'syntax.coordination' && refs(w, 'conjunct').some(r => byId.get(r)?.type === 'syntax.relation'))) return null
  // all words that hang under a wire (for the range of a fragment)
  const under = (id, depth = 0) => {
    const w = byId.get(id); if (!w || depth > 8) return []
    const own = Object.values(pos.get(id) ?? {}).flat()
    const kids = w.type === 'syntax.clause' ? [...refs(w, 'subject'), ...refs(w, 'complement')] : w.type === 'syntax.coordination' ? refs(w, 'conjunct') : []
    const rels = wires.filter(r => r.type === 'syntax.relation' && refs(r, 'from')[0] === id).flatMap(r => [...P(r.id, 'marker'), ...under(refs(r, 'to')[0], depth + 1)])
    return [...own, ...kids.flatMap(k => under(k, depth + 1)), ...rels]
  }
  const clauses = wires.filter(w => w.type === 'syntax.clause').map(w => {
    if (val(w, 'form') !== 'fragment') return {src: w.id, verb: P(w.id, 'verb')[0], aux: P(w.id, 'auxiliary'), neg: P(w.id, 'negation'), form: val(w, 'form')}
    const u = under(w.id); return {src: w.id, first: Math.min(...u, 1e9), last: Math.max(...u, 0)}
  })
  for (const c of clauses) if (!c.verb && c.first > c.last) { c.first = 1; c.last = a.words.length - 1 }
  if (clauses.some(c => c.verb && P(c.src, 'verb').length > 1)) return null
  setClauses(a, clauses, wires.flatMap(w => P(w.id, 'discourse')))
  const idOf = new Map()
  for (const c of a.clauses) idOf.set(clauses.find(x => x.verb ? x.verb === c.verb : x.first === c.first && !x.done && (x.done = true)).src, c.id)
  const nominals = wires.filter(w => w.type === 'syntax.nominal')
  setNps(a, nominals.map(w => ({src: w.id, words: [...P(w.id, 'head'), ...P(w.id, 'dependent')], head: [Math.min(...P(w.id, 'head')), Math.max(...P(w.id, 'head'))]})))
  for (const w of nominals) { const first = Math.min(...P(w.id, 'head'), ...P(w.id, 'dependent')); const np = a.nps.find(x => x.words[0] === first); if (np) idOf.set(w.id, np.id) }
  if (a.nps.some(x => !x.words.length) || nominals.some(w => P(w.id, 'head').length !== 1 && !(P(w.id, 'head').length > 1))) return null
  // a head of several words: the questions name one head word; take the last
  const coordWires = wires.filter(w => w.type === 'syntax.coordination')
  setCoords(a, coordWires.map(w => ({word: P(w.id, 'conjunction'), joins: refs(w, 'conjunct').map(r => idOf.get(r))})))
  for (const w of coordWires) { const joins = refs(w, 'conjunct').map(r => idOf.get(r)).join(','); const k = a.coords.find(x => x.joins.join(',') === joins); if (k) idOf.set(w.id, k.id) }
  if (coordWires.length !== a.coords.length) return null
  const L = id => idOf.get(id)
  const ties = {}
  for (const w of wires) {
    if (w.type === 'syntax.clause') {
      for (const i of P(w.id, 'modifier')) ties['w' + i] = `modifier of=${L(w.id)}`
      for (const i of P(w.id, 'discourse')) ties['w' + i] = `discourse of=${L(w.id)}`
      for (const r of refs(w, 'subject')) ties[L(r)] = `subject of=${L(w.id)}`
      for (const r of refs(w, 'complement')) ties[L(r)] ??= `complement of=${L(w.id)}`
      if (refs(w, 'ellipsis').length) ties[L(w.id)] = `shares=${L(refs(w, 'ellipsis')[0])}`
    }
    if (w.type === 'syntax.relation') {
      const from = L(refs(w, 'from')[0]), to = L(refs(w, 'to')[0]), m = P(w.id, 'marker')
      if (m.length) { for (const i of m) ties['w' + i] = `marker from=${from} to=${to}`; ties[to] ??= 'after marker' }
      else ties[to] ??= `tie from=${from}`
    }
    if (w.type === 'syntax.coordination') for (const r of refs(w, 'conjunct')) ties[L(r)] ??= 'member'
  }
  for (const c of a.clauses) ties[c.id] ??= 'main'
  for (const k of a.coords) ties[k.id] ??= k.joins[0][0] === 'N' ? 'none' : 'main'
  for (const x of a.nps) ties[x.id] ??= 'none'
  a.ties = ties
  if ([...idOf.values()].some(v => !v)) return null
  return a
}

/** The items of one question's answer for an analysis, as {key: value}: what is compared between engines and with a
 *  label. clauses: one item per verb, the number of parts with no verb, the listener words; nps: one per noun phrase;
 *  coords: one per group; ties: one per tie item. */
export function stageItems(stage, a) {
  const m = {}
  const norm = s => (s ?? '').toLowerCase().replace(/\s+/gu, ' ').trim()
  if (stage === 'clauses') {
    for (const c of a.clauses ?? []) if (c.verb) m['verb ' + c.verb] = `verb=${c.verb} aux=${c.aux.join(',')} neg=${c.neg.join(',')} form=${c.form}`
    m['fragments'] = (a.clauses ?? []).filter(c => !c.verb).map(c => c.first + '-' + c.last).join(' ')
    m['listener words'] = [...(a.discourse ?? [])].sort((x, y) => x - y).join(',')
  }
  if (stage === 'nps') for (const x of a.nps ?? []) m['np ' + x.words.join(',')] = 'head=' + x.head.join('-')
  if (stage === 'coords') for (const k of a.coords ?? []) m['group ' + k.joins.join(',')] = 'word=' + k.word.join(',')
  if (stage === 'ties') for (const it of tieItems(a)) m[it.label] = norm(a.ties?.[it.label])
  return m
}

/** The command and rules of each question (the repair question of pipeline.mjs repeats them). */
export const QUESTION_RULES = QUESTION
