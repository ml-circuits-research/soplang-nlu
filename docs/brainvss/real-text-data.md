[Home](../README.md) › [brainVSS](README.md) › Real-text data

# Training data for real text (2026-12-04 and 2026-12-05)

This page: the training data added for real user text since 2026-12-04 (real segments, long labels, clause pieces),
the mistake with the cutter's style token, how good the labels are, and what each data change did. Kind: Reference.

## Why new data

Until 2026-12-03 brainVSS learned from about 805,000 short NLU-style messages. On official benchmark v2 it accepted
89.44% of NLU messages but only 30.00% of whole real turns (chat prompts, maths questions, instructions). Most
rejections on real text were ordinary sentences read wrongly, so the next records added real text.

## Short names used on this page

| Name | Meaning |
| --- | --- |
| real segment | A sentence, list item or similar piece cut from a real user turn of WildChat, oasst2 or GSM8K (training split only). |
| agreement label | A circuit on which spaCy and rVSS agree, used without a judge. |
| judged label | A circuit that a judge (Codex or DeepSeek) accepted. |
| piece | A clause-sized part of a real segment, with a circuit cut out of the segment's judged circuit by code. |
| K | How many times the real-text rows are repeated in the training records (5, then 3, then 2). |
| style token | The first input unit of the tiny cutter (a small model that cuts texts into clauses) naming the writer whose cut it imitates: DeepSeek or Qwen4. |
| L8 | The judge's grade for an accepted circuit; L1-L6 are kinds of rejection. |

## The data changes, in order

All labels live in `webmeet-dataset/syntax/train/general/real-segments/` (and `real-segments-pieces/` for pieces).
Every text is checked against all evaluation texts (whole and sentence by sentence) before training.

| Records | What was added, and the effect |
| --- | --- |
| v12 (c11) | 14,412 real-segment labels, 14,021 by agreement, 391 judged; K = 5. Real-segment dev set 55.4% → 58.9%; official v3 real pieces 59.9% → 65.9%. |
| v13 (c12) | The same with 7,128 judged labels; K = 3. No gain over c11. |
| v14 (c13, c14) | 33,443 rows: 20,849 by agreement, 7,183 judged reader circuits, 5,411 written by Codex and judged by Codex (86% of them 21-40 words). Real pieces 67.1% (c13), 69.0% (c14). |
| v15 (c15, c16) | 4,356 more circuits written by Codex and judged by DeepSeek: 2,874 long pieces (21+ words, long lists) and 1,482 with constructions c13 got wrong (clause form, compound verbs, nonfinite clauses, attachment). Better on 21-40 words, worse on short pieces: no net gain. |
| v16ns (c17ns, c19) | v15 plus 27,804 pieces cut by the tiny cutter with no style token. Real pieces 70.6%, NLU 91.0% (c17ns); with the word-role channel c19 73.1%, 91.6%: the installed model. |
| v16 (c17) | v15 plus 47,793 pieces cut with the DeepSeek style token. Real pieces 70.1%, NLU 90.6%. |
| v17 (c18) | v15 plus about 21,500 pieces cut by code from the gold circuits, computed at build time (not stored). Real pieces 70.3%, normal text 71.4%. |
| v20 (c20, planned) | v16ns plus real-text segments and pieces whose circuits the qa-formaliser wrote with one engine (local Qwen4 or DeepSeek), kept when schema-valid, no judge. Build scripts ready, not built or trained on 2026-12-05. |

Details: [real-segments dev set](../../eval-results/2026-12-04-real-segments-dev/README.md) ·
[c11](../../eval-results/2026-12-04-v12-real-segments/README.md) ·
[long labels](../../eval-results/2026-12-05-long-labels/README.md) ·
[pieces](../../eval-results/2026-12-05-pieces-c17/README.md) · [c18](../../eval-results/2026-12-05-c18/README.md).

## How the long labels were made (v15)

Codex (`gpt-6.2-sol`) wrote 4,450 circuits; DeepSeek Flash judged them and accepted 4,356 (97.9%). The targeted
share was found with patterns that name only function words, punctuation and word endings, designed from the judge's
notes on c13's rejected pieces.

A cheaper route was tested and dropped: take spaCy's circuit whenever DeepSeek accepts it. DeepSeek accepted 14 of 50
spaCy circuits that Codex had rejected, and the Codex notes were mostly right. DeepSeek is the more lenient judge.

## Pieces derived from the gold circuits (v16, v16ns, v17)

End to end on long texts, brainVSS misread pieces: clauses without a subject, subordinate clauses without their
linking word, imperatives. So the model was trained on pieces cut the same way. No model writes the piece circuits:
code cuts each piece's circuit out of the segment's judged circuit (`strategies/cutter/derive-pieces.mjs`).

| Rule | What happens |
| --- | --- |
| Wire wholly inside the piece | kept |
| Wire split between two pieces, or a tie leaving the piece | the piece is dropped |
| Piece with no clause | its nominals become complements of a `form=fragment` clause |
| Piece opened by "to" with no subject | written `form=imperative` (read alone, "repaint the fence" is a command); the join sets it back to nonfinite |

With the DeepSeek style token 83.6% of pieces derive cleanly; without it 72.7%. Cut by code from the circuit (v17)
97.0%. Most dropped pieces are cutter errors.

## The style token mistake

The tiny cutter learned from two writers that cut differently, so its first input unit names the style to imitate.
The first piece set (webmeet-dataset `03279b3d6`, 28,088 rows) was cut **without** a style token by mistake: an input
the cutter never saw in training. Its cuts were coarser (fewer, longer pieces). c17ns was trained on it.

The set was then replaced by a correct cut with the DeepSeek token (`6f59ebf`, 48,306 rows) and c17 trained on that.
c17 lost to c17ns on both parts (NLU -7 messages, real pieces -27); it was better on 1-5 word pieces (+17) and worse
on 6-10 words (-37). **The coarser, mistaken cut was the better training data.** c17ns stayed installed, and c19 is trained on the same records. The dataset
folder now holds the DeepSeek-style set; the v16ns build pins the older commit.

c18 then tested pieces cut by code from the circuit and merged to 20 words: level with c17ns (NLU -6, real pieces
-15, normal text +7, whole turns +4). Clean pieces are as good as the cutter's pieces, not better.

## How good the labels are

| Check | Result |
| --- | --- |
| DeepSeek accepts the training labels (400 sampled rows) | 98.0% (NLU-style 97.7%, real segments 99.0%) |
| DeepSeek accepts again circuits it had accepted (100 c17ns circuits) | 90.0%: about 1 verdict in 10 flips near the boundary |
| DeepSeek re-judges the 144 rejected c17ns NLU messages | 85 accepted (59%); most first rejections were older, stricter Codex verdicts |

So the labels are not the ceiling, but the measurement is noisy: NLU 91.0% mixes two judges, and with DeepSeek alone
c17ns would score about 95% without any change. Gains under about 2 points cannot be told from noise until one judge
and written conventions are used ([label ceiling](../../eval-results/2026-12-05-ceiling/README.md)).

Known label doubts:

- Agreement labels are not judged; on the real-segments dev set the judge accepts the agreed circuit for 285 of 300
  agreement segments (95%), so about 1 in 20 may be wrong. Later records added judged labels.
- Codex-written labels judged by DeepSeek: about 7% may be circuits Codex's own judge would reject.

---

Next: [Long texts: cut, read, join](long-texts.md) · Up: [brainVSS](README.md)
