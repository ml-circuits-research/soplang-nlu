# cut-then-read: cut a long text into clause pieces, read each piece with a short-text reader, join in code

Status (2026-12-05): **experimental**. Results:
[docs/results/2026-12-05-cut-then-read/README.md](../../docs/results/2026-12-05-cut-then-read/README.md).

## Why

Every syntax reader gets worse with length. On 1-20 words, brainVSS c14 and qa-formaliser are near 96% accepted; on
41+ words they fall far below that. The idea (owner's): cut a long text into short pieces, read each piece with a
short-text reader, and join the circuits of the pieces in code, using a few closed questions about how the pieces
attach. A syntax circuit must place the original words, so the cut keeps the words exactly: no paraphrase, and every
word is in exactly one piece or one joint.

## The steps

1. **Cut question** (cheap model; `agy:gemini-4-hydrogen-low`, with `vibe:deepseek-v4-1-flash-1017` as the second
   engine). The text is shown with numbered words. The answer lists the pieces:
   `P2 rel joint=3 words=4-7`. Kinds: `main` (a sentence, main clause, heading, list item, greeting), `sub` (finite
   subordinate clause, or a clause opened by a question word inside another clause), `rel` (relative clause),
   `nonfinite` (infinitive after "to", participle, gerund after a preposition), `paren` (a part in brackets or
   dashes), `literal` (code, formula, table: kept whole). The **joint** is the linking word or words that open a
   piece and belong to no piece: a subordinator, a relative word, the "to" of an infinitive, a preposition before a
   gerund, or the "and"/"but"/"then" between two main clauses. Question words ("how", "what") stay inside their
   piece. Rules: cut only before a clause with its own verb; never cut a noun phrase off its verb; cut at "and"
   between clauses only when the second clause has its own subject or both are commands; keep a part that shares a
   verb ("Make the title bold and the subtitle grey") whole. 19 worked examples (`examples.mjs`, invented sentences)
   and 5 wrong answers with the reason.
2. **Code checks the cut** (`checkCut`): every word in exactly one piece or joint; a joint is the run right before
   the piece (or right after one opening word of it, "But if"); a literal is one run. If the first engine's cut
   fails, the second engine's is used, then the first engine asked again for that text alone, then the whole text as
   one piece.
3. **An interrupted clause** ("The parcel that Marta posted on Monday finally arrived"): the outer piece has a gap,
   `words=1-2,8-9`; the words in the gap must belong to pieces that lie wholly inside it. The reader gets the outer
   piece's runs joined by a space ("The parcel finally arrived"), and code maps its word numbers back to the text. A
   value that would span the gap is split there (a second `head` part becomes a `dependent`; this never happened on
   the measure set).
4. **Attach question**: for every `sub`, `rel`, `nonfinite` and `paren` piece, and every `main` piece with a joint,
   one closed item: the number of the word of another piece it attaches to (a `main` piece may answer `none`). Code
   lists the items; answers that name a word of the piece itself are dropped. Both engines answer; the first engine's
   answer is used. An item is **disputed** when the two answers lead to different wires (two words of the same
   nominal or clause agree); disputed items are marked in the output, not dropped.
5. **Merge back (optional, `max`)**: a piece is put back into the piece it attaches to (its joint becomes words of the
   merged piece) while the merged piece has at most `max` words and no new gap appears. `max 0` keeps the
   clause-level cut; `max 20` keeps pieces in the range where the readers are good, and lets the reader see the tie
   itself in context ("he plans to participate" instead of "he plans" + "participate").
6. **Read each piece** with a short-text reader: brainVSS (the installed model `$SOP_NLU_LOCAL_DATA/brainvss/model/current`,
   or `SOP_NLU_BRAINVSS_MODEL`; CPU only, one reading), and qa-formaliser with the first engine.
7. **Join** (`join`): the wires of each piece are renamed `P<k><id>` and their quoted values mapped to the text's word
   spans. Each tie becomes a wire:
   - `sub`, `rel`, `nonfinite`, `paren`: `syntax.relation from=<wire holding the attach word> to=<top of the piece>
     marker=<joint>` (no marker without a joint). The attach word's wire: a nominal or clause holding it; a word of a
     marker gives that relation's start.
   - `main` with a joint: `syntax.coordination conjunct=<clause holding the attach word> conjunction=<joint>
     conjunct=<top of the piece>`; if the piece is itself a coordination of clauses, the earlier clause joins it.
     With `none`, the joint is a `discourse` word of the piece's clause ("And then the lights went out").
   - The top of a piece: its clause (or coordination of clauses) that no other wire of the piece points to.
   - Form: a `nonfinite` piece's top clause becomes `nonfinite`; a `sub` or `rel` piece's top clause becomes
     `declarative` (rules: a clause opened by a question word inside another clause states).
   - A `literal` piece is a fragment with one nominal holding the whole literal.
   - A piece with no valid reading is held as one fragment (logged in `problems`; never happened on the measure set).
   `writeCircuit` writes the circuit in the order of the words and `validateSyntax` checks it.

## How to run

```sh
node strategies/cut-then-read/self-test.mjs [--prompts]   # the worked examples cut, attach and join validly
node strategies/cut-then-read/run.mjs <rows.jsonl> <out> [--buckets=21-40,41+] [--max=0,20] [--readers=brainvss,qa] \
  [--engines=agy:gemini-4-hydrogen-low,vibe:deepseek-v4-1-flash-1017] [--budget=5]
node strategies/cut-then-read/score.mjs <rows.jsonl> <out>/readings-*.jsonl   # validity, exact core by bucket
```

Model answers are cached in `<out>/cache` (ledger in `cache/ledger.jsonl`), so a run can be repeated cheaply.
Outputs: `<out>/cuts.jsonl` (both engines' cuts, the chosen cut, the pieces, both engines' attach answers) and
`<out>/readings-<reader>-max<max>.jsonl` (`sop`, `valid`, `problems`, `disputed`, `merged`, the pieces with their
circuits).

## Files

| File | Contents |
| --- | --- |
| `core.mjs` | Numbered text, the two prompts, reading and checking the answers, piece texts, merging, joining. |
| `examples.mjs` | The worked examples (cut and attach answers) and the wrong answers. |
| `links.mjs` | The link question, asked after the pieces are formalised: which piece attaches to which item and which items form each coordination across pieces; `joinWithLinks` applies the answer (used by `strategies/cutter/link-rows.mjs` and `join-rows.mjs --links=`; `docs/results/2026-12-06-link-question/`). |
| `run.mjs` | The driver: cut, attach, merge, read, join. |
| `score.mjs` | Validity and exact-core match against labels. |
| `self-test.mjs` | Checks the worked examples; prints the prompts. |
