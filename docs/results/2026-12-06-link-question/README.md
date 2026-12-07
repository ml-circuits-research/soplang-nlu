# The link question for cut texts: pilot (2026-12-06)

Why: in `syntax/train/general/real-text-qa/` (webmeet-dataset), a text over 20 words is cut into pieces, each piece is
formalised alone by the qa-formaliser, and code joins the pieces. The pieces were mostly right, but the links between
them were often wrong. Examples: in "If A, B and C, how many ...?" the "If" tied only one or two conditions to the
question; a coordination across pieces missed a conjunct ("a top and a bottom"); an elliptical piece was left untied.
The join used only the attachment chosen when the text was cut, one target word per piece.

## What was added

One more narrow question, asked only for cut texts (`strategies/cut-then-read/links.mjs`, run by
`strategies/cutter/link-rows.mjs`). The engine sees the whole text with numbered words, the pieces, and each piece's
items as short ids (`P2.C1` a clause with its verb, `P2.N1` a noun phrase, `P2.K1` a coordination inside the piece;
the top clause is marked), plus the free linking words. It answers only:

| Answer line | Meaning |
| --- | --- |
| `<X> to=<Y> via=<words>` | X (a piece, an item or a K of the answer) attaches to Y through the marker words, or `via=-` |
| `K<n> joins=<X>,<X>,... word=<words>` | a coordination across pieces with all its conjuncts, and its conjunction |
| `<C> shares=<C>` | a part with no verb that leaves out the verb of a clause of another piece (`ellipsis`) |
| `P<n> alone` | the piece is a sentence of its own |

Code applies the answer in place of the cut's attachments (`joinWithLinks`). The pieces' own circuits stay as they
are, with three narrow exceptions: a linking word that the piece held as a modifier or discourse word is moved when the
answer names it as the marker or conjunction; a coordination inside a piece that the answer names as a conjunct is
opened into the new coordination ("A, B and C" is one coordination of three); a no-verb part that only held a noun
phrase that the answer ties elsewhere is dropped. The answer is refused, and the code join kept, when it names an
unknown item, links two items of the same piece, leaves a piece without a line, uses a word that is not free, makes a
cycle, or the circuit fails `validateSyntax`. The 6 worked examples of the prompt are invented texts and are checked by
`tests/cut-then-read-links.test.mjs`.

## Pilot: 200 seeded cut rows

Engine: DeepSeek Flash (`vibe:deepseek-v4-1-flash-1017`, thinking low), 6 texts per call, 34 calls. The answer was
applied to 192 of the 200 rows. 8 were refused (an unknown K, items of one piece, a word that is not free, mixed
conjuncts), so those kept the code join. 153 rows changed their circuit.

Judge: the one-judge DeepSeek rules (`../2026-12-05-one-judge/`, `judge-batch.mjs --mode verdict --rows 50`, 3 calls
at a time). Before and after circuits were shuffled together into one packet (353 distinct circuits), so the judge did
not know which side a circuit came from. This is a measurement, not a training filter.

| Measure | Before (code join) | After (link question) |
| --- | ---: | ---: |
| Rows accepted (L8-L10) of 200 | 91 (45.5%) | **95 (47.5%)** |
| Rows the judge accepted only on this side | 10 | 14 |

After is at least as good as before (+2 points). That is within the judge's noise: one verdict flips in about 1 of 12
circuits when it is judged again (`../2026-12-05-one-judge/`). Some of the 10 losses are noise of this kind: the judge
rejects a part that the link answer did not touch (examples 1 and 5 of `examples.md`). The gains are the intended
cases: a subordinate clause tied to the right verb, a list of clauses joined as one coordination, a free "and" made the
conjunction instead of a clause modifier.

Cost: link question $0.23, judge $0.39 (8 calls), **$0.62** in all.

`examples.md`: 10 changed rows with the answer, both circuits and both verdicts. `results.json`: the counts.

## Applied to all cut rows

The rule was "apply when after >= before", and it held. So the question was asked for every cut row (DeepSeek
Flash, 435 calls for the 2,600 left-out cut rows not in the pilot, then 57 more calls at the checkpoint for 337 rows
that had become valid since). Checkpoint of 2026-12-06 about 03:20 (webmeet-dataset b21023496):

| Set | Valid cut rows | Joined with the link answer (`link-question`) | Answer refused, code join kept |
| --- | ---: | ---: | ---: |
| left-out segments | 2,802 | 2,674 | 127 |
| new-source pieces | 502 | 325 | 12 (165 not asked yet; the next checkpoint asks them) |

Rows marked `non-prose` in `checks`: 2,961 (all left-out segments; the new-source pieces were already filtered by
`isProse`). Cost of the whole link question so far: **$3.43** (pilot included), plus $0.39 for the pilot judge. The answers are in soplang-nlu
`$SOP_NLU_LOCAL_DATA/silver/leftover/links.jsonl` (and `newsrc/links.jsonl`), and `join-rows.mjs --links=` applies them each
time `$SOP_NLU_LOCAL_DATA/silver/checkpoint.sh` joins and exports. A row joined with an answer has `link-question` in `checks`;
a refused answer leaves `link-question not applied: <reason>; code join kept`. The checkpoint also asks the question
for cut rows that are new since the last checkpoint (cached, at most $12 on the shared ledger of
`$SOP_NLU_LOCAL_DATA/silver/links/cache`).

## How to rebuild

```sh
S=$SOP_NLU_LOCAL_DATA/silver
node strategies/cutter/join-rows.mjs $S/leftover-rows.jsonl $S/leftover $S/links/final-check.jsonl $S/leftover/units-{qwen,deepseek,deepseek2,deepseek3,glm}.jsonl
node strategies/cutter/link-rows.mjs $S/links/final-check.jsonl $S/leftover $S/links/pilot.jsonl --sample=200 --seed=7 --budget=3 --cache=$S/links/cache
node strategies/cutter/join-rows.mjs $S/leftover-rows.jsonl $S/leftover $S/links/final-pilot.jsonl $S/leftover/units-{qwen,deepseek,deepseek2,deepseek3,glm}.jsonl --links=$S/links/pilot.jsonl
cd $SOP_NLU_RUNS/2026-12-06-link-question
node pilot.mjs packet ../../$S/links/final-check.jsonl ../../$S/links/final-pilot.jsonl ../../$S/links/pilot.jsonl
bash ../2026-12-05-one-judge/judge-dir.sh packet
node pilot.mjs score  ../../$S/links/final-check.jsonl ../../$S/links/final-pilot.jsonl ../../$S/links/pilot.jsonl
```
