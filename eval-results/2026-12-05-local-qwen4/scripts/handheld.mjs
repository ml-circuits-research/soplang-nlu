// Copied unchanged from eval-results/2026-12-05-deepseek-decomposed/scripts (2026-12-05).
// Method 3 of the decomposed syntax judge, "hand-held" for flash models (owner guidance 2026-12-05): one narrow
// question per call, a short command, few rules, 8 worked examples (correct and wrong cases with the expected answer
// line), closed or one-word answers. Where the answer is a choice or a word, the comparison with the circuit is done by
// this script, not by the model. The examples are invented sentences, none from the calibration texts.
//   node scripts/handheld.mjs <set> <question|all> [rows per call = 25] [effort = low] [--model=vibe:...|agy:...|kiro:...]
// questions: modwords heads forms subjects ties coords verbs
// Writes raw/hh-<question>-<set>[-model]/batch-<k>.* and results/hh-<question>-<set>[-model].json.
import {writeFileSync, mkdirSync} from 'node:fs'
import {join} from 'node:path'
const model = (process.argv.find(a => a.startsWith('--model=')) ?? '--model=vibe:deepseek-v4-1-flash-1017').slice(8)
import {here, loadJsonl, analyse, ask, pool, chunk, spent} from './lib.mjs'

const [set = 'written', which = 'all', per = '25', effort = 'low'] = process.argv.slice(2).filter(a => !a.startsWith('--'))
const rows = loadJsonl(join(here, `calib-${set}.jsonl`))
const suffix = model.startsWith('vibe:') ? '' : '-' + model.replace(/:/gu, '-')
const low = s => s.toLowerCase()

