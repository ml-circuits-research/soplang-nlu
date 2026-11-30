[Home](../README.md) › [Project](README.md) › Contractions as full words

# Contractions as full words: the prepared change

This page: the change of the word cutter that reads "can't" as "can not", prepared and tried on the data but not applied. It gives the rules, the numbers of the dry run of 2026-11-30, the doubtful cases, the steps to apply it and what has to be made again afterwards. Kind: Explanation (plan).

The owner's decision (2026-11-30, [Later work](later-work.md)): "ca", "wo", "n't" and a verb written "'s" are not words. A contraction is a macro for its full words; the possessive "'s" stays a word; every word keeps its place in the text.

## What changes

| Piece | Today, and after the change |
| --- | --- |
| Word cutter | `wordsOf` in `lib/syntax.mjs`. Today "can't" is "ca" + "n't". With `{contractions: 'expand'}` it is "can" + "not". Both cuts are in the code; the constant `CONTRACTIONS` picks the default and still says `'split'`. |
| Places | Unchanged. A full word holds the place of its own letters: in "I can't" (letters 2 to 7), "can" is at 2-4 and "not" at 4-7. A word whose text is not the letters at its place carries `expanded: true`. |
| Number of words | Unchanged, except for forms that are no auxiliary + "not" ("ain't"): two words today, one word after. |
| Validator, writer | `validateSyntax`, `writeCircuit` and `coreOf` take the same option. A value quotes the full words: `auxiliary="can" negation="not"`. The writer writes a value as the message has it, with every contraction written out ("Hey Jude, do not make it bad"). |
| Labels, judged | Every quoted piece is rewritten to its full word by `tests/benchmark/syntax/migrate-contractions.mjs`. Keys and wires stay. |
| Cores | The core of a circuit (`coreOf`) is what it says, by word positions. Unchanged: the positions are the same. The 515,635 cores stored in `judged/` equal the cores computed from their circuits, before and after. |

## The rules

The lists in the code name function words only (auxiliaries, pronouns, question words).

