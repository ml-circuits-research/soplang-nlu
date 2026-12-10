# Portable NLU

The portable ES module runs the installed brainVSS c24 reader, rVSS VSA reader and semantic-goal rules in modern browsers. The build reuses the research tokenization, syntax replay, validation, segmentation, selector and goal rules. JavaScript performs inference using typed arrays and the original weights. Serve the files over HTTPS or localhost to make Web Crypto available.

## Build

Use Node.js 22.15 or later. The build reads the installed English lexicon and checkpoints from `SOP_NLU_LOCAL_DATA` or the workspace's `local-data/soplang-nlu`. Checkpoint conversion uses a local Python environment with PyTorch and NumPy. Set `SOP_PORTABLE_PYTHON` to select it.

```sh
npm ci --prefix portableLib
npm run build --prefix portableLib
npm test --prefix portableLib
```

Serve these files from the same directory:

| File | Contents |
| --- | --- |
| `soplang-nlu.mjs` | Browser entry point |
| `soplang-nlu-assets.zip` | Schemas, lexicon, station model and learned selector coefficients |
| `brainvss.zip` | BrainVSS weights and contextual segmenter |
| `rvss.zip` | rVSS weights and contextual segmenter |
| `goal-heads.zip` | Default noun-kind and time-kind heads and their segmenter encoder |

The module loads the shared assets on import. Each reader loads its weights when opened. The goal session loads its neural heads on its first text. Run `npm run build --prefix portableLib -- --bundle-only` to rebuild the module and shared assets while reusing the converted checkpoint archives.

`SOP_NLU_BRAINVSS_MODEL`, `SOP_NLU_RVSS_MODEL` and the supported `SOP_GOAL_*` switches can be set during the build. The model converters support the architecture of the installed checkpoints. To include the optional role and implicit heads, build with `SOP_GOAL_ROLEHINT=on` and `SOP_GOAL_IMPLICIT=on` respectively. The default build uses the same goal heads and rules as the reference configuration.

## Browser API

```js
import {brainvss, createReader, createGoalSession, goalRules} from './soplang-nlu.mjs'

const reader = await createReader({strategy: brainvss, readings: 3})
const session = await createGoalSession({strategy: goalRules, reader})
try {
  const {candidates} = await reader.propose('Who wrote Hamlet?')
  console.log(candidates.map(candidate => candidate.sop))
  const {goals, error} = await session.send({role: 'request', text: 'Who wrote Hamlet?'})
  console.log(goals, error)
} finally {
  await session.close()
  await reader.close()
}
```

Pass `strategy: rvss` to select rVSS. `modelURL` for brainVSS, `modelUrl` for rVSS and `goalModelURL` for the goal session accept URLs or preloaded archive bytes. Wrap calls in a Web Worker when the page should remain responsive during inference.

## Verification

The parity suite compares browser and native brainVSS syntax circuits and beam diagnostics, rVSS nodes and beam hypotheses, and semantic-goal output and validation on 26 seed rows. It reports the native and portable median brainVSS inference times on identical messages.
