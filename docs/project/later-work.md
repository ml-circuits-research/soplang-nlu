[Home](../README.md) › [Project](README.md) › Later work: richer inputs and the schema

# Later work: richer inputs, and how word categories meet the schema

This page records work the owner asked to keep in view (2026-11-30). It is for after the readers work on plain text.
Kind: Explanation (plan).

## 1. Word categories and the schema: is there a mechanical link?

The owner's intuition: the categories (roles) of words that a reader discovers and the formalisation schema must be
linked mechanically. Where the input has more dimensions (equations, notations, serialised diagrams, code), the
schema will have to grow with the categories.

| Point | What we know |
| --- | --- |
| How brainVSS gets word categories | 64 kind stars are learned with the reader. Each word is softly cleaned against them from its ±3 word window, and a second level reads the window of kinds. The posteriors of a station HMM (hidden Markov model) are also an input. That HMM was learned unsupervised before training, and its legend names only function words. The number 64 is fixed in advance; no dictionary or tagger is used (owner decision). See [brainVSS design](../../strategies/brainvss/DESIGN.md). |
| What the kinds are good for | Key placement: word keys 95-97% right; with the gold grouping, GOAL 90.6%. |
| What the schema also needs | Wire boundaries (when a wire opens and closes) are a property of the wire, not of one word: what the wire already holds, which wire holds it, what comes next. The book's gate was one number per word category, which is a level mismatch. Measured: E1c's close errors do not depend on how sure its word kind is. They depend on its pair memories (5.4% vs 0.3% by memory sharpness), and the top kind gets only 0.11 of the probability on average. |
| Test (night of 2026-11-30, Opus agent) | Purity of the kinds against gold keys, head vs dependent, and opens/closes at the word. An oracle-kind upper bound: how many of the 829 close and 444 open errors disappear if the gates see the gold key. How often training labels disagree on boundaries for the same pattern. Results go into [Changes against the book](../brainvss/book-changes.md) and here. |
| Result of the test (fresh f, 29,813 words, E1c teacher-forced) | **The kinds carry a word's role well.** Linear probe on the 64-kind posterior: gold key 92.0% (baseline 32.8%), head vs dependent 94.8% (55.9%). They carry what happens at the word only partly: closes before the word 88.0% (78.7%), opens 82.7% (58.6%). **Perfect word kinds barely help closing:** gold-key one-hots for the incoming word, the opener and the previous member, with their conjunctions, remove at most 44 of 824 close errors (5%). So the information missing for closes lies in the wire's state and in lexical attachment, not in the word categories. Open errors fall from 443 to 235, but this is inflated, because a word's key largely names the wire type it lands in. **Label convention drift** (patterns of two words, punctuation, word and next word, seen at least 20 times) is about 1.6-3.1% of words against the pattern's majority. That is of the order of E1c's close error rate, so it adds to both readers' irreducible error but does not separate them. Messages with sentence punctuation inside kept as one top wire: judge 22%, written 25%, general 8.7%. Records: `strategies/brainvss/e1/OPUS-ROOT-CAUSE.md` (Opus agent). |
| Values of several words | The schema already lets a key's value hold several words (a clock time such as "5 PM", names, dates). The convention for which word is the head ("5" or "PM") is not settled: both readers make "PM" the head, while Codex's rules make the hour the head. To decide in the second cleaning phase. |

## 2. Inputs beyond plain text (after the readers work on text)

| Input | What it would need |
| --- | --- |
| Formulas and equations | Tokens that are not words, nested structure (operators, arguments), probably new wire types or keys |
| Notations (units, times, dates, identifiers) | Multi-word or multi-symbol key values with a fixed inner structure |
| Serialised diagrams | Nodes and edges as wires; references back to earlier elements (the reader's point and reopen moves) |
| Code | Nested blocks, identifiers bound across lines, long-distance references; streaming over safe cuts as for long texts |

## 3. Punctuation and layout today

| Point | State |
| --- | --- |
| Punctuation | Kept and used. The readers place words; each gap between words keeps its punctuation (",", "?", "." ...). It is evidence in the kind window and for the clause form, never a fixed rule. The datasets keep it in the messages. **Owner's position (2026-11-30):** people often misplace commas and other marks, so a reader must not lean on them; they help mostly with lists (commas, semicolons). To measure: each reader on the same messages with the commas removed, and training with marks dropped at random if a reader proves fragile. |
| Coordination with commas | Read as coordination wires; the commas are evidence in the gaps. |
| Contractions and possessives | Today they are split in two words, as in the Penn Treebank convention (`lib/syntax.mjs`, `wordsOf`): "isn't" is "is" + "n't", "it's" is "it" + "'s", "can't" is "ca" + "n't", "user's" is "user" + "'s". **Owner's decision (2026-11-30): to fix at the first occasion.** "ca", "wo", "n't" and a verb written "'s" are not words. A contraction is to be read as a macro for its full words: "can't" as "can not", "isn't" as "is not", "it's" as "it is". The possessive "'s" ("user's") stays a separate word. Each word keeps its place in the text, so nothing is lost. Size: 197,902 of the 1,125,892 messages of `syntax/train/` hold a contraction or a "'s" ("n't" 20,921; "'s" after a pronoun 70,730; "'m", "'re", "'ve", "'ll", "'d" 96,694), and 1,832 of the 16,263 of `syntax/eval/nlu/`. The change touches the word cutter, the validator, every label and judged circuit (a mechanical migration), and the readers' training data; it is prepared apart and applied when no labelling job is writing. Prepared on the branch `contractions-expand` (plan and dry run: `docs/project/contractions-migration.md` there). The owner accepted the defaults for the doubtful cases (2026-11-30): "ain't" stays one word; a quoted value is written with the full words; "it's" typed for "its" goes to the spelling dataset; "has" and "had" are recognised only from the next word. **To watch:** the benchmark report must give each reader's GOAL apart for the messages with a contraction ("let's", "isn't", "it's", "'d" ...) and for the others, before and after the change, so that reading failures in these zones are seen. |
| Line breaks | Invisible to the readers: a gap keeps only punctuation. The long-text tools add a "." where a message has no final mark (`tests/benchmark/syntax/longtext/`). Layout (lists, tables, code indentation) will need its own evidence. |

Up: [Project](README.md)
