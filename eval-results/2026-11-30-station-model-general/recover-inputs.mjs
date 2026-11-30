// Recovers, line by line, the text behind every line of a stations JSONL (lib/stations.mjs output: {key, post}), so
// the same texts can be given to another station model and the key sets match.
//   node --max-old-space-size=8000 recover-inputs.mjs <old stations.jsonl> <out inputs.jsonl> <candidate files or folders>...
// Candidates: every `text` of every .jsonl / .jsonl.gz found (folders are walked; moves-* files are skipped, they hold
// the texts of the sets beside them). A line is recovered when a candidate text has the line's key (lib/syntax.mjs
// wordsOf) AND the old model's posteriors for it are exactly the line's `post` (the model the old file was written
// with: webmeet-2026-11-27 unless --model says otherwise). The output holds one {text} per old line, in the old order;
// lines with no candidate are listed in <out>.missing.json. A summary goes to stdout. Several old lines with the same key
// and the same post get distinct texts where there are enough (see below).
import {createReadStream, createWriteStream, readdirSync, statSync, writeFileSync} from 'node:fs'
import {createInterface} from 'node:readline'
import {createGunzip} from 'node:zlib'
import {join, resolve} from 'node:path'
const root = '/home/salboaie/work/sopworlds/soplang-nlu/'
const {openStations} = await import(root + 'lib/stations.mjs')
const {wordsOf} = await import(root + 'lib/syntax.mjs')
const argv = process.argv.slice(2)
let modelName = 'webmeet-2026-11-27'
const at = argv.indexOf('--model'); if (at >= 0) { modelName = argv[at + 1]; argv.splice(at, 2) }
const [oldFile, outFile, ...sources] = argv
const model = openStations(modelName)
const lines = async function* (file) {
  const s = createReadStream(file)
  for await (const line of createInterface({input: file.endsWith('.gz') ? s.pipe(createGunzip()) : s, crlfDelay: Infinity})) if (line) yield line
}
const old = []
const byKey = new Map()
for await (const line of lines(resolve(oldFile))) {
  const {key, post} = JSON.parse(line)
  const i = old.length; old.push({key, post: JSON.stringify(post)})
  ;(byKey.get(key) ?? byKey.set(key, []).get(key)).push(i)
}
const files = path => statSync(path).isDirectory() ? readdirSync(path).sort().flatMap(name => files(join(path, name))) : /\.jsonl(\.gz)?$/.test(path) && !/\/moves-[^/]*$/.test(path) ? [path] : []
const candidateFiles = sources.flatMap(source => files(resolve(source)))
const seen = new Set(), found = new Map() // key -> [{text, post}]
const fileHits = {}
let texts = 0
for (const file of candidateFiles) {
  let hits = 0
  for await (const line of lines(file)) {
    let text
    try { text = JSON.parse(line).text } catch { continue }
    if (typeof text !== 'string' || seen.has(text)) continue
    seen.add(text); texts++
    const key = wordsOf(text).map(w => w.text).join('\u0001')
    if (!byKey.has(key)) continue
    const post = JSON.stringify(model.stationPosteriors(text).post)
    ;(found.get(key) ?? found.set(key, []).get(key)).push({text, post})
    hits++
  }
  fileHits[file.replace(root, '')] = hits
}
const out = createWriteStream(resolve(outFile))
const missing = [], ambiguous = []
let recovered = 0, keyOnly = 0, reused = 0
for (const [i, {key, post}] of old.entries()) {
  const options = found.get(key) ?? []
  const exact = options.filter(o => o.post === post)
  if (exact.length) {
    recovered++
    if (new Set(exact.map(o => o.text)).size > 1) ambiguous.push({line: i + 1, texts: exact.map(o => o.text).slice(0, 3)})
    // several texts give this key and this post (they differ only in marks or spaces, which the old model reads the
    // same): one text per line, in the order the candidates were found; a text is used again only when none is left
    const pick = exact.find(o => !o.used) ?? (reused++, exact[0])
    pick.used = true
    out.write(JSON.stringify({text: pick.text}) + '\n')
  } else {
    missing.push({line: i + 1, key: key.split('\u0001').join(' '), candidates: options.map(o => o.text).slice(0, 3)})
    if (options.length) keyOnly++
  }
}
out.end()
writeFileSync(resolve(outFile) + '.missing.json', JSON.stringify({missing, ambiguous: ambiguous.slice(0, 50), ambiguousCount: ambiguous.length}, null, 1) + '\n')
console.log(JSON.stringify({oldFile, oldLines: old.length, distinctKeys: byKey.size, model: model.name, candidateFiles: candidateFiles.length, candidateTexts: texts,
  recovered, missing: missing.length, missingWithKeyOnly: keyOnly, sameKeyAndPostFromSeveralTexts: ambiguous.length, textUsedOnTwoLines: reused, fileHits}, null, 1))
