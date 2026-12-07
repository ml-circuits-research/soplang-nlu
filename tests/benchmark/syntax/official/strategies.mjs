// The readers the official benchmark can run itself, for tests/benchmark/syntax/run.mjs --strategies: spaCy (the
// active strategy), rVSS (strategies/rvss, model $SOP_NLU_LOCAL_DATA/rvss/model/current, CPU, station posteriors computed
// per message by strategies/rvss/data/stations.mjs inside index.mjs) and brainVSS (strategies/brainvss, model
// $SOP_NLU_LOCAL_DATA/brainvss/model/current, CPU). run-official.mjs requests up to three brainVSS readings
// for GOAL. Other readers can supply decoded files with --from.
export const strategyModules = {
  spacy: ['../../../../strategies/spacy/index.mjs', 'spacy'],
  rvss: ['../../../../strategies/rvss/index.mjs', 'rvss'],
  brainvss: ['../../../../strategies/brainvss/index.mjs', 'brainvss'],
  combvss: ['../../../../strategies/combvss/index.mjs', 'combvss']
}
