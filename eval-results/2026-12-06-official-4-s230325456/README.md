[Home](../../README.md) › [Validating circuits](../../docs/validation/README.md) › [Official benchmark](../../docs/validation/official-benchmark.md) › v4, seed 230325456

# Official benchmark v4, seed 230325456 (2026-12-06)

This page: one run of official v4 (fresh random 30% draw, four strategies on the same draw, one judge). Kind: Reference (measurement record).

Draw: 4,800 of 16,000 NLU messages; 480 of the 1,600 held-out real turns (the eval-only pool), cut into 1,577 pieces (1,450 distinct; 17 turns capped at 12 pieces); 6,250 distinct texts read. Shared with the frozen v3 sample: 495 NLU messages, 479 turns.

## Results (default single reading, one judge)

| Measure | spaCy | rVSS | brainVSS | combVSS |
| --- | ---: | ---: | ---: | ---: |
| NLU (4,800) | 92.3% (4,430) | 95.4% (4,578) | 95.9% (4,604) | 96.7% (4,642) |
| **Normal text** (1,509 real pieces) | 87.7% (1,324) | 82.9% (1,251) | 85.2% (1,286) | 88.4% (1,334) |
| Real pieces, all (1,577) | 87.2% (1,375) | 81.8% (1,290) | 84.9% (1,339) | 87.8% (1,385) |
| Non-prose (68) | 75.0% (51) | 57.4% (39) | 77.9% (53) | 75.0% (51) |
| 1-5 words (252) | 89.7% (226) | 93.7% (236) | 94.0% (237) | 94.4% (238) |
| 6-10 words (469) | 90.4% (424) | 88.3% (414) | 90.6% (425) | 92.5% (434) |
| 11-20 words (645) | 88.4% (570) | 81.2% (524) | 84.2% (543) | 86.0% (555) |
| 21-40 words (187) | 77.5% (145) | 58.8% (110) | 66.3% (124) | 77.5% (145) |
| 41+ words (24) | 41.7% (10) | 25.0% (6) | 41.7% (10) | 54.2% (13) |
| Real turns, every piece accepted (462) | 73.4% (339) | 63.0% (291) | 68.0% (314) | 73.4% (339) |
| Median ms per text (CPU, one thread, 8-12 shards) | 150 | 103 | 725 | 792 |

## Against the frozen v3 sample

"v3 frozen": the one-judge numbers of 2026-12-06 (every circuit judged, labels included). "v3 same rule": the v3 sample scored now with the v4 rules (label/variant = L9, the same verdict store). The difference is v4 minus "v3 same rule".

**NLU**

| Strategy | v3 frozen | v3 same rule | v4 | difference |
| --- | ---: | ---: | ---: | ---: |
| spaCy | 92.1% | 92.1% | 92.3% | +0.2 |
| rVSS | 94.9% | 95.1% | 95.4% | +0.3 |
| brainVSS | 96.1% | 96.2% | 95.9% | -0.3 |
| combVSS | 97.0% | 97.1% | 96.7% | -0.4 |

**Normal text**

| Strategy | v3 frozen | v3 same rule | v4 | difference |
| --- | ---: | ---: | ---: | ---: |
| spaCy | 86.9% | 86.9% | 87.7% | +0.8 |
| rVSS | 82.4% | 82.4% | 82.9% | +0.5 |
| brainVSS | 84.8% | 84.8% | 85.2% | +0.5 |
| combVSS | 87.4% | 87.4% | 88.4% | +1.0 |

**Real pieces, all**

| Strategy | v3 frozen | v3 same rule | v4 | difference |
| --- | ---: | ---: | ---: | ---: |
| spaCy | 85.7% | 85.7% | 87.2% | +1.5 |
| rVSS | 81.4% | 81.4% | 81.8% | +0.4 |
| brainVSS | 84.0% | 84.0% | 84.9% | +0.9 |
| combVSS | 86.6% | 86.6% | 87.8% | +1.2 |

**Non-prose**

