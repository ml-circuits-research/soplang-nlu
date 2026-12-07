// The frequent words of the dataset's texts that the installed lexicon does not know: information for the curators of
// webmeet-dataset/lexicon/, not a failure. A word is known when a table names it (any word=, words=, lemma=, form=,
// text= value), when WordNet's lemma lists or the irregular forms explain it (lib/goal-words.mjs: base forms of verbs and
// nouns, degrees, numbers). Only words written in lower case are counted (names start with a capital), so what is left
// is mostly function words the grammar tables lack, informal spellings and typos.
//   node tools/lexicon-gaps.mjs [--top 40] [--files-per-source 2]
import {readdirSync, readFileSync, statSync} from 'node:fs'
import {join} from 'node:path'
import {SYNTAX_TRAIN} from '../lib/dataset-paths.mjs'
import {readCsv} from '../tests/benchmark/syntax/lib.mjs'
import {LEXICON} from '../lib/lexicon.mjs'
import {lexiconFiles} from './lexicon-sync.mjs'
import {readLexicon} from '../lib/lexicon.mjs'

/** Every word a table of the installed lexicon names. */
export function lexiconWords() {
  const words = new Set()
  for (const rel of lexiconFiles(LEXICON).keys()) {
    if (!rel.endsWith('.sop')) continue
    for (const m of readLexicon(rel).matchAll(/\s(?:word|words|lemma|form|text|opens|verb)="([^"]+)"/gu)) {
      for (const w of m[1].toLowerCase().split(/\s+/u)) if (w) words.add(w)
    }
  }
  return words
}

/** The CSV files read: the first n files of every source folder of syntax/train (sorted, so the sample is fixed). */
export function sampleFiles(perSource = 2) {
  const out = []
  const go = dir => {
    const names = readdirSync(dir).sort()
    const csv = names.filter(n => n.endsWith('.csv'))
    out.push(...csv.slice(0, perSource).map(n => join(dir, n)))
    for (const n of names) if (statSync(join(dir, n)).isDirectory()) go(join(dir, n))
  }
  go(SYNTAX_TRAIN)
  return out
}

/** {texts, words, top: [[word, count], ...]}: the most frequent lower-case words that the lexicon does not know. */
export async function lexiconGaps({top = 40, perSource = 2} = {}) {
  const W = await import('../lib/goal-words.mjs')
  const named = lexiconWords()
  const known = w => named.has(w) || W.knownLemma(w) || W.verbBase(w).verified || W.nounBase(w).verified || !!W.degreeOf(w) || !!W.numberOf(w)
  const knownToken = t => {
    if (!t.includes("'")) return known(t)
    if (named.has(t)) return true
    const [base] = t.split("'")
    return known(base) || (t.endsWith("n't") && known(t.slice(0, -3)))
  }
  const counts = new Map(), verdict = new Map()
  let texts = 0
  for (const file of sampleFiles(perSource)) {
    const [head, ...rows] = readCsv(readFileSync(file, 'utf8')), col = head.indexOf('text')
    for (const text of rows.map(r => r[col]).filter(Boolean)) {
      texts++
      for (const [t] of text.matchAll(/[A-Za-z]+(?:['’][A-Za-z]+)?/gu)) {
        if (t !== t.toLowerCase()) continue
        const w = t.replace(/’/gu, "'")
        if (!verdict.has(w)) verdict.set(w, knownToken(w))
        if (!verdict.get(w)) counts.set(w, (counts.get(w) ?? 0) + 1)
      }
    }
  }
  return {texts, words: verdict.size, top: [...counts].sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1)).slice(0, top)}
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const arg = (name, d) => { const i = process.argv.indexOf('--' + name); return i > 0 ? Number(process.argv[i + 1]) : d }
  const {texts, words, top} = await lexiconGaps({top: arg('top', 40), perSource: arg('files-per-source', 2)})
  console.log(`${texts} texts, ${words} distinct lower-case words; the most frequent the lexicon does not know:`)
  for (const [w, n] of top) console.log(`${String(n).padStart(7)}  ${w}`)
}
