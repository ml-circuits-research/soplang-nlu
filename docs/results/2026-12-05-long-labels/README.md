# Long real segments: 4,356 new syntax training labels (2026-12-05)

**Goal.** More training labels for brainVSS where it fails most. On official benchmark v3, c13 gets 35.5% of real pieces of 21-40 words accepted and 14.0% of pieces of 41 or more words. spaCy gets 67.7% and 35.5%. The capacity diagnosis (`../2026-12-04-brainvss-capacity/`) traced the errors to far attachment and to constructions c13 has not seen, such as lists of 10 or more members.

**Result.** 4,500 segments were selected and Codex wrote 4,450 circuits. DeepSeek accepted 4,356 of them (97.9%). They are in webmeet-dataset `syntax/train/general/real-segments/` (commit `5faedf5aa`), marked `accepted_by` = `judge-deepseek-written` and `source` = `codex`. This is the same place and format as the v14 labels. Nothing was built or trained.

## Pipeline

It reuses the v14 route of webmeet-dataset `tools/real-turns/route-segments.mjs` and Codex `write-batch.mjs`. There are two changes: DeepSeek judges instead of Codex, and the official benchmark v3 joins the held-out check.

| Step | What was done |
| --- | --- |
| Pool | The same pool as v14: segments of WildChat (ODC-BY-1.0), oasst2 (Apache-2.0) and GSM8K train (MIT) user turns. A segment qualifies when it has no accepted circuit and its text was never given to the Codex writer. That leaves 27,276 segments (`route-segments.mjs long-pool`). |
| Held out | The v13/v14 check, matched by text: the real-segment dev set, webmeet-dataset `nlu/`, official-2, the public prompts, and the v11 dev and fresh-f lists. Each text is compared whole and sentence by sentence, in two forms: lower case with spaces collapsed, and letters and digits only. New in this run: every text of official-3 (`read.csv`, `pieces.csv`, `nlu.csv`, `labels.csv`). The selection also drops any segment that shares a run of 8 words with an official-3 text, which removed 1,147 near copies (mostly repeated WildChat templates). Final check: 0 of the 4,356 labels match an official-3 text or one of the 1,492 rejected c13 pieces. |
| brainVSS c13 readings | `v14-ka-c13-slim` read 3,681 candidates on the CPU only (4 processes, about 25 minutes): every 21-40-word candidate and 1,500 of the 11-20-word candidates, picked by a seeded hash. |
| Selection | `route-segments.mjs long-select`, with each group's pieces ordered by a seeded hash. See below. |
| Writing | Codex `gpt-6.2-sol`, low effort as in v14, 70 rows a call, `< /dev/null` (`tools/real-turns/long-write.sh`). The packet of the longest texts (81+ words) used 30 rows a call after one 70-row call hit the 30-minute timeout. 50 segments got no valid circuit (`validateSyntax`) even after a retry. |
| Judging | DeepSeek `deepseek-v4-1-flash-1017` through Mistral Vibe, verdict mode of `judge-batch.mjs`, thinking low, 50 rows a call (`tools/real-turns/long-judge.sh write`). Accepted means a grade of L8 to L10. |
| Export | `route-segments.mjs export`: the accepted rows are appended to the CSVs. |

## Selection and acceptance

The main share has 3,000 segments. 1,947 of them (65%) have 21 or more words, and 674 (22%) have a list of 6 or more members in either reader's circuit, or 5 or more `, ` or `; ` separators. 270 of those lists have 6 or more members in a circuit. Every candidate of 41 or more words was taken. The 1,500 targeted segments were added on top, at the owner's request.

