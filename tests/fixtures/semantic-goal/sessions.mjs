// Small invented sessions for the session rules of goal-rules (step 3): an answer fills the open question, a correction
// replaces a value, an agreement attaches to the last proposal, a fragment re-uses the last goal, profile and
// preference are carried forward, and the entity registry keeps one id per thing across turns. The texts are
// placeholders, written by hand; their syntax (spaCy, CPU) is in session-syntax.sop, written by read-session-syntax.mjs.
import {readFileSync} from 'node:fs'
import {readSyntaxBlocks} from './seed.mjs'

export const sessions = {
  answer: [{role: 'request', text: 'Find me a flight to Rome.'}, {role: 'response', text: 'Which day do you want to fly?'}, {role: 'request', text: 'Tuesday.'}],
  answerYes: [{role: 'request', text: 'Book the hotel near the station.'}, {role: 'response', text: 'Do you want breakfast?'}, {role: 'request', text: 'No.'}],
  correction: [{role: 'request', text: 'Book a table for two on Monday.'}, {role: 'request', text: 'No, I meant Tuesday.'}],
  agreement: [{role: 'request', text: 'Plan a trip to Rome.'}, {role: 'response', text: 'Rome is lovely in spring. Should I look for flights in May?'}, {role: 'request', text: 'Sounds good.'}],
  continuation: [{role: 'request', text: 'What is the weather in Paris today?'}, {role: 'request', text: 'And for tomorrow?'}],
  continuationPlain: [{role: 'request', text: 'Draw a blue car.'}, {role: 'request', text: 'And a red one.'}],
  carried: [{role: 'request', text: 'I am vegetarian.'}, {role: 'request', text: 'I prefer quiet places.'}, {role: 'request', text: 'Suggest a restaurant in Rome.'}],
  registry: [{role: 'request', text: 'My sister Anna lives in Rome.'}, {role: 'request', text: 'She said that the villain was angry.'}, {role: 'request', text: 'What does she do there?'}],
  outside: [{role: 'request', text: 'Write a short poem about the sea.'}, {role: 'request', text: 'I love it. Make it longer.'}],
  okRequest: [{role: 'request', text: 'Explain how vaccines work.'}, {role: 'request', text: 'Ok, how long does immunity last?'}],
  // Rule fixes after the first official run (2026-12-07): connectives, frequency adverbs and silent runs.
  connectives: [{role: 'request', text: 'However, she rarely visits her parents. For instance, she skipped the party.'}],
  linking: [{role: 'request', text: 'Give me ideas for integrating the app with a tour. Write some of the code. Write a report on how people with allergies react.'}],
  innerTypes: [{role: 'request', text: 'Write a poem about the day you met your best friend. If he bought 20 apples, how many apples did he buy?'}],
  limitInMain: [{role: 'request', text: 'Write me a song of at most 10 lines. Use at most 5 rhymes.'}],
  formatRule: [{role: 'request', text: 'Write three slogans for a bakery. Do not use the word bread. Write each slogan in one line.'}]
}
export const sessionSyntax = () => readSyntaxBlocks(readFileSync(new URL('./session-syntax.sop', import.meta.url), 'utf8'))
