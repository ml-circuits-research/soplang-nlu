[Home](../README.md) › [brainVSS](README.md) › The models

# The brainVSS models, c2 to c19 (2026-12-01 to 2026-12-05)

This page: every brainVSS model trained since 2026-12-01, what changed from the one before, how it scored, and
which one is installed and why (c19 since 2026-12-05 23:58). Kind: Reference.

Full records: runs up to c10 in [strategies/brainvss/e1/RUNS.md](../../strategies/brainvss/e1/RUNS.md); c11 to
c19 in [official benchmark v3](../../eval-results/2026-12-04-official-3/README.md) and the eval-results pages linked
below.

## How the names are built

A model name such as `v16ns-ka-c17ns-slim` has four parts.

| Part | Meaning |
| --- | --- |
| `v16ns` | The training records (the prepared training data), version 16; "ns" = its pieces were cut with no style token (see [Real-text data](real-text-data.md#the-style-token-mistake)). |
| `ka` | Trained with `--kind-attn 4`: learned attention over all words of the message (see [How the reader reads](reader.md#inputs-of-every-decision)). |
| `c17ns` | The 17th model of the continuation chain: each one is trained one more epoch from an earlier one. |
| `-slim` | The file for reading only, without the fixed word-star tables (24-46 MB instead of 600-760 MB). |

Short names used on this page:

| Name | Meaning |
| --- | --- |
| GOAL | Share of messages whose reading a judge accepts or that equals a stored accepted label ([Levels and GOAL](../evaluation/levels.md)). |
| official v1 | 1,600 held-out messages from public NLU datasets (seed 1, 2026-11-30); judged by Codex. |
| official v3 | The 1,600 NLU messages of seed 2 plus 1,600 real user turns cut into 5,250 pieces, each piece judged alone (2026-12-04); judges Codex and DeepSeek Flash. |
| NLU | The 1,600 short NLU messages of official v3. |
| real pieces | The 5,250 pieces of the real turns of official v3. |
| normal text | The real pieces that are prose: 4,991 of 5,250, after a filter removes code, formulas, tables and other scripts (owner decision 2026-12-05). |
| greedy | The reader's single best path, one decision at a time. |
| 1-3 readings | Greedy first, then other valid circuits of a beam of 8 within 1 nat (a unit of log-probability) of the best, at most three. |

## The installed model: c19

Since 2026-12-05 23:58 the library reads with `v16ns-ka-c19-slim` (45.5 MB, of which the word-role tagger is 17.7
MB).

| Item | Value |
| --- | --- |
| What it is | c17ns's recipe (c14 plus one epoch on records v16ns) with one difference: the contextual word-role channel (`--ctx-role`). |
| Official v3 | NLU 91.6%, real pieces 73.1%, normal text 74.7%, real turns with every piece accepted 50.6%. |
| spaCy, same measure | NLU 89.1%, real pieces 82.3%, normal text 83.6%, turns 64.5%. |
| Why installed | Best brainVSS on both parts: NLU +9 messages and normal text +170 occurrences over c17ns. |
| What it fixes | Wrong clause (judge grade L1: form, verb, auxiliary or copula) 467 → 326, the error the channel targets. |
| What got worse | Non-prose pieces 58.3% → 43.6% (the tagger is confidently wrong on code and formulas; out of scope); "left untied" (L6) 18 → 45, to be diagnosed. |
| How it reads | Greedy first; the beam only when greedy gives no valid circuit (no first-reading ranker file). |
| Open | The tagger needs the owner's decision ([Changes against the book](book-changes.md#all-departures-at-a-glance-2026-12-05)). |

Before it, from 2026-12-05 17:36, the installed model was c17ns (`v16ns-ka-c17ns-slim`, 27.8 MB): NLU 91.0%, real
pieces 70.6%, normal text 71.2%. Its file `manifest.json` carries stale names: run `v16-ka-c17`, records `v16` and
`--train .../v16/train`. The run was renamed to `v16ns-ka-c17ns` after the style token mistake was found, and the
folder `v16` was reused for the DeepSeek-style pieces of c17. The model itself is the no-style one.

## Phase 1: the NLU messages (records v8 to v11, official v1)

Measured on official v1. Pairs are GOAL with greedy / with 1-3 readings.

| Model | What changed, and the result |
| --- | --- |
| v8a-ls (2026-12-01) | `--loss-share` (each loss term weighted by its share of the batch's records). Dev every move right 55.81% → 58.91% against the same epoch without it; GOAL at least 83.9% greedy (judging incomplete). The new base. |
| v8b-ka-c1 to c4 (2026-12-02) | `--kind-attn 4` and four more epochs. c2 installed: 91.9% with 1-3 readings (all readings judged). c4: 92.50% with 1-3 readings, installed. |
| v9-ka-c5 (2026-12-02) | Records v9: the Banking77 and MASSIVE training splits added (18,052 messages; owner decision of 2026-12-02 to import training splits for clear coverage gaps), hesitations (um, uh) relabelled as discourse, words and gaps from the new reader input. 89.50% / 92.94%. Installed. |
| v10-ka-c6 (2026-12-03) | Records v10: convention repairs on 4,066 texts and 1,855 gap texts. 90.12% / 93.31%. Installed. |
| v10-ka2-k5, k6 (2026-12-03) | Two passes of attention (`--kind-attn-passes 2`), five and six epochs from scratch. 88.69% / 92.06% and 88.06% / 92.75%: worse than c6, not installed. |
| v10-ka-c7 (2026-12-03) | One more epoch of v10. 90.12% / 93.69%; with its first-reading ranker 90.38% on the first reading. Installed. c8 (one more) fell on dev and was not measured. |
| v11-ka-c9 (2026-12-03) | Records v11: the 2026-12-03 name and greeting repairs; `attachment=ambiguous` removed from labels. 89.75% / **93.88%**. Installed. c10 (one more) fell on dev. |

On official v2 (2026-12-04, whole inputs) the installed reader scored 89.44% / 92.63% on NLU but only 30.00% /
36.69% on whole real turns ([results](../../eval-results/2026-12-04-official-2/README.md)). That moved the work to
real text.

## Phase 2: real text (records v12 to v17, official v3)

All read with one reading (the library default) and the list-label fix of the part-by-part reader. Each cell is NLU
/ real pieces. Normal text is given where measured.

| Model | Records, start, result |
| --- | --- |
| c9 | Before real-text data, read with its first-reading ranker. 90.2% / 59.9%. |
| c11 (2026-12-04) | v12: v11 plus 14,412 real-segment labels repeated 5 times; from c9. 90.2% / **65.9%**. Installed 18:24. |
| c12 | v13: v12 with 7,128 judged labels instead of 391; from c9. 89.6% / 65.4%. Not installed. |
| c13 | v14: 33,443 real-segment rows, 5,411 of them written by Codex and judged by Codex; from c9. 90.8% / 67.1%. Installed 21:30. |
| c14 (2026-12-05) | v14 again, second epoch from c13. 90.5% / 69.0% (normal text 69.8%). Installed 00:29: +100 real pieces for -5 NLU messages. |
| c15 | v15: v14 plus 4,356 long and targeted labels written by Codex, judged by DeepSeek; from c14. 90.5% / 68.2%. Not installed: better on 21-40 words, worse on short pieces. |
| c16 | v15, second epoch from c15. 90.1% / 68.8%. Not installed. More epochs on such labels no longer move the total. |
| **c17ns** | v16ns: v15 plus 27,804 pieces cut without the style token; from c14. **91.0% / 70.6%**, normal text 71.2%. **Installed 17:36.** |
| c17 | v16: v15 plus 47,793 pieces cut with the DeepSeek style token (finer); from c14. 90.6% / 70.1%. Not installed. |
| c18 | v17: v15 plus about 21,500 pieces cut by code from the gold circuits; from c14. 90.6% / 70.3%, normal text **71.4%**. Level with c17ns; not installed. |
| **c19** | v16ns again with the contextual word-role channel (`--ctx-role`); from c14. **91.6% / 73.1%**, normal text **74.7%**. **Installed 23:58.** |

Details: [real-segment labels, c11](../../eval-results/2026-12-04-v12-real-segments/README.md) ·
[long labels, v15](../../eval-results/2026-12-05-long-labels/README.md) ·
[pieces, c17 and c17ns](../../eval-results/2026-12-05-pieces-c17/README.md) ·
[c18](../../eval-results/2026-12-05-c18/README.md) · [c19](../../eval-results/2026-12-05-c19-ctx-role/README.md).

### Real pieces by length

| Model | 1-5 / 6-10 / 11-20 / 21-40 / 41+ words |
| --- | --- |
| c9 | 21-40: 24.7%, 41+: 2.2% (shorter lengths not split out) |
| c13 | 86.1 / 79.3 / 63.0 / 35.5 / 14.0% |
| c14 | 86.5 / 80.2 / 65.8 / 38.7 / 14.0% |
| c17ns | 84.8 / 82.6 / 67.7 / 42.0 / 14.0% |
| c18 | 86.5 / 79.2 / 69.6 / 40.3 / 12.9% |
| c19 | 90.2 / 81.1 / 71.7 / 46.0 / 15.1% |
| spaCy | 88.2 / 85.5 / 84.5 / 67.7 / 35.5% |

The gap to spaCy grows with length: c19 is ahead at 1-5 words (+2.0) and 21.7 points behind at 21-40 words.

### c19: the word-role channel

c19 differs from c17ns only by `--ctx-role`: a small tagger reads the whole message and tells each word its likely
role (see [How the reader reads](reader.md#the-contextual-word-role-channel-c19)). On normal text it gained +3.5
points; the diagnosis had estimated +5 to +6. On the in-distribution dev split it hardly moved (messages with every
move right 68.0% → 68.2%): the gain is on real text.
[c19 record](../../eval-results/2026-12-05-c19-ctx-role/README.md).

## Not a capacity limit

Before adding long-text labels, a check asked whether brainVSS fails on long sentences because its vectors (D = 1024)
fill up. They do not: per-move accuracy on the training distribution stays at 97.7-98.4% up to 41+ words, the
memory margins do not shrink with length, and errors fall early as often as late. Long real sentences fail because
each extra decision is another chance to fail and because they hold constructions the model has not seen (far
attachment, lists of 10+ members). So D = 2048 was not tried.
[Capacity diagnosis](../../eval-results/2026-12-04-brainvss-capacity/README.md).

## How a model is installed

`.local-data/brainvss/model/current` is a link to the slim folder. The rule used since c13: install only when the
new model is better on both NLU and real pieces, or clearly better in net accepted texts. The commands are in
[strategies/brainvss/README.md](../../strategies/brainvss/README.md#use-from-the-library).

---

Next: [How the reader reads](reader.md) · Up: [brainVSS](README.md)