| Group | Selected | Written (valid) | Accepted by DeepSeek |
| --- | ---: | ---: | ---: |
| 41 or more words (all that exist) | 1,426 | 1,395 | 1,333 (95.6%) |
| List of 6 or more members, under 41 words | 189 | 182 | 181 (99.5%) |
| 21-40 words, c13's core differs from spaCy's (or c13 has no valid circuit) | 500 | 497 | 493 (99.2%) |
| 11-20 words, c13's core differs from spaCy's | 885 | 881 | 867 (98.4%) |
| **Main share** | **3,000** | **2,955** | **2,874** |
| Targeted constructions (below) | 1,500 | 1,495 | 1,482 (99.1%) |
| **All** | **4,500** | **4,450** | **4,356 (97.9%)** |

Acceptance by length, over all 4,500:

| Words | Selected | Written | Accepted | Accepted of written |
| --- | ---: | ---: | ---: | ---: |
| 1-10 | 319 | 318 | 318 | 100% |
| 11-20 | 2,171 | 2,156 | 2,129 | 98.7% |
| 21-40 | 584 | 581 | 576 | 99.1% |
| 41-80 | 1,282 | 1,259 | 1,208 | 95.9% |
| 81+ | 144 | 136 | 125 | 91.9% |

The rejections were graded L3 (63), L1 (18), L6 (11) and L2 (2). By source, the selection holds 2,655 WildChat, 1,439 GSM8K and 406 oasst2 segments.

### Targeted share: constructions c13 gets wrong

These are 1,500 segments of 6 to 40 words, with segments of 6-25 words taken first, 375 for each construction group. The patterns were designed from the judge's notes on c13's 1,492 rejected official-3 pieces. Only the notes were used: no benchmark text and no near copy of one. The patterns use only function words, punctuation, word endings and the clause forms of spaCy's circuit; they name no nouns or adjectives (`targetedGroups` in `route-segments.mjs`). Each group takes its segments from the candidates that the earlier groups did not take.

| Group | What the pattern looks for | Matching candidates | Selected | Written | Accepted |
| --- | --- | ---: | ---: | ---: | ---: |
| Clause form | an imperative after another sentence; a subject nominal with its own relation, or "The/A/My … of/for/in … says/is/…"; a quoted question inside a sentence | 3,059 | 375 | 373 | 370 |
| Compound verb group | be/been + an -ed/-en form (passives); a modal + (like to) be/have + a verb form; has/have/had + a participle; contractions ('s, 're, 've, 'll, 'd, n't) before a verb form | 2,056 | 375 | 374 | 370 |
| Nonfinite clause | "to be able to", "in order to", "so as to"; a verb + "to" + a verb; an -ing clause at the start or after a comma; "using/tasked with/by … to …"; go/keep/start/stop/enjoy/try … + an -ing form | 2,203 | 375 | 373 | 369 |
| Attachment | a When/If/Until/While/Before/After/… clause before the main clause; a fronted "In/On/At/For/… ," phrase followed by its subject; "and/but/or" + a determiner or pronoun + an auxiliary (coordinated clauses); vocatives such as "Name, Name is …" | 1,901 | 375 | 375 | 373 |

## The cheaper route was tested and not used

The task asked whether spaCy's circuit, once DeepSeek accepts it, could be taken without Codex. To find out, DeepSeek re-judged circuits that the Codex judge had already graded in the v14 run. Each sample held 50 circuits Codex accepted and 50 it rejected (`tools/real-turns/long-calibration.py`, seeded draw).

| Sample (21+ words unless stated) | DeepSeek setting | Accepted, of the 50 Codex accepted | Accepted, of the 50 Codex rejected |
| --- | --- | ---: | ---: |
| spaCy's circuits | low, 50 rows a call | 49 | 14 |
| spaCy's circuits | high | 48 | 18 |
| spaCy's circuits | low, 10 rows a call | 47 | 15 |
| spaCy's circuits | low plus a strict check rule (`tests/benchmark/syntax/codex/strict-check-rule.md`) | 43 | 11 |
| spaCy's circuits, 6-20 words | low | 50 | 28 |
| Circuits Codex wrote | low (the setting used) | 50 | 44 |
| Circuits Codex wrote | high | 49 | 48 |
| Circuits Codex wrote | low, 10 rows a call | 49 | 39 |
| Circuits Codex wrote | strict check rule | 44 | 39 |

