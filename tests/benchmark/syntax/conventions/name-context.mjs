import {readFileSync} from 'node:fs'
import {join} from 'node:path'
import {specifics, specificNames} from './probe-specific.mjs'

export const taggedName = 'Two-word proper name with matching entity boundaries'
export function loadNames(dir, split) {
  const file = join(dir, split + '-names.jsonl')
  return new Map(
    readFileSync(file, 'utf8')
      .trim()
      .split('\n')
      .filter(Boolean)
      .map((line) => {
        const {text, spans} = JSON.parse(line)
        return [text, new Set(spans.map(([a, b]) => a + '-' + b))]
      })
  )
}
export function nameFeatures(text, g, names, emit) {
  const spans = names.get(text)
  if (!spans) return
  for (let i = 1; i < g.words.length; i++) {
    const a = g.tokens[i - 1],
      b = g.tokens[i]
    if (
      a.wire !== b.wire ||
      a.wire.type !== 'syntax.nominal' ||
      !spans.has(g.words[i - 1].start + '-' + g.words[i].end) ||
      a.wire.slots.some((s) => s.span[0] < i - 1 || s.span[1] > i)
    )
      continue
    emit(taggedName, i, a.s === b.s ? 'one head span' : a.key + ' + ' + b.key)
  }
}
export function subtypes(text, g, emit) {
  specifics(text, g, (n, i, form) => {
    if (n === specificNames.date)
      emit(n + ' | ' + (/(?:st|nd|rd|th)$/iu.test(g.words[i].text) ? 'ordinal' : 'cardinal'), i, form)
    if (n === specificNames.named) {
      const quote =
        /["“]\s*$/u.test(text.slice(g.words[i - 2]?.end ?? 0, g.words[i - 1].start)) &&
        /^\s*["”]/u.test(text.slice(g.words[i].end, g.words[i + 1]?.start))
      emit(n + ' | ' + (quote ? 'quoted' : 'naming verb'), i, form)
    }
  })
}
