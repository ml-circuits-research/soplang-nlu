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