The earlier figure of 49 agreements in 50 came from benchmark circuits that Codex mostly accepted. When the circuit is wrong, DeepSeek is much more lenient than Codex. I read a sample of the cases where Codex rejected and DeepSeek accepted: the Codex notes were mostly right. Examples are a possessive buried as a dependent, an adverb on the wrong word, and the wrong scope of a coordination.

What this means for the two routes:

- **spaCy-first route: rejected.** In the v14 run, Codex rejected about a quarter to a half of spaCy's circuits (23% on GSM8K, 49% on WildChat). Under that rate, about 20% of the circuits DeepSeek accepts would be ones Codex rejects. So every selected segment went to the Codex writer, and no row has `accepted_by` = `judge-deepseek`.
- **Codex-written route: used, with a known risk.** In the v14 run, Codex rejected 8.2% of the circuits it wrote (488 of 5,930). At that rate, roughly 7% of the 4,356 rows are expected to be circuits the Codex judge would reject. That is close to the agreement rows, of which about 5% are expected to be wrong. Changing the setting (thinking, batch size, the strict rule) did not make DeepSeek stricter. This share is a judgment of one lenient model; Codex's own judge was not used, as the task specified.

## Cost

| Item | Calls | Tokens | Cost |
| --- | ---: | ---: | --- |
| Codex writing (`gpt-6.2-sol`, low) | 129 | 4,399,707, plus one timed-out call that reported no count | weekly usage went from 78% (2026-12-04 23:16) to 80% (2026-12-05 end of run); the window resets 2026-12-10 |
| DeepSeek judging of the written circuits | 108 | 3,293,109 in, 2,437,642 out | $3.91 at $0.30 / $1.20 per M |
| DeepSeek calibration (9 runs of 100 circuits) | 34 | 823,428 in, 697,887 out | $1.08 |
| brainVSS c13 readings (CPU) | 3,681 texts | - | about 25 minutes on 4 cores; GPU not used |

## Build command for v15 (not run)

v15 is v14's build with the labels at webmeet-dataset commit `5faedf5aa375c7adb0e8f1157b92ef501bed25c8`: 37,762 rows, of which 4,356 are `judge-deepseek-written`. `select.mjs` needs no change, because it keeps every row with a non-empty `accepted_by`. The K rule recomputes the number of copies from the larger row count.

    mkdir -p $SOP_NLU_LOCAL_DATA/brainvss/e1/v15
    V12=$SOP_NLU_LOCAL_DATA/brainvss/e1/v15 bash $SOP_NLU_LOCAL_DATA/brainvss/e1/v12/make.sh 5faedf5aa375c7adb0e8f1157b92ef501bed25c8 all

Training would copy `$SOP_NLU_LOCAL_DATA/brainvss/e1/v14/train.sh` with the run name and the records folder changed. Build `train.npz` only when there is disk for it (57 GB free at the start of this run). Training needs the GPU.

## Notes

- **37 earlier wildchat rows are left out.** They match an official-3 piece, which the export's held-out check now covers. The v14 build had already dropped them: its `select.mjs` checks official-3 `read.csv` through `held-out.mjs` (`v14/select.log`: 35 "evaluation text" and 24 "inside an evaluation text" drops). So c13 was not trained on them.
- **Working files are not in git.** They are under webmeet-dataset `imported/_work/real-segments-v1/long/`: candidates, the c13 readings, `selected.jsonl`, the write packets with circuits and verdicts, the calibration, and the Codex usage probes (`budget.log`).
- **How to rerun the counts:** `python3 -I tools/real-turns/long-stats.py` in webmeet-dataset, which writes [stats.json](stats.json).
