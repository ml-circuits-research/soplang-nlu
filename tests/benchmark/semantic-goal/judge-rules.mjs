// The text of the wire judge's rules (local-wire-judge.mjs): judge-rules.md, or another file given, followed by the
// settled cases on references. Its name in the store of judged circuits is "judge-rules <first 12 hex of its SHA-256>",
// so a verdict is only reused under the same rules (judge-rules c0e2561f51ee: the twenty types, 2026-12-07; from
// 2026-12-07 night the references text has UNRESOLVED THINGS (criteria queries, the reply, "be", "how much");
// judge-rules 4391197806dc: the six types of step 1; v2 2026-12-09: four type pairs where both readings are correct,
// judge-rules a759f96b313b with the complete wires, 0765404ae969 without).
import {createHash} from 'node:crypto'
import {readFileSync} from 'node:fs'
import {dirname, join, resolve} from 'node:path'
import {fileURLToPath} from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))
export const REF_RULES = 'reference-probe v1'
const REFERENCES = `
References not found in the text (owner, 2026-12-06): a pronoun or "the X"/"this X"/"your X" whose thing is not in the
shown messages (an earlier reply the row does not hold, the situation, the world) is never bound to some other thing of
the text by guess. Binding it to a wrong thing is an error (cause reference). A role whose word is left out is filled
only when the context names the thing clearly.

UNRESOLVED THINGS (owner, 2026-12-07). When the text and the session do not say what a thing is, the circuit marks it
explicitly as a thing to be found later (from the context first, then from a knowledge base): a query wire that holds
the criteria the text gives, never the pronoun word.
- The criteria: its number (\`quantity=1\`, \`quantity=several\`); from the pronoun, \`animacy=human\` ("he", "she") or
  \`animacy=nonhuman\` ("it", "this", "that") and \`gender=male\` ("he") or \`gender=female\` ("she"); "they", "these",
  "those": \`quantity=several\`; the noun if one was said ("your suggestion": \`concept="suggestion" possessor=assistant\`);
  a property or relation the text states of it ("the red one": \`property="red" quantity=1\`). The roles that point at
  it use its wire. "Can you fix it?" with nothing before: \`theme=$q1\`, \`@q1 semantic-goal.query quantity=1
  animacy=nonhuman\`.
- Such a query is RIGHT when the shown text and the session truly do not say what the thing is: do not reject it for
  having no head word. It is wrong (cause reference) when the text or the session does say what it is.
- A criterion the text does not support is a guess and wrong (cause reference): a noun, a gender, a person or a number
  that no word gives, or the thing bound to something the text does not support.
- The pronoun kept as the content word (\`concept="it"\`, \`concept="they"\`, \`concept="this"\`) is the old form:
  wrong (cause form), even where the thing is truly unresolved.
- The assistant's reply the session does not hold (a reaction or "this" after a request with no reply shown, settled
  case 24): \`@q1 semantic-goal.query concept="reply" possessor=assistant inferred=concept inferred=possessor\`; the old
  form \`@q1 semantic-goal.query possessor=assistant\` with no head word is a fragment (cause missing).
- "how much" with no noun: the asked amount is the answer slot (\`quantity=asked\`) on a wire whose head word is the
  dimension measured. When the context says the dimension (a price in dollars, a weight, a time), that word with
  \`inferred=concept\` ("How much did she pay?" after "$5 each": \`concept="dollar" quantity=asked inferred=concept\`);
  otherwise the dimension stays open but explicit: \`concept="amount" quantity=asked\`. "How much is it?" with nothing
  before: \`@g1 semantic-goal.query concept="amount" quantity=asked possessor=$q1\`, \`@q1 semantic-goal.query quantity=1
  animacy=nonhuman\`. A dimension the context does not say is a guess (cause invented); \`quantity=asked\` alone is a
  fragment (cause missing).
`

