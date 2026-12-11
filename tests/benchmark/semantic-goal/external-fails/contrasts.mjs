// Contrast sets of the external-fails suite (bulk remedy of nlu-demo/fail-proposal/semantic-goal.md and syntax.md):
// held-out inputs written for this suite, NOT taken from the failure reports, that test each fix class beyond the
// reported sentence: operator words between numbers and in their ordinary uses ("three times a week", "a plus side"),
// title boundaries, relative-clause bindings, scope corrections, question scope, singular nouns, and syntax contrasts
// (attachment, coordination, WH scope, quantification, name spans). build-cases.mjs reads them once with brainVSS and
// stores the syntax. Checks: `checks` on the goals (checks.mjs), `syntax` on the syntax circuit (syntax-checks.mjs).
// Evaluation cases: never train on them; never tune a rule on one of them alone.
const Q = ['type', 'query', 'task']
export const CONTRASTS = [
  // operator words between numbers (paraphrases of the reported cases)
  {id: 'c-op-plus', classes: ['operator'], input: 'What is 15 plus 27?', checks: [['valid'], Q, ['operation', ['add'], [15, 27]]], syntax: [['opLink', '15', '27', 'plus']]},
  {id: 'c-op-minus-howmuch', classes: ['operator'], input: 'How much is 9 minus 4?', checks: [['valid'], Q, ['operation', ['subtract'], [9, 4]]], syntax: [['opLink', '9', '4', 'minus']]},
  {id: 'c-op-times-request', classes: ['operator'], input: 'Calculate 6 times 8.', checks: [['valid'], Q, ['operation', ['multiply'], [6, 8]]], syntax: [['opLink', '6', '8', 'times']]},
  {id: 'c-op-divided', classes: ['operator'], input: 'What is 20 divided by 5?', checks: [['valid'], Q, ['operation', ['divide'], [20, 5]]]},
  {id: 'c-op-sign', classes: ['operator'], input: "What's 3 + 4?", checks: [['valid'], Q, ['operation', ['add'], [3, 4]]]},
  {id: 'c-op-order', classes: ['operator'], input: 'What is 7 minus 22?', checks: [['valid'], Q, ['operation', ['subtract'], [7, 22]]], syntax: [['opLink', '7', '22', 'minus']]},
  {id: 'c-op-words', classes: ['operator'], input: 'What is five times three?', checks: [['valid'], Q, ['operation', ['multiply'], [5, 3]]], syntax: [['opLink', 'five', 'three', 'times']]},
  // operator words in their ordinary uses: no operation
  {id: 'c-op-literal-frequency', classes: ['operator', 'literal'], input: 'I exercise three times a week.', checks: [['valid'], ['noWord', 'multiply']], syntax: [['noOpLink', 'times']]},
  {id: 'c-op-literal-plusside', classes: ['operator', 'literal'], input: 'Is there a plus side to this plan?', checks: [['valid'], ['noWord', 'add']], syntax: [['noOpLink', 'plus']]},
  {id: 'c-op-literal-minus-degrees', classes: ['operator', 'literal'], input: 'The temperature dropped to minus 5 degrees.', checks: [['valid'], ['noWord', 'subtract']]},
  {id: 'c-op-literal-times', classes: ['operator', 'literal'], input: 'These are hard times for farmers.', checks: [['valid'], ['noWord', 'multiply']], syntax: [['noOpLink', 'times']]},
  {id: 'c-op-literal-sum', classes: ['operator', 'literal', 'operands'], input: 'Find the sum of 3 and 4.', checks: [['valid'], Q, ['operation', ['sum', 'add'], [3, 4]]]},
  // title boundaries: one work title vs. two people joined by "and"
  {id: 'c-title-war-peace', classes: ['split', 'title'], input: 'Who wrote War and Peace?', checks: [['valid'], Q, ['link', 'write', 'agent', 'asked'], ['noLink', 'write', 'theme', 'war']], syntax: [['nameSpan', ['War', 'and', 'Peace']]]},
  {id: 'c-title-read', classes: ['split', 'title'], input: 'Have you read Romeo and Juliet?', checks: [['valid'], Q, ['noLink', 'read', 'theme', 'romeo']]},
  {id: 'c-title-control-people', classes: ['split', 'title', 'control'], input: 'Who invited Tom and Maria?', checks: [['valid'], Q, ['link', 'invite', 'theme', 'tom'], ['link', 'invite', 'theme', 'maria']], syntax: [['coord', 'and', ['Tom', 'Maria']]]},
  {id: 'c-title-mona-lisa', classes: ['title'], input: 'Who painted the Mona Lisa?', checks: [['valid'], Q, ['link', 'paint', 'agent', 'asked'], ['word', 'mona']], syntax: [['nameSpan', ['Mona', 'Lisa']]]},
  // relative-clause bindings: the thing that fills the gap is not the goal pointed back at
  {id: 'c-rel-first-to-fly', classes: ['invalid', 'relative'], input: 'Who was the first woman to fly across the Atlantic?', checks: [['valid'], Q, ['word', 'fly']]},
  {id: 'c-rel-last-to-score', classes: ['invalid', 'relative'], input: 'Who was the last player to score in the final?', checks: [['valid'], Q, ['word', 'score']]},
  {id: 'c-rel-which-books', classes: ['relative', 'control'], input: 'Which books did Tolkien write?', checks: [['valid'], Q, ['root', 'book'], ['link', 'write', 'agent', 'tolkien']], syntax: [['wh', 'Which', 'write']]},
  {id: 'c-rel-who-sold', classes: ['relative'], input: 'Find the man who sold the car.', checks: [['valid'], Q, ['link', 'sell', 'theme', 'car']]},
  // scope corrections: the new scope replaces the earlier one
  {id: 'c-scope-tomorrow', classes: ['scope', 'context'], context: ['Show the tasks for today.'], input: 'Show the tasks for tomorrow instead.', checks: [['valid'], Q, ['word', 'tomorrow'], ['noWord', 'today']]},
  {id: 'c-scope-folder', classes: ['scope', 'context'], context: ['Search the docs folder.'], input: 'Search the notes folder instead.', checks: [['valid'], Q, ['word', 'note', 'notes'], ['noWord', 'docs', 'doc']]},
  {id: 'c-scope-so-far', classes: ['scope'], input: 'Summarize the discussion so far.', checks: [['valid'], Q, ['noLink', '*', 'manner', 'far']]},
  // 2026-12-11 (third batch): "so far" as the time up to now; controls: "so far" as a distance stays
  {id: 'c-scope-so-far-fronted', classes: ['scope'], input: 'So far, the results look good.', checks: [['valid'], ['noLink', '*', 'manner', 'far'], ['link', 'look', 'time', 'now']]},
  {id: 'c-scope-so-far-asked', classes: ['scope', 'question'], input: 'What have we decided so far?', checks: [['valid'], Q, ['noLink', '*', 'manner', 'far'], ['link', 'decide', 'time', 'now']]},
  {id: 'c-scope-control-so-far-from', classes: ['scope', 'control'], input: 'The hotel is so far from the beach.', checks: [['valid'], ['word', 'far'], ['noLink', '*', 'time', 'now']]},
  {id: 'c-scope-control-so-far-away', classes: ['scope', 'control'], input: 'It is so far away.', checks: [['valid'], ['word', 'far'], ['noLink', '*', 'time', 'now']]},
  // questions without a question mark, in-situ question words, gaps to fill
  {id: 'c-q-who-directed', classes: ['question'], input: 'who directed the godfather', checks: [['valid'], Q, ['link', 'direct', 'agent', 'asked']], syntax: [['wh', 'who', 'directed']]},
  {id: 'c-q-in-which-year', classes: ['question'], input: 'in which year did the first world war end', checks: [['valid'], Q, ['asked']]},
  {id: 'c-q-blank', classes: ['question'], input: 'the capital of france is ____', checks: [['valid'], Q, ['asked']]},
  {id: 'c-q-insitu', classes: ['question'], input: 'the treaty was signed in which city', checks: [['valid'], Q, ['asked']]},
  {id: 'c-q-statement-control', classes: ['question', 'control'], input: 'The treaty was signed in Paris.', checks: [['valid'], ['type', 'info'], ['noLink', '*', '*', 'asked']]},
  {id: 'c-q-what-if-control', classes: ['question', 'control'], input: 'The script explores the ethical implications of a "what if" scenario.', checks: [['valid'], ['type', 'info'], ['noLink', '*', '*', 'asked']]},
  {id: 'c-q-where-from', classes: ['question'], input: 'where does the rain in the desert come from', checks: [['valid'], Q, ['link', 'come', 'source', 'asked']]},
  // singular nouns in -s and quantity from the determiner
  {id: 'c-sing-bus', classes: ['singular'], input: 'What is a bus?', checks: [['valid'], Q, ['word', 'bus'], ['noLink', 'bus', 'quantity', 'several']]},
  {id: 'c-sing-lens', classes: ['singular'], input: 'Do you know what a lens is?', checks: [['valid'], Q, ['word', 'lens'], ['noLink', 'lens', 'quantity', 'several']]},
  {id: 'c-sing-alias', classes: ['singular'], input: 'I need an alias for this command.', checks: [['valid'], ['word', 'alias'], ['noWord', 'alia']]},
  {id: 'c-sing-atlases', classes: ['singular', 'control'], input: 'We have two atlases at home.', checks: [['valid'], ['hasKey', '*', 'quantity']]},  // the written plural stays several ("atlase" is a known limit of the base form)
  {id: 'c-sing-analysis', classes: ['singular'], input: 'Can you write an analysis of this poem?', checks: [['valid'], Q, ['word', 'analysis'], ['noWord', 'analysi']]},
  // operands of an aggregate
  {id: 'c-agg-average', classes: ['operands'], input: 'What is the average of 4, 8 and 15?', checks: [['valid'], Q, ['operation', ['average', 'mean'], [4, 8, 15]]], syntax: [['coord', 'and', ['4', '8', '15']]]},
  {id: 'c-agg-population', classes: ['operands', 'control'], input: 'The town has a population of 5000.', checks: [['valid'], ['word', 'population']]},
  // follow-up fragment with an operation: nothing inherited
  {id: 'c-frag-arith', classes: ['operator', 'context'], context: ['What is 4 plus 4?'], input: 'and 5 plus 6?', checks: [['valid'], Q, ['operation', ['add'], [5, 6]], ['noLink', '*', 'possessor', '4']]},
  // 2026-12-11 asked role: a "what"/"which" noun after a linking word is the asked value of that role (convquestions)
  {id: 'c-ask-released-year', classes: ['asked'], input: 'Released in what year?', checks: [['valid'], Q, ['askedWire', 'release', 'time', 'year']]},
  {id: 'c-ask-from-country', classes: ['asked'], input: 'She comes from which country?', checks: [['valid'], Q, ['askedWire', 'come', 'source', 'country']]},
  {id: 'c-ask-on-day', classes: ['asked'], input: 'The meeting is on what day?', checks: [['valid'], Q, ['askedWire', 'be', 'time', 'day']]},
  {id: 'c-ask-for-company', classes: ['asked'], input: 'He works for which company?', checks: [['valid'], Q, ['askedWire', 'work', 'beneficiary', 'company']]},
  {id: 'c-ask-year-fronted', classes: ['asked'], input: 'What year was The Hobbit published?', checks: [['valid'], Q, ['root', 'publish'], ['askedWire', 'publish', 'time', 'year']]},
  {id: 'c-ask-year-insitu', classes: ['asked', 'question'], input: 'The Hobbit was published what year?', checks: [['valid'], Q, ['askedWire', 'publish', 'time', 'year']]},
  {id: 'c-ask-day-fronted', classes: ['asked'], input: 'What day does the shop open?', checks: [['valid'], Q, ['askedWire', 'open', 'time', 'day']]},
  {id: 'c-ask-control-which-book', classes: ['asked', 'control'], input: 'Which book did she read?', checks: [['valid'], Q, ['root', 'book'], ['noLink', '*', 'time', 'asked']]},
  {id: 'c-ask-control-color', classes: ['asked', 'control'], input: 'What color is the car?', checks: [['valid'], Q, ['word', 'color', 'colour'], ['noLink', '*', 'time', 'asked']]},
  {id: 'c-ask-control-how-many-hours', classes: ['asked', 'control'], input: 'How many hours does the drive to Boston take?', checks: [['valid'], Q, ['noLink', '*', 'time', 'asked']]},
  {id: 'c-ask-control-that-year', classes: ['asked', 'control'], input: 'It was published in that year.', checks: [['valid'], ['type', 'info'], ['noLink', '*', '*', 'asked']]},
  {id: 'c-ask-control-year-kept', classes: ['asked', 'control'], input: 'What did Tolkien publish in 1937?', checks: [['valid'], Q, ['link', 'publish', 'theme', 'asked'], ['link', 'publish', 'time', '1937']]},
  // 2026-12-11 askedwire (owner, form.md case 31): the asked noun keeps its wire with identity=asked; a noun that names the role stays bare
  {id: 'c-ask-wire-city-moved', classes: ['asked'], input: 'Which city did she move to?', checks: [['valid'], Q, ['askedWire', 'move', 'destination', 'city']]},
  {id: 'c-ask-wire-from-city', classes: ['asked'], input: 'He drove from which city?', checks: [['valid'], Q, ['askedWire', 'drive', 'source', 'city']]},
  {id: 'c-ask-wire-in-which-country', classes: ['asked'], input: 'In which country was the painting found?', checks: [['valid'], Q, ['askedWire', 'find', 'location', 'country']]},
  {id: 'c-ask-wire-bare-time', classes: ['asked', 'control'], input: 'What time does the shop open?', checks: [['valid'], Q, ['askedWire', 'open', 'time', '']]},
  {id: 'c-ask-wire-bare-place', classes: ['asked', 'control'], input: 'In which place was the ring found?', checks: [['valid'], Q, ['askedWire', 'find', 'location', '']]},
  {id: 'c-ask-wire-how-many', classes: ['asked', 'control'], input: 'How many cities did she visit?', checks: [['valid'], Q, ['link', 'city', 'quantity', 'asked']]},
  {id: 'c-ask-wire-definite-year', classes: ['asked', 'control'], input: 'The film was published in the year.', checks: [['valid'], ['type', 'info'], ['noLink', '*', '*', 'asked']]},
  // 2026-12-11 temporal edge: a follow-up question about order keeps the earlier statement with its before/after edge
  {id: 'c-order-which-first', classes: ['temporal'], context: ['The storm ended before the train left.'], input: 'Which happened first?', checks: [['valid'], Q, ['link', '*', 'given', 'end'], ['link', 'leave', 'relation', 'before']]},
  {id: 'c-order-who-first', classes: ['temporal'], context: ['Anna arrived after Ben left.'], input: 'Who arrived first?', checks: [['valid'], Q, ['link', '*', 'given', 'arrive'], ['link', '*', 'relation', 'after']]},
  {id: 'c-order-did-last', classes: ['temporal'], context: ['The lights went out after the music stopped.'], input: 'Did the music stop last?', checks: [['valid'], Q, ['link', 'stop', 'relation', 'after']]},
  {id: 'c-order-control-step', classes: ['temporal', 'control'], context: ['The bell rang before the gate opened.'], input: 'What is the first step to learn chess?', checks: [['valid'], Q, ['noLink', '*', 'given', 'ring']]},
  {id: 'c-order-control-no-edge', classes: ['temporal', 'control'], context: ['The bell rang.'], input: 'Which event happened first?', checks: [['valid'], Q, ['noLink', '*', 'given', 'ring']]},
  // 2026-12-11 (third batch): a phrasal verb's particle followed by a linking word of time keeps the time edge
  // (headphrasal joined "after" to "go out"); controls: a phrasal verb with its own linking word stays joined
  {id: 'c-phrasal-time-clause', classes: ['temporal'], input: 'The lights went out after the music stopped.', checks: [['valid'], ['type', 'info'], ['noWord', 'go-out-after'], ['link', 'stop', 'relation', 'after']]},
  {id: 'c-phrasal-time-until', classes: ['temporal'], input: 'We stayed up until midnight.', checks: [['valid'], ['noWord', 'stay-up-until'], ['link', '*', 'time', 'midnight']]},
  {id: 'c-phrasal-control-come-up-with', classes: ['temporal', 'control'], input: 'We came up with a new plan.', checks: [['valid'], ['word', 'come-up-with'], ['link', 'come-up-with', 'theme', 'plan']]},
  {id: 'c-phrasal-control-run-out-of', classes: ['temporal', 'control'], input: 'We ran out of milk after the party.', checks: [['valid'], ['word', 'milk'], ['link', 'party', 'relation', 'after']]},
  // 2026-12-11 (third batch): a name of several capitalised words after a capitalised owner and "'s" is one name;
  // controls: an ordinary owner ("my sister's", "John's car") stays a possessor
  {id: 'c-title-owner-children', classes: ['title', 'asked'], input: "how many Children's Choice Awards did the book from our library win?", checks: [['valid'], Q, ['link', 'choice', 'quantity', 'asked'], ['noLink', '*', 'possessor', 'children']]},
  {id: 'c-title-owner-teacher', classes: ['title'], input: "did the young teacher at our school ever receive the Teacher's Excellence Award last year?", checks: [['valid'], Q, ['noLink', '*', 'possessor', 'teacher']]},
  {id: 'c-title-control-owner-name', classes: ['title', 'control'], input: "How many cars does John's brother own?", checks: [['valid'], Q, ['link', 'brother', 'possessor', 'john']]},
  {id: 'c-title-control-owner-capital', classes: ['title', 'control'], input: "Did you read Tolkien's New Book?", checks: [['valid'], Q, ['word', 'tolkien']]},
  // syntax only: attachment and quantification
  {id: 'c-syn-clause-after', classes: ['syntax', 'temporal'], input: 'Anna arrived after Ben left.', checks: [['valid'], ['type', 'info'], ['link', 'leave', 'relation', 'after']], syntax: [['clauseLink', 'after', 'arrived', 'left']]},
  {id: 'c-syn-attach-of', classes: ['syntax'], input: 'What is the capital of Australia?', checks: [['valid'], Q, ['word', 'capital']], syntax: [['attach', 'of', 'capital', 'Australia']]},
  {id: 'c-syn-quant-every', classes: ['syntax'], input: 'Every student passed the exam.', checks: [['valid'], ['word', 'student']], syntax: [['quant', 'Every', 'student']]},
  {id: 'c-syn-quant-some', classes: ['syntax'], input: 'Some apples are rotten.', checks: [['valid'], ['word', 'apple']], syntax: [['quant', 'Some', 'apples']]},
  // 2026-12-11 role errors (switches hearer, timespan, fillerwords): authored contrasts, written for this suite
  {id: 'c-hearer-that', classes: ['role', 'hearer'], input: 'Tell me that the report is ready.', checks: [['valid'], ['link', 'tell', 'recipient', 'user'], ['noLink', 'tell', 'theme', 'user']]},
  {id: 'c-hearer-you', classes: ['role', 'hearer'], input: 'I can show you how it works.', checks: [['valid'], ['link', 'show', 'recipient', 'assistant'], ['noLink', 'show', 'theme', 'assistant']]},
  {id: 'c-hearer-about', classes: ['role', 'hearer'], input: 'Tell me about your plans.', checks: [['valid'], ['link', 'tell', 'recipient', 'user'], ['noLink', 'tell', 'theme', 'user']]},
  {id: 'c-hearer-promise', classes: ['role', 'hearer'], input: 'She promised me a refund.', checks: [['valid'], ['link', 'promise', 'recipient', 'user'], ['noLink', 'promise', 'theme', 'user']]},
  {id: 'c-hearer-control-thing', classes: ['role', 'hearer', 'control'], input: 'Show the results.', checks: [['valid'], ['noLink', 'show', 'recipient', 'user']]},
  {id: 'c-time-end-of', classes: ['role', 'timespan'], input: 'Review the contract at the end of the lease.', checks: [['valid'], ['link', 'review', 'time', 'end'], ['noLink', 'review', 'location', 'end']]},
  {id: 'c-time-seconds', classes: ['role', 'timespan'], input: 'The download finishes in seconds.', checks: [['valid'], ['link', 'finish', 'time', 'second'], ['noLink', 'finish', 'location', 'second']]},
  {id: 'c-time-within', classes: ['role', 'timespan'], input: 'Reply within an hour.', checks: [['valid'], ['link', 'reply', 'time', 'hour'], ['noLink', 'reply', 'location', 'hour']]},
  {id: 'c-time-terms', classes: ['role', 'timespan'], input: 'Answer in terms of cost.', checks: [['valid'], ['noWord', 'term'], ['noLink', 'answer', 'location', '*']]},
  {id: 'c-time-control-place', classes: ['role', 'timespan', 'control'], input: 'Put the box in the garage.', checks: [['valid'], ['link', 'put', 'location', 'garage']]},
  {id: 'c-filler-etc-list', classes: ['role', 'fillerwords'], input: 'Add chairs, tables, etc. to the list.', checks: [['valid'], ['word', 'chair'], ['noWord', 'etc']]},
  {id: 'c-filler-etc-trailer', classes: ['role', 'fillerwords'], input: 'Name some fruits, vegetables etc.', checks: [['valid'], ['noWord', 'etc']]},
  {id: 'c-filler-truly', classes: ['role', 'fillerwords'], input: 'The film was truly wonderful.', checks: [['valid'], ['noWord', 'truly'], ['link', 'wonderful', 'emphasis', 'strong']]},
  {id: 'c-filler-indeed', classes: ['role', 'fillerwords'], input: 'I would indeed like a coffee.', checks: [['valid'], ['noWord', 'indeed']]},
  {id: 'c-filler-control-fruit', classes: ['role', 'fillerwords', 'control'], input: 'Name some fruits.', checks: [['valid'], ['word', 'fruit']]},
]
