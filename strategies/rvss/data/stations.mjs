// rvss, the HMM half of the kinds: for every word of a message, the posterior over the 25 stations of the shared
// station model (an unsupervised hidden Markov model learned from raw text). The component lives in lib/stations.mjs
// and its model files in models/stations/ (docs/project/station-model.md); this file only passes it on, so that the
// imports and the scripts that name this path keep working.
//
//   node strategies/rvss/data/stations.mjs [--model <name or path>] <out.jsonl> <in.jsonl[.gz]>...
//   import {stationPosteriors} from './stations.mjs'  -> stationPosteriors(text) = {words, post} (index.mjs)
import {resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
import {writeStations} from '../../../lib/stations.mjs'
export * from '../../../lib/stations.mjs'

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) await writeStations(process.argv.slice(2))
