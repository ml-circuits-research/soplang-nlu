# Records v7: gold keys the key mask forbids (the dev loss of about 10,043)

Investigation of 2026-12-01 (read-only; no code changed). It explains why the teacher-forced evaluation of run
`v7c-k14` (and of `v7c-k10` to `v7c-k13`) reports a dev key loss of about 10,043 while the training key loss is
about 0.05.

Short names used here:

| Name | Meaning |
| --- | --- |
| E1 | the brainVSS reader in `strategies/brainvss/e1/` |
| records v6, v7 | the training records `prep.py` built in `$SOP_NLU_LOCAL_DATA/brainvss/e1/v6/` and `v7/` |
| key record | a record where the reader chooses a key: PLACE (a word), CHILD (a closed constellation goes into the one below, at a key or held aside), CLAIM, CONJ |
| key mask | the keys a key record may choose (`model.py` `resolve`, `allowed`; the same rule in `decode.py` `ctx`); a forbidden key gets the logit -1e9 |
| REFT | the schema's list of the wire types a reference key takes (`model.py` `REFT`, copied from `schemas/syntax/schema.sop`): `complement` and `subject` take only a nominal or a coordination |
| dev split | the 5,580 messages of `v7/train` marked dev (column 8 of `msgs`); `tfeval.py` reports its loss. Not the separate file `v7/dev` |
| late oracle | `strategies/rvss/hierarchy-checks/v2/oracle2.mjs` `derive(late)`, which turns a label circuit into moves (the `moves` field of `distill20s.jsonl`) |
| `--valid-rules 1` | the `prep.py` / `decode.py` option that adds legality rules on closes, points and conjunct types (`context.py` `VALID`) |

## Answer in short

| Question | Answer |
| --- | --- |
| How many | 17 key records in 7 messages of `v7/train` (16 in the training part, 1 in the dev split); 0 in `v7/dev`, 0 in `v7/fresh-f`, 0 in `v6/train` and `v6/dev` |
| Where the 10,043 comes from | exactly the one dev-split record: -log p of a -1e9 logit is 1e9, times its weight 3, divided by the 13,578 weighted key records of its batch (batch 10 of 22), divided by the 22 batches = 10,042.98; the reported key loss is 10,043.03 |
| Cause | neither the mask nor `--valid-rules`: the move sequence the late oracle derives from 7 verified labels parks a finished conjunct at a key that does not take its type |
| Train / dev difference | none: the dev split is part of `v7/train` and is handled the same way |
| Free reading | the reader can never take the label's step (the same mask in `decode.py`); the final circuit is reachable another way (hold the conjunct aside, then gather it) but the reader is never trained on that way for these cases |
| Official sample | 0 of the 1,600 original labels; 1 judged item of `key/items.jsonl` |
| Training harm | negligible (16 records of 66.6 million); the gradient of such a record is bounded and only pushes the predicted key down |

## What happens, step by step

