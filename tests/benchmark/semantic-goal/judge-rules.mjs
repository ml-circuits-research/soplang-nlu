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

/** {text, hash, name} of the judge's rules; file: another text of judge-rules.md (default: the one beside this file). */
export function judgeRules(file) {
  const text = readFileSync(file ? resolve(file) : join(here, 'judge-rules.md'), 'utf8') + REFERENCES
  const hash = createHash('sha256').update(text).digest('hex').slice(0, 12)
  return {text, hash, name: 'judge-rules ' + hash}
}
