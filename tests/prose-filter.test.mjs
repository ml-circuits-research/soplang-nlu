// Unit cases for the non-prose filter of official benchmark v3 (tests/benchmark/syntax/official/prose-filter.mjs).
import test from 'node:test'
import assert from 'node:assert/strict'
import {proseCheck, isProse} from './benchmark/syntax/official/prose-filter.mjs'

const prose = [
  'Write a fairy tale about a princess and a dragon, making sure the word \'replied\' appears at least twice.',
  'Bit confusing that there is no full **code Block** for the codes.',
  'a) Company X, with CEO Amy Williams, reported $30 billion in revenue and a $3 billion profit in 2021.',
  '3- Head of ICT and digital learning.',
  'what would the `main()` function look like?',
  'Write a very angry letter to someone who\'s been trying to convince you that 1+1=3.',
  'When I need to tell you something in English I will do so by putting text inside curly brackets {like this}. My first command is pwd.',
  'Separate your two answers with ******',
  'You are hustleGPT, an entrepreneurial AI.',
  'She didn\'t remembre where is her purse, so I thinks its in the car',
  'Summarise https://en.wikipedia.org/wiki/Raymond_III,_Count_of_Tripoli in three sentences.',
  'That was okay, but you can do **_FAR BETTER_**.',
]
const nonProse = [
  ['#include <iostream>\nusing namespace std;\n//your code goes here', 'code-line'],
  ['self.configure(state="readonly", border_color="orange")', 'identifier'],
  ['"Today\'s Profit",\n  "totalProfit":', 'record'],
  ['\\begin{itemize}\n  \\item The fit athlete lifted the dumbbell slowly.\n\\end{itemize}', 'latex'],
  ['AuthorFirstName\tAuthorLastName\tAuthorNationality\n1\tSofia\tSmith\tCanada\n2\tMaria\tBrown\tBrazil', 'table'],
  ['2023-04-01 12:00:03 worker started\n2023-04-01 12:00:04 worker stopped', 'log'],
  ['"Nhiệm vụ của mẹ là nuôi dạy con cái."', 'script'],
  ['My first request is "衣带渐宽终不悔 为伊消得人憔悴".', 'script'],
  ['Xa1(t) = 5 cos (30 πt) V\nThe two analog signals are converted to digital with a sampling frequency of 50 Hz.', 'math'],
  ['If a = 10, b = 30, and c = 20, what is the value of (a + b) / c?', 'operator'],
  ['B. mechanical -> heat -> chemical', 'operator'],
]

test('prose pieces stay prose', () => {
  for (const t of prose) assert.equal(isProse(t), true, `${t} -> ${proseCheck(t).reasons}`)
})

test('non-prose pieces are marked with their reason', () => {
  for (const [t, reason] of nonProse) {
    const r = proseCheck(t)
    assert.equal(r.prose, false, t)
    assert.ok(r.reasons.includes(reason), `${t} -> ${r.reasons}`)
  }
})
