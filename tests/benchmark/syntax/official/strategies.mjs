// The readers the official benchmark can run itself, for tests/benchmark/syntax/run.mjs --strategies: spaCy (the
// active strategy) and rVSS (strategies/rvss, model .local-data/rvss/model/current, CPU, station posteriors computed
// per message by strategies/rvss/data/stations.mjs inside index.mjs). Any other reader (brainVSS, for example) decodes
// elsewhere and hands its outputs to run-official.mjs as files (--from).
export const strategyModules = {
  spacy: ['../../../../strategies/spacy/index.mjs', 'spacy'],
  rvss: ['../../../../strategies/rvss/index.mjs', 'rvss']
}
