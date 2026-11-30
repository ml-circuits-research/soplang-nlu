# brainVSS E1: runs

One row per run, as [RUN-PROTOCOL.md](RUN-PROTOCOL.md) asks. Kind: Reference (a log). **Dev** = the 2,443 messages of
the training set's dev split, decoded greedy (beam 1, branching within 3 nats inside a word); the numbers are exact
circuits / grouping (the wires' word sets equal the label's) / label coordinations found exactly, in %. **Records**:
v3 old (contexts from the label's final tree), v4 live (`prep.py --live`), v5 = v4 + reopen/point + the message level
as a wire (`--rp --mwire`), v6 = v5 + the parity fixes (`--parity2`, see [E1L.md](E1L.md) section 4).

## Base lineage (before the protocol: no manifests, commits not recorded)

| Run | Base | One difference | Budget | Dev (greedy) | Commit |
| --- | --- | --- | --- | --- | --- |
| e1c-s1 | e1b-cont-s1 | the stack parts (holder, next wire below, route-book votes, next two words) | 1 epoch with the stack parts (5 in all), records v3 | 42.45 / 51.74 / 40.4 | not recorded |
| e1l-s1 | e1c-s1 | records v4 (live contexts) | +1 epoch | 46.09 / 55.46 / 56.1 | not recorded (code of 0f55c06 + 5652acd) |
| e1l-k3 | e1l-s1 | none (matched chain: one more epoch on v4) | +1 epoch | 47.48 / 57.31 / 57.5 | not recorded |
| e1rp-k3 | e1l-s1 | records v5 (reopen, point, message level as a wire); decoded `--end-open` | +1 epoch (pair: e1l-k3) | 46.3 / 55.83 / 65.3 | not recorded |
| e1l-k4 | e1l-k3 | none (matched chain) | +1 epoch | 48.30 / 58.33 / 58.5 | not recorded |

## Runs under the protocol

| Run | Base | One difference | Budget | Checks | Commit |
| --- | --- | --- | --- | --- | --- |
| e2-k4-v6 | e1l-k4 | read on records v6 (no training; reopen/point outputs added fresh) | none | dev table: close premature 457, missed 3,066 (2,719 after the last word), open 149 / 679, key 438, reopen 163/843, every move right 10.77%; loss 3.786 | 0c1ede9 (E1 code = 8cc2b1a) |
| e2-base | e1l-k4 | records v6 (`--rp --mwire`, parity2) | 470 steps (quarter epoch), seed 1 | dev table: close premature 494, missed 368 (after the last word 1 missed / 2 premature), open 119 / 459, key 476, reopen 44/843, every move right 48.10% (common v4/v6 footing 53.2%; e1l-k4 on v4 56.2%); loss 0.779 | 0c1ede9 |
| e2-star | e1l-k4 | `--starread 4` | not run: the module stays silent as built (E1S.md); re-screened after a zero-start linear read | - | - |
| e1l-k4 fresh f (reference) | - | the previous stage's final model on fresh f, greedy `--end-open`, decoded once as a reference for the end of the E1v2 stage (not a selection) | none | fresh f (2,592 messages): valid 98.8%, exact 56.56%, grouping 66.02%, label coordinations 58.36%; class table against rVSS (grouping right): A1 needs reopen/point 0/111 (rVSS 35), A2 open after the last word 0/67 (5), B coordination inside a wire 65/153 (73), C a word with 2+ closes or opens 774/1,211 (875), D rest 850/1,033 (910), all 1,689/2,581 = 65.4% (rVSS 73.5%); `e2/decode/classes-e1l-k4-fresh-f.json` | a7e1033 |
| e2-k5 dev300 `--valid-rules 1` | e2-k5 (decode only) | decode.py `--valid-rules 1` (job C, context.VALID: no close holding a repeated subject/ellipsis, nor a repeated to outside a relation or after the last word; an ellipsis points only to a clause with a verb; conjuncts of one type) | none | dev300 (the first 300 of dev500): invalid circuits 9 -> 0 (mixed-conjuncts 5, repeated subject 2, ellipsis of a clause without a verb 2), 1 reading now ends with no circuit (the repeated subject one); exact 49.33 -> 49.67%, grouping 58.0 -> 58.33% (1 fixed, 0 broken); reachability unchanged (dev 2,417/2,443, fresh f 2,565/2,581; level 2 would cost 17 dev labels); parity with the rules on both sides 0 differences | 3267abc |
| e2-starlin | e2 base | `--starread-lin` (E1S repair: the four star parts read by a zero-start complex linear map per gate output) | not run (the coordinator schedules the pair) | step 0 = the init (loss parts bit-identical, other gradients within 2e-7); gradient of the new read 0.016-0.11 per batch of 16 (the old `--starread 4`: prototypes 0, part weights only); parity on 200 dev messages with the read switched on (random W): 0 differences | ad10b1a |
