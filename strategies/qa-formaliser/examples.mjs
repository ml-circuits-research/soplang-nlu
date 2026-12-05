// The worked examples of the question-answer formaliser. Each example is a full answer to every question, written
// once: the prompts render each example's input with the same code that renders a real text, and its expected answer
// from these fields, so the examples and the questions can never disagree. The sentences are invented; none comes
// from a dataset. `node strategies/qa-formaliser/self-test.mjs` assembles every example into a circuit and checks it.
//
// Word numbers count from 1 over the words of lib/syntax.mjs wordsOf (punctuation is no word; "n't" and "'s" are words).
// clauses: C = a clause with a verb; F = a part with no verb. nps: noun phrases {words, head}. coords: {word, joins}.
// ties: the answer to the tie question, one per item (w<n> = a free word, N/K/C/F = a wire).
// wrong: lines "WRONG: ... RIGHT: ..." shown under the example in the question they belong to.
export const EXAMPLES = [
  {
    text: 'Could you please send me the file that I attached yesterday?',
    clauses: [{verb: 4, aux: [1], form: 'interrogative'}, {verb: 10, form: 'declarative'}],
    discourse: [3],
    nps: [{words: [2], head: 2}, {words: [5], head: 5}, {words: [6, 7], head: 7}, {words: [9], head: 9}],
    ties: {w3: 'discourse of=C1', N1: 'subject of=C1', N2: 'complement of=C1', N3: 'complement of=C1', w8: 'marker from=N3 to=C2',
      N4: 'subject of=C2', C2: 'after marker', w11: 'modifier of=C2', C1: 'main'},
    wrong: {
      clauses: ['WRONG: C1 verb=1 (a helping verb is never the verb when a main verb follows). RIGHT: C1 verb=4 aux=1'],
      nps: ['WRONG: N words=6,7,8 head=7 ("that" opens the clause "that I attached"; it is a linking word, not part of the noun phrase)'],
      ties: ['WRONG: w8 modifier of=C2 ("that" links "the file" to the clause that describes it). RIGHT: w8 marker from=N3 to=C2'],
    },
  },
  {
    text: "I don't want to lose the photos stored on my old phone.",
    clauses: [{verb: 4, aux: [2], neg: [3], form: 'declarative'}, {verb: 6, form: 'nonfinite'}, {verb: 9, form: 'nonfinite'}],
    nps: [{words: [1], head: 1}, {words: [7, 8], head: 8}, {words: [11, 12, 13], head: 13}],
    ties: {N1: 'subject of=C1', w5: 'marker from=C1 to=C2', C2: 'after marker', N2: 'complement of=C2', C3: 'tie from=N2',
      w10: 'marker from=C3 to=N3', N3: 'after marker', C1: 'main'},
    wrong: {
      clauses: ['WRONG: C2 verb=6 form=imperative (a verb after "to" is nonfinite). WRONG: no clause for "stored" (a participle with its own phrase is a clause)'],
      ties: ['WRONG: C3 main ("stored on my old phone" describes "the photos": it is tied to N2)'],
    },
  },
  {
    text: 'Thanks! The second chart is too dark.',
    clauses: [{first: 1, last: 1}, {verb: 5, form: 'declarative'}],
    discourse: [1],
    nps: [{words: [2, 3, 4], head: 4}],
    ties: {w1: 'discourse of=F1', N1: 'subject of=C1', w6: 'modifier of=C1', w7: 'modifier of=C1', F1: 'main', C1: 'main'},
    wrong: {
      nps: ['WRONG: N words=2,3,4,6,7 head=4 (an adjective after "is" describes through the verb; it is no part of the noun phrase)'],
    },
  },
  {
    text: 'Explain how the engine works and why it was built',
    clauses: [{verb: 1, form: 'imperative'}, {verb: 5, form: 'declarative'}, {verb: 10, aux: [9], form: 'declarative'}],
    nps: [{words: [3, 4], head: 4}, {words: [8], head: 8}],
    coords: [{word: [6], joins: ['C2', 'C3']}],
    ties: {w2: 'modifier of=C2', N1: 'subject of=C2', w7: 'modifier of=C3', N2: 'subject of=C3', C2: 'member', C3: 'member', K1: 'tie from=C1', C1: 'main'},
    wrong: {
      clauses: ['WRONG: C2 verb=5 form=interrogative ("how the engine works" inside another clause states; it is declarative)'],
      coords: ['WRONG: K1 word=6 joins=C1,C3 ("and" joins the two clauses that open with "how" and "why")'],
    },
  },
  {
    text: 'What is the capital of Peru',
    clauses: [{verb: 2, form: 'interrogative'}],
    nps: [{words: [1], head: 1}, {words: [3, 4], head: 4}, {words: [6], head: 6}],
    ties: {N1: 'complement of=C1', N2: 'subject of=C1', w5: 'marker from=N2 to=N3', N3: 'after marker', C1: 'main'},
    wrong: {
      nps: ['WRONG: N words=3,4,5,6 head=4 (a noun phrase never holds "of": "the capital" and "Peru" are two noun phrases)'],
      ties: ['WRONG: w5 marker from=C1 to=N3 ("of" after a noun phrase starts at that noun phrase)'],
    },
  },
  {
    text: 'Weekly report for the sales team',
    clauses: [{first: 1, last: 6}],
    nps: [{words: [1, 2], head: 2}, {words: [4, 5, 6], head: 6}],
    ties: {N1: 'complement of=F1', w3: 'marker from=N1 to=N2', N2: 'after marker', F1: 'main'},
    wrong: {
      clauses: ['WRONG: C1 verb=2 form=imperative ("report" is a noun here; the text has no verb)'],
      nps: ['WRONG: N words=4,5,6 head=5 (the head is the last noun: "team")'],
    },
  },
  {
    text: 'Make the list shorter and add a title with my name',
    clauses: [{verb: 1, form: 'imperative'}, {verb: 6, form: 'imperative'}],
    nps: [{words: [2, 3], head: 3}, {words: [7, 8], head: 8}, {words: [10, 11], head: 11}],
    coords: [{word: [5], joins: ['C1', 'C2']}],
    ties: {N1: 'complement of=C1', w4: 'modifier of=C1', N2: 'complement of=C2', w9: 'marker from=N2 to=N3', N3: 'after marker',
      C1: 'member', C2: 'member', K1: 'main'},
    wrong: {
      clauses: ['WRONG: C2 verb=4 ("shorter" is an adjective, not a verb)'],
      ties: ['WRONG: w4 dependent of=N1 (a word after the noun phrase that says how it should become is a modifier of the clause)'],
    },
  },
  {
    text: "Let me know if Anna's answer is wrong",
    clauses: [{verb: 1, form: 'imperative'}, {verb: 3, form: 'nonfinite'}, {verb: 8, form: 'declarative'}],
    nps: [{words: [2], head: 2}, {words: [5], head: 5}, {words: [7], head: 7}],
    ties: {N1: 'complement of=C1', C2: 'tie from=C1', w4: 'marker from=C2 to=C3', w6: 'marker from=N3 to=N2', N2: 'after marker',
      N3: 'subject of=C3', w9: 'modifier of=C3', C1: 'main', C3: 'after marker'},
    wrong: {
      nps: ['WRONG: N words=5,6,7 head=7 ("\'s" is a linking word: "Anna" and "answer" are two noun phrases)'],
      ties: ['WRONG: w6 marker from=N2 to=N3 (for "\'s" the start is the thing owned and the end is the owner: from=N3 to=N2)'],
    },
  },
  {
    text: 'She bought apples, pears and a cake for the party.',
    clauses: [{verb: 2, form: 'declarative'}],
    nps: [{words: [1], head: 1}, {words: [3], head: 3}, {words: [4], head: 4}, {words: [6, 7], head: 7}, {words: [9, 10], head: 10}],
    coords: [{word: [5], joins: ['N2', 'N3', 'N4']}],
    ties: {N1: 'subject of=C1', N2: 'member', N3: 'member', N4: 'member', K1: 'complement of=C1', w8: 'marker from=C1 to=N5', N5: 'after marker', C1: 'main'},
    wrong: {
      coords: ['WRONG: K1 word=5 joins=N3,N4 (a list "A, B and C" is one group with all three members)'],
      ties: ['WRONG: N2 complement of=C1 (a member of a group has no role of its own: the group K1 is the complement)'],
    },
  },
  {
    text: 'Is there a way to move block 7 two spaces left?',
    clauses: [{verb: 1, form: 'interrogative'}, {verb: 6, form: 'nonfinite'}],
    nps: [{words: [2], head: 2}, {words: [3, 4], head: 4}, {words: [7, 8], head: 7}, {words: [9, 10], head: 10}],
    ties: {N1: 'subject of=C1', N2: 'complement of=C1', w5: 'marker from=N2 to=C2', C2: 'after marker', N3: 'complement of=C2',
      N4: 'complement of=C2', w11: 'modifier of=C2', C1: 'main'},
    wrong: {
      nps: ['WRONG: N words=7,8 head=8 (a number right after a noun labels it; the noun is the head)'],
    },
  },
  {
    text: 'Pack half as many cups as plates, as well as the list in which the guests are named.',
    clauses: [{verb: 1, form: 'imperative'}, {verb: 18, aux: [17], form: 'declarative'}],
    nps: [{words: [2, 3, 4, 5], head: 5}, {words: [7], head: 7}, {words: [11, 12], head: 12}, {words: [15, 16], head: 16}],
    coords: [{word: [8, 9, 10], joins: ['N1', 'N3']}],
    ties: {N1: 'member', w6: 'marker from=N1 to=N2', N2: 'after marker', N3: 'member', w13: 'marker from=N3 to=C2', w14: 'marker from=N3 to=C2',
      N4: 'subject of=C2', K1: 'complement of=C1', C1: 'main', C2: 'after marker'},
    wrong: {
      nps: ['WRONG: N words=4,5 head=5 ("half as many cups" is one noun phrase: a quantity phrase with "as many" or "as much" keeps all its words)',
        'WRONG: N words=14 head=14 ("which" right after "in" opens the clause: "in which" is one linking word)'],
      coords: ['WRONG: K1 word=8 joins=N1,N3 ("as well as" is one conjunction of three words: word=8,9,10)'],
      ties: ['WRONG: w13 marker from=N3 to=C2, w14 modifier of=C2 (every word of "in which" gets the same marker line)'],
    },
  },
  {
    text: 'Two steps: (1) open the lid. (2) Check the seal.',
    clauses: [{verb: 4, form: 'imperative'}, {verb: 8, form: 'imperative'}, {first: 1, last: 2}],
    nps: [{words: [1, 2], head: 2}, {words: [3], head: 3}, {words: [5, 6], head: 6}, {words: [7], head: 7}, {words: [9, 10], head: 10}],
    ties: {N1: 'complement of=F1', N2: 'tie from=C1', N3: 'complement of=C1', N4: 'tie from=C2', N5: 'complement of=C2', C1: 'main', C2: 'main', F1: 'main'},
    wrong: {
      clauses: ['WRONG: F words=3-3 (an item number is no part of its own: it is a noun phrase tied to its item)', 'WRONG: D 3,7 (an item number is not said to the listener)'],
      ties: ['WRONG: N2 discourse of=C1 or N2 none (an item number is tied to the clause of its item: tie from=C1)'],
    },
  },
]
