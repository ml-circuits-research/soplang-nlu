// Marks a text piece as non-prose: code, formulas, markup, tables, logs, data records or another script.
// Owner decision 2026-12-05: the reader target (>95%, toward 99%) is measured on normal text; non-prose is out of scope.
// The filter looks only at shape: punctuation, symbols, letter case inside a token, digits, line layout and the script
// of the letters. It names no content word. Light markup inside a sentence (a **bold** span, a list label such as
// "a)" or "3-", a heading line, an inline `code span`, a link) leaves a piece prose; broken grammar, run-ons and typos
// stay prose.
//
//   import {proseCheck, isProse} from './prose-filter.mjs'
//   proseCheck(text) -> {prose: boolean, reasons: string[], density: number}
//
// Before the checks: links are removed, an inline code span `...` becomes one word, emphasis marks around words
// (*, **, _, __) and a heading prefix "# " are removed, and a run of one repeated symbol ("******", "<<") counts once.
//
// Strong signals (one is enough):
//   latex       a backslash command such as \item, \textbf
//   code-line   a line that ends in ";" or "{" and holds "=" or a call "name(", a fenced line ```, or a line that starts
//               with "#include", "//", "/*", "<?", a tag "<x>"/"</x>", or a lone brace
//   record      a quoted key followed by a colon ("key":) as in JSON
//   table       two lines with two or more "|" each, or two lines with two or more tab-separated cells
//   log         a line that starts with a time stamp hh:mm:ss or a date followed by a time stamp
//   script      more than 30% of the letters, or of the words, carry a letter outside basic Latin and Latin-1
//               (another script, or a language written with stacked marks such as Vietnamese)
//   symbols     more than 6% of the non-space characters are code symbols = * # | < > [ ] \ _ ^ ~ + (at least 3)
// Weak signals (non-prose when two different ones are present, or one in a piece of 12 words or fewer, or one with a
// symbol density above 4%):
//   operator    "==", "!=", "<=", ">=", "=>", "->", "::", "&&", "||", "+=" or a "=" between two operands
//   identifier  a token in snake_case, lowerCamelCase with 3+ lower-case letters before the hump and a lower-case letter after it, or a call shape
//               "name(...)" whose name has 2+ characters and holds "." or "_", or whose parentheses are empty or hold
//               "=", "," or "_"
//   brace       a pair of braces {...}
//   math        a Greek letter or a math sign (≤ ≥ × ÷ √ ∑ ∫ ± ∞ ≠ ≈), a function shape "f(x) =", or a power "x^2"
const CODE_SYMBOLS = /[=*#|<>[\]\\_^~+]/gu

const words = t => t.split(/\s+/u).filter(Boolean).length

function normalise(text) {
  return String(text ?? '')
    .replace(/\b(?:https?:\/\/|www\.)\S+/gu, ' link ')
    .replace(/(?<!`)`[^`\n]+`(?!`)/gu, ' span ')
    .replace(/(^|[\s("'“])[*_]{1,3}(?=[\p{L}\p{N}])/gu, '$1')
    .replace(/(?<=[\p{L}\p{N}.!?])[*_]{1,3}(?=$|[\s.,;:!?)"'”])/gu, '')
    .replace(/^[ \t]*#{1,6}[ \t]+/gmu, '')
}

export function proseCheck(text) {
  const t = normalise(text)
  const strong = new Set(), weak = new Set()
  const lines = t.split(/\r?\n/u)
  if (/\\[A-Za-z]{2,}/u.test(t)) strong.add('latex')
  for (const line of lines) {
    const l = line.trim()
    if (!l) continue
    if (/[;{]$/u.test(l) && /=|[A-Za-z_]\(/u.test(l)) strong.add('code-line')
    if (/^(```|#include|\/\/|\/\*|<\?|<\/?[A-Za-z][\w-]*[ >/]|[{}]$)/u.test(l)) strong.add('code-line')
    if (/^\[?(\d{4}[-/.]\d{1,2}[-/.]\d{1,2}[ T,]+)?\d{1,2}:\d{2}:\d{2}/u.test(l)) strong.add('log')
  }
  if (/"[^"\s]{1,40}"\s*:/u.test(t)) strong.add('record')
  if (lines.filter(l => (l.match(/\|/gu) ?? []).length >= 2).length >= 2) strong.add('table')
  if (lines.filter(l => (l.match(/\t/gu) ?? []).length >= 2).length >= 2) strong.add('table')
  const letters = t.match(/\p{L}/gu) ?? []
  const foreign = letters.filter(c => !/[A-Za-zÀ-ÖØ-öø-ÿ]/u.test(c)).length
  const lettered = t.split(/\s+/u).filter(w => /\p{L}/u.test(w))
  const foreignWords = lettered.filter(w => /[^\P{L}A-Za-zÀ-ÖØ-öø-ÿ]/u.test(w)).length
  if ((letters.length >= 4 && foreign / letters.length > 0.3) || (lettered.length >= 3 && foreignWords / lettered.length > 0.3)) strong.add('script')
  const chars = t.replace(/\s/gu, '').length
  const symbols = (t.replace(/([=*#|<>[\]\\_^~+])\1+/gu, '$1').match(CODE_SYMBOLS) ?? []).length
  const density = chars ? symbols / chars : 0
  if (symbols >= 3 && density > 0.06) strong.add('symbols')

  if (/==|!=|<=|>=|=>|->|::|&&|\|\||\+=/u.test(t) || /[\w)\]]\s*=\s*[\w(\-−'"“$]/u.test(t)) weak.add('operator')
  if (/\{[^{}\n]*\}/u.test(t)) weak.add('brace')
  if (/[\u0370-\u03FF≤≥×÷√∑∫±∞≠≈]/u.test(t) || /\b[A-Za-z]{1,3}\d*\([a-z0-9]{1,3}\)\s*=/u.test(t) || /\b\d*[a-z]\^\d/u.test(t)) weak.add('math')
  for (const tok of t.split(/\s+/u)) {
    const w = tok.replace(/^[^\w\\]+|[^\w)]+$/gu, '')
    if (/^[A-Za-z]+_[A-Za-z0-9_]+$/u.test(w) || /[a-z]_[a-z]/u.test(w)) weak.add('identifier')
    else if (/^[a-z]{3,}[A-Z][a-z][A-Za-z]*$/u.test(w)) weak.add('identifier')
    else {
      const call = w.match(/([A-Za-z_][\w.]*[\w])\(([^()]*)\)/u)
      if (call && (/[._]/u.test(call[1]) || /^$|[=,_]/u.test(call[2]))) weak.add('identifier')
    }
  }
  const reasons = [...strong]
  if (weak.size >= 2 || (weak.size && (words(t) <= 12 || density > 0.04))) reasons.push(...weak)
  return {prose: reasons.length === 0, reasons, density: Number(density.toFixed(3))}
}

export const isProse = text => proseCheck(text).prose
