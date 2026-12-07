# Tiny cutter

A small model (4-layer transformer encoder, about 5.4 MB) that cuts a text into clause pieces, names the linking
words (joints) and says what each piece attaches to. A short-text reader (brainVSS, qa-formaliser) reads the pieces,
and the join of [cut-then-read](../cut-then-read/README.md) puts their circuits back into one circuit.

Results: [iterations 1-2, cuts written by Qwen4 and DeepSeek](../../docs/results/2026-12-05-tiny-cutter/README.md);
[iteration 3, cuts computed from the gold circuits](../../docs/results/2026-12-05-cut-from-circuits/README.md).

## What a piece is (circuit-derived cut, `cut-from-circuit.mjs`)

The cut is computed by code from the text's SOP Lang syntax circuit
([rules](../../tests/benchmark/syntax/rules.md)). No model and no writing style is involved, so the same circuit
always gives the same cut.

| Term | Definition |
| --- | --- |
| piece | One clause wire (`syntax.clause`) of the circuit, of any form: a clause with a verb, a `nonfinite` clause, or a `fragment` (a part with no verb). |
| words of a piece | The words placed on the clause, on its nominals (subject, complement) and on the relations and coordinations inside it, down to the next clause. Words of a clause nested in it belong to that clause. A clause interrupted by a nested clause has a gap. |
| tie | What links a piece to another piece: a relation whose `to` end is a clause (or a coordination of clauses), or a coordination of clauses (each conjunct after the first is tied to the one before it). |
| joint | The words of the tie: the relation's `marker` (and `negation`), or the coordination's `conjunction` standing right before the conjunct. A relative word that the circuit holds as a nominal of the clause (for example "who" as the subject) is a word of the piece, not a joint. |
| attachment | A word of the wire the tie starts from: the verb of a clause (or its first own word), the head of a nominal, the conjunction of a coordination. For a coordination of clauses: the verb of the conjunct before. A piece tied to nothing has no attachment. |
| kind | `main`: tied to nothing, or a later conjunct of a coordination of clauses. `sub`: tied by a relation that starts at a clause. `rel`: tied by a relation that starts at a nominal. `nonfinite`: a tied clause whose form is `nonfinite`. `paren`: a tied piece inside brackets. (`literal` is never produced.) |
| discourse words | Where the circuit puts them: a word in a clause's `discourse` is a word of that clause's piece. |

Clauses that the circuit links by more than one tie stay in one piece, because the join could not rebuild them
otherwise:

- two clauses that share a wire (one subject for two verbs: "She opened the window and let the cat out");
- a fragment with `ellipsis` and the clause whose verb it shares ("Make the title bold and the subtitle grey");
- a coordination of clauses that is the `subject` or `complement` of a clause, and relations joined by a coordination.

Fallbacks. Each merges the child piece into its parent; the tie and its words become part of the merged piece:

- the joint words are not one run right before the child's first word ("I want **you to** act": the subject "you"
  stands before the marker "to", so "want you to act" stays one piece);
- a piece crosses the gap of another piece;
- a piece has two ties, or the ties form a cycle.

A group of wires with no clause (a nominal tied to nothing) joins the piece of the word before it (or after it). An
empty fragment clause that only starts a relation ("If ..." with nothing after it) is no piece: the clause it ties
stands alone with the attachment "none".

## Files

| File | What it does |
| --- | --- |
| `cut-from-circuit.mjs` | The circuit-derived cut (`cutFromCircuit`), the piece circuits taken from the whole circuit (`derivePiece`), the round trip (`roundTrip`), and the dataset row (`rowOf`) |
| `cut-from-circuit.test.mjs` | Unit tests on invented sentences: `node strategies/cutter/cut-from-circuit.test.mjs` |
| `build-from-circuits.mjs` | Builds the circuit-derived training data under `$SOP_NLU_LOCAL_DATA/cutter/from-circuits/data/` (not in git: it is recomputed from the `sop` columns) |
| `eval-texts.mjs` | The evaluation texts that training data must not contain (matched by normalised text) |
| `compare-rephrasing.mjs` | Agreement of the Qwen4/DeepSeek cuts of `webmeet-dataset/legacy/rephrasing/` with the circuit-derived cut |
| `model.py` | The model: pretrain, train, predict |
| `train.sh` | The memory-capped launcher (owner exception for this tiny job) |
| `score.mjs` | Measures: exact cut, boundary F1, piece F1, attach |
| `e2e.mjs` | End to end: cut, read the pieces with brainVSS or qa-formaliser, join |
| `pool.mjs`, `short-pool.mjs`, `write.mjs`, `standalone.mjs`, `build-dataset.mjs`, `pretrain-data.mjs` | Iterations 1-2: texts, model-written cuts, standalone forms, the rephrasing dataset, pretraining data |
| `derive-pieces.mjs`, `write-pieces.mjs` | Piece circuits derived from gold for brainVSS training (tiny-cutter cut; the checks by text) |
| `circuit-pieces.mjs` | Piece circuits for brainVSS training cut by code from the gold circuit (`cutFromCircuit`, merged back to 20 words, `derivePiece`); run inside the brainVSS records build (`$SOP_NLU_LOCAL_DATA/brainvss/e1/v17/make-labels.sh`), not stored in webmeet-dataset |
