# lib/words: words beside the syntax

What kind of word a word is, and which words it may be a form of. A syntax circuit does not say: "every", "the",
"three" and "red" are each a dependent of their nominal, and a verb stands as it is written. An application that must
tell them apart asks here and keeps no lists of English grammar of its own.

| File | What it holds |
| --- | --- |
| `english.mjs` | Function words by class, the forms of be, have and do, the modals. Written by hand; this file is their source. Only words of grammar. |
| `english-forms.mjs` | Irregular forms and number words. Generated: `node tools/words-forms.mjs`, from the table `en.forms` of the lexicon. |
| `index.mjs` | `classesOf`, `isOf`, `auxiliaryOf`, `numberOf`, `baseForms`, `isFormOf`, `formAmong`, `looksPlural`, `wordDetail`, `detailOf`. |

Rules of this folder:

- It stands alone. `index.mjs` imports its two tables and nothing else, and reads no file, so the three modules run in
  a browser and can be copied as they are into another project. `tests/words.test.mjs` checks this.
- It has no part in the semantic-goal layer: no code and no table is shared with it.
- It reads a circuit and never changes one.
- A word of content is never added to `english.mjs`.

Reference: [docs/reference/library.md](../../docs/reference/library.md#libwords).
