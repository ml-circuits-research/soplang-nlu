[Home](../README.md) › [Reference](README.md) › Library API

# Library API

This page: the public API of the soplang-nlu package: the reader, the exported functions, how a formalizer uses the schema, speed measurement and environment variables. Kind: Reference.

To run a formalizer step by step: [Run a formalizer](../guides/run-a-formalizer.md). To write one: [Write a new formalizer](../guides/write-a-formalizer.md). Terms: [Glossary](glossary.md#project-terms).

**Standard, New here, Particular.** Many implementations behind one interface, chosen by the caller, is the standard [strategy pattern](https://en.wikipedia.org/wiki/Strategy_pattern); the code calls each implementation a strategy. The contract and the checker of the syntax schema are new here. The word rules of `wordsOf` are particular to English: they split off [clitics](https://en.wikipedia.org/wiki/Clitic), short words written joined to the word before, such as "n't" and "'s".

## The package

- Name `soplang-nlu`, version 0.1.0, ES modules, `"private": true` in package.json: it is not published. Run code from inside a checkout, where a module can import the package by its own name, or install the package from a local path.
- Exports: `.` is `lib/index.mjs`; `./schema` is `lib/schema.mjs`; `./strategies/<name>` exists for spacy, rvss, brainvss, combvss, qa-formaliser, distilbert, prolog, z3, spacy-beam, spacy-direct, selector-distilbert, neuro-z3, neuro-selector, neuro-prolog and prolog-example-transfer.
- The default, recommended syntax strategy is `brainvss` (owner decision 2026-12-07); `combvss`, `rvss` and `spacy` are the other supported ones ([status and open ideas](../brainvss/status-and-ideas.md)). `createReader` has no built-in default: the caller passes `strategy`.
- There is no export for `strategies/neural-dependencies`.
- Command: `bin/soplang-nlu` (package.json `bin`), below.
- `npm test` runs `node --test tests/*.test.mjs`. The `nlu`-period benchmark `port-run.mjs` is archived in `tests/archived/nlu-analysis/` ([Benchmark tools](run-tools.md)).

## The reader

`createReader(options)` in `lib/reader.mjs` opens the strategy and returns `{propose, close}`: `await reader.propose(text)` reads one message, and `await reader.close()` ends the strategy. A complete example, with its output and the fields `propose` returns: [Run a formalizer: read one message from code](../guides/run-a-formalizer.md#read-one-message-from-code).

| Option | Meaning |
| --- | --- |
| `strategy` | the strategy object, for example `brainvss` |
| `readings` | Maximum candidates to return, 1 (default), 2 or 3. A strategy can supply fewer. Explicitly setting this option overrides the brainVSS environment setting. |
| `maxReadings` | Legacy reading budget of 1 or 2, used when `readings` is omitted on the legacy path. |
| `schemaPaths` | extra schema files for the old checker; used only on the legacy path |
| other keys | passed to `strategy.open(configuration)`, for example the path of a model |

For a strategy that declares `schema: 'syntax'`, `reader.propose(text)` checks the engine’s proposed circuits with `validateSyntax` up to the engine’s declared capacity (one by default). It returns the first valid candidates in engine order, up to the requested reading budget. The result has these fields.

| Field | Meaning |
| --- | --- |
| `engine` | the strategy's name |
| `schema` | `'syntax'` |
| `text` | the message |
| `candidates` | `[{sop, check, …}]` when the circuit is valid; else empty |
| `candidateCount` | 0 or 1 (up to 3 for brainvss) |
| `rejected` | `[{sop, check, …}]` when the circuit failed the check; else empty |
| `error` | null, or why there is no candidate |

The error is the strategy's own error; else "The circuit failed the syntax check."; else "The strategy returned no circuit.". An empty or non-string text gives "Expected a nonempty text string." and no candidate. `reader.close()` calls the engine's `close()` when it has one.

**Legacy path.** A strategy without `schema: 'syntax'` goes through the path of the [nlu-schema period](../project/nlu-period.md). Its circuits are checked with `createAnalysisValidator` only when a `knowledgeDir` option or the variable `SOP_KNOWLEDGE_DIR` names a knowledge repository, and candidates are capped at the requested reading budget. `lib/reader.mjs` also holds `createProviderReader`, an internal entry point that the package does not export.

## Exports of lib/index.mjs

- `createReader`: the reader, above.
- `loadSchema(text)`, `checkCircuit(circuit, schema, options)`, `checkSchema(text)`: schemas and the generic circuit checker, which `validateSyntax` and `checkForm` are built on ([Namespaces and the schema of schemas](namespaces.md)).
- `validateSyntax`, `writeCircuit`, `wordsOf`, `coreOf`: the syntax contract, below.
- `parseCircuit`: not documented elsewhere; see `lib/syntax.mjs` and the table below.
- `syntaxSchema`: an alias of `schema` in `lib/syntax.mjs`; not documented elsewhere.
- `words`: the word library, [below](#libwords).
- `compareAlternatives(references, proposals)`: from the nlu period ("exact serialisation coverage under WebMeet legend v1.2"). It counts the distinct reference circuits that the proposals hold exactly: `{references, proposals, matched, missing, unlisted}`.
- `createAnalysisValidator({knowledgeDir, schemaPaths})`: the old checker of the nlu schema. It loads the SOP parser of the knowledge repository and `schemas/nlu/schema.sop`, and returns `checkAnalysis(text, sop)`. No live tool uses it: only the archived tools (`tests/archived/nlu-analysis/`, including `convert-nlu-run.mjs`), the archived strategies, experiments and the legacy path of the reader (when a caller passes `knowledgeDir`). soplang-nlu names no path to the knowledge repository; the caller gives it.

## lib/syntax.mjs

When the module loads, it reads `schemas/syntax/schema.sop` of the package with `node:fs`; `lib/schema.mjs`, whose `checkCircuit` checks types, keys, values and references, reads the schema of schemas `schemas/core/schema.sop`. No knowledge repository, no other schema.

| Name | What it does |
| --- | --- |
| `wordsOf` | `wordsOf(text)` gives `[{text, start, end}]`: the words in order, with character positions. Punctuation marks are left out. A clitic ("n't", "'s", "'d", "'m", "'re", "'ve", "'ll") is a word of its own. A date (`2026-12-14`), a clock time (`14:00`) and a decimal number stay one word. |
| `readerInput` | `readerInput(text)` gives `{words, gaps}`: the words of `wordsOf` and the punctuation marks between them (one more gap than words, `gaps[i]` before `words[i]`, whitespace removed), the input of the trained readers (brainVSS, rVSS) and of their training records. A "." that is part of an abbreviation is left out of its gap, so that it does not look like a sentence end: inside a run of single letters ("c. n. n.", "U.S.", "a. c. train"), after a lowercase letter before a lowercase word ("o. zaalima"), after a capital letter between two capitalised words ("Oma Y. Ayoub"), after a name title (Mr, Mrs, Ms, Dr, Prof, St, Mt, Vs, V: "High St. Kensington"). After a letter or a title, a "." followed by a word that opens sentences (a closed list of function words: "I", "The", "That", "Thanks" ...) stays. The ":" of a clock time written with a space ("10: 30 am") is left out too (not before a ","). The words never change: the labels write these words apart ("c. n. n." is the words c, n, n; "10: 30 am" the words 10, 30, am). |
| `writeCircuit` | `writeCircuit(text, wires)` gives the circuit text. A wire is `{id, type, slots}`; a slot is `{key, span: [first, last]}` (word positions), `{key, ref: id}` or `{key, value: atom}`. It orders the wires so that [Rule 1](../schema/rules.md#rule-1-alignment-every-word-exactly-once) (alignment) gives every value its own words back, and writes atoms, then quoted values in word order, then references. It throws when a word is left out or claimed twice, or when repeated words cross so that even the order of the message leaves a word uncovered. |
| `validateSyntax` | `validateSyntax(text, sop)` gives `{valid, findings, placements, words}`. It checks types, keys, values and references against the schema, the constraints on clauses and coordinations, and the alignment of Rule 1. `placements` gives each quoted value's words as `{wire, key, first, last}`; `words` is the number of words. |
| `coreOf` | `coreOf(text, sop)` gives a text that is equal for two circuits that place every word alike and tie the same wires, whatever their wire names; null for an invalid circuit. The tools apply it to the normal form ([When two circuits are the same](../evaluation/normal-form.md)). |
| `parseCircuit` | `parseCircuit(sop)` gives `[{id, type, slots: [[key, raw]]}]`, one wire per line. It throws `SyntaxError` on a line that is no wire, or that holds text which is no `key=value` pair. |
| `readSchema` | `readSchema(source)` gives `{type: {key: {kind, many, required, options, targets}}}` from the `core.slot` lines of a schema text; `kind` is `enum` when the slot lists `enum` values. Exported by `lib/syntax.mjs` only, not by the package root. |
| `schema` | the syntax schema, read at load time with `readSchema`; the package root exports it as `syntaxSchema`. |
| `schemaChecked` | the syntax schema as `loadSchema` reads it, for `checkCircuit`. |

### What validateSyntax reports

A circuit is valid when there is no finding. Each finding has a `code`:

- `not-a-circuit`: a line is no wire.
- `empty-circuit`: there is no wire.
- `duplicate-id`: two wires have one id.
- `unknown-type`, `unknown-key`: a type, or a key of the type, that the schema does not declare.
- `repeated-key`: a key repeated that may stand once.
- `unknown-value`: an atom that is not in the slot's `enum`.
- `missing-wire`, `wrong-wire-type`, `refers-to-itself`: a reference to no wire, to a wire of a type the key does not take, or to the wire itself.
- `expected-quoted-words`: an unquoted value under a key that takes words.
- `missing-key`: a required key is missing.
- `fragment-with-verb`, `clause-without-verb`: a fragment with a `verb`, or another clause without one.
- `ellipsis-outside-fragment`, `ellipsis-of-a-clause-without-verb`: `ellipsis` on a clause that is no fragment, or naming a clause with no verb.
- `coordination-needs-two-conjuncts`, `mixed-conjuncts`: fewer than two conjuncts, or one wire named twice as a conjunct; or conjuncts of different types.
- `no-clause`: the circuit has no clause.
- `bad-quote`, `value-without-words`: a quoted value that is not valid JSON, or that holds no word.
- `words-not-in-message`: a value whose words do not stand free in the message.
- `uncovered-words`: words of the message that no value covers.

## lib/words

A syntax circuit places every word and does not say what kind of word it is: "every", "the", "three" and "red" are each a `dependent` of their nominal, and a verb stands as it is written. This library answers that beside the circuit, so that an application keeps no lists of English grammar of its own. It reads a circuit and never changes one.

It stands alone: `lib/words/index.mjs` imports only its two tables and no other file of the package, reads nothing from disk, and so runs in a browser and can be copied as it is. It shares no code and no table with the semantic-goal layer. Why it exists and what it was measured on: [known-failures.md](../../known-failures.md#25-december-2026--proposal-word-detail-beside-the-syntax).

| File | What it holds |
| --- | --- |
| `english.mjs` | The function words by class, written by hand there: article, demonstrative, possessive, quantifier, pronoun, indefinite, negation, interrogative; the forms of be, have and do; the modals. No noun, adjective or verb of content. |
| `english-forms.mjs` | Irregular forms and number words. Generated by `node tools/words-forms.mjs` from the table `en.forms` of the lexicon; `--check` fails when it differs. |
| `index.mjs` | The functions below. |

| Name | What it does |
| --- | --- |
| `classesOf` | `classesOf(word)` gives the classes of a function word, `[]` for any other word. `isOf(word, name)` asks for one class. |
| `auxiliaryOf` | `auxiliaryOf(word)` gives `{verb, modal}` for a form of be, have or do or a modal, else `null`. |
| `numberOf` | `numberOf(word)` gives `{value, kind}` for a number word or a numeral, else `null`. |
| `baseForms` | `baseForms(word)` gives the words a written word may be a form of, the word itself first: irregular forms from the table, regular endings taken off in every way English allows. The list may hold a string that is no word; the caller compares it with the words it knows. |
| `isFormOf` | `isFormOf(word, base)` says whether a written word is a form of a given one. `formAmong(word, bases)` gives the first of several. |
| `looksPlural` | `looksPlural(word)` says whether the form of a word is a plural. |
| `wordDetail` | `wordDetail(word)` gives `{word, classes, auxiliary, number, forms, plural}`, each field only where it says something. |
| `detailOf` | `detailOf(wires)` gives the detail of every word of a circuit, with its wire, key, slot and place. A slot is `[key, raw]` as `parseCircuit` gives it, or `[key, kind, value]`. |

```js
import {words} from 'soplang-nlu'
words.classesOf('every')            // ['quantifier']
words.numberOf('three')             // {value: 3, kind: 'cardinal'}
words.isFormOf('circles', 'circle') // true
words.formAmong('stays', ['keep', 'stay']) // 'stay'
```

### The semantic-goal checker

`validateGoals`, `checkForm`, `goalCore`, `parseGoalCircuit` and `goalSchema` (`lib/semantic-goal.mjs`) check and compare goal circuits; `checkForm(sop)` is built on `checkCircuit` like `validateSyntax`, and its codes are listed in [The form of a goal circuit](../semantic-goal/form.md). `createGoalSession`, `messagesOf`, `goalsOf` and `goalRules` read a session ([The semantic-goal layer](../semantic-goal/README.md)).

## The command line

`bin/soplang-nlu check --schema SCHEMA.sop [FILE.sop ...]` checks a schema against the schema of schemas and each file as one circuit against the schema. SCHEMA may be a schema of the package by name (`syntax`, `semantic-goal`, `nlu`, `core`). Example and codes: [Namespaces and the schema of schemas](namespaces.md#the-command-line).

## How a formalizer uses the schema

Kept word for word from the schema specification (`docs/syntax-schema.md`, section "How a formalizer uses the schema"); its table of four functions is written here as a list:

Everything a formalizer needs is in `soplang-nlu/lib/syntax.mjs`, exported from the package root.

- `wordsOf(text)`: The words of a message, in order, with their positions. Punctuation marks are left out. Every formalizer must use these positions.
- `writeCircuit(text, wires)`: Writes the circuit from wires whose quoted values are given as spans of words. It orders the wires for Rule 1 and refuses a circuit that leaves a word out or claims one twice.
- `validateSyntax(text, circuit)`: Checks a circuit against the schema and against the message. Returns the findings and the position of every value.
- `coreOf(text, circuit)`: A text that is equal for two circuits that say the same, whatever their wire names. Used to compare readings.

A strategy declares `schema: 'syntax'`. Its `analyse(text)` returns `{analyses: [{sop}]}` with one circuit. The common reader `createReader({strategy})` checks that circuit with `validateSyntax` and returns it only when it is valid. No knowledge repository is read, and the environment variable `SOP_KNOWLEDGE_DIR` plays no part.

For a whole turn, the adapter requests `readerInput(text, {segments: true})`. Each segment gives UTF-16 source offsets `start`, `body` and exclusive `end`. The prefix from `start` to `body` belongs to the item or heading. A `literal` segment holds surface text such as a fenced code block. Source slices retain their punctuation. An unmarked line break may wrap a sentence. The adapter reads segments in order, attaches visible labels, renames local wire IDs, and checks the joined circuit against the original text. Its first candidate uses each segment's first reading. Within the requested budget, alternatives vary one segment at a time. If a segment yields no valid reading or the composition fails alignment, the same engine can still propose a complete-turn reading. The existing two-field `readerInput(text)` form supplies word and gap arrays to model workers.


The rules a circuit must follow: [The five rules](../schema/rules.md). The contract step by step: [Write a new formalizer](../guides/write-a-formalizer.md).

## Measuring speed

`lib/measure-strategy.mjs` exports `measureStrategy(createReader, texts)`. Here `createReader` is a function with no arguments that opens one reader. It reads the texts one after another and returns `{results, latencies, timing}`; `latencies` holds the time of every message, in order.

| Field of timing | Meaning |
| --- | --- |
| `requests` | messages read |
| `workers` | always 1 |
| `startupMs` | time to open the reader |
| `proposalMs` | time from ready to the last result |
| `shutdownMs` | time to close the reader |
| `totalMs` | all of it |
| `requestsPerSecond` | messages per second over `proposalMs` |
| `medianMs`, `p95Ms` | median and 95th-percentile time per message |

The file is not among the package's exports; code inside the checkout imports it by its path. Benchmark runs measure on their own: `run.mjs` records the milliseconds of every message in each strategy file, and the start-up time and the median in `summary.json` ([Benchmark tools](run-tools.md#runmjs)). What to keep in mind when comparing: [Speed and cost](../formalizers/speed.md).

## Environment variables

- `SOP_NLU_SYNTAX_PYTHON`: the Python with spaCy that spacy uses (read in `strategies/neural-dependencies/index.mjs`); default `python3`.
- `SOP_NLU_SYNTAX_MODEL`: the spaCy pipeline; default `en_core_web_sm`. The measured runs used `en_core_web_trf` ([status page](../STATUS.md#speed-and-cost-per-strategy)).
- `SOP_NLU_DISTILBERT_MODEL`: the DistilBERT checkpoint; without it, the one `retrain.mjs` installed under `.local-models/distilbert/syntax-v1`. A checkpoint trained on the older nlu annotations is refused.
- `SOP_NLU_DISTILBERT_PYTHON`: the Python for DistilBERT; default `python3`.
- `SOP_NLU_DISTILBERT_DEVICE`: the device for DistilBERT; default `auto`.
- `SOP_NLU_RVSS_MODEL`, `SOP_NLU_RVSS_PYTHON`, `SOP_NLU_RVSS_DEVICE`: rVSS's model folder, Python and device (`strategies/rvss/index.mjs`).
- `SOP_NLU_BRAINVSS_MODEL`, `SOP_NLU_BRAINVSS_PYTHON`, `SOP_NLU_BRAINVSS_DEVICE`, `SOP_NLU_BRAINVSS_READINGS`, `SOP_NLU_BRAINVSS_DELTA`, `SOP_NLU_BRAINVSS_BEAM`: brainVSS's model folder (default `$SOP_NLU_LOCAL_DATA/brainvss/model/current`), Python with PyTorch, device (CPU only), readings (1-3, default 1), margin (default 1 nat) and beam (default 8) ([strategies/brainvss/README.md](../../strategies/brainvss/README.md#use-from-the-library)).
- `SWIPL`: the SWI-Prolog program for prolog; without it, `swipl` on the path, else a copy in the sibling folder `prolog-formaliser/tools/swipl`.
- `SOP_KNOWLEDGE_DIR`: in the library, read only on the legacy path of the reader; some tools of the nlu period read it too. `run.mjs` removes it, and drops a `knowledgeDir` option, before a strategy loads.

Next: [Benchmark tools: sample, run, judge, table](run-tools.md) · Up: [Reference](README.md)