// Complete wires (owner, 2026-12-07; docs/semantic-goal/form.md, "Complete wires"). Added to the rules of the official
// benchmark (run-official.mjs) and of dev-ab.mjs --completeness on; the rules text changes, so verdicts judged before
// are not reused and scores before and after are not comparable.
export const COMPLETENESS = `
COMPLETE WIRES (owner, 2026-12-07). Every wire must be complete, intelligible and follow the schema; a vague piece of a
wire is not plausible.
- A wire holds a content word (\`concept\`), a \`name\`, a \`text\`, alternatives (\`either\`), the thing it is about
  (\`topic\`) or the whole it is a part of (\`whole\`). A wire that holds only modifiers (only a quantity, a property, a
  relation, a degree, …) or nothing is a fragment: wrong, cause missing. Complete without a head word: an unresolved
  thing (a query wire with criteria, UNRESOLVED THINGS above). A statement or question whose verb is "be" with only a
  place, a time or the things that exist has the head word \`concept="be"\` ("The keys are on the table":
  \`concept="be" tense=present agent=$q1 location=$q2\`; "Are there pros and cons?"); with no head word it is wrong
  (cause missing). \`concept="be"\` and \`concept="amount"\` are standard head words, not invented words.
- An action or a state has its doer and the roles its verb needs: \`agent\` for who does it (a command: assistant;
  the speaker's own wish, plan, promise or doing: user), \`theme\` (or \`topic\`) for what a verb that needs an object
  is done to; a state or a passive has the thing it is said of as \`theme\`. When the clause, another sentence, an
  earlier message or the session says who or what fills a needed role and the wire leaves it out, the wire is wrong
  (cause missing): "I want to learn Spanish": learn has agent=user; "He buys a sandwich to eat": eat has the buyer as
  agent; "The class plans to take a trip": take has the class as agent. A role stays out only when nothing in the text
  or the session fills it (a general statement: "the cost of shipping").
- A pronoun or pointing word left as the content word ("it", "they", "that") is wrong: when the text or the session
  says the thing meant, cause reference; when nothing does, it must be an unresolved thing with criteria (cause form).
- Said or inferred (owner, 2026-12-07): a key named in \`inferred\` on a wire holds values inferred from the context,
  not said in the text ("He buys a sandwich to eat": eat has agent=$he inferred=agent). Such a value is right when the
  text or the session supports it, and is never wrong only because the words do not say it; a value inferred against
  the text is wrong (cause role, or reference). A value that IS said and is marked inferred is wrong (cause form).
- A goal shown with "checker:" lines lists the wires a program found incomplete. Check each one; it is a hint, not a
  verdict (the program may miss a role filled another way).
`

// A complete rules file (judge rules v3, 2026-12-11: judge-rules-v3.md) holds a line "=== HOW TO ANSWER ===": the part
// before it is the whole rules text (its own references and complete wires: nothing is appended), the part after it
// replaces the judge prompt's "HOW TO ANSWER." paragraph (local-wire-judge.mjs, judge-differing.mjs). The hash is that
// of the whole file. A file without the line is read as before (v2 and older: byte-identical prompts and names).
export const ANSWER_MARK = '\n=== HOW TO ANSWER ===\n'

// The default rules of the judge (owner, 2026-12-11): judge rules v3 (judge-rules-v3.md, with the owner's decisions of
// 2026-12-11). v2 and older stay selectable with --rules <file> (V2_RULES_FILE is judge-rules.md beside this file; the
// rules of complete wires are added to it as before). The store and the LLM response cache key by the rules name, so
// verdicts and answers under v2 and v3 never mix.
export const V3_RULES_FILE = join(here, 'judge-rules-v3.md')
export const V2_RULES_FILE = join(here, 'judge-rules.md')
export const DEFAULT_RULES_FILE = V3_RULES_FILE

/** {text, hash, name, answer} of the judge's rules; file: another rules file (default: DEFAULT_RULES_FILE, v3).
 * complete: add the rule of complete wires (COMPLETENESS) to a v2 or older file (a complete file brings its own).
 * answer: null, or the paragraph of a complete file. */
export function judgeRules(file, {complete = false} = {}) {
  const raw = readFileSync(file ? resolve(file) : DEFAULT_RULES_FILE, 'utf8')
  const cut = raw.indexOf(ANSWER_MARK)
  if (cut >= 0) {
    const hash = createHash('sha256').update(raw).digest('hex').slice(0, 12)
    return {text: raw.slice(0, cut + 1), hash, name: 'judge-rules ' + hash, answer: raw.slice(cut + ANSWER_MARK.length).trim()}
  }
  const text = raw + REFERENCES + (complete ? COMPLETENESS : '')
  const hash = createHash('sha256').update(text).digest('hex').slice(0, 12)
  return {text, hash, name: 'judge-rules ' + hash, answer: null}
}
