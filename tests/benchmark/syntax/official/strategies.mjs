// The readers the official benchmark can run itself, for tests/benchmark/syntax/run.mjs --strategies: spaCy (the
// active strategy), rVSS (strategies/rvss, model .local-data/rvss/model/current, CPU, station posteriors computed
// per message by strategies/rvss/data/stations.mjs inside index.mjs) and brainVSS (strategies/brainvss, model
// .local-data/brainvss/model/current, CPU, 1-3 readings: greedy first, then the beam's n-best within 1 nat; median about 4 s
// per message on one CPU thread; SOP_NLU_BRAINVSS_READINGS=1 for the greedy reading alone). Any other reader decodes
// elsewhere and hands its outputs to run-official.mjs as files (--from).
export const strategyModules = {
  spacy: ['../../../../strategies/spacy/index.mjs', 'spacy'],
  rvss: ['../../../../strategies/rvss/index.mjs', 'rvss'],
  brainvss: ['../../../../strategies/brainvss/index.mjs', 'brainvss']
}
