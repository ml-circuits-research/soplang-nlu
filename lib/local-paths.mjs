// Where this checkout keeps what is not in git: the one place that names these folders (the Python and shell
// equivalents, lib/local_paths.py and tools/local-paths.sh, follow the same rules).
//
//   LOCAL_DATA  SOP_NLU_LOCAL_DATA, default <workspace>/local-data/soplang-nlu: the installed models (brainvss/model/current,
//               rvss/model/current, ...), the installed lexicon (lexicon/, written by `npm run lexicon:sync`), training
//               records, caches and logs. Outside the repository so that git never carries them.
//   RUNS        SOP_NLU_RUNS, default <workspace>/runs/soplang-nlu/eval-results: one folder per measurement run (the
//               packets, readings, verdicts and logs). The light record of each run (README.md, results.md, results.json)
//               is copied into docs/results/ by tools/results-record.mjs and is what the documentation links to.
//
// <workspace> is the folder that holds this checkout (and webmeet-dataset beside it).
import {join, resolve} from 'node:path'

export const PACKAGE_ROOT = resolve(import.meta.dirname, '..')
export const WORKSPACE = resolve(PACKAGE_ROOT, '..')
/** The local data folder (models, lexicon, records, caches): SOP_NLU_LOCAL_DATA, else <workspace>/local-data/soplang-nlu. */
export const LOCAL_DATA = resolve(process.env.SOP_NLU_LOCAL_DATA || join(WORKSPACE, 'local-data', 'soplang-nlu'))
/** The folder of measurement runs: SOP_NLU_RUNS, else <workspace>/runs/soplang-nlu/eval-results. */
export const RUNS = resolve(process.env.SOP_NLU_RUNS || join(WORKSPACE, 'runs', 'soplang-nlu', 'eval-results'))
/** The light record of the runs in git (README.md, results.md, results.json of each run). */
export const RESULTS_RECORD = join(PACKAGE_ROOT, 'docs', 'results')
/** A path inside the local data folder. */
export const localData = (...parts) => join(LOCAL_DATA, ...parts)
/** A path inside the runs folder. */
export const runs = (...parts) => join(RUNS, ...parts)
/** The installed lexicon (generated from webmeet-dataset/lexicon by `npm run lexicon:sync`). */
export const LEXICON = localData('lexicon')