The late oracle's convention (oracle2.mjs, header): "before a coordination opens, every conjunct takes the
coordination's place (key) in its holder". When a coordination of clauses (or of relations) is the `complement` or
the `subject` of a clause, its first conjunct is opened at `complement` (or `subject`) of that clause, closed there,
and only then gathered by the coordination. The final circuit is valid (the schema lets a coordination be a
complement, and a coordination's conjuncts may be clauses or relations), but the intermediate state "a clause at
complement" breaks REFT.

`prep.py` writes, at the conjunct's close, a CHILD record whose label is the key it was opened at
(`prep.py` line 357: `lab = KEYS.index(E.at)`). The key mask for a CHILD record is
`dom[type of the holder] & comp[type of the closed star]`, and `comp` comes from REFT, so `complement` is forbidden
for a closed clause or relation. The gold key's logit is -1e9 and the cross-entropy is 1e9.

The mask does not depend on `--valid-rules`. Records v6 were clean because they were built from `distill19s.jsonl`,
whose labels for these messages were different (2 of the 7 texts are in it, with other circuits; 5 are new in
`distill20s.jsonl`). In `distill20s.jsonl` all 7 are verified labels (`accepted_by` written: 6, codex: 1).

A direct count over the moves of all 782,655 messages of `distill20s.jsonl` (a conjunct opened at a key whose REFT
does not take its type, later gathered by a coordination) finds the same 7 messages and the same 17 steps, so the
pattern is fully explained.

## The 7 messages (all 17 records)

Every record is a CHILD record: the closed conjunct goes into the clause below at the gold key, which REFT forbids
for its type.

| Message (gold reading of the step) | Records, gold key, why forbidden |
| --- | --- |
| "I think I better get with my friends and see just how many, and which time is best for them before we go ahead and order." (the fragment clause "just how many" is the first conjunct of the coordination "just how many, and which time is best ..." that is the complement of "see") | 1 record, **dev split**, key `complement`; a clause at `complement` (REFT: nominal or coordination). This one gives the 10,043 |
| "show A equal to 3 and B equal to 7 as bars labelled Sales" (clause "A equal to 3", conjunct of the coordinated complement of "show") | 1 record, train part, `complement`; a clause at complement |
| "make both ipctures 5 inches wide and 3 inches tall" (clause "5 inches wide", conjunct of the coordinated complement of "make") | 1 record, train part, `complement`; a clause at complement |
| "Schedule studying for the NCLEX 1 hour every weekday night at 7pm, another 30 minutes to rest afterwards and another 2 hours to study." (clauses "studying for the NCLEX ..." and the fragment "another 30 minutes to rest afterwards", conjuncts of the complement of "Schedule") | 2 records, train part, `complement`; clauses at complement |
| "ok sir, and tell what time i came to theater and any additional charges or any coupon or discounts available" (clause "what time i came to theater", conjunct of the complement of "tell") | 1 record, train part, `complement`; a clause at complement |
| "A restaurant with a somewhat nice atmosphere. Maybe a little not like super formal but a little bit on the nicer end would be great." (fragment clause "a little not like super formal", conjunct of the coordinated subject of "would be great") | 1 record, train part, `subject`; a clause at `subject` (REFT: nominal or coordination) |
| "By 1776, most of the colonies had similar laws about the death penalty. In most colonies, the capital crimes were arson, piracy, treason, murder, sodomy, burglary, robbery, rape, stealing horses, slave rebellion, and counterfeiting (making fake money). ..." (each of "arson", "piracy", ... is a relation without a marker opened at the complement of "were", waiting for the coordination) | 10 records, train part, `complement`; a relation at complement |

The record numbers, wire numbers and full rows are reproducible with the scan described below.

## Free reading (decode.py)

`decode.py` `ctx` builds the same mask for CHILD records (line 162: `m.dom[xt] & m.comp[min(st, 3)]`), so the reader
can never close a clause or relation at `complement` or `subject`; `rootcause/parity_check.py` would report these
labels as "close: a clause at complement". The same final circuit is still reachable in principle: the reader can
close the conjunct aside (key `aside`, held) and the coordination can then gather it from the held list
(`context.py` `gather_cands` includes the held stars). But for these steps the training records teach `complement`
(which the mask removes), never `aside`, so nothing trains the path the reader would need. Not run: a forced decode
of the 7 messages to confirm the aside path end to end.

Official sample (`docs/results/2026-11-30-official-1/`): the same circuit test (a coordination at `complement` or
`subject` whose conjuncts are of a type that key does not take) on the labels finds 0 of the 1,600 messages in
`key/labels-before.jsonl` and 1 message in `key/items.jsonl` (the judged items, 1,123 sample texts with a `sop`):
"What are the job titles, and range of salaries for jobs with maximum salary between 12000 and 18000 Plot them as bar
chart, and I want to list by the names from low to high." (a coordination of clauses at `complement`). The official
score is not measurably affected.

## Is training affected

Lightly, and wrongly in direction, but not measurably:

- The 16 training-part records are not dropped: `train.py` `losses` keeps every key record with a label (`lab >= 0`).
- `masked_fill` stops the gradient to the forbidden gold logit, so the gradient of such a record is bounded (as for
  any wrong prediction) and only lowers the keys the model predicts there, usually `aside`, the right move for the
  reader. 16 records of 8.8 million PLACE plus 7 million CHILD/CLAIM/CONJ records cannot move the model.
- The key loss of a training batch that holds one is of the order of 1e5; no logged training step shows it (the log prints one
  batch every 50 steps), and there is no gradient clipping or loss scaling that it could disturb.
- The harm is in measurement: the dev-split loss is useless as a number (10,043 instead of about 0.5), and any future
  record with this pattern in the dev split will do the same.

## Recommended fix

1. **`prep.py` (the real fix), a generic schema rule:** before replaying a label's moves, a conjunct that the
   late oracle opens at a key K whose REFT does not take its type, and that a coordination gathers later, is opened
   `held` (aside) instead. Its CHILD record then has the label `aside`, the state matches what the reader can build,
   and the coordination's GATHER/CONJ records see it in the held list, as the reader does. The same change can be made
   at the source, in `oracle2.mjs` `provisional()` (keep walking only while the coordination's key takes the
   conjunct's type, else `{kind: 'held'}`); that changes the moves for rVSS too, so the `prep.py` rewrite is the
   smaller step. Rebuild records v7 (or only the 7 messages' records) afterwards.
2. **`train.py` `losses` (a guard):** leave out of the key loss any key record whose gold key the mask forbids
   (`km &= allowed[lab]`, with the `allowed` mask of `model.py` `resolve` passed out to `losses`), and count them in the result, so that one such record
   can never again turn the dev loss into 10,000. `tfeval.py` would then report the count instead.
3. Optional check in `prep.py`: a conflict counter "gold key the key mask forbids", written to `*.count.json` next to
   the other conflicts, so a new record set shows the number before training.

## How it was measured

A scan (scratch script, not kept) read `rec.npy` and `wires.npy` straight from the uncompressed `.npz` files with a
memory map, rebuilt the key mask exactly as `model.py` `resolve` does (`dom`, `wkey`, `comp` from REFT, `aside` for
CHILD and CLAIM), and listed every key record (PLACE, CHILD, CLAIM, CONJ with a label) whose gold key is not allowed.
Code: snapshot `snap-5fc3380` (the code of run v7c-k14); records built with `snap-72b5584` (`v7/make.sh`). The batch
arithmetic used the dev split order of `train.py` (`np.nonzero(msgs[:, 8] == 1)`, batches of 256 as `evaluate`).

## Fix applied (2026-12-01)

| Part | What | Default |
| --- | --- | --- |
| `prep.py --held-conjuncts` (fix 1) | `prep.held_conjuncts`: before both replays, an `open` move whose key does not take the opened type (`MASK_REFT`, the key mask's REFT) and whose star a later `coord` move gathers is rewritten to `at: held`. The final circuit is the same; the conjunct closes into its holder's held list (CHILD label `aside`) and the coordination gathers it from there. Counted in `*.count.json` as "conjunct opened held ..." | off |
| `prep.py` counter (fix 3) | "gold key the key mask forbids (PLACE / CHILD / CLAIM / CONJ)" in the conflicts of `*.count.json` (`prep.key_ok`, the rule of `model.py` `resolve`); count only, the records do not change | always |
| `train.py --skip-forbidden` (fix 2) | such records left out of the key loss; their number is logged in every step line and in the result | off |
| `parity_check.py --held-conjuncts` | the labels' moves rewritten the same way before both sides use them | off |

Checks on the 7 messages (`distill20s.jsonl`, found again by the rewrite itself: 7 messages, 17 opens): without the flag the
counter gives 17 CHILD records and the parity check's forced loop replays 0 of 7 (reachability 0 of 7: "close: a clause
at complement" 5, "a relation at complement" 1, "a clause at subject" 1); with the flag the counter gives 0, 17 opens
rewritten, records 1,527 → 1,594, and the parity check gives 0 differences (fields, scores, legality, loop), 7 of 7
labels replayed by the reader's loop, reachability 7 of 7 (run `s1-k3-both`, `--valid-rules 1`, the v7 flags).
Records v8 are built with the flag (`$SOP_NLU_LOCAL_DATA/brainvss/e1/v8/make.sh`).
