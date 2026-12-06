// combvss: brainVSS + rVSS with the ensemble chooser (owner decision 2026-12-06: one of the four supported strategies,
// the most accurate; brainVSS alone stays strategies/brainvss, rVSS alone strategies/rvss).
// A thin wrapper: it opens the brainVSS strategy with the ensemble chooser on. brainVSS decodes its pool (greedy + beam,
// first-reading selector), an rVSS worker reads the same text with its beam of 4, and <brainVSS model>/first-reading-ens.json
// (eval-results/2026-12-06-ensemble-c22) picks the single reading among all of them. Long and short piece cuts as brainVSS.
// No model files of its own: the installed brainVSS folder (.local-data/brainvss/model/current, SOP_NLU_BRAINVSS_MODEL)
// and the installed rVSS folder (.local-data/rvss/model/current, SOP_NLU_RVSS_MODEL; Python SOP_NLU_RVSS_PYTHON).
// Options are brainVSS's (strategies/brainvss/index.mjs) plus rvssModel, rvssPython; `ensemble` cannot be turned off
// here and `beam` must stay above 1.
import {brainvss} from '../brainvss/index.mjs'

export const combvss = {
  name: 'combvss',
  schema: 'syntax',
  get defaultReadings() { return brainvss.defaultReadings },
  async open(options = {}) {
    const beam = Number(options.beam ?? process.env.SOP_NLU_BRAINVSS_BEAM ?? 8)
    if (!(beam > 1)) throw RangeError('combvss: the ensemble chooser needs beam > 1')
    return brainvss.open({...options, beam, ensemble: '1', projector: 'combvss'})
  }
}
export default combvss