const Q = {}
Q.modwords = {
  command: `For each item, a word of the message is held as a MODIFIER of a clause or as a DISCOURSE word. Say what the word really does in the message. Answer with one letter:
V = it describes the verb or the whole clause it is held in (how, when, where, how much, a particle like "up", a result like "red" in "make it red")
N = it describes a noun or a noun phrase (it belongs inside that noun phrase)
L = it is a linking word (a preposition, "to" before a verb, "if", "that", "because", "which", a conjunction that joins words)
X = it is a verb that has its own clause
O = it describes a different clause or phrase than the one it is held in
D = it is said to the listener (please, thanks, hi, hey, okay, a name of the person addressed, an opening "so", "and", "now", "well")
C = it is a content word of the sentence that is not said to the listener`,
  examples: `message: Please move the box slightly up.
1.W1 "Please" held as discourse of the clause of "move"  ->  1.W1 D
1.W2 "slightly" held as modifier of the clause of "move"  ->  1.W2 V
1.W3 "up" held as modifier of the clause of "move"  ->  1.W3 V
message: She bought a really old car for her son.
2.W1 "really" held as modifier of the clause of "bought"  ->  2.W1 N   (it grades "old", inside "a really old car")
2.W2 "for" held as modifier of the clause of "bought"  ->  2.W2 L
message: I usually trust people who seem honest, and yesterday I met one.
3.W1 "usually" held as modifier of the clause of "trust"  ->  3.W1 V
3.W2 "yesterday" held as modifier of the clause of "trust"  ->  3.W2 O   (it belongs to "met")
message: Tell me that you saw a comprehensive list.
4.W1 "that" held as discourse of the clause of "saw"  ->  4.W1 L
4.W2 "a" held as modifier of the clause of "saw"  ->  4.W2 N
message: Hi Anna, can you summarize this text to me?
5.W1 "Hi" held as discourse of the clause of "summarize"  ->  5.W1 D
5.W2 "Anna" held as discourse of the clause of "summarize"  ->  5.W2 D
message: I want summarize this and translate it.
6.W1 "summarize" held as modifier of the clause of "want"  ->  6.W1 X`,
  items(a) {
    const out = []; let k = 0
    a.at.forEach((p, i) => { if (p && p.wire.kind === 'clause' && (p.key === 'modifier' || p.key === 'discourse')) out.push({label: 'W' + (++k), line: `"${a.words[i]}" held as ${p.key} of ${a.phrase(p.wire).replace(/^C\d+ \(/u, 'the ').replace(/\)$/u, '')}`, key: p.key}) })
    return out
  },
  // a connective ("also", "however", "now") may be a modifier or a discourse word (rules), so D and C pass for a modifier
  wrong(item, ans) { const c = ans.trim()[0]?.toUpperCase(); if (!c || !'VNLXODC'.includes(c)) return null; return item.key === 'modifier' ? 'NLXO'.includes(c) : c !== 'D' },
}
Q.heads = {
  command: `For each item, a group of words that the circuit holds as ONE noun phrase, with its head word in [brackets]. Check the group. Answer:
OK = the words form one noun phrase of the message and the bracketed word is its main word
HEAD <word> = the group is right but the main word is another one
OUT <word> = this word does not belong in this noun phrase (a preposition, "'s" of a possessive, "to", an adverb that describes a verb, a word of another phrase)
TWO = the group holds two noun phrases that should be separate (for example two phrases joined by a preposition or by "'s")
Names of several words may have the whole name or its last word as head. A number or code right after a noun may stay in the phrase.`,
  examples: `message: The old man's dog barked at the mail carrier.
1.N1 The old man 's [dog]  ->  1.N1 TWO   ("the old man" and "dog" are tied by "'s")
1.N2 the mail [carrier]  ->  1.N2 OK
message: Show me the sales by region in 2023 quickly.
2.N1 the [sales]  ->  2.N1 OK
2.N2 [region] in  ->  2.N2 OUT in
2.N3 [2023] quickly  ->  2.N3 OUT quickly
message: A list of the five biggest rivers in Europe.
3.N1 A [list]  ->  3.N1 OK
3.N2 the five [biggest] rivers  ->  3.N2 HEAD rivers
3.N3 [Europe]  ->  3.N3 OK
message: She read a cookbook for runners over 40 last week.
4.N1 a [cookbook] for runners over 40  ->  4.N1 TWO
4.N2 last [week]  ->  4.N2 OK
message: Book block 7 on the Grand Hotel website.
5.N1 [block] 7  ->  5.N1 OK
5.N2 the Grand Hotel [website]  ->  5.N2 OK`,
  items(a) {
    return a.wires.filter(w => w.kind === 'nominal').map(w => ({label: w.label, line: [...w.pos].sort((x, y) => x - y).map(i => a.at[i].key === 'head' ? `[${a.words[i]}]` : a.words[i]).join(' ')}))
  },
  wrong(item, ans) { const t = ans.trim().split(/\s+/u)[0]?.toUpperCase(); if (!t) return null; return ['HEAD', 'OUT', 'TWO'].includes(t) ? true : t === 'OK' ? false : null },
}
Q.forms = {
  command: `For each item, a verb of the message (with its auxiliary and negation words). Give ALL forms that grammar allows for the clause of that verb, separated by "/":
declarative = it states something (also a clause that starts with a question word inside another clause: "I know where he is", "tell me what it costs")
interrogative = it asks a question by itself, at the start of a sentence ("where is it?", "can you help?")
imperative = a command ("open the door")
nonfinite = an infinitive after "to", a participle or -ing form, a bare verb after "let", "make", "help" ("to open", "the man sitting there", "let us go")
notverb = the word is not a verb here (a noun, an adjective, or it is only an auxiliary while the main verb is elsewhere)
A verb after "and" that shares the subject and auxiliary of the verb before may be declarative/nonfinite/imperative.`,
  examples: `message: Can you tell me where the station is and how to get there?
1.C1 "Can tell"  ->  1.C1 interrogative
1.C2 "is"  ->  1.C2 declarative
1.C3 "get"  ->  1.C3 nonfinite
message: I wonder who wrote this book.
2.C1 "wonder"  ->  2.C1 declarative
2.C2 "wrote"  ->  2.C2 declarative
message: Write a story about a dog chasing cars.
3.C1 "Write"  ->  3.C1 imperative
3.C2 "chasing"  ->  3.C2 nonfinite
message: The meeting should start at nine and end before noon.
4.C1 "should start"  ->  4.C1 declarative
4.C2 "end"  ->  4.C2 declarative/nonfinite/imperative
message: Book review of the new novel.
5.C1 "Book"  ->  5.C1 notverb
message: Please make the title bigger.
6.C1 "make"  ->  6.C1 imperative`,
  items(a) {
    return a.wires.filter(w => w.kind === 'clause' && w.keyPos.verb).map(w => ({label: w.label, line: `"${a.span([...(w.keyPos.auxiliary ?? []), ...(w.keyPos.negation ?? []), ...w.keyPos.verb])}"`, form: a.val(w, 'form')[0]}))
  },
  wrong(item, ans) {
    const forms = low(ans).match(/declarative|interrogative|imperative|nonfinite|notverb/gu); if (!forms) return null
    return !forms.includes(item.form)
  },
}
Q.subjects = {
  command: `For each item, a verb of the message. Give the MAIN WORD of its subject (the doer or the thing the verb is said about), as written in the message, or NONE when the clause shows no subject (a command, an infinitive, a participle). When the subject is a relative word ("who", "which", "that"), give that word. When the subject is a whole clause or an -ing phrase, give its verb. When two words are joined by "and"/"or", give both, separated by "/".`,
  examples: `message: The children who live next door are playing football.
1.C1 "are playing"  ->  1.C1 children
1.C2 "live"  ->  1.C2 who
message: Open the window and tell me what you see.
2.C1 "Open"  ->  2.C1 NONE
2.C2 "tell"  ->  2.C2 NONE
2.C3 "see"  ->  2.C3 you
message: Solving this puzzle took my brother and his wife three hours.
3.C1 "took"  ->  3.C1 Solving
message: There is a problem that keeps coming back.
4.C1 "is"  ->  4.C1 problem
4.C2 "keeps"  ->  4.C2 that
4.C3 "coming"  ->  4.C3 NONE
message: My sister and I want to travel.
5.C1 "want"  ->  5.C1 sister/I
5.C2 "travel"  ->  5.C2 NONE`,
  items(a) {
    return a.wires.filter(w => w.kind === 'clause' && w.keyPos.verb).map(w => {
      const subj = a.val(w, 'subject').map(r => a.ref(r)).filter(Boolean)
      const heads = []
      for (const s of subj) {
        if (s.kind === 'nominal') heads.push(...(s.keyPos.head ?? []).map(i => low(a.words[i])), ...(s.keyPos.dependent ?? []).map(i => low(a.words[i])))
        if (s.kind === 'coordination') for (const r of a.val(s, 'conjunct')) { const c = a.ref(r); if (c?.kind === 'nominal') heads.push(...c.pos.map(i => low(a.words[i]))); if (c?.kind === 'clause') heads.push(...(c.keyPos.verb ?? []).map(i => low(a.words[i]))) }
        if (s.kind === 'clause') heads.push(...s.pos.map(i => low(a.words[i])))
      }
      // the marker of a tie that ends at this clause (a relative word held as a marker: the dataset holds both conventions)
      // (also a tie that ends at a coordination holding this clause)
      const holders = new Set(['$' + w.id, ...a.wires.filter(k => k.kind === 'coordination' && a.val(k, 'conjunct').includes('$' + w.id)).map(k => '$' + k.id)])
      const markers = a.wires.filter(r => r.kind === 'relation' && holders.has(a.val(r, 'to')[0])).flatMap(r => (r.keyPos.marker ?? []).map(i => low(a.words[i])))
      // subjects of other clauses: a clause with no subject may share one (a verb after "and")
      const shared = subj.length ? [] : a.wires.filter(c => c.kind === 'clause' && c !== w).flatMap(c => a.val(c, 'subject').map(r => a.ref(r)).filter(Boolean).flatMap(s => s.pos.map(i => low(a.words[i]))))
      // with "be", subject and complement may change places ("what is a relief?")
      const be = /^(is|are|was|were|be|been|am|'s|’s|'re|’re)$/iu.test(a.span(w.keyPos.verb))
      const comps = be ? a.val(w, 'complement').map(r => a.ref(r)).filter(Boolean).flatMap(c => c.pos.map(i => low(a.words[i]))) : []
      return {label: w.label, line: `"${a.span([...(w.keyPos.auxiliary ?? []), ...(w.keyPos.negation ?? []), ...w.keyPos.verb])}"`, heads, markers, shared, comps, form: a.val(w, 'form')[0]}
    })
  },
  wrong(item, ans) {
    const t = ans.trim().split(/\s+/u)[0]; if (!t) return null
    if (/^none$/iu.test(t)) return item.heads.length > 0 && item.form !== 'nonfinite' ? true : false
    const said = low(t).replace(/["'.,]/gu, '').split('/')
    if (said.some(s => item.heads.includes(s))) return false
    if (said.some(s => item.markers.includes(s) || item.shared.includes(s) || item.comps.includes(s))) return false
    if (item.form === 'imperative' || item.form === 'nonfinite') return item.heads.length > 0 // a subject the clause may lack
    return true
  },
}
Q.ties = {
  command: `For each item, a TIE: a linking word (marker) that joins a phrase or clause (the END) to the word or clause it describes or depends on (the START). Answer:
OK = the marker introduces this end, and grammar allows the end to describe or depend on this start
END = the marker introduces other or more words than this end (for example a coordination "A and B" but the end is only A, or the end is the wrong phrase)
START = the end cannot describe or depend on this start (a phrase tied to a word of another clause, or to a word it cannot describe)
NOTLINK = the marker is not a linking word here
When the end could describe either the start or something near it, answer OK.`,
  examples: `message: I bought a book about birds for my father.
1.R1 marker "about": start "a book", end "birds"  ->  1.R1 OK
1.R2 marker "for": start clause of "bought", end "my father"  ->  1.R2 OK
message: He complained to the manager and the staff about the delay.
2.R1 marker "to": start clause of "complained", end "the manager"  ->  2.R1 END   ("to" governs "the manager and the staff")
2.R2 marker "about": start "the staff", end "the delay"  ->  2.R2 OK
message: The chapter in which she leaves home is the best.
3.R1 marker "in": start "The chapter", end clause of "leaves"  ->  3.R1 OK
message: When it rains, close the window of the kitchen.
4.R1 marker "When": start "the window", end clause of "rains"  ->  4.R1 START   (the "when" clause depends on "close")
4.R2 marker "of": start "the window", end "the kitchen"  ->  4.R2 OK
message: I ate an apple, my sister ate a pear with a knife.
5.R1 marker "with": start "an apple", end "a knife"  ->  5.R1 START   (it belongs to the clause of the pear)
message: She decided to leave early.
6.R1 marker "to": start clause of "decided", end clause of "leave"  ->  6.R1 OK`,
  items(a) {
    const name = w => w?.kind === 'clause' ? `clause of "${a.span(w.keyPos.verb ?? w.pos)}"` : w?.kind === 'coordination' ? `"${a.val(w, 'conjunct').map(r => a.span(a.ref(r)?.pos ?? [])).join('" + "')}"` : `"${a.span(w?.pos ?? [])}"`
    return a.wires.filter(w => w.kind === 'relation' && w.keyPos.marker).map(w => ({label: w.label, line: `marker "${a.span(w.keyPos.marker)}": start ${name(a.ref(a.val(w, 'from')[0]))}, end ${name(a.ref(a.val(w, 'to')[0]))}`}))
  },
  wrong(item, ans) { const t = ans.trim().split(/\s+/u)[0]?.toUpperCase(); if (!t) return null; return ['END', 'START', 'NOTLINK'].includes(t) ? true : t === 'OK' ? false : null },
}
Q.coords = {
  command: `For each item, a COORDINATION: parts joined side by side (by a conjunction or a comma). Answer:
OK = the parts are exactly the things joined
MISSING = a joined part is left out, or a part is cut short
EXTRA = a part is not joined with the others (it belongs elsewhere), or a part holds more than what is joined
A command cannot be joined with a clause that depends on another word (after "if", "so", "that", a relative word).`,
  examples: `message: I bought apples, pears and plums at the market.
1.K1 parts: "apples" + "plums"  ->  1.K1 MISSING
message: She sang and he played the piano.
2.K1 parts: clause of "sang" + clause of "played"  ->  2.K1 OK
message: The dog that barks and bites is mine, and the cat sleeps.
3.K1 parts: clause of "barks" + clause of "bites"  ->  3.K1 OK
3.K2 parts: clause of "bites" + clause of "sleeps"  ->  3.K2 EXTRA   (it joins "is" with "sleeps")
message: Ask him how he did it and why.
4.K1 parts: "him" + "why"  ->  4.K1 EXTRA
message: Move the star so it sits low, then color it red.
5.K1 parts: clause of "sits" + clause of "color"  ->  5.K1 EXTRA   ("then" joins "move" and "color")
message: Workshops or meetings for teachers and parents.
6.K1 parts: "Workshops" + "meetings"  ->  6.K1 OK
6.K2 parts: "teachers" + "parents"  ->  6.K2 OK`,
  items(a) {
    const name = w => w?.kind === 'clause' ? `clause of "${a.span(w.keyPos.verb ?? w.pos)}"` : `"${a.span(w?.pos ?? [])}"`
    return a.wires.filter(w => w.kind === 'coordination').map(w => ({label: w.label, line: `parts: ${a.val(w, 'conjunct').map(r => name(a.ref(r))).join(' + ')}`}))
  },
  wrong(item, ans) { const t = ans.trim().split(/\s+/u)[0]?.toUpperCase(); if (!t) return null; return ['MISSING', 'EXTRA'].includes(t) ? true : t === 'OK' ? false : null },
}
Q.verbs = {
  command: `For each item, the list of verbs that the circuit gives a clause. Is there ANOTHER word in the message that is a verb with its own clause (it has its own subject, object or "to", or it is a command) but is missing from the list? Answer NONE, or the missing verb words separated by "/". Do not count adjectives made from verbs ("a broken cup", "the crusading movement"), nouns, or auxiliaries ("can", "will", "is" before another verb).`,
  examples: `message: I think the cup is broken, so please get me a new one.
1.V verbs: "think", "is", "get"  ->  1.V NONE
message: Can you summerize this text and make it shorter?
2.V verbs: "make"  ->  2.V summerize
message: The report, published last year, shows growth.
3.V verbs: "shows"  ->  3.V published
message: She wants to learn how to swim.
4.V verbs: "wants", "learn", "swim"  ->  4.V NONE
message: Running every day keeps him healthy.
5.V verbs: "Running", "keeps"  ->  5.V NONE
message: Tell me who called and what they wanted.
6.V verbs: "Tell", "called"  ->  6.V wanted`,
  items(a) {
    const verbs = a.wires.filter(w => w.kind === 'clause' && w.keyPos.verb).map(w => a.span(w.keyPos.verb))
    return [{label: 'V', line: `verbs: ${verbs.map(v => `"${v}"`).join(', ') || '(none)'}`, words: new Set(a.words.map(low)), verbs: new Set(verbs.flatMap(v => low(v).split(' ')))}]
  },
  wrong(item, ans) {
    const t = ans.trim(); if (!t) return null
    if (/^none\b/iu.test(t)) return false
    const said = low(t.split(/\s+\(/u)[0]).replace(/["'.,]/gu, '').split(/[\/ ]+/u).filter(Boolean)
    return said.some(s => item.words.has(s) && !item.verbs.has(s))
  },
}

const prompt = (q, batch) => `You check one thing in each item. Read the instructions and the worked examples, then answer the items.

INSTRUCTIONS
${Q[q].command}

WORKED EXAMPLES (input lines, then "->" and the expected answer line)
${Q[q].examples}

ANSWER FORMAT
One line per item, in order, nothing else: <n>.<label> <answer>
Do not explain. Do not skip items. Do not use tools.

ITEMS
${batch.map(({r, items}) => `message: ${r.text}\n${items.map(it => `${r.n}.${it.label} ${it.line}`).join('\n')}`).join('\n')}
`

async function run(q) {
  const method = `hh-${q}-${set}${effort === 'low' ? '' : '-' + effort}${suffix}`
  const prepared = rows.map(r => ({r, items: Q[q].items(analyse(r.text, r.sop))})).filter(x => x.items.length)
  const batches = chunk(prepared, Number(per))
  const answers = await pool(batches.map((b, k) => () => ask(method, `batch-${k + 1}`, prompt(q, b), {effort, model})), model.startsWith('vibe:') ? 4 : 1)
  const results = {}
  for (const r of rows) results[r.n] = {flags: [], missing: 0, asked: 0}
  let asked = 0, missing = 0
  batches.forEach((b, k) => {
    const got = new Map()
    for (const line of answers[k].split('\n')) { const x = /^\s*[-*`]*\s*(\d+)\.([A-Z]+\d*)\s*[:\-]?\s*(.*)$/u.exec(line); if (x) got.set(`${x[1]}.${x[2]}`, x[3].replace(/^->\s*/u, '').trim()) }
    for (const {r, items} of b) for (const it of items) {
      asked++; results[r.n].asked++
      const ans = got.get(`${r.n}.${it.label}`), w = ans === undefined ? null : Q[q].wrong(it, ans)
      if (w === null) { missing++; results[r.n].missing++ } else if (w) results[r.n].flags.push({item: it.label, line: it.line, why: ans})
    }
  })
  mkdirSync(join(here, 'results'), {recursive: true})
  writeFileSync(join(here, 'results', method + '.json'), JSON.stringify(results, null, 1))
  console.log(method, `items ${asked}, unanswered ${missing}, rows flagged ${Object.values(results).filter(x => x.flags.length).length}`, `DeepSeek spent $${spent().dollars.toFixed(2)}`)
}
for (const q of which === 'all' ? Object.keys(Q) : which.split(',')) await run(q)
