// qa-formaliser: a syntax reader that asks a language model a series of small pointed questions (clauses, noun
// phrases, coordination, ties) and assembles the circuit in code. See README.md in this folder.
//
// Library use (slow: four model calls per text; for annotation, run.mjs batches many texts per call):
//   import {createReader} from 'soplang-nlu'
//   import {qaFormaliser} from 'soplang-nlu/strategies/qa-formaliser'
//   const reader = await createReader({strategy: qaFormaliser, models: ['agy:gemini-4-hydrogen-low']})
// Configuration: models (engines of tests/benchmark/llm-call.mjs; several = answers combined by vote), cacheDir
// (default $SOP_NLU_LOCAL_DATA/qa-formaliser/cache, or SOP_NLU_QA_CACHE), budget (dollars for priced routes).
import {join} from 'node:path'
import {formalise} from './formalise.mjs'
import {DEFAULT_MODEL} from './lib.mjs'
import {LOCAL_DATA} from '../../lib/local-paths.mjs'

export const qaFormaliser = {
  name: 'qa-formaliser',
  schema: 'syntax',
  async open({models = [process.env.SOP_NLU_QA_MODEL ?? DEFAULT_MODEL], cacheDir = process.env.SOP_NLU_QA_CACHE ?? join(LOCAL_DATA, 'qa-formaliser/cache'), budget = 5} = {}) {
    return {
      async analyse(text) {
        const [r] = await formalise([text], {cacheDir, models, budget, width: 1})
        return {analyses: r.sop ? [{sop: r.sop, problems: r.problems, agreement: r.agreement}] : [], error: r.sop ? null : 'no circuit: ' + JSON.stringify(r.problems)}
      },
      close() {},
    }
  },
}
