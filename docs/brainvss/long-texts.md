[Home](../README.md) › [brainVSS](README.md) › Long texts

# Long texts: cut, read the pieces, join (2026-12-05)

This page: the direction for reading long sentences and paragraphs with brainVSS, cutting them into clause pieces
first, and what was measured. Kind: Explanation.

Not in the library yet: these are experiments in `strategies/cut-then-read/` and `strategies/cutter/`.

Since 2026-12-06 the cut can also come from the cut head of [syntacticSegmenter](syntactic-segmenter.md)
(`strategies/cutter/e2e.mjs --segmenter=<dir>`, `cut-rows.mjs --segmenter=<dir>`): exact cut 85.1% on the tiny cutter's
test split against its 81.8%.

## Why cut

On official v3 the installed brainVSS accepts 42.0% of real pieces of 21-40 words and 14.0% of 41+ words; spaCy
67.7% and 35.5%. Per decision brainVSS stays accurate on long sentences, but a long sentence needs many decisions and
holds more unseen constructions ([capacity diagnosis](../../eval-results/2026-12-04-brainvss-capacity/README.md)).
Short texts are easy for every reader, so the owner's idea (2026-12-05): cut a long text into short pieces, let
brainVSS read them, join the circuits in code.

## Short names used on this page

| Name | Meaning |
| --- | --- |
| cut-then-read | The method: cut, ask what each dependent piece attaches to, read each piece, join ([README](../../strategies/cut-then-read/README.md)). |
| joint | A linking word that opens a piece and belongs to no piece: "that", "if", the "to" of an infinitive, "and" between clauses. |
| join | Code that ties the piece circuits with relations (marker = the joint) and coordinations, then checks the result. |
| tiny cutter | A 4-layer transformer encoder (2.8 M parameters, 5.4 MB, 4 ms per text on the CPU) that cuts a text and names each piece's attach word. |
| tiny-it2 | The tiny cutter of iteration 2, learned from 23,338 texts cut by Qwen4 and DeepSeek. |
| tiny-circ | The tiny cutter of iteration 3, learned from cuts computed from gold circuits. |
| max 0 / max 20 | Pieces as cut / short pieces merged back into the piece they attach to while it stays at most 20 words. |
| strict judge | Fresh Claude Opus agents judging blind: circuits normalised and shuffled, no reader names. |
| the 50 long rows | 25 texts of 21-40 words and 25 of 41+ words from real training segments (`eval-results/2026-12-05-qa-formaliser/measure.jsonl`); many 41+ rows are code, tables or lyrics. |

## What a piece is

First the cut followed prompt rules given to Qwen4 and DeepSeek. The two writers agreed on only about 30% of whole
cuts, so no model could score far above that. The fix was a crisp definition: **a piece is one clause of the syntax
circuit**, and the cut is computed by code from the gold circuit (`strategies/cutter/cut-from-circuit.mjs`). Joining
the pieces back gives the original circuit exactly for 97.6% of 237,216 texts
([cut from circuits](../../eval-results/2026-12-05-cut-from-circuits/README.md)).

## Results on the 50 long rows (strict judge)

Accepted texts of 50. Small differences (1-3 texts) are within the noise of 50 texts.

| Cut + reader | Accepted |
| --- | --- |
| brainVSS c14, whole text (lenient DeepSeek judge) | 22% |
| spaCy, whole text | 48% |
| Gemini cut + brainVSS c14, max 20 | 42% |
| Qwen4 cut + brainVSS c14 | 30% |
| tiny-it2 + c14, max 0 / max 20 | 26% / 28% |
| tiny-it2 + c17ns, max 0 / max 20 | 28% / **36%** |
| tiny-circ + c17ns, max 0 / max 20 | 28% / 34% |
| tiny-circ + c18, max 0 / max 20 | 26% / 32% |
| Gemini cut + qa-formaliser (a language-model reader) | 76% |

