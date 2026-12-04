// Copy the English irregular forms and number words of the knowledge repository into this package, so that the
// semantic-goal layer (lib/goal-words.mjs) can take base forms without reading another repository at run time.
//   node worlds/en.forms/import.mjs [path to sop-knowledge-worlds]   (default: ../sop-knowledge-worlds beside this package)
// Sources (licences in their files, kept on every line as core.source):
//   docs/worlds/w.lang.en/shards/irregular-forms.sop          CC0-1.0, written in that repository and PSys2's hand-over
//   docs/worlds/w.lang.en/shards/irregular-forms-wordnet.sop  WordNet 3.1 noun exceptions (WordNet licence: ../en.valency/LICENSE)
//   docs/worlds/w.lang.en/shards/number-words.sop             CC0-1.0
import {readFileSync, writeFileSync} from 'node:fs'
import {join} from 'node:path'
import {fileURLToPath} from 'node:url'

const here = fileURLToPath(new URL('.', import.meta.url))
const root = process.argv[2] ?? join(here, '../../../sop-knowledge-worlds')
const shards = join(root, 'docs/worlds/w.lang.en/shards')
const attr = (line, key) => new RegExp(`\\s${key}=("(?:[^"\\\\]|\\\\.)*"|\\S+)`, 'u').exec(line)?.[1]
const word = raw => raw?.startsWith('"') ? JSON.parse(raw) : raw
const lines = ['# English irregular forms and number words, copied from sop-knowledge-worlds by import.mjs beside this file. Do not edit:',
  '# run the importer again. en.forms.irregular: a form whose base form (lemma) no regular ending gives; cell says which form',
  '# it is (num=pl, vform=past, past_participle, third, ing, degree=comparative, superlative); variant=yes marks a form that',
  '# is read but not written. en.forms.number: a number word and its value; kind is cardinal, ordinal, times, multiple,',
  '# group or fraction. core.source names the source of each fact.', '']
let n = 0
for (const file of ['irregular-forms.sop', 'irregular-forms-wordnet.sop']) {
  for (const line of readFileSync(join(shards, file), 'utf8').split('\n')) {
    if (!/^@\S+ w\.lang\.en\.irregular_form /u.test(line)) continue
    const cell = attr(line, 'num') ? 'num=' + attr(line, 'num') : attr(line, 'vform') ? 'vform=' + attr(line, 'vform') : 'degree=' + attr(line, 'degree')
    lines.push(`@en.forms.f${++n} en.forms.irregular lemma=${JSON.stringify(word(attr(line, 'lemma')))} form=${JSON.stringify(word(attr(line, 'form')))} ${cell}` +
      (attr(line, 'variant') === 'yes' ? ' variant=yes' : '') + ` core.source=${attr(line, 'core.source')}`)
  }
}
let m = 0
const seen = new Set()
for (const line of readFileSync(join(shards, 'number-words.sop'), 'utf8').split('\n')) {
  if (!/^@\S+ w\.lang\.en\.number /u.test(line)) continue
  const text = word(attr(line, 'text')), kind = attr(line, 'kind'), value = attr(line, 'value')
  if (seen.has(text + kind)) continue
  seen.add(text + kind)
  lines.push(`@en.forms.n${++m} en.forms.number text=${JSON.stringify(text)} value=${value} kind=${kind} core.source=${attr(line, 'core.source')}`)
}
writeFileSync(join(here, 'forms.sop'), lines.join('\n') + '\n')
console.log(`${n} irregular forms, ${m} number words`)
