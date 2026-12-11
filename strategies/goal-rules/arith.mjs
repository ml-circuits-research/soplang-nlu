// Arithmetic operations (switch arithop, 2026-12-10; docs/results/2026-12-10-external-fails): "12 plus 37",
// "92 minus 13", "22 times 7", "8 divided by 2", "1 + 1" are one thing, the operation, with its operands as ordered
// themes: concept="add" theme=12 theme=37. The operator words are function words (a closed class of arithmetic
// connectives and signs), never nouns of particular things. An operator word counts only between two numbers (or
// operations): "three times a week", "a plus side", "the minus sign" stay what they are.
import {numberOf} from '../../lib/goal-words.mjs'

export const OPERATORS = new Map([
  ['plus', 'add'], ['+', 'add'], ['and', null],
  ['minus', 'subtract'], ['-', 'subtract'], ['−', 'subtract'], ['less', null],
  ['times', 'multiply'], ['x', 'multiply'], ['×', 'multiply'], ['*', 'multiply'], ['multiplied by', 'multiply'],
  ['divided by', 'divide'], ['over', null], ['/', 'divide'], ['÷', 'divide'],
])
/** The operation an operator word or sign names, or null ("and", "less", "over" are not operators by themselves). */
export const operationOf = word => OPERATORS.get((word ?? '').toLowerCase().trim().replace(/\s+/gu, ' ')) ?? null

const NUM = String.raw`\d+(?:\.\d+)?`
/** An expression written in one token run: "1 + 1", "3*4", "10 / 2", "7 x 6" -> {operation, operands: [numbers]} or null.
 * One operator kind only (no precedence is guessed). */
export function inlineExpression(text) {
  const t = (text ?? '').trim()
  // an ISO 8601 calendar date ("2020-01-01", "2020-01") is no subtraction (meaning conservation B12, dates.mjs)
  if (/^\d{4}-\d{2}(?:-\d{2})?$/u.test(t)) return null
  const m = new RegExp(String.raw`^(${NUM})\s*([+\-−*×x/÷])\s*(${NUM})((?:\s*[+\-−*×x/÷]\s*${NUM})*)$`, 'u').exec(t)
  if (!m) return null
  const signs = t.match(/[+\-−*×x/÷]/gu)
  if (signs.some(s => s !== m[2])) return null
  const operation = operationOf(m[2])
  return operation ? {operation, operands: t.match(new RegExp(NUM, 'gu')).map(Number)} : null
}
/** A value that can be an operand: a number ({num}), a number word value, or an operation node. */
export const isOperand = v => v?.num !== undefined || v?.word !== undefined && !!numberOf(v.word) && ['numeral', 'cardinal'].includes(numberOf(v.word).kind) || !!v?.node?.operation
