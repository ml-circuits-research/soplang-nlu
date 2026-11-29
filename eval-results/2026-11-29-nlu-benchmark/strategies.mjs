// The readers of this run, for tests/benchmark/syntax/run.mjs --strategies: spaCy (the active strategy) and rVSS
// (strategies/rvss, model .local-data/rvss/model/current = vsa2k2hmm-a19b, CPU, station posteriors computed per message
// by strategies/rvss/data/stations.mjs inside index.mjs).
export const strategyModules = {
  spacy: ['../../strategies/spacy/index.mjs', 'spacy'],
  rvss: ['../../strategies/rvss/index.mjs', 'rvss']
}
