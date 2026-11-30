// Compares two stations JSONL files written from the same inputs by two station models (lib/stations.mjs output),
// and counts the words each model does not know.
//   node --max-old-space-size=8000 compare-stations.mjs <inputs.jsonl> <old stations.jsonl> <old model> <new stations.jsonl> <new model>
// Key sets: the set of `key` of both files, and their difference both ways.
// Changed station: per word of every line (the lines are matched by key; a key on several lines: the last line, as
// the readers load it), the most probable station of the old post against the new one.
// Unknown words: openStations(model).tokenKinds(text) for every distinct text of the inputs; the HMM's tokens of kind
// known, stem or unknown are the words (marks and forms, i.e. punctuation, numbers, dates, clock times, codes, are not);
// unknown = read only through a class for unseen words.
import {createReadStream} from 'node:fs'
import {createInterface} from 'node:readline'
import {resolve} from 'node:path'
const root = '/home/salboaie/work/sopworlds/soplang-nlu/'
const {openStations} = await import(root + 'lib/stations.mjs')
const [inputs, oldFile, oldModel, newFile, newModel] = process.argv.slice(2)
const lines = async function* (file) { for await (const line of createInterface({input: createReadStream(resolve(file)), crlfDelay: Infinity})) if (line) yield line }
const load = async file => { const map = new Map(); let n = 0; for await (const line of lines(file)) { const o = JSON.parse(line); map.set(o.key, o.post); n++ } return {map, lines: n} }
const A = await load(oldFile), B = await load(newFile)
const onlyOld = [...A.map.keys()].filter(k => !B.map.has(k)), onlyNew = [...B.map.keys()].filter(k => !A.map.has(k))
const top = post => { let best = -1, p = -1; for (const [j, v] of post) if (v > p) { p = v; best = j } return best }
let words = 0, changed = 0, lengthMismatch = 0, emptyOld = 0, emptyNew = 0
const moves = new Map()
const oldModelObj = openStations(oldModel), newModelObj = openStations(newModel)
for (const [key, postA] of A.map) {
  const postB = B.map.get(key)
  if (!postB) continue
  if (postA.length !== postB.length) { lengthMismatch++; continue }
  for (let i = 0; i < postA.length; i++) {
    words++
    if (!postA[i].length) emptyOld++
    if (!postB[i].length) emptyNew++
    const a = top(postA[i]), b = top(postB[i])
    if (a !== b) { changed++; const m = `${oldModelObj.STATIONS[a] ?? 'none'} -> ${newModelObj.STATIONS[b] ?? 'none'}`; moves.set(m, (moves.get(m) ?? 0) + 1) }
  }
}
const seen = new Set()
const kinds = {[oldModel]: {known: 0, stem: 0, unknown: 0, mark: 0, form: 0, messagesWithUnknown: 0}, [newModel]: {known: 0, stem: 0, unknown: 0, mark: 0, form: 0, messagesWithUnknown: 0}}
for await (const line of lines(inputs)) {
  const {text} = JSON.parse(line)
  if (seen.has(text)) continue
  seen.add(text)
  for (const [name, model] of [[oldModel, oldModelObj], [newModel, newModelObj]]) {
    let unknown = 0
    for (const {kind} of model.tokenKinds(text)) { kinds[name][kind]++; if (kind === 'unknown') unknown++ }
    if (unknown) kinds[name].messagesWithUnknown++
  }
}
const pct = (a, b) => b ? Math.round(1000 * a / b) / 10 : null
const unknownShare = Object.fromEntries(Object.entries(kinds).map(([name, k]) => {
  const w = k.known + k.stem + k.unknown
  return [name, {words: w, known: k.known, stem: k.stem, unknown: k.unknown, unknownPct: pct(k.unknown, w), stemPct: pct(k.stem, w), messages: seen.size, messagesWithUnknown: k.messagesWithUnknown, messagesWithUnknownPct: pct(k.messagesWithUnknown, seen.size)}]
}))
console.log(JSON.stringify({inputs, old: {file: oldFile, model: oldModel, lines: A.lines, keys: A.map.size}, new: {file: newFile, model: newModel, lines: B.lines, keys: B.map.size},
  keySetsEqual: !onlyOld.length && !onlyNew.length, keysOnlyInOld: onlyOld.length, keysOnlyInNew: onlyNew.length, examplesOnlyOld: onlyOld.slice(0, 5), examplesOnlyNew: onlyNew.slice(0, 5),
  wordsCompared: words, wordsWithChangedTopStation: changed, changedPct: pct(changed, words), lengthMismatch, wordsWithoutStationOld: emptyOld, wordsWithoutStationNew: emptyNew,
  topChanges: [...moves].sort((a, b) => b[1] - a[1]).slice(0, 15).map(([m, n]) => `${m}: ${n}`), unknownWords: unknownShare}, null, 1))