| Strategy | v3 frozen | v3 same rule | v4 | difference |
| --- | ---: | ---: | ---: | ---: |
| spaCy | 61.8% | 61.8% | 75.0% | +13.2 |
| rVSS | 62.2% | 62.2% | 57.4% | -4.8 |
| brainVSS | 70.3% | 70.3% | 77.9% | +7.7 |
| combVSS | 71.0% | 71.0% | 75.0% | +4.0 |

**Real turns, every piece accepted**

| Strategy | v3 frozen | v3 same rule | v4 | difference |
| --- | ---: | ---: | ---: | ---: |
| spaCy | 71.4% | 71.4% | 73.4% | +1.9 |
| rVSS | 63.6% | 63.6% | 63.0% | -0.6 |
| brainVSS | 67.8% | 67.8% | 68.0% | +0.2 |
| combVSS | 72.9% | 72.9% | 73.4% | +0.5 |

## By source

| Source | spaCy | rVSS | brainVSS | combVSS |
| --- | ---: | ---: | ---: | ---: |
| NLU banking77 (459) | 91.7% (421) | 93.5% (429) | 95.0% (436) | 95.0% (436) |
| NLU magicbrush (458) | 95.6% (438) | 98.9% (453) | 98.5% (451) | 98.9% (453) |
| NLU massive (1217) | 92.8% (1,129) | 95.6% (1,164) | 95.2% (1,158) | 96.1% (1,169) |
| NLU mtop (570) | 93.9% (535) | 96.3% (549) | 94.2% (537) | 96.8% (552) |
| NLU nvbench (303) | 76.9% (233) | 80.9% (245) | 91.1% (276) | 93.7% (284) |
| NLU presto (889) | 92.8% (825) | 96.9% (861) | 98.3% (874) | 98.0% (871) |
| NLU smcalflow (742) | 94.6% (702) | 97.7% (725) | 96.9% (719) | 97.7% (725) |
| NLU taskmaster-1 (162) | 90.7% (147) | 93.8% (152) | 94.4% (153) | 93.8% (152) |
| real arc (130) | 91.5% (119) | 90.0% (117) | 90.8% (118) | 93.1% (121) |
| real fixtures (1) | 100.0% (1) | 100.0% (1) | 100.0% (1) | 100.0% (1) |
| real gsm8k (245) | 98.0% (240) | 89.0% (218) | 92.7% (227) | 94.3% (231) |
| real ifeval (172) | 84.9% (146) | 80.2% (138) | 82.6% (142) | 84.9% (146) |
| real ifeval-transfer (322) | 87.6% (282) | 84.8% (273) | 85.4% (275) | 89.1% (287) |
| real mtbench (123) | 90.2% (111) | 82.1% (101) | 87.0% (107) | 87.8% (108) |
| real oasst2 (95) | 90.5% (86) | 86.3% (82) | 86.3% (82) | 91.6% (87) |
| real wildchat (489) | 79.8% (390) | 73.6% (360) | 79.1% (387) | 82.6% (404) |

## Judging and publishing

Route of each distinct (text, circuit) pair (judging scheme of 2026-12-06 evening: label, reuse, local Qwen, DeepSeek only for Qwen's rejections):

| Route | Pairs |
| --- | ---: |
| label | 3,265 |
| reused | 3,189 |
| qwen-accept | 0 |
| deepseek-accept | 3,250 |
| deepseek-reject | 637 |
| open | 0 |

DeepSeek: 199 calls in this run, $4.8 ($0.30 / $0.03 cached / $1.20 per million tokens).

Published to webmeet-dataset/syntax/eval/nlu (all accumulated one-judge verdicts): 4,147 variants (L10) on 3,056 messages in 160 files; 1161 accepted circuits were already variants, 627 accepted circuits not added because their message already had 3 variants; 10,171 accepted circuits of other texts (real pieces, dev texts) stay in the verdict store (evaluation only).

## Files

| File | What it holds |
| --- | --- |
| `nlu.csv`, `pieces.csv`, `read.csv`, `build.json` | the draw |
| `readers/` | the four strategies' readings |
| `packets/` | judge packets (index and verdicts; CSVs local only) |
| `verdicts-new.jsonl` | this run's new verdicts (part of the verdict store of later runs) |
| `results.md`, `results.json` | full score-v3 tables |
| `estimate.json`, `cost.json`, `published.json` | budget, cost, publish counts |

Made by `node tests/benchmark/syntax/official/run-v4.mjs all` (steps: prepare, read, judge, score, publish, report).

<!-- notes -->
## Notes

**Is the fresh draw within 1-2 points of v3?** Yes, for every strategy on the headline measures. NLU moves by -0.4 to
+0.3 points against v3 under the same rule (-0.4 to +0.5 against the frozen v3 numbers); normal text by +0.5 to +1.0;
real turns by -0.6 to +1.9. The order is unchanged: combVSS first on NLU (96.7%) and normal text (88.4%), spaCy second
on normal text (87.7%) and last on NLU (92.3%); rVSS last on normal text. Only non-prose swings widely (+13.2 to -4.8),
because it has 68 pieces here (259 in v3). The real pieces are not independent of v3: the eval-only real pool is the
1,600 turns of v3, so this draw's 480 turns are all v3 turns (479 with pieces); the NLU part is mostly new (495 of
4,800 messages in v3).

