// The installed lexicon: the English word tables the semantic-goal rules and checker read (grammar words, linking
// words, auxiliaries, verb frames, irregular forms). The source of truth is webmeet-dataset/lexicon/; `npm run
// lexicon:sync` (tools/lexicon-sync.mjs) copies it into the local data folder, beside the installed models
// (SOP_NLU_LOCAL_DATA/lexicon/, lib/local-paths.mjs). The Git snapshot is used if no local copy exists.
import {existsSync, readFileSync} from 'node:fs'
import {join} from 'node:path'
import {sharedPath} from './release.mjs'
import {LEXICON} from './local-paths.mjs'

export {LEXICON}
/** A path inside the installed lexicon, e.g. lexiconPath('en.goal', 'words.sop'). */
export const lexiconPath = (...parts) => join(LEXICON, ...parts)
/** The text of a file of the installed lexicon; a clear error when the lexicon is not installed. */
export function readLexicon(...parts) {
  const file = join(sharedPath('lexicon'), ...parts)
  if (!existsSync(file)) {
    throw Error(`soplang-nlu: the installed lexicon has no ${parts.join('/')} (${file}). Install it with ` +
      '`npm run lexicon:sync` (copies webmeet-dataset/lexicon into SOP_NLU_LOCAL_DATA/lexicon); see docs/models/README.md.')
  }
  return readFileSync(file, 'utf8')
}
