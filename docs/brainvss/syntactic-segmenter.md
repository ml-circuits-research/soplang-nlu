[Home](../README.md) › [brainVSS](README.md) › syntacticSegmenter

# syntacticSegmenter: one small model for syntax hints (2026-12-06)

This page: what syntacticSegmenter is, what it gives each word, how it replaces the c19 word-role tagger and the tiny
cutter, and how well it does. Kind: Explanation.

## In five lines

1. The owner's decision of 2026-12-06: one small neural model for syntax, which replaces two earlier small models (the
   brainVSS word-role tagger of c19 and the tiny clause cutter) and gives deeper hints.
2. **Its outputs are only scores.** brainVSS builds and validates the circuit; agreement with rVSS can raise confidence.
   The segmenter never decides a circuit alone.
3. It is a transformer encoder (6 layers, 9.5 M parameters, 19.3 MB) with several output heads, all learned from labels
   that code computes from the project's gold circuits. No outside tool and no outside labels.
4. Held out, it equals or beats each model it replaces: word role on real segments 95.5% (tagger 94.8%); exact clause cut
   on the cutter's own test split 85.1% (cutter 81.8%).
5. brainVSS uses it with one flag (`--ctx-role <segmenter folder>`); run c21 is prepared. The long-text chain uses its
   cut head with `--segmenter`.

## What it gives each word

| Head | What | Why a reader cares |
| --- | --- | --- |
| role, start | The wire type and key that hold the word (14 roles; a verb's role carries its clause form), and whether the word starts a value | brainVSS's word kinds hear the word's role in this place (the c19 channel) |
| cut | Whether the word is a linking word (joint), where its clause piece starts, the piece's kind, and the word the piece attaches to | long texts are cut into clause pieces that brainVSS reads one by one |
| noun phrases | Outside / begins / inside a nominal | the c17ns diagnosis found nominals split or merged wrongly |
| slot | How a nominal, clause or coordination is pointed to: subject, complement, end of a relation, conjunct, none | subject against complement; what a relation ends at |
| tie | For a linking word ("with", "of", "and"), the two words that stand for the wires it ties | attachment, the error the diagnosis names after part of speech |
| act (semantic-goal hint) | The wire type (one of the 20 semantic-goal types) of the goal wire the word stands for | the semantic-goal rules type each goal |
| ref (semantic-goal hint) | At a pronoun or a "this" said alone: the antecedent word in the same piece, no referent, or outside the piece | the rules bind references |
| person (semantic-goal hint) | Speaker, addressee, a single third person or thing, or a group | agreement when binding a reference |

The three semantic-goal hint heads (owner decision 2026-12-06/07) sit on the frozen trunk: they read the encoder states of
the same pass that gives brainVSS its channel and add one small layer of their own (0.76 MB, `hints.pt`), so the syntax
reading is unchanged. Results: [segmenter hints](../../eval-results/2026-12-07-segmenter-hints/README.md).

Together these labels hold most of a circuit: rebuilt by code from the gold labels alone, 93.8% of circuits come out
identical (real segments 85.8%).

## How it compares

| Task | Old model | syntacticSegmenter |
| --- | --- | --- |
| Word role, real segments (held out) | c19 tagger 94.7-94.8% | 95.5-95.6% |
| Word role, training pool / real-segment pieces | 97.9% / 94.5-94.8% | the same |
| Exact clause cut, cutter test split | tiny cutter 81.8% | 85.1% |
| Exact clause cut, real segments / 21+ words | 72.9% / 34.2% | 78.2% / 42.0% |
| Noun-phrase spans F1, real segments | 82.5-83.7% (read off the tagger's roles) | 91.4-92.1% |
| Size | 17.7 MB + 5.6 MB | 19.3 MB |

Details, method and caveats: [results](../../eval-results/2026-12-06-syntactic-segmenter/README.md).

## How brainVSS uses it

The segmenter's checkpoint keeps the tagger's interface (`tagger.pt`, the same 15-number channel), so nothing else in
brainVSS changes. As with the c19 tagger, two fold models are trained on the two halves of the data (by text hash);
each brainVSS training message gets its channel from the fold that never saw its text, so brainVSS learns how far to
trust the hints on unseen text. The reader uses fold 0, saved inside brainVSS's model file. The other heads (cut, noun
phrases, slots, ties) are not read by brainVSS yet; they are there for the next steps (beam reranking, long-text
cutting).

## Against the book

The owner excluded dictionaries and taggers as category sources on 2026-11-28. The decision of 2026-12-06 relaxes that
for a tagger learned only from the project's circuits, whose outputs stay scores. See
[Changes against the book](book-changes.md#one-small-neural-model-for-syntax-hints-syntacticsegmenter-owner-decision-2026-12-06).

Code: [strategies/syntactic-segmenter](../../strategies/syntactic-segmenter/README.md).

Up: [brainVSS](README.md)
