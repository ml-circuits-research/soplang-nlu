// Occurrences are anchored in the message before consulting the label. Word offsets are
// local to the text. A full stop or a comma cannot silently turn two messages into a phrase.
const set = words => new Set(words.split(' '))
const modal = set('can could will would shall should may might must')
const be = set('am is are was were')
const wh = set('what which who whom')
const prep = set('for from with to at in on about by of')
const pronoun = set('something anything everything nothing someone anyone everyone nobody everybody anybody somebody')
const number = /^(?:\d+(?:[.:]\d+)?|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve)$/u
const hour = /^(?:\d{1,2}(?::\d{2})?|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve)$/u
const units = set(
  'seconds minutes hours days weeks months years inches feet meters metres miles kilometers kilometres pixels pounds dollars'
)
const hesitation = /^(?:um+|uh+|uhm|erm|err?|hmm?|ahh?|eh)$/u
const functionWord = set(
  'a an the of and or but so for to from with by in on at about after before as if than that which who what it you me i he we they is was has had did does will would can could'
)
export const cases = {
  'in-place wh after be': 'A direct question is interrogative. An embedded question states and is declarative.',
  'something + following word':
    'The head and membership of a nominal matter. A result or a manner word belongs to the clause.',
  'something + postpositive adjective':
    'A description that identifies the object belongs in its nominal. A separate result or manner belongs to the clause.',
  'indefinite pronoun + else': 'The settled rule puts else in the pronoun nominal as dependent.',
  'let’s go ahead and verb':
    'Both a verb of let with a tied nonfinite clause and discourse with an imperative pass. Conjuncts must be right.',
  'hesitation spelling': 'Discourse holds listener-directed words. Hesitations were settled separately on December 2.',
  'from number to number': 'A relation needs its marker and end. Grammar may leave its start open.',
  'from opposite grades to grade + noun':
    'The settled ordered-range reading allows the second grade as a dependent of the following noun.',
  'hyphenated numeric pair':
    'A range after a noun may depend on it or stand as a tied nominal. It cannot head the preceding noun.',
  'noun + hyphenated numeric pair after determiner':
    'The settled range rule requires a dependent or a tied nominal when a range follows a noun.',
  'row + letter': 'An opening word may also be a verb. Names may be whole or have a head and dependents.',
  'row + number': 'A name or number after a noun may be dependent or a tied nominal. The opening word can also be a verb.',
  'at hour + am/pm':
    'The marked relation must reach the time nominal. The rules allow a multiword name in head or in head and dependent.',
  'bare hour + am/pm nominal':
    'The rules require the head of each nominal and allow multiword names. They do not specify clock heads.',
  'bare clock + zone nominal': 'The rules do not specify which part of a time followed by a zone is head.',
  'at clock + zone': 'A named time can stand whole or in a nominal with head and dependents.',
  'at clock time': 'A preposition is a marker. Its end is the nominal it introduces.',
  'fronted wh with final preposition':
    'A relation must have the right endpoint and marker. A particle may be a clause modifier.',
  'modal + have + participle shape': 'Main verb, auxiliary and negation belong to their clause.',
  'do + pronoun + do': 'The main verb and its auxiliary must be distinguished.',
  'verb + it + particle':
    'A particle after a verb may be a modifier. A preposition that introduces an endpoint is a marker.',
  'who(m) + auxiliary + subject pronoun, final preposition':
    'A stranded marker must end at the fronted nominal when it supplies the missing object.',
  'particle after it at clause end':
    'A particle after the verb is a modifier. A preposition with its own object is a marker.',
  'more/less than + number + unit': 'A measure must be tied to what it measures. Comparison can introduce a relation.',
  'as much as': 'A grading word can be a modifier or a measure. A linking word is a marker.',
  'comparative + than': 'A linking word is a marker. The relation must end at the thing compared.',
  'auxiliary + contracted negation': 'A clause has its own negation. A relation can also carry negation.',
  'neither … nor': 'The conjuncts must be the wires that the conjunction joins.',
  'opening then': 'At the start of a message with nothing to join, then is discourse.',
  'opening and': 'At the start of a message with nothing to join, and is discourse.',
  'opening so': 'At the start of a message with nothing to join, so is discourse.',
  'opening now': 'Initial now may be either discourse or a clause modifier.',
  'number + plural unit':
    'A measure is a nominal. The rules require that a relation be tied to the measure that belongs to it.',
  'one of + determiner': 'The quantity may be dependents of the following nominal or a nominal with an of relation.',
  'later sentence opening with and/then/so':
    'A later connective may be discourse or may coordinate clauses when the words support the link.',
  'later sentence opening with I + predicate':
    'A cross-message link needs a plausible reading. A full stop by itself neither requires nor forbids the link.',
  'opening detached nominal': 'The fragment of an opening nominal may immediately follow it or come last.'
}