**Eval-only real pool:** 1,600 turns (v2's held-out REAL panel); each run draws 480 of them.

**brainVSS against v3.** The v3 reference reading for brainVSS is `brainvss-c22-cut`, which had no short cuts; the
v4 brainVSS reads with them (paren, line: +12 / -2 normal-text pieces on v3). combVSS's reference
(`brainvss-c22-ens-paren-line`) is the same reader as v4's.

**How this run was judged (it changed during the run, owner decisions of the evening).** The run started with the
one-judge protocol (DeepSeek for every circuit without a verdict, labels included; 3 votes where a verdict flipped the
expected acceptance): first pass `packets/p1`, 6,798 pairs; then 3,211 second votes (`packets/r2`, 3,061 returned)
until it was stopped. Then the NLU label rule (a reading equal to the label or a variant counts as L9) and the scheme
label → reuse → local Qwen → DeepSeek only for Qwen's rejections replaced it. The kept verdicts are the first-pass
DeepSeek verdicts (one vote; the r2 votes are kept on disk and not used). Under the scheme this run needed no new
judging: 2,911 of the 6,798 first-pass pairs were label/variant matches that would now need no judge, 3,887 would go
to Qwen. The local judge was checked on 40 of them (`judge.mjs`, round 1, 4 parallel requests on the shared server: about
11 circuits per minute while the labelling clients ran), so a future run of about 3,900 circuits takes several hours
on it.

**Label reliability (before relying on the label rule).** Among circuits equal to their NLU label or a variant that
DeepSeek had judged under the one-judge protocol before v4, it rejected 2 of 1,142 (0.18%; one of 1,114 primary
labels: "video message Kendra", 'video message' held as one verb, 2 of 3 votes). In this run's first pass (single
votes) it rejected 13 of 2,911 (0.45%). Examples: "Show my bill for my car insurance no health insurance" ('no' held
as discourse), "create vacation sunday at 5" ('sunday' tied to 'vacation'), "delete the reminder about joe's party
next week" and "does the weather call for rain saturday" (a time phrase tied to the noun instead of the clause: an
attachment either way is plausible), "send an email to jake to tell him thank you" ('thank you' as discourse, the
majority convention of the rubric), "is traffic light", "what music is currently playing on", "I need to will you open
Games App." (ill-formed inputs). Most are attachment or convention calls where the label is defensible; the rule
costs at most about 0.2-0.5 points of strictness on NLU.

**L10 published.** 4,147 variants on 3,056 NLU messages (dataset commit `13d43d8b9`): every one-judge DeepSeek
acceptance of an NLU message accumulated since 2026-12-05 (v3 one-judge pages and this run). Local-judge acceptances
are not published. Real pieces are evaluation only and have no eval-only file with variant columns, so their
accepted circuits (10,171 with the dev texts) stay in the verdict store.

**Cost.** DeepSeek $4.8 for 199 calls (first pass and the partial second votes). No GPU used by the readers (CPU only).
