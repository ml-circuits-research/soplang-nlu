# Why brainVSS c17ns is rejected on real pieces (official benchmark v3), 2026-12-05

A diagnosis of the installed reader brainVSS c17ns (`v16ns-ka-c17ns-slim`) on the real part of official benchmark v3
(`../2026-12-04-official-3/`). It reads 70.6% of the 5,250 real pieces acceptably (judge grade L8 or better); spaCy
reads 82.3%. The question: what goes wrong in the other 29.4%, and which fix would gain the most. No GPU, no external
model calls; one person read every sampled circuit next to the judge's note and `tests/benchmark/syntax/rules.md`.

## Normal text and the non-prose filter

Owner decision 2026-12-05: the target is above 95% (toward 99%) on normal text. Code, formulas, tables, markup, logs,
data records and texts in another script are out of scope. The filter
`tests/benchmark/syntax/official/prose-filter.mjs` marks a piece as non-prose by shape only: punctuation, symbols, letter
case inside a token, digits, line layout and the script of the letters. It names no content word. Its rules are listed at
the head of the module; the unit cases are in `tests/prose-filter.test.mjs`. Light markup inside a sentence (a
**bold** span, a list label such as "a)", a heading line, an inline code span, a link) leaves a piece prose, and so do broken
grammar, run-ons and typos.

It marks 259 of the 5,250 real pieces (4.9%) as non-prose: JSON keys, Python and C++ lines, LaTeX, formulas, chemical
equations, arrow notation ("seed -> young plant"), image-prompt templates with Chinese text.

| Real pieces of official v3 | pieces | brainVSS c17ns | brainVSS c14 | spaCy |
| --- | ---: | ---: | ---: | ---: |
| all | 5,250 | 70.6% (3,707) | 69.0% (3,621) | 82.3% (4,319) |
| normal text (prose) | 4,991 | **71.2%** (3,556) | 69.8% (3,484) | 83.6% (4,171) |
| non-prose | 259 | 58.3% (151) | 52.9% (137) | 57.1% (148) |
| prose, 1-10 words | 2,324 | 83.5% | 82.7% | 88.3% |
| prose, 11-20 words | 1,911 | 68.8% | 67.0% | 84.9% |
| prose, 21-40 words | 673 | 43.1% | 40.1% | 69.4% |
| prose, 41+ words | 88 | 11.4% | 13.6% | 36.4% |
| turns, every piece accepted (all 1,533 uncapped turns) | 1,533 | 46.1% | 43.8% | 64.5% |
| turns made only of prose pieces | 1,498 | 46.6% | 44.6% | 65.4% |

