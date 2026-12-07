# real-text-qa: real, hard text formalised step by step for brainVSS training (2026-12-05/06)

Why: brainVSS c17ns (the brainVSS reader checkpoint trained with the "ns" records) read normal real prose at 71.2%
against spaCy's 83.6%. Its training data had few long, hard real texts, because the judge pipeline of
`syntax/train/general/real-segments/` left those segments without an accepted circuit.

Output: webmeet-dataset `syntax/train/general/real-text-qa/`. That folder's README gives the method, the columns and the
licences. The data is written by `tools/real-prose/export.mjs`.

## Method

| Step | What happens |
| --- | --- |
| Texts | First the left-out real segments: 23,454 in all, 1,214 judged with no circuit accepted and 22,240 never judged (`tools/real-turns/route-segments.mjs leftover`). Then new prose pieces of 6-40 words from permissive sources (`tools/real-prose/pieces.mjs`, 38,975 pieces). |
| Cut | A segment over 20 words is cut by the tiny cutter trained on circuit cuts ("tiny-circ"), and the pieces are merged back to 20 words or fewer (`strategies/cutter/cut-rows.mjs`). |
| Formalise | The qa-formaliser (four questions to one engine; code builds the circuit) formalises each unit, a short segment or a piece (`strategies/qa-formaliser/label-rows.mjs`). The engines work on disjoint shards, longest segments first. |
| Join | `strategies/cut-then-read/core.mjs` `join` builds the segment circuit from its pieces (`strategies/cutter/join-rows.mjs`). The fix for a clause after "to" and a bare infinitive after "help" is tested in `tests/cut-then-read-join.test.mjs`. |
| Link question | For a cut segment, one more question to DeepSeek Flash says which piece attaches to which item and which items form each coordination across pieces; code applies it in place of the cut's attachments, or keeps the code join if it cannot (`strategies/cut-then-read/links.mjs`; pilot and full run: `../2026-12-06-link-question/`). Rows that are not prose get `non-prose` in `checks`. |
| Check | `validateSyntax` only. There is no judge and no agreement filter. What a stricter pipeline would doubt goes in the `checks` column. |

The owner's plan change dropped spaCy as teacher and DeepSeek as judge. Neither was run ($0 spent on them).

## Kiro models compared (30 rows, v3 questions, agree.mjs)

Per-item accuracy of each question against the label, on the 30 rows of
`../2026-12-05-qa-formaliser/measure-local-subset.jsonl`. The probe files are in this folder.

| Engine | clauses / nps / coords / ties |
| --- | --- |
| local Qwen4-35B-A3B | 96.9 / 93.5 / 93.8 / 89.8 |
| kiro glm-5 | 95.4 / 91.6 / 93.8 / 91.8 |
| kiro claude-haiku-4.5 | 87.0 / 80.5 / 81.3 / 51.1 |
| kiro minimax-m2.1 | 84.7 / 57.8 / 81.3 / 40.3 |
| kiro qwen3-coder-next | 80.2 / 59.4 / 83.3 / (not finished) |
| kiro deepseek-3.2 | 92.4 / throttled before the other questions |

nps = noun phrases; coords = coordination.

Only GLM-5 reached local Qwen's level, so only GLM-5 was used. Kiro throttled it completely after about 26 credits
(212 units). Credits used: 25.65 for labelling plus about 11.7 for the probes, about 37 in all.

## Throughput (units per hour per process; a unit is a segment of 20 words or fewer, or a piece)

| Engine | Units per hour |
| --- | --- |
| DeepSeek Flash (Vibe, thinking low, 8 parallel groups) | about 2,000-3,000 per process, 3 processes |
| local Qwen4-35B-A3B (llama.cpp, 8 slots) | about 1,400-2,000 on long pieces, up to about 4,000 on short units |
| kiro GLM-5 | about 100-600, then throttled |

DeepSeek costs about $0.0026 per unit, estimated from tokens at $0.30 input, $0.03 cached input and $1.20 output per
million tokens. Spend was $38.3 at 01:41 on 2026-12-06. Each process stops once the shared ledger passes its budget:
$100 for two processes, $150 for the third.

Nearly every unit gives a schema-valid circuit. Qwen leaves more items for code to settle than DeepSeek does (34 vs 7
rows with a `problem` note on a 96-row test).

## Checkpoint used for c20 (webmeet-dataset 9c1daaf41)

Left-out segments: 9,544 valid of 23,454 (7,780 formalised whole, 1,764 cut and joined), plus 3,972 piece rows. The
rest were still pending. Every segment over 40 words was done (208), and 1,393 of the 2,095 segments of 21-40 words.
12 short segments had no usable unit (lost).

## c20 and c21

- `$SOP_NLU_LOCAL_DATA/brainvss/e1/v20/build.sh <webmeet commit>` builds the v20 records. It is the c19 recipe: the
  real-segments archives, the real-segment pieces, and real-text-qa as an extra archive, built by the v12 `make.sh`
  stages with K=2 copies (each row twice). The ctx-role fold taggers f0/f1 then annotate the training records. When
  the records are built it writes `$SOP_NLU_LOCAL_DATA/brainvss/e1/v20/BUILT`.
- Evaluation overlap: before prep, `v20/eval-filter.mjs` drops every training row whose text matches an evaluation
  text under the stricter check of `build-d21r.mjs` (`evaluation()`). On the v16ns records this check drops 1,720
  rows (1,560 distinct texts, counted with their K copies).
- Train c20: `SNAPC=56ba9b6 bash $SOP_NLU_LOCAL_DATA/brainvss/e1/v20/train.sh` (run `v20-ka-c20`; the c19 recipe with
  `--ctx-role`, started from v14-ka-c14).
- c21: `SNAPC=fcf47577 bash $SOP_NLU_LOCAL_DATA/brainvss/e1/c21/prepare.sh`, then `train.sh`.
- `$SOP_NLU_LOCAL_DATA/brainvss/e1/v20/night.sh` runs it all in one pause of Qwen: it stops the Qwen label job and then the
  server, trains c20 and then c21 through gpu-run, and restarts Qwen and its label job. Log:
  `$SOP_NLU_LOCAL_DATA/brainvss/e1/v20/night.log`.
