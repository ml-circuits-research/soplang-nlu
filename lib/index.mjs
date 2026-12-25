export {createReader} from './reader.mjs'
export {compareAlternatives} from './compare-alternatives.mjs'
export {createAnalysisValidator} from './check-analysis.mjs'
// Schemas and the generic circuit checker (docs/reference/namespaces.md).
export {loadSchema, checkCircuit, checkSchema} from './schema.mjs'
export {validateSyntax, writeCircuit, parseCircuit, wordsOf, coreOf, schema as syntaxSchema} from './syntax.mjs'
// The semantic-goal layer (docs/semantic-goal/README.md): a session with roles, the checker and the rules baseline.
export {createGoalSession, messagesOf, goalsOf} from './goal-session.mjs'
export {validateGoals, checkForm, goalCore, parseGoalCircuit, goalSchema} from './semantic-goal.mjs'
export {goalRules} from '../strategies/goal-rules/index.mjs'
// Word detail beside the syntax: the kind of a grammar word, numbers and base forms (docs/reference/library.md).
export {wordDetail, detailOf} from './word-detail.mjs'
