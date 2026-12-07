// combvss: brainVSS + rVSS with the ensemble chooser (owner decision 2026-12-06: one of the four supported strategies,
// the most accurate; brainVSS alone stays strategies/brainvss, rVSS alone strategies/rvss).
// A thin wrapper: it opens the brainVSS strategy with the ensemble chooser on. brainVSS decodes its pool (greedy + beam,
// first-reading selector), an rVSS worker reads the same text with its beam of 4, and <brainVSS model>/first-reading-ens.json
// (docs/results/2026-12-06-ensemble-c22) picks the single reading among all of them. Long and short piece cuts as brainVSS.
// Its brainVSS model is chosen separately from brainVSS alone (2026-12-07: each strategy installs the model that is best
// for it): SOP_NLU_COMBVSS_MODEL, else SOP_NLU_BRAINVSS_MODEL (evaluation runs), else $SOP_NLU_LOCAL_DATA/brainvss/model/combvss-current when that link exists, else the brainVSS
// installed folder ($SOP_NLU_LOCAL_DATA/brainvss/model/current, SOP_NLU_BRAINVSS_MODEL); and the installed rVSS folder ($SOP_NLU_LOCAL_DATA/rvss/model/current, SOP_NLU_RVSS_MODEL; Python SOP_NLU_RVSS_PYTHON).
// Options are brainVSS's (strategies/brainvss/index.mjs) plus rvssModel, rvssPython; `ensemble` cannot be turned off
// here and `beam` must stay above 1.
import {existsSync} from 'node:fs'
import {fileURLToPath} from 'node:url'
import {brainvss} from '../brainvss/index.mjs'
import {join} from 'node:path'
import {LOCAL_DATA} from '../../lib/local-paths.mjs'

export const combvssModel = join(LOCAL_DATA, 'brainvss/model/combvss-current')

export const combvss = {
  name: 'combvss',
  schema: 'syntax',
  get defaultReadings() { return brainvss.defaultReadings },
  async open(options = {}) {
    const beam = Number(options.beam ?? process.env.SOP_NLU_BRAINVSS_BEAM ?? 8)
    if (!(beam > 1)) throw RangeError('combvss: the ensemble chooser needs beam > 1')
    const modelPath = options.modelPath ?? process.env.SOP_NLU_COMBVSS_MODEL ?? process.env.SOP_NLU_BRAINVSS_MODEL ?? (existsSync(combvssModel) ? combvssModel : undefined)
    return brainvss.open({...options, ...(modelPath ? {modelPath} : {}), beam, ensemble: '1', projector: 'combvss'})
  }
}
export default combvss
