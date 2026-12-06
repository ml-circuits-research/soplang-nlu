// Verb check of the local judge: a separate short yes/no call per word that could be a command or a main verb but
// that the circuit holds as a nominal word or a clause modifier ("With Grubhub order Tacobell" with "order" a nominal
// head). Candidates are chosen in code from the circuit; the model only answers "is '<word>' used as a verb here?".
// A confident yes rejects the circuit (L1 for the first word of a sentence, else L5).
//
// Candidate: a word held as nominal head, nominal word or clause modifier, made of letters (2 or more), not a function
// word, that stands
//   - first in the message, or right after punctuation (a sentence, line, item or bracket start, a comma),
//   - after "and", "or", "but", "then", "to", "please", "how", "also", "just", "nevermind",
//   - right after the complement of a clause whose verb is "make", "let", "have", "help", "watch", "see", "hear" or
//     "get" ("make the woman clap"),
//   - or right before "me", "us", "him", "them" (a verb that takes a pronoun).
import {parseCircuit, validateSyntax, wordsOf} from '../../../../lib/syntax.mjs'

const FUNCTION = new Set(('a an the this that these those my your his her its our their some any all each every no ' +
  'none both either neither much many more most few less least other another such what which who whom whose where ' +
  'when why how whether i me you he him she it we us they them myself yourself itself ourselves themselves ' +
  'there here and or but nor so yet then if because although though while until unless since as than ' +
  'to of in on at by for with from into onto about above below under over between through during after before ' +
  'against without within among around near up down out off like per via ' +
  'be is am are was were been being do does did done have has had having can could will would shall should may ' +
  'might must not never also just only very too again ever please thanks thank hi hey hello ok okay yes yeah ' +
  'well oh um uh hmm one two three four five six seven eight nine ten first second third last next now today ' +
  'tomorrow yesterday').split(' '))
const AFTER = new Set('and or but then to please how also just nevermind'.split(' '))
const CAUSE = new Set('make makes made making let lets have has had help helps helped watch see hear get gets got'.split(' '))
const OBJECT = new Set('me us him them'.split(' '))
const unq = v => v.startsWith('"') ? JSON.parse(v) : v

/** Candidate words of a circuit: [{at, word, key, first}]; first = first word of a sentence, line or item. */
export function verbCandidates(text, sop) {
  let wires
  try { wires = parseCircuit(sop) } catch { return [] }
  const check = validateSyntax(text, sop)
  if (!check.valid) return []
  const words = wordsOf(text), byId = new Map(wires.map(w => [w.id, w]))
  const role = new Map()   // word position -> {wire, key}
  for (const p of check.placements) for (let i = p.first; i <= p.last; i++) role.set(i, {wire: p.wire, key: p.key})
  // last word of each complement of a clause with a causative verb
  const causeEnd = new Set()
  for (const w of wires) {
    if (w.type !== 'syntax.clause') continue
    const verb = w.slots.find(([k]) => k === 'verb')
    if (!verb || !CAUSE.has(unq(verb[1]).toLowerCase())) continue
    for (const [k, v] of w.slots) if (k === 'complement' && v.startsWith('$')) {
      const ends = check.placements.filter(p => p.wire === v.slice(1)).map(p => p.last)
      if (ends.length) causeEnd.add(Math.max(...ends))
    }
  }
  const out = []
  for (let i = 0; i < words.length; i++) {
    const r = role.get(i), w = words[i].text, lw = w.toLowerCase()
    if (!r || !['head', 'dependent', 'modifier'].includes(r.key)) continue
    if (r.key !== 'modifier' && byId.get(r.wire)?.type !== 'syntax.nominal') continue
    if (!/^\p{L}{2,}$/u.test(w) || FUNCTION.has(lw)) continue
    const gap = i === 0 ? '' : text.slice(words[i - 1].end, words[i].start)
    const sentenceStart = i === 0 || /[.?!:;\n()[\]{}"“”*#•–—-]/u.test(gap)
    const why = sentenceStart ? 'start' : /,/u.test(gap) ? 'comma' : AFTER.has(words[i - 1].text.toLowerCase()) ? 'after ' + words[i - 1].text.toLowerCase()
      : causeEnd.has(i - 1) ? 'after causative' : (i + 1 < words.length && OBJECT.has(words[i + 1].text.toLowerCase())) ? 'before object' : null
    if (why) out.push({at: i, word: w, key: r.key, first: sentenceStart, why})
  }
  return out
}

export function verbPrompt(text, cand) {
  const words = wordsOf(text), w = words[cand.at]
  const marked = text.slice(0, w.start) + '[' + w.text + ']' + text.slice(w.end)
  return `Is a word used as a verb in a message?
Message: ${JSON.stringify(text)}
The same message with the word in brackets: ${JSON.stringify(marked)}

Is "${w.text}" in brackets used as a verb here: an action someone does or is told to do (a command, or the main verb of a sentence or clause)? Answer no when it is a noun, a name or part of a name, an adjective, a label, or a word in code.
Examples: "[order] a pizza for me": yes. "my [order] is late": no. "open google [maps]": no. "let the dog [sleep]": yes. "[Places] to visit in Rome": no. "Step 2: Mix and [Bake] the dough": yes. "how to [bake] bread": yes. "[Delivery] time, price": no.
Answer with one word: yes or no.`
}

/** P(yes) from the log-probabilities of the first answer token. */
export function readYes(out) {
  const tok = out?.tokens?.find(t => /\S/u.test(t.t))
  if (!tok) return null
  let y = 0, n = 0
  for (const [t, lp] of tok.top) { if (/^\s*y/iu.test(t)) y += Math.exp(lp); else if (/^\s*n/iu.test(t)) n += Math.exp(lp) }
  return y + n > 0 ? y / (y + n) : (/^\s*y/iu.test(tok.t) ? 1 : 0)
}