export function candidates(text, words, adjectiveOffsets) {
  const w = words.map(x => x.text.toLowerCase().replaceAll('’', "'"))
  const gaps = words.map((x, i) => text.slice(i ? words[i - 1].end : 0, x.start))
  const clear = (a, b) => gaps.slice(a + 1, b + 1).every(g => !g.trim())
  const hits = []
  const hit = (name, i, j = i) => hits.push({name, i, j})
  for (let i = 0; i < w.length; i++) {
    const [x, y, z, v, t] = w.slice(i, i + 5)
    if (i > 0 && /^[.!?]+\s+$/u.test(gaps[i])) {
      if (['and', 'then', 'so'].includes(x)) hit('later sentence opening with and/then/so', i)
      if (x === 'i' && y && clear(i, i + 1)) hit('later sentence opening with I + predicate', i, i + 1)
    }
    if (i === 0 && ['then', 'now', 'and', 'so'].includes(x)) hit('opening ' + x, i)
    if (x === 'from' && number.test(y) && z === 'to' && number.test(v) && clear(i, i + 3))
      hit('from number to number', i, i + 3)
    if (
      x === 'from' &&
      ((y === 'low' && v === 'high') || (y === 'high' && v === 'low')) &&
      z === 'to' &&
      t === 'order' &&
      clear(i, i + 4)
    )
      hit('from opposite grades to grade + noun', i, i + 4)
    if (/^\d+(?::\d\d)?$/u.test(x) && /^\d+(?::\d\d)?$/u.test(y) && /^\s*[-–]\s*$/u.test(gaps[i + 1]))
      hit('hyphenated numeric pair', i, i + 1)
    if (x === 'row' && /^\d+$/u.test(y) && clear(i, i + 1)) hit('row + number', i, i + 1)
    if (x === 'row' && /^[A-Z]$/u.test(words[i + 1]?.text ?? '') && clear(i, i + 1)) hit('row + letter', i, i + 1)
    if (
      i >= 2 &&
      /^(?:the|a|an|my|your|our|this|that)$/u.test(w[i - 2]) &&
      /^[a-z]+$/u.test(w[i - 1]) &&
      /^\d{1,2}$/u.test(x) &&
      /^\d{1,2}$/u.test(y) &&
      clear(i - 2, i) &&
      /^[-–]$/u.test(gaps[i + 1]) &&
      !/[-–]/u.test(gaps[i + 2] ?? '')
    )
      hit('noun + hyphenated numeric pair after determiner', i - 1, i + 1)
    if (x === 'at' && /^\d{1,2}:\d\d$/u.test(y) && /^(?:utc|gmt|[ecmp][sd]t)$/u.test(z) && clear(i, i + 2))
      hit('at clock + zone', i, i + 2)
    if (hour.test(x) && ['am', 'pm'].includes(y) && clear(i, i + 1)) hit('bare hour + am/pm nominal', i, i + 1)
    if (/^\d{1,2}:\d\d$/u.test(x) && /^(?:utc|gmt|[ecmp][sd]t)$/u.test(y) && clear(i, i + 1))
      hit('bare clock + zone nominal', i, i + 1)
    if (x === 'at' && hour.test(y) && ['am', 'pm'].includes(z) && clear(i, i + 2)) hit('at hour + am/pm', i, i + 2)
    else if (x === 'at' && /^\d{1,2}:\d\d$/u.test(y) && clear(i, i + 1)) hit('at clock time', i, i + 1)
    if (be.has(x) && i > 0 && ['which', 'what'].includes(y) && clear(i, i + 1)) hit('in-place wh after be', i, i + 1)
    if (
      x === 'something' &&
      y &&
      y !== 'else' &&
      !functionWord.has(y) &&
      clear(i, i + 1) &&
      (!z || functionWord.has(z) || /[,;.!?]/u.test(gaps[i + 2]))
    )
      hit('something + following word', i, i + 1)
    if (x === 'something' && adjectiveOffsets?.includes(words[i].start) && clear(i, i + 1))
      hit('something + postpositive adjective', i, i + 1)
    if (
      i === 0 &&
      ['who', 'whom'].includes(x) &&
      (modal.has(y) || ['does', 'did', 'do'].includes(y)) &&
      ['he', 'she', 'we', 'you', 'they', 'i'].includes(z) &&
      ['for', 'with', 'from', 'to', 'about'].includes(w.at(-1)) &&
      w.length >= 5 &&
      clear(i, w.length - 1)
    )
      hit('who(m) + auxiliary + subject pronoun, final preposition', i, w.length - 1)
    if (
      y === 'it' &&
      ['up', 'down', 'off', 'on', 'out', 'over', 'back'].includes(z) &&
      clear(i, i + 2) &&
      (!v || /[.!?;]/u.test(gaps[i + 3]))
    )
      hit('particle after it at clause end', i, i + 2)
    if (['more', 'less'].includes(x) && y === 'than' && number.test(z) && units.has(v) && clear(i, i + 3))
      hit('more/less than + number + unit', i, i + 3)
    if (pronoun.has(x) && y === 'else' && clear(i, i + 1)) hit('indefinite pronoun + else', i, i + 1)
    if (x === 'let' && ["'s", 'us'].includes(y) && z === 'go' && v === 'ahead' && t === 'and' && w[i + 5] && clear(i, i + 5))
      hit('let’s go ahead and verb', i, i + 5)
    if (hesitation.test(x)) hit('hesitation spelling', i)
    if (i === 0 && wh.has(x) && w.length > 2 && prep.has(w.at(-1)) && !gaps.slice(1).some(g => /[.!?;]/u.test(g)))
      hit('fronted wh with final preposition', i, w.length - 1)
    if (
      modal.has(x) &&
      y === 'have' &&
      z &&
      /(?:ed|en|^been|^done|^gone|^got|^had|^met|^put|^sent|^lost)$/u.test(z) &&
      clear(i, i + 2)
    )
      hit('modal + have + participle shape', i, i + 2)
    if (
      ['do', 'does', 'did'].includes(x) &&
      ['i', 'you', 'we', 'they', 'he', 'she', 'it'].includes(y) &&
      z === 'do' &&
      clear(i, i + 2)
    )
      hit('do + pronoun + do', i, i + 2)
    if (y === 'it' && ['up', 'down', 'off', 'on', 'out', 'over', 'back'].includes(z) && clear(i, i + 2))
      hit('verb + it + particle', i, i + 2)
    if (x === 'as' && y === 'much') {
      const k = w.indexOf('as', i + 2)
      if (k >= 0 && k <= i + 5 && clear(i, k)) hit('as much as', i, k)
    }
    if (
      (x === 'more' || x === 'less' || x === 'better' || x === 'worse' || x.endsWith('er')) &&
      y === 'than' &&
      clear(i, i + 1)
    )
      hit('comparative + than', i, i + 1)
    if (y === "n't" && !gaps[i + 1]) hit('auxiliary + contracted negation', i, i + 1)
    if (x === 'neither') {
      const k = w.indexOf('nor', i + 1)
      if (k > i && clear(i, k)) hit('neither … nor', i, k)
    }
    if (number.test(x) && units.has(y) && clear(i, i + 1)) hit('number + plural unit', i, i + 1)
    if (
      x === 'one' &&
      y === 'of' &&
      ['the', 'my', 'your', 'our', 'his', 'her', 'their', 'these', 'those'].includes(z) &&
      clear(i, i + 2)
    )
      hit('one of + determiner', i, i + 2)
  }
  if (gaps.slice(1).some(g => /[,!.?]/u.test(g))) hit('opening detached nominal', 0)
  return hits
}
