import {createAnalysisValidator} from './check-analysis.mjs'
import {analyseSegments} from './segmented-reader.mjs'
import {sourceOrder} from './source-order.mjs'
import {preserveLiterals} from './literal-spans.mjs'
import {validateSyntax} from './syntax.mjs'

// The strategy owns every reading. The adapter does not infer a missing one.
async function openReader({strategy, schemaPaths, includeSourceOrder=false, ...configuration}, budget) {
  // A strategy that writes the `syntax` schema is checked by this package alone: no knowledge
  // repository is read. It returns one circuit for a message, and a circuit that fails the check
  // is never returned as a candidate. An engine that declares maxReadings (brainvss: 1-3 readings, best first) may
  // return that many circuits; each is checked the same way.
  if (strategy.schema === 'syntax') {
    const engine = await strategy.open(configuration)
    return {
      async propose(text) {
        if (typeof text !== 'string' || !text.trim()) return {engine: strategy.name, schema: 'syntax', text: typeof text === 'string' ? text : null, candidates: [], rejected: [], error: 'Expected a nonempty text string.'}
        const result = await analyseSegments(engine, text, Math.min(engine.maxReadings ?? 1, budget))
        // the syntacticSegmenter's semantic-goal hints of the parts read (strategies/brainvss takeHints), when the engine gives them
        const hints = engine.takeHints?.() ?? []
        const checked = (result.analyses ?? []).slice(0, engine.maxReadings ?? 1).map(candidate => ({...candidate, check: validateSyntax(text, candidate.sop)}))
        const candidates = checked.filter(candidate => candidate.check.valid).slice(0, budget).map(candidate => preserveLiterals(text, candidate))
        if (includeSourceOrder) for (const candidate of candidates) candidate.sourceOrder=sourceOrder(text,candidate)
        return {engine: strategy.name, schema: 'syntax', text, candidates, candidateCount: candidates.length,
          rejected: checked.filter(candidate => !candidate.check.valid),
          error: candidates.length ? null : result.error ?? (checked.length ? 'The circuit failed the syntax check.' : 'The strategy returned no circuit.'),
          ...(hints.length ? {hints} : {})}
      },
      close: () => engine.close?.()
    }
  }
  const knowledgeDir = configuration.knowledgeDir ?? process.env.SOP_KNOWLEDGE_DIR
  const validate = knowledgeDir ? await createAnalysisValidator({knowledgeDir, schemaPaths}) : undefined
  const engine = await strategy.open(configuration)
  return {
    async propose(text) {
      if (typeof text !== 'string' || !text.trim()) {
        return {engine: strategy.name, text: typeof text === 'string' ? text : null,
          candidates: [], unresolved: [], error: 'Expected a nonempty text string.'}
      }
      const result = engine.analyse ? await engine.analyse(text) : await engine.propose(text)
      if (!Array.isArray(result.analyses)) {
        if (!Array.isArray(result.candidates) || result.candidates.length <= budget) return result
        const candidates = result.candidates.slice(0, budget)
        return {...result, candidates,
          ...('candidateCount' in result && {candidateCount: candidates.length}),
          ...('multipleInterpretations' in result && {multipleInterpretations: candidates.length > 1})}
      }
      const {analyses, analysisDiagnostics, engine: name, ...prior} = result
      const checked = analyses.map(candidate => validate
        ? {...candidate, check: validate(text, candidate.sop)}
        : candidate)
      const candidates = checked.filter(candidate => candidate.check?.valid !== false).slice(0,budget)
      const rejected = checked.filter(candidate => candidate.check?.valid === false)
      return {engine: name ?? strategy.name, text, candidates, candidateCount: candidates.length,
        multipleInterpretations: candidates.length > 1,
        rejected, analysisDiagnostics, error: candidates.length ? null : analysisDiagnostics?.error ?? prior.error ?? null,
        ...(prior.candidates ? {legacy: prior} : {})}
    },
    close: () => engine.close()
  }
}


export async function createReader({maxReadings = 1,...options}) {
  if (maxReadings !== 1 && maxReadings !== 2) throw RangeError('maxReadings must be 1 or 2.')
  const defaultBudget = options.strategy.schema === 'syntax' ? options.strategy.defaultReadings ?? 1 : maxReadings
  const budget = Number(options.readings ?? defaultBudget)
  if (![1, 2, 3].includes(budget)) throw RangeError('readings must be 1, 2 or 3.')
  return openReader(options, budget)
}

// Selector providers retain the candidate domain used when fitting the ranker.
// This internal entry point is not exposed by the package.
export async function createProviderReader(options,budget) {
  if (!Number.isSafeInteger(budget) || budget < 1) throw RangeError('Expected a positive provider reading budget.')
  return openReader(options,budget)
}