- **can't, won't, shan't**: can not, will not, shall not
- **don't, doesn't, didn't, isn't, aren't, wasn't, weren't, haven't, hasn't, hadn't, wouldn't, couldn't, shouldn't, mustn't, needn't, mightn't, mayn't, daren't, oughtn't**: the auxiliary + not
- **"n't" after any other letters (ain't, warn't, a typing error such as "yesdon't")**: one word, whole, as written
- **'m, 're, 've, 'll (after any word)**: am, are, have, will
- **'s after it, that, this, he, she, there, here, what, who, where, how, when, why, everything, something, nothing, anything, whatever, whoever**: is; has when the next word is "been" or "got"
- **let's**: let us
- **'s after any other word (a noun, a name, a number, "someone", "one")**: stays "'s", as today: the possessive, or a verb that the circuit names by its key
- **'d after the words above and after I, you, we, they**: would; had when the next word is "better", "been" or "got"; did after a question word when the next word is I, you, he, she, it, we or they ("how'd they do")
- **'d after any other word ("RSVP'd")**: stays "'d", as today
- **Capitals**: A restored word is in capitals when the letters it stands for are ("CAN'T" is "CAN" + "NOT", "I'M" is "I" + "AM"); an auxiliary keeps its first capital ("Won't" is "Will" + "not").
- **Apostrophes**: The plain one (') and the typographic one (’) are read alike, as today.
- **Not contractions**: "o'clock", "rock'n'roll", "O'Brien", "y'all", "ma'am" stay one word; "users'" is "users"; "its" is one word. Spelling is not repaired ("cant" stays "cant").

Three rules differ from the first proposal. "'d" is expanded only after a pronoun or a question word, because after other words it is a past tense ("RSVP'd", "cc'd"). "'d" is "did" between a question word and a subject: of the 55 such messages nearly all are "how'd they do", "who'd they play", "where'd you go". The words in "-one" and "-body" and "one" are not in the list for "'s": the labels read "someone's" as a possessive in 23 of 31 cases and "everyone's" in 8 of 19.

## The dry run (2026-11-30, nothing written)

Command: `node --max-old-space-size=8000 tests/benchmark/syntax/migrate-contractions.mjs --dry-run --all <folders>`. With `--all` every circuit is validated, also those of messages without a contraction. A "message with a contraction" is one whose words differ between the two cuts.

| `syntactic/` | Count |
| --- | --- |
| Files, to change | 11,377, 10,433 |
| Messages | 1,125,892, of which 176,397 with a contraction |
| Circuits | 1,126,016 (with the further variants) |
| Rewritten | 176,348 |
| Not rewritten | 47 (one word now 34, order of the wires 13) |
| Valid | before 1,126,016, after 1,125,969 |
| Time | 106 s |

| `nlu/` | Count |
| --- | --- |
| Messages | 16,263, of which 1,170 with a contraction |
| Circuits | 16,349; rewritten 1,190, not rewritten 0 |
| Valid | before 16,349, after 16,349 |
| Time | 1 s |

| `annotations/syntax/v1/judged/` | Count |
| --- | --- |
| Files, to change | 478, 124 |
| Circuits | 515,635, of which 76,860 with a contraction |
| Rewritten | 76,820 |
| Not rewritten | 38 (order of the wires 21, one word now 16, places 1) |
| Valid | before 515,635, after 515,597 |
| Stored cores | 515,635 of 515,635 equal the computed ones |
| Time | 113 s |

The other folders of `annotations/syntax/v1/` hold circuits too: `verified/` 138,896 lines, 14,170 to rewrite, none fails; `reference/` 2,107 lines, 118 to rewrite; `provisional/` (the picks, local only) 733,149 lines with three circuits each, 130,769 lines to rewrite, 42 lines left.

What was rewritten in `syntactic/`, by piece: "'s" to "is" 60,047 (as `verb` 52,811, `auxiliary` 6,845) and to "has" 520; "'m" 39,446; "'d" to "would" 36,314, "did" 55, "had" 39; "n't" 21,779 (as `negation` 21,652); "'ll" 19,477; "'s" of "let's" to "us" 14,364; "'re" 4,654; "'ve" 4,115; "ca" 2,042; "wo" 1,121; "sha" 1.

### Circuits that are not rewritten

They are listed, not guessed (`--failures out.jsonl` writes the full list). Ten examples of each reason, from `syntactic/` unless said otherwise.

**One word now** (34 labels, 16 judged): the circuit quotes "ai" and "n't" in two values, and "ain't" is one word after the change.

- "I guess she ain’t been much spoiled" — `auxiliary="ai"` (general/long-texts/gutenberg/0001.csv)
- "and there ain’t no better place for that" (gutenberg/0001.csv)
- "Oh, hang her, ain’t I ever going to get ..." (gutenberg/0002.csv)
- "if it ain’t raised then you kill them" (gutenberg/0004.csv)
- "No it ain’t, Huck, no it ain’t." — `verb="ai"` (gutenberg/0004.csv)
- "Injun Joe’s ghost ain’t a going to come around" (gutenberg/0004.csv)
- "You ain’t a-going to let me inside" (gutenberg/0004.csv)
- "It warn’t locked!" — `verb="war"` (gutenberg/0005.csv)
- "I Yesdon't have a particular one in mind yet." — `auxiliary="Yesdo"` (judged, codex-03-01)
- "Ain't that expensive?" — `verb="Ai"` (judged, codex-04-01)

**Order of the wires** (13 labels, 21 judged): the message has "'s" twice with different readings, and the wires are written in an order that gives a possessive the place of the verb. These labels are wrong today already; the split pieces hid it.

- "Where's Steve's office?" — `marker="'s"` would become "is" (general/smcalflow/0055.csv)
- "What's next month's first appointment?" (smcalflow/0111.csv)
- "Let's change it's t-shirt color to red" (magicbrush/0023.csv)
- "Yes instead put Doctor's appointment in it's place." (smcalflow/0686.csv)
- "I do like Will Smith's movies. Can you check it's current review score?" (taskmaster/0278.csv)
- "What's the Yelp review for Jack's? What's it's overall rating ..." (taskmaster/0704.csv)
- "And what's Family Jewels's RT score?" (taskmaster/0745.csv)
- "... no idea of it's title. I know it's got Merlin ..." (taskmaster/1027.csv)
- "somewhere that's kid friendly, with a kid's menu" — `modifier="'s"` (taskmaster/1842.csv)
- "what's today's high temp supposed to be" (judged, codex-02-01)

**Places** (1 judged): "No, not now, there isn't any preferred seating or anything is there?" — the clause of "isn't" has to stand before the other clause to get its own "is", and after it to get its own "not"; no order of the wires gives both.

### Circuits rewritten with a note

| Note | Labels, judged; what it means |
| --- | --- |
| Order decides | 2,418, 1,934. The message has the same piece twice with different full words ("what's Leon's email"). Each value keeps the occurrence the validator gave it; every full word lands under a verb key, so the circuit is taken as right. |
| Another key | 371, 614. A full word alone under a key where none is expected: "flip the chart onto it's side" gives `marker="is"`. Nearly all are spelling errors in the message ("it's" for "its", "who's" for "whose", "what's song"). |
| Several words | 634, 204. A value of several words holds a contraction, mostly a quoted title or text: `head="Let's start with the numbers"` becomes "Let us start with the numbers". |
| Wires reordered | 27, 96. A full word equals another word of the message ("ok so the review is done, what's next"): the wires are written in another order so that every value keeps its place. |

## Open cases

| Case | What the prepared rules do, and the choice |
| --- | --- |
| "ain't" and other forms that are no auxiliary + "not" (50 circuits) | One word. The negation is then no separate value, and the 50 circuits need a new label. Other choice: read it by its subject ("I ain't" as "am not", "it ain't" as "is not"). Recommended: keep it one word. |
| "'s" as "has" | Only when the next word is "been" or "got". "it's always been" (about 25 messages) and "he's done it" read "is". A list of participles would name content words, which the rules forbid. |
| "'d" as "had" | Only before "better", "been", "got". About a dozen of the 36,500 "'d" in the labels are "had" before another participle ("I'd had", "he'd said") and read "would". |
| Noun + "'s" as a verb ("the weather's nice", "one's better") | Stays `verb="'s"`: about 780 of the 26,000 "'s" after nouns and names in the labels, and 215 of the 257 "one's". |
| "it's" written for "its" | Cut as "it" + "is", so the label says `marker="is"`. Recommended: send these messages to the spelling dataset. |
| Quoted text inside a value | A title or a text to be shown is written with its full words. The letters of the message are found again from the places of the words (`placements` of `validateSyntax`, then `start` and `end`). |
| A value written with the split piece after the change | Not valid: `auxiliary="'s"` for "it's" is refused, so that one message has one spelling of its circuit. A value of several words may hold "isn't" as the message has it. |
| Two contractions in one word ("I'd've") | Only the last piece is cut, as today. None in the data. |

## Steps to apply

1. Wait until no labelling job writes into `webmeet-dataset` or reads circuits it wrote before.
2. Merge this branch. The default stays `'split'`, so nothing changes yet.
3. Run the dry run again on the data of that day and read the failures (4 minutes).
4. Run the tool with `--write` in place of `--dry-run` over `syntactic`, `nlu`, `annotations/syntax/v1/judged`, `verified`, `reference` and, where it is kept, `provisional`. Commit the dataset.
5. Set `CONTRACTIONS = 'expand'` in `lib/syntax.mjs`. Update the six tests that name the old pieces, `tests/benchmark/syntax/rules.md` line 94 and `README.md` line 285 ("let's": "us", no longer "'s"), and the pages `docs/reference/library.md`, `docs/schema/clause-and-nominal.md`, `docs/concepts/grammar-clause.md`, `docs/reference/glossary.md`.
6. Give the circuits that were not rewritten (47 labels, 38 judged) a new label by hand or by a judge.
7. Readers: see below. Then measure on a fresh official sample.

Steps 1 to 6 are about half a day of work; the tool itself runs for about 5 minutes. Circuits that a job wrote with the split pieces and publishes later can be rewritten with the same tool.

## What has to be made again

| Piece | What it needs |
| --- | --- |
| spaCy reader (`strategies/spacy`, `spacy-direct`, `neural-dependencies/syntax-circuit.mjs`) | No training. spaCy's tokens are tied to words by their places (lines 56-57), and values are written through `writeCircuit`, so the circuits hold the full words at once. Its rules read the letters of the message (`unit.value`, line 83), so the lists in `spacy-direct/word-repairs.mjs` ("'s", "'m", "ca", "wo") keep working. To mend: "ain't" becomes one unit of two tokens whose main token is the negation. The learned tables (`describing-words.mjs`, `command-openers.mjs`, `discourse-words.mjs`) are keyed by word text: learn them again only together with a change of `unit.value`. |
| rVSS (`strategies/rvss`) | To train again. Words reach the model as texts (`index.mjs` `inputOf`, `model/export.mjs`); there is no vocabulary file, a word's vector is made from its text and letter trigrams (`model/core.py`). Make again: the exports `distill15g.jsonl`, `distill15.jsonl`, `distill19s.jsonl`, `labels.jsonl` (`model/export.mjs` cuts the words again from each text; the moves go by position and stay), the prepared sets (`model/prep.py`), `fresh-f-inputs.jsonl` and the dev inputs (`model/io.mjs`), then `model.pt` (13 to 24 minutes on the GPU). All under `.local-data/rvss/model/`. |
| Station HMM (hidden Markov model over word classes, `strategies/hmm-rules/model/model.json`) | Not trained again: it cuts its own tokens, and `rvss/data/stations.mjs` ties them to words by place. The station files (`stations.jsonl`, `stations-general.jsonl`, `stations-fresh-f.jsonl`) are keyed by the words of a message joined together, so they are written again. |
| brainVSS E1 (`strategies/brainvss/e1`) | To train again. `prep.py` takes the words from rVSS's export and from `.local-data/brainvss/b1/fresh-f.jsonl` (`b1/eval-set.mjs`); its vocabulary (`.vocab.json`) and the learned rows per word are keyed by the exact word text. Make again: `b1/fresh-f.jsonl`, `run.sh prep`, a training run (21 minutes on the GPU), and run `tests/brainvss-e1-parity.test.mjs`. `write.mjs` writes through `writeCircuit` and needs nothing. |
| Messages with a word that is one word now (about 50) | Their stored moves no longer fit the number of words: drop them from the exports or derive them again. |
| Cores of the judged registry | Nothing. |
| Frozen readers (hmm-rules, z3, prolog, distilbert, neuro-*) | They slice the message or hold a copy of the old cutter, so their circuits for messages with a contraction become invalid. Not mended unless a reader is taken up again. |
| Older run outputs (`eval-results/`, `.local-data/`) | They hold circuits with the split pieces. A tool that validates them after the change finds those of messages with a contraction invalid. |

### Code that uses the places of words

| Where | What it does |
| --- | --- |
| `lib/syntax.mjs`, `writeCircuit` | Done: a value with a full word is written from the words, not sliced from the message. |
| `tests/benchmark/syntax/longtext/measure.mjs`, `official/official-lib.mjs`, `official/run-official.mjs`, `codex/long-label.mjs` | Slice the message into shorter messages by word places. Safe: the pieces are cut again. |
| `tests/benchmark/syntax/convert-nlu.mjs` line 52 | Compares the letters of a span with word lists. A tool of the first conversion, not in use. |
| `tests/spacy-syntax.test.mjs` lines 700, 979, 1375, 1672; `tests/syntax-benchmark.test.mjs` lines 931-933 | Look up wires by "'s" and "'d", or hold "let's" with `head="'s"`: to rewrite with the full words. |
| `tests/hmm-rules-syntax.test.mjs` line 46 | Expects `negation="n't"` from the frozen hmm-rules reader, which slices the message. |
| `lib/check-analysis.mjs` line 222, `strategies/spacy-direct/project.mjs` line 7, `strategies/hmm-rules/src/tokens.mjs` line 4 | Copies of the old cutter for the `nlu` schema, a legacy path and the HMM. They do not follow the constant. |
| `rvss/model/io.mjs`, `rvss/model/export.mjs`, `brainvss/e1/write.mjs`, `prep.py`, `run.sh` | Name the main checkout by its full path, so they use its `lib/syntax.mjs` whatever folder they are run from. |

With the default set to `'expand'` and nothing else changed, `npm test` fails in six more tests than today: the five test places above and the frozen hmm-rules test.

Next: [Later work](later-work.md)

Up: [Project](README.md)