Removing non-prose moves c17ns by only 0.6 points. Its errors are on normal text: 1,435 rejected prose
occurrences. To reach 95% it may lose at most about 250, so about 1,185 must be fixed (83% of today's rejections). spaCy's
reading is accepted for about 72% of them.

## Sample and method

150 distinct rejected c17ns texts from the real pieces (NLU texts excluded; 7 pieces with no valid reading left out),
drawn with `random.Random(20261205)` from the sorted texts of each length bucket: 40 of 1-10 words, 40 of 11-20, 40 of
21-40 and 30 of 41+ (words as `wordsOf` of `lib/syntax.mjs` counts them). Each got one main cause and an optional second,
whether spaCy's reading of the same text is accepted (from the same verdicts), and whether the error is decidable from the
words within 3 positions ("local") or needs longer context. The shares are weighted back to the rejected piece
occurrences of each bucket (407 / 647 / 409 / 80 of 1,543). With 150 cases, one case is about 0.7% and a share has a margin
of about ±4 to ±6 points. Sample with causes: `sample.jsonl` (texts as keys, the circuit, the judge's note, the cause and
a short comment).

"Words without category" are the words the model saw fewer than 5 times in training (`kindrow` = the unseen row of
`model.pt`): 3.4% of the words of accepted pieces and 5.1% of rejected ones; 27% of accepted and 43% of rejected pieces hold
one. They come with harder text, but they are the main cause in only 7% of the sample.

## Causes on normal text (141 prose cases of the sample)

| Cause | 1-10 (n=37) | 11-20 (n=39) | 21-40 (n=38) | 41+ (n=27) | all | est. share of rejected occurrences | spaCy accepted | decidable within 3 words |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| clause boundary / clause form | 6 (16%) | 8 (21%) | 8 (21%) | 4 (15%) | 26 | 19.2% (~276) | 19/26 | 17/26 |
| part-of-speech ambiguity of a known word | 9 (24%) | 6 (15%) | 6 (16%) | 5 (19%) | 26 | 18.0% (~259) | 21/26 | 25/26 |
| odd text (code, table, heading, list, broken grammar) | 4 (11%) | 4 (10%) | 6 (16%) | 8 (30%) | 22 | 12.9% (~185) | 11/22 | 21/22 |
| attachment | 3 (8%) | 8 (21%) | 1 (3%) | 1 (4%) | 13 | 11.6% (~166) | 10/13 | 9/13 |
| multi-word expression / linking word / quantity phrase | 5 (14%) | 5 (13%) | 2 (5%) | 1 (4%) | 13 | 10.5% (~151) | 10/13 | 13/13 |
| coordination | 1 (3%) | 1 (3%) | 8 (21%) | 2 (7%) | 12 | 7.8% (~111) | 8/12 | 2/12 |
| rare word | 4 (11%) | 3 (8%) | 1 (3%) | 3 (11%) | 11 | 7.4% (~106) | 7/11 | 11/11 |
| other: quotation or mentioned expression | 1 (3%) | 3 (8%) | 4 (11%) | 3 (11%) | 11 | 7.3% (~105) | 7/11 | 10/11 |
| judge error | 0 | 1 (3%) | 2 (5%) | 0 | 3 | 2.5% (~35) | 1/3 | 1/3 |
| label convention | 2 (5%) | 0 | 0 | 0 | 2 | 1.4% (~21) | 1/2 | 2/2 |
| other: form of address | 1 (3%) | 0 | 0 | 0 | 1 | 0.7% (~10) | 0/1 | 1/1 |
| other: parenthesis | 1 (3%) | 0 | 0 | 0 | 1 | 0.7% (~10) | 1/1 | 1/1 |
| all | 37 | 39 | 38 | 27 | 141 | 100% (1435) | 96/141 (weighted 72%) | 113/141 (weighted 82%) |

## Causes on all real pieces (150 cases)

| Cause | 1-10 (n=40) | 11-20 (n=40) | 21-40 (n=40) | 41+ (n=30) | all | est. share of rejected occurrences | spaCy accepted | decidable within 3 words |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| clause boundary / clause form | 6 (15%) | 8 (20%) | 8 (20%) | 4 (13%) | 26 | 18.3% (~283) | 19/26 | 17/26 |
| part-of-speech ambiguity of a known word | 9 (22%) | 6 (15%) | 6 (15%) | 5 (17%) | 26 | 17.1% (~263) | 21/26 | 25/26 |
| odd text (code, table, heading, list, broken grammar) | 7 (18%) | 5 (12%) | 8 (20%) | 11 (37%) | 31 | 17.1% (~263) | 15/31 | 30/31 |
| attachment | 3 (8%) | 8 (20%) | 1 (2%) | 1 (3%) | 13 | 11.2% (~173) | 10/13 | 9/13 |
| multi-word expression / linking word / quantity phrase | 5 (12%) | 5 (12%) | 2 (5%) | 1 (3%) | 13 | 10.0% (~155) | 10/13 | 13/13 |
| coordination | 1 (2%) | 1 (2%) | 8 (20%) | 2 (7%) | 12 | 7.4% (~113) | 8/12 | 2/12 |
| other: quotation or mentioned expression | 1 (2%) | 3 (8%) | 4 (10%) | 3 (10%) | 11 | 7.0% (~108) | 7/11 | 10/11 |
| rare word | 4 (10%) | 3 (8%) | 1 (2%) | 3 (10%) | 11 | 7.0% (~107) | 7/11 | 11/11 |
| judge error | 0 | 1 (2%) | 2 (5%) | 0 | 3 | 2.4% (~37) | 1/3 | 1/3 |
| label convention | 2 (5%) | 0 | 0 | 0 | 2 | 1.3% (~20) | 1/2 | 2/2 |
| other: form of address | 1 (2%) | 0 | 0 | 0 | 1 | 0.7% (~10) | 0/1 | 1/1 |
| other: parenthesis | 1 (2%) | 0 | 0 | 0 | 1 | 0.7% (~10) | 1/1 | 1/1 |
| all | 40 | 40 | 40 | 30 | 150 | 100% (1543) | 100/150 (weighted 70%) | 122/150 (weighted 83%) |

Second causes (all 150): odd text 20, part of speech 7, rare word 6, coordination 4, clause 2, attachment 2, multi-word expression 1, quotation 1.

## What the causes look like

**Clause boundary / clause form** (19%). The clause split or the form is wrong although the words show it. Three
sub-kinds: a finite verb after its subject written `nonfinite` (5: "the startup invested", "Carp settle", "Company X, with
CEO Amy Williams, reported"); the copula left as auxiliary while an adjective or participle becomes the verb (3: "is General
Relativity incompatible", "melons were not ready", "have both grown"); reduced relatives and participle clauses flattened
into a nominal ("items Dominick saw", "a chain operating thirty animal outlets", "mimicking the style"); question forms
("where's Natsuki?" written declarative, "what characters see" written interrogative).

**Part-of-speech ambiguity of a known word** (18%). The word has a category, but the wrong one for this place, and the
three words around it settle it (25 of 26 local). Verb read as noun (8: "Susan orders 3 magazines", "the warm air
evaporates", "each member posts", "Organizations share"); noun or adjective read as verb (10: "seminal works" with
"works" the verb, "Industrial Revolution" as a command, "short attention spans" with "spans" imperative); participle
adjectives ("two sorted arrays", "10 failed attempts"); possessive "'s" made the verb ("the LAMP stack's foundational
strength"); a word's role ("thanks" in a list of keywords held as discourse, "don't like" with "like" as discourse).
spaCy's reading of these texts is accepted for 21 of 26.

**Odd text left after the filter** (13%). Headings and titles ("**MySQL:** Serving as ..."), item labels tied into the
sentence ("d) Three boys are huddled" with "d" coordinated with the subject; "3-", "4-" labels), slide text, scraped web
text, run-ons with typos, deliberately broken grammar, prompt-hack text. Pieces cut in the middle ("Choose from:", "Finish
the song with:").

**Attachment** (12%). A phrase or clause tied to the wrong word: "to highlight key points" tied to "times" instead of
"Use"; "for how much money" tied to "sell" across a comma; "approaches Accenture to help" with "Accenture" the subject of
"help"; "makes people jealous" with "jealous" inside the nominal; "Which action will cause ..." with the subject left in a
separate fragment.

**Multi-word expression / linking word / quantity phrase** (10%), all local: "of course", "step by step", "what if",
"i.e." split into a marker "i" and a verb "e", "from above as" and "for to" merged into one marker, "a 1500 words blog
article" split in two, "3 of which" with "of" started at the clause, a subordinating "when" or a preposition "inside" held
as a modifier.

**Coordination** (8%), mostly 21+ words and needing long context (10 of 12): a list item left out ("details description,
environment, compositions, ..."; "5 cats" of four groups), wrong partners ("Two researchers from Stanford University and
the University of California"; "a conical flask and 25 ml of ..."), gapping without ellipsis ("Chun-Li getting 4 hits and
Cammy 2 hits"), correlatives ("neither ... nor ... but of").

**Rare word** (7%). A word without category made a verb or a modifier: "Permafrost thawing", "Italicize 5 of your
favorite names" (noun), "the Recording Academy honors" (imperative), misspelt "quantim" made the verb, ALL CAPS sentences.

**Quotation or mentioned expression** (7%). Quoted passages, names and cited words: a quoted sentence held as one nominal
("Given the sentence \"The dog barked at the cat, ...\""), a quoted title merged with the next sentence into one `head`
("... the Starcaster'. Published in 2028"), "Let" of a quoted "Let me know ..." made a marker, "the word 'replied'" with
"replied" a verb, "the color green" and "the key \"polite\"" with the name as a clause modifier.

**Judge error and label convention** (4%; about 56 occurrences, 1.1 points of prose pieces). Judge error: "sisters from Los
Angeles who love ..." and "a job at Sina Dental Clinic, which ..." rejected because the relation starts at the nearer
nominal; grammar allows it and only world knowledge decides, which the rules leave unjudged; one wire-order complaint where
the main clause opens with "But". Convention: relative "who" as a relation `marker` (the dataset does this for "that" and
"who"; the judge wanted a subject), a verbless list item of adjectives held as nominal heads. A few more are borderline
("other names similar to jiang"). The judge noise is small: most rejections are real errors.

## What the sample says

- **83% of the errors are decidable from the 3 words around them.** Long-range structure (coordination, distant
  attachment, run-ons) is the minority, about 17%. The reader mostly fails at the word level: which category a word has in
  this place, and which fixed phrase or construction it starts.
- **The per-word category is context-free, and that is the largest single gap.** Part-of-speech errors happen on words
  that do have a category; clause-form errors (finite read as nonfinite, copula as auxiliary) follow from the same
  missing decision. Together about 37% of rejected prose.
- **Rare words matter less than their frequency suggests** (7% main cause).
- **Length**: 21-40 and 41+ prose pieces hold 32% of the rejected occurrences; there coordination (21% of 21-40) and odd
  layout (30% of 41+) grow.
- **Judge and convention noise is about 4%**, so a re-judge would not change the picture.

## Fixes ranked by estimated gain on normal text

Gains are in points of the 4,991 prose pieces (1 point = 50 occurrences), from the weighted shares above times the
fraction of each cause the fix could plausibly reach. They overlap and do not add up.

| Rank | Fix | Causes it reaches | Estimated gain |
| ---: | --- | --- | ---: |
| 1 | Contextual part-of-speech input: a per-token category decided in context (a small tagger, or the model's own first pass over the window) instead of the context-free per-word row, including the finite / nonfinite / copula decision | part of speech (~70%), clause form (~25%), rare words (~40%) | +5 to +6 |
| 2 | Beam with a reranker, and 2-3 readings where the beam is unsure (accepted when one reading is right) | attachment, coordination, clause boundary (~30%) | +3 (more if scored on 2-3 readings) |
| 3 | More real-text weight in training: headings, titles, item labels, narrative and word-problem prose, with the layout conventions of rules.md | odd text left after the filter, part of speech, clause form (overlaps 1) | +2 to +4 |
| 4 | Fixed phrases and linking words: a closed list of function-word phrases ("of course", "what if", "i.e.", "step by step", "look for", "N of which") as one input unit or a training focus | multi-word expressions (~60%) | +1.5 to +2 |
| 5 | Reader-side cut of 21+ word pieces at clause and sentence boundaries before reading | coordination, long attachments, run-ons in 21+ pieces (~20%) | +1.5 to +2 |
| 6 | Quotation handling: quoted passages read as passages, short quoted names as one nominal; a decoding constraint that no `head` crosses a sentence end or a closing quote | quotation and mention (~50%) | +1 |
| 7 | Label convention normalisation and a re-judge of world-knowledge attachments ("who"/"that" as marker, nearer-nominal relative clauses) | judge error, convention | +1 |
| 8 | Rare-word shape features (capital letter, suffix "-ize", "-ing", "-ly", all caps, hyphen) for words without category | rare word (~50%) | +0.5 to +1 |

Taken together these reach about the level of spaCy on prose (83-86%). Getting to 95% needs most of the part-of-speech and
clause-form errors fixed and more than half of the structural ones. Fix 1 is the cheapest large step and should come first;
fix 2 is the natural second, since the remaining errors are where several readings are close.

## Files

| File | What it holds |
| --- | --- |
| `sample.jsonl` | 150 cases: `k`, `id` (sha256 of the text, 12 hex), `text`, `bucket`, `words`, `occurrences`, `source`, `prose` (filter), `grade`, `judge_note`, `cause`, `second`, `decidable`, `comment`, `words_without_category`, `spacy`, `spacy_grade`, `sop` (the c17ns circuit) |
| `../../tests/benchmark/syntax/official/prose-filter.mjs` | the non-prose filter (`proseCheck`, `isProse`) |
| `../../tests/prose-filter.test.mjs` | 23 unit cases of the filter |
