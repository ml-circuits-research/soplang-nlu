// The station model as a shared component (lib/stations.mjs, models/stations/): the default model writes what the
// installed readers were trained with; a model is chosen by name; an unknown name is an error, never a silent default.
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {spawnSync} from 'node:child_process'
import {existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {fileURLToPath} from 'node:url'
import {test} from 'node:test'
import * as door from '../lib/stations.mjs'
import * as rvssDoor from '../strategies/rvss/data/stations.mjs'

const repo = fileURLToPath(new URL('..', import.meta.url))
const fixture = name => readFileSync(new URL(`./fixtures/stations/${name}.jsonl`, import.meta.url), 'utf8').split('\n').filter(Boolean).map(line => JSON.parse(line))
const sha256 = file => createHash('sha256').update(readFileSync(file)).digest('hex')
// the tests of the default model hold when no other model is asked for through the environment
const defaultChosen = !process.env.SOP_STATIONS || process.env.SOP_STATIONS === door.DEFAULT_STATION_MODEL

test('the default model is webmeet-2026-11-27 and writes the recorded posteriors', {skip: !defaultChosen}, () => {
  assert.equal(door.DEFAULT_STATION_MODEL, 'webmeet-2026-11-27')
  assert.equal(door.STATION_MODEL, 'webmeet-2026-11-27')
  assert.equal(door.STATIONS.length, 25)
  for (const {text, key, post} of fixture('webmeet-2026-11-27')) {
    const r = door.stationPosteriors(text)
    assert.equal(r.words.join('\u0001'), key)
    assert.deepEqual(r.post, post)
  }
})

test('every model file is the one its manifest records', () => {
  const names = door.stationModelNames()
  assert.ok(names.includes('webmeet-2026-11-27'))
  for (const name of names) {
    const manifest = JSON.parse(readFileSync(join(door.STATION_MODELS_DIR, name, 'manifest.json'), 'utf8'))
    assert.equal(manifest.name, name)
    assert.equal(sha256(join(door.STATION_MODELS_DIR, name, 'model.json')), manifest.sha256, `${name}: model.json changed; a changed model takes a new name`)
  }
})

test('a model is chosen by name or by path, and each has its own posteriors', () => {
  const installed = door.openStations('webmeet-2026-11-27')
  for (const {text, post} of fixture('webmeet-2026-11-27')) assert.deepEqual(installed.stationPosteriors(text).post, post)
  const byPath = door.openStations(join(door.STATION_MODELS_DIR, 'webmeet-2026-11-27', 'model.json'))
  assert.deepEqual(byPath.STATIONS, installed.STATIONS)
  const name = 'general-2026-11-30'
  if (!existsSync(join(door.STATION_MODELS_DIR, name, 'model.json'))) return
  const general = door.openStations(name)
  assert.deepEqual(general.STATIONS, installed.STATIONS)
  assert.ok(general.symbols > installed.symbols)
  for (const {text, key, post} of fixture(name)) {
    const r = general.stationPosteriors(text)
    assert.equal(r.words.join('\u0001'), key)
    assert.deepEqual(r.post, post)
  }
  // a word of everyday assistant requests that the WebMeet text never showed
  const kind = (model, word) => model.tokenKinds(`play the ${word} again`).find(token => token.word === word).kind
  assert.equal(kind(installed, 'song'), 'unknown')
  assert.equal(kind(general, 'song'), 'known')
})

test('an unknown model fails loudly: by name, by option and by environment variable', () => {
  assert.throws(() => door.openStations('no-such-model'), /station model "no-such-model" not found/)
  assert.throws(() => door.openStations('models/stations/no-such-model/model.json'), /not found/)
  const dir = mkdtempSync(join(tmpdir(), 'stations-test-'))
  try {
    const input = join(dir, 'in.jsonl'), out = join(dir, 'out.jsonl')
    const rows = fixture('webmeet-2026-11-27')
    writeFileSync(input, rows.map(({text}) => JSON.stringify({text}) + '\n').join(''))
    const run = (script, args, env = {}) => spawnSync(process.execPath, [join(repo, script), ...args], {encoding: 'utf8', env: {...process.env, SOP_STATIONS: '', ...env}})
    const byEnv = run('lib/stations.mjs', [out, input], {SOP_STATIONS: 'no-such-model'})
    assert.notEqual(byEnv.status, 0); assert.match(byEnv.stderr, /station model "no-such-model" not found/)
    const byOption = run('lib/stations.mjs', ['--model', 'no-such-model', out, input])
    assert.notEqual(byOption.status, 0); assert.match(byOption.stderr, /station model "no-such-model" not found/)
    // the command line of both paths writes the same file, the recorded one
    const expected = rows.map(({key, post}) => JSON.stringify({key, post}) + '\n').join('')
    for (const script of ['lib/stations.mjs', 'strategies/rvss/data/stations.mjs']) {
      const done = run(script, [out, input])
      assert.equal(done.status, 0, done.stderr)
      assert.equal(readFileSync(out, 'utf8'), expected)
      assert.deepEqual(Object.keys(JSON.parse(done.stdout)), ['stations', 'texts', 'words', 'wordsWithoutStation'])
    }
  } finally { rmSync(dir, {recursive: true, force: true}) }
})

test('strategies/rvss/data/stations.mjs passes the shared component on', () => {
  assert.equal(rvssDoor.stationPosteriors, door.stationPosteriors)
  assert.equal(rvssDoor.STATIONS, door.STATIONS)
})

test('no reader strategy reaches into strategies/hmm-rules', () => {
  const found = spawnSync('grep', ['-rnE', '--include=*.mjs', '--include=*.js', '--include=*.py', '--include=*.sh',
    "(import|from|require|join\\(|open\\().*strategies/hmm-rules/|hmm-rules/(src|model)/", 'strategies/rvss', 'strategies/brainvss'], {cwd: repo, encoding: 'utf8'})
  const lines = found.stdout.split('\n').filter(line => line && !/^[^:]+:\d+:\s*(\/\/|#|\*)/.test(line))
  assert.deepEqual(lines, [])
})
