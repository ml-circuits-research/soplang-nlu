import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import test from 'node:test'
import * as node from '../lib/index.mjs'
import {brainvss as referenceBrain} from '../strategies/brainvss/index.mjs'
import {closeNounKind} from '../strategies/goal-rules/nounkind.mjs'
import {seedRows, stubReader} from '../tests/fixtures/semantic-goal/seed.mjs'

const binary = name => readFile(new URL('./dist/' + name, import.meta.url))
const fetchRemote = globalThis.fetch
globalThis.fetch = async (url, options) => url.protocol === 'file:' && url.pathname.endsWith('/soplang-nlu-assets.zip') ?
  new Response(await readFile(url)) : fetchRemote(url, options)
let browser
try {
  browser = await import('./dist/soplang-nlu.mjs')
} finally {
  globalThis.fetch = fetchRemote
}

test('bundled semantic-goal rules and default neural annotations match Node on the seed circuits', async () => {
  const goalModelURL = await binary('goal-heads.zip')
  try {
    for (const {context, input, goals} of seedRows()) {
      const reference = await node.goalsOf({context, input, strategy: node.goalRules, reader: stubReader()})
      const portable = await browser.goalsOf({context, input, strategy: browser.goalRules, reader: stubReader(), goalModelURL})
      assert.deepEqual(portable, reference, input)
      assert.deepEqual(browser.validateGoals({context, input, goals}), node.validateGoals({context, input, goals}), input)
    }
  } finally { closeNounKind() }
})

const inputs = [
  'Turn on the light.',
  'Did you see the dog or the cat?',
  'Tom picked up the book and read it.',
  'I went to the store, but they had no milk.',
  'Please explain how neural networks learn.',
]

test('browser brainVSS circuits and scores match the native greedy and beam reader', async t => {
  const [native, portable] = await Promise.all([
    referenceBrain.open({readings: 3}),
    browser.brainvss.open({readings: 3, modelURL: await binary('brainvss.zip')})
  ])
  t.after(async () => Promise.all([native.close(), portable.close()]))
  const timings = []
  for (const input of inputs) {
    const started = performance.now(), expected = await native.analyse(input)
    const nativeMs = performance.now() - started
    const portableStarted = performance.now(), actual = await portable.analyse(input)
    timings.push({native: nativeMs, portable: performance.now() - portableStarted})
    assert.equal(expected.error, undefined, input)
    assert.deepEqual(actual.analyses, expected.analyses, input)
    assert.equal(actual.analysisDiagnostics.greedyLogp, expected.analysisDiagnostics.greedyLogp, input)
    assert.equal(actual.analysisDiagnostics.nbest, expected.analysisDiagnostics.nbest, input)
  }
  const median = key => timings.map(timing => timing[key]).sort((a, b) => a - b)[Math.floor(timings.length / 2)]
  t.diagnostic('Median wall time, same five messages: ' + Math.round(median('native')) + ' ms native and ' +
    Math.round(median('portable')) + ' ms portable')
})
