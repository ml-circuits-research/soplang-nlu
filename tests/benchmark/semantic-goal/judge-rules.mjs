// The text of the wire judge's rules (local-wire-judge.mjs): judge-rules.md, or another file given, followed by the
// settled cases on references. Its name in the store of judged circuits is "judge-rules <first 12 hex of its SHA-256>",
// so a verdict is only reused under the same rules (judge-rules c0e2561f51ee: the twenty types, 2026-12-07;
// judge-rules 4391197806dc: the six types of step 1).
import {createHash} from 'node:crypto'
import {readFileSync} from 'node:fs'
import {dirname, join, resolve} from 'node:path'
import {fileURLToPath} from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))
export const REF_RULES = 'reference-probe v1'
const REFERENCES = `
References not found in the text (owner, 2026-12-06): a pronoun or "the X"/"this X"/"your X" whose thing is not in the
shown messages (an earlier reply the row does not hold, the situation, the world) is written as an undecided reference,
a query wire for the word itself (\`@q1 semantic-goal.query concept="suggestion" possessor=assistant\`; "it" alone:
\`concept="it"\`). It is never bound to some other thing of the text by guess. Binding it to a wrong thing is an error
(cause reference). A role whose word is left out is filled only when the context names the thing clearly.
`

// Complete wires (owner, 2026-12-07; docs/semantic-goal/form.md, "Complete wires"). Added to the rules of the official
// benchmark (run-official.mjs) and of dev-ab.mjs --completeness on; the rules text changes, so verdicts judged before
// are not reused and scores before and after are not comparable.
export const COMPLETENESS = `
COMPLETE WIRES (owner, 2026-12-07). Every wire must be complete, intelligible and follow the schema; a vague piece of a
wire is not plausible.
- A wire holds a content word (\`concept\`), a \`name\`, a \`text\`, alternatives (\`either\`), the thing it is about
  (\`topic\`) or the whole it is a part of (\`whole\`). A wire that holds only modifiers (only a quantity, a property, a
  relation, a degree, …) or nothing is a fragment: wrong, cause missing. Two forms of the design stay complete: the
  assistant's unseen reply written \`possessor=assistant\` (settled case 24), and a statement or question whose verb is
  "be" with only a place, a time or the things that exist ("The book is on the table", "Are there pros and cons?").
- An action or a state has its doer and the roles its verb needs: \`agent\` for who does it (a command: assistant;
  the speaker's own wish, plan, promise or doing: user), \`theme\` (or \`topic\`) for what a verb that needs an object
  is done to; a state or a passive has the thing it is said of as \`theme\`. When the clause, another sentence, an
  earlier message or the session says who or what fills a needed role and the wire leaves it out, the wire is wrong
  (cause missing): "I want to learn Spanish": learn has agent=user; "He buys a sandwich to eat": eat has the buyer as
  agent; "The class plans to take a trip": take has the class as agent. A role stays out only when nothing in the text
  or the session fills it (a general statement: "the cost of shipping").
- A pronoun or pointing word left as the content word ("it", "they", "that") is right only when nothing in the shown
  text or the session is the thing meant; otherwise it is wrong (cause reference).
- Said or inferred (owner, 2026-12-07): a key named in \`inferred\` on a wire holds values inferred from the context,
  not said in the text ("He buys a sandwich to eat": eat has agent=$he inferred=agent). Such a value is right when the
  text or the session supports it, and is never wrong only because the words do not say it; a value inferred against
  the text is wrong (cause role, or reference). A value that IS said and is marked inferred is wrong (cause form).
- A goal shown with "checker:" lines lists the wires a program found incomplete. Check each one; it is a hint, not a
  verdict (the program may miss a role filled another way).
`

/** {text, hash, name} of the judge's rules; file: another text of judge-rules.md (default: the one beside this file).
 * complete: add the rule of complete wires (COMPLETENESS). */
export function judgeRules(file, {complete = false} = {}) {
  const text = readFileSync(file ? resolve(file) : join(here, 'judge-rules.md'), 'utf8') + REFERENCES + (complete ? COMPLETENESS : '')
  const hash = createHash('sha256').update(text).digest('hex').slice(0, 12)
  return {text, hash, name: 'judge-rules ' + hash}
}
