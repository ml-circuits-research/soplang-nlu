// The words the goal-rules strategy reads. Closed classes only: pronouns, determiners, prepositions, conjunctions,
// auxiliaries, question words and three very common verbs. No noun, adjective or particular thing is named.
const set = text => new Set(text.split(' '))

/** "I" and "you" always mean the user and the assistant: never bound, never an antecedent. */
export const FIRST_SECOND = set('i me my mine myself we us our ours ourselves you your yours yourself yourselves')
/** Pronouns that stand for a person, and pronouns that stand for a thing. */
export const PERSONAL = set('he him his himself she her hers herself')
export const NEUTER = set('it its itself this that')
export const POSSESSIVE = set('my your his her its our their')
export const DEMONSTRATIVE = set('this that these those')
/** Determiners and possessive pronouns: they open a nominal but do not describe the thing. */
export const DETERMINER = set('the a an this that these those my your his her its our their some any each every all no')
/** Question words; why, how and which ask for a reason, a method, an amount or a choice: something worked out. */
export const QUESTION = set('what who whom whose which where when why how')
export const WORKED_OUT = set('why how which')
/** Words that head a nominal but refer to nothing that a pronoun could take up. */
export const NOT_REFERRING = set('there here')
/** A question with "you" and one of these auxiliaries is a request ("Can you fix it?"). */
export const MODAL = set('can could would will')
/** A request to show stored information is a query, not a task. */
export const SHOW = set('show list tell')
/** Function-word sequences that make an instruction a constraint: a limit, or a scope over later requests. */
export const LIMIT = [['at', 'most'], ['at', 'least'], ['no', 'more', 'than'], ['fewer', 'than'], ['less', 'than'],
  ['more', 'than'], ['exactly'], ['only']]
export const SCOPE = [['from', 'now', 'on'], ['always'], ['never']]
/** Cardinal numbers written as words or digits. */
export const CARDINAL = /^(?:\d+(?:[.,]\d+)?|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|twenty|thirty|forty|fifty|hundred|thousand)$/iu
/** Other function words that may start a sentence with a capital letter; a capitalised head that is none of these
 * is taken for a name. */
export const FUNCTION = set('the a an this that these those some any each every all no what which who there here')
