# Strict judge (Claude) of Gemini v3 and spaCy circuits on the measure set

The question: how many qa-formaliser circuits written by Gemini 4 Hydrogen low (v3 questions) are really acceptable?
The earlier figure, 91%, counts exact label matches plus circuits a lenient judge (DeepSeek Flash) accepted. spaCy's
circuits of the same 100 texts are the control.

## Method

- `build-packet.mjs` builds a blind packet (`packet.jsonl`). For each of the 100 rows of `../measure.jsonl` it holds
  the text, the Gemini v3 circuit (`../readings-measure-agy-v3.jsonl`) and the spaCy circuit (`../readers/spacy.jsonl`).
  The rows are shuffled with a fixed seed, and each pair is labelled A/B in a random order.
- The circuits are normalised so that the reader's style does not show: wire ids are renamed `w1`, `w2`, … in order,
  empty values (Gemini writes `discourse=""`) are dropped, and keys stand in a fixed order. The key (`key.jsonl`) was
  not opened until all 200 verdicts were written.
- The judge (Claude Opus, this session) read every text and judged every circuit item by item against
  `tests/benchmark/syntax/rules.md`, with the grades of `judge-batch.mjs`: L8 accepts; L1 to L6 reject.
- Strict means any real error in attachment, clause, noun phrase or coordination rejects. The alternative
  conventions documented in `../README.md` are accepted. These are: where a relation starts (the clause or a noun
  phrase grammar allows), `$` as a dependent or a head, who/which/that/where as a marker or as a noun phrase or
  modifier, "However"/"So" as a modifier or discourse, and multi-word names whole or split. The existing labels were
  not used as truth.
- A code or table piece written as one literal nominal in a fragment is accepted (rules: "a code span mentioned as a
  unit"). A shredded code reading with keywords as verbs or modifiers is rejected.
- `score.mjs` unblinds the verdicts and compares them with the lenient figure (exact match or DeepSeek `L8`, from
  `../judge/`).

## Results

Strict acceptance (L8), 25 rows per bucket (length in words):

| Reader | 1-10 | 11-20 | 21-40 | 41+ | all |
| --- | ---: | ---: | ---: | ---: | ---: |
| qa, Gemini v3 | 96% | 96% | 88% | 64% | **86%** |
| spaCy | 96% | 80% | 60% | 36% | **68%** |

The lenient figures for the same circuits were Gemini 91% and spaCy 75%.

- Gemini against the lenient figure: 91 circuits were lenient-accepted. Strictly, 84 of them pass and **7 are
  rejected**. All 7 are among the 52 circuits that DeepSeek accepted without an exact label match (13% of those). No
  circuit that exactly matches its label was rejected. Of the 9 that the lenient count rejected, 2 are strictly
  acceptable: "that is a group" read as a relative clause, which grammar allows (m79), and "each" as a second
  complement of "cost" (m20).
- Per text: both readers accepted on 62 texts, only Gemini on 24, only spaCy on 6, neither on 8.
- Gemini's rejections by grade: L3 (wrong wire or tie) 10, L6 (left untied, pairing lost) 2, L1 (wrong clause) 1,
  L2 (content held as discourse) 1. spaCy's: L3 20, L1 9, L5 (clause lost) 2, L2 1.

### Gemini's errors (14)

| Kind | Rows |
| --- | --- |
| Linking words or quantity phrases of several words split | "half as many egg rolls" (m14); "as well as" (m80); "that for" made one marker (m91) |
| Parentheticals, item labels and item numbers placed wrong | "(previously Ventresca)" on the main clause (m99); "(1)", "(2)" as discourse (m97); item number "6" left untied (m55) |
| Coordination wrong | an imperative "attach" joined with "mentioning" inside a "by" relation (m89); the "and"s that join "between" phrases held as discourse (m87) |
| Clause structure | "how dystopian stories … tend to be" with "dystopian" in the noun phrase (m43); "if not need to ask …" with the requests taken into the condition (m88); one nominal both the end of "at" and the subject of "showed" (m96) |
| Pairing lost | "100 tents in the north … and twice that number on the east side" (m63) |
| Code and quoted titles | a code block packed into one nominal headed "337", with empty clauses (m94); a quoted title split, with "to" and "from" as dependents (m60) |

Errors grow with length: 1 per bucket up to 20 words, 3 in 21-40, 9 in 41+. In 41+ most texts are odd: code,
formulas, tables, broken paragraphs.

spaCy's typical errors: commands lost (a verb held as a dependent or modifier), "that is" and "as well as" held
inside a noun phrase, linking words held as dependents ("between", "to", "from"), subject and complement swapped
("What is X ranked"), "who knows" as declarative, and code split into nonsense clauses.

### Borderline calls (accepted)

These were accepted; a stricter reading could reject a few of them:

- an infinitive "to" with nothing before it in the piece, held as discourse (Gemini) or as a modifier (spaCy) (m5);
- "k" of "k." held as a modifier of the next sentence (spaCy, m87);
- "But I'm ready" joined to the clause that ends right before it, inside a "when" relation; rules item 108 allows it
  (Gemini, m85);
- a heading nominal tied to its clause but with no fragment wrapper (Gemini, m38);
- a bracketed list held as a second complement rather than tied to the noun it explains (spaCy, m100).

Rejecting all of them would lower each reader by about 3 points.

## Limits

- One judge, one pass, no second opinion. The judge knew that one reader of each pair was Gemini and the other
  spaCy. Some surface traces remain after normalisation: spaCy splits some hyphenated words and Gemini keeps them.
  They were not used.
- The v3 questions were tuned after a look at about ten measure errors, so Gemini's figure on these rows is a little
  optimistic (see `../README.md`).

## Files

| File | Contents |
| --- | --- |
| `build-packet.mjs` | Builds `packet.jsonl` and `key.jsonl` (seed 20261205). |
| `packet.jsonl` | 100 lines: `n`, `text`, normalised circuits `A` and `B`. |
| `key.jsonl` | `n`, row id, bucket, words, and which reader is `A` and which is `B`. |
| `verdicts.jsonl` | 200 lines: `n`, `slot`, `verdict`, `grade`, `note` (the reason, naming the wrong item). |
| `score.mjs` | Unblinds and prints the tables and the comparison above. |