c17ns is model 17, trained with pieces cut with no style token; c18 is model 18, trained with pieces cut by code
from the gold circuits ([The models](models.md)).

What the numbers say:

- Cutting helps brainVSS a lot on long text (22% whole against 36-42% cut), but it is far from the 95% target.
- **Most rejections are brainVSS reading a piece wrongly**, not the cut: with the Gemini cut, 25 of 29 brainVSS
  rejections came from the piece reader. Typical: a word in the wrong category ("wet", "centered", "moves"), a
  "to" clause's second verb written as a command, code and tables broken into words.
- Merging back to 20 words (max 20) helps every reader by 1-4 texts and halves the join's errors.
- The tiny cutter is close to Qwen4 on the cut itself (exact cut 38% against 29% on DeepSeek's cuts) at a fraction
  of the size; tiny-circ learns the crisp cut far better (81.8% exact on held-out text, 34% on 21+ word real texts),
  but end to end it is not better yet.

Records: [cut-then-read](../../eval-results/2026-12-05-cut-then-read/README.md) ·
[tiny cutter](../../eval-results/2026-12-05-tiny-cutter/README.md) ·
[pieces and c17ns](../../eval-results/2026-12-05-pieces-c17/README.md) · [c18](../../eval-results/2026-12-05-c18/README.md).

## What the join cannot do yet

A reverse check joined perfect piece circuits (cut out of the gold circuit) back together: only 64.5% gave the whole
gold circuit with the cutter's attachments, 73.0% with gold attachments.

| Gap | Status |
| --- | --- |
| A noun phrase cut off its verb with no joint becomes a fragment (no tie for a subject or complement) | open |
| A list of 3+ items cut across pieces becomes several two-item coordinations | open; "A, B and C" as one coordination fixed for the circuit cut |
| A piece with no joint after a main clause | fixed: coordinated with the clause its attachment names |
| A coordinated verb after "to", or a bare verb after "help", left as a command | fixed 2026-12-05 (set back to nonfinite, with a unit test) |

## In the library: long pieces cut at quotes, brackets, colons and line breaks (2026-12-06)

Since 2026-12-06 brainVSS reads a piece of more than 20 words in parts (`lib/long-piece-cut.mjs`). It cuts out a quoted
passage of 3+ words, which stands as the placeholder `X` in its host. It cuts out a bracketed passage of 3+ words, and it
cuts at a colon (after 3+ words) and at a line break. Code joins the circuits: a nominal quote takes the place of `X`; a
clause quote, or a bracketed passage, is tied by a relation without a marker. Only punctuation decides a cut. On official
v3 (one judge), c21 + selector: 21-40 words 60.4% → 66.0%, 41+ 18.3% → 26.9%, normal text 82.9% → 83.4%, NLU unchanged
([long-piece cuts](../../eval-results/2026-12-06-long-piece-cuts/README.md)).

The same cuts on short pieces (20 words or fewer: brackets, colons, a heading above a `[...]` line), and reading "i.e."
or "such as" as one input word, were measured apart on 2026-12-06. Each gives +3 normal-text occurrences (noise), and both
are off by default. Headings above `[...]` lines and bracketed asides gain, colons lose. Joining words the model was
trained on split needs a retrain ([short-piece cuts and reader units](../../eval-results/2026-12-06-short-cuts-abbr/README.md)).
Re-measured on the installed reader (c22 + ensemble chooser), part by part: brackets (+6) and `[...]` lines (+4) are
**on by default since 2026-12-06**; colons and units stay off ([small fixes stacked](../../eval-results/2026-12-06-small-fixes-stack/README.md)).

## Where this sits in the design

The design's route for long texts is B0: wires condensed into blocks and one text star
([What works](experiments-working.md#b0-blocks-for-long-texts-nothing-learned)). B0 still reads back a text's own
circuit, but reading a long text is now planned as cut-then-read, with a cutter outside brainVSS. This is listed in
[Changes against the book](book-changes.md).

---

Next: [The plan](plan.md) · Up: [brainVSS](README.md)
