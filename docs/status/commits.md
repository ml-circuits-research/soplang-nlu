[Home](../README.md) › [Status](../STATUS.md) › Recent commits

# Recent commits

This page: the last 30 commits of soplang-nlu and of webmeet-dataset, newest first. Kind: Reference.

Generated 2026-11-27 22:55 (UTC+01:00) by `node docs/status/build.mjs` · soplang-nlu 94baeb1 (2 uncommitted paths) · webmeet-dataset c6b11f6. The main figures are in [Recent work](../STATUS.md#recent-work) on the status page; the terms are explained in the [Glossary](../reference/glossary.md).

**soplang-nlu**: the last 30 commits, newest first ([all](https://github.com/ml-circuits-research/soplang-nlu/commits)).

- 2026-11-27 22:54 [`94baeb1`](https://github.com/ml-circuits-research/soplang-nlu/commit/94baeb1) Rename vss to hmm-rules (an HMM learned from raw text plus general rules, not a vector-symbolic reader); hmm-rules and distilbert experimental
- 2026-11-27 22:51 [`94b3036`](https://github.com/ml-circuits-research/soplang-nlu/commit/94b3036) strict-vss renamed rvss (recursive VSS), as the owner decided
- 2026-11-27 22:51 [`8e218ba`](https://github.com/ml-circuits-research/soplang-nlu/commit/8e218ba) rvss design, third revision (written as strategies/strict-vss/DESIGN.md before the folder move)
- 2026-11-27 22:35 [`5d2faec`](https://github.com/ml-circuits-research/soplang-nlu/commit/5d2faec) Re-judgment verdicts (benchmark packet 57, rounds 1-2, fixed sample, conversion) and the benchmark table after publication
- 2026-11-27 22:27 [`ee2e645`](https://github.com/ml-circuits-research/soplang-nlu/commit/ee2e645) Judging again when the rules change: rejudge.mjs, the newest verdict counts, registry supersession, label handling; 144 circuits prepared
- 2026-11-27 22:27 [`aebc203`](https://github.com/ml-circuits-research/soplang-nlu/commit/aebc203) Documentation rebuilt as a hierarchical Markdown wiki in docs/
- 2026-11-27 22:03 [`7ffdbd4`](https://github.com/ml-circuits-research/soplang-nlu/commit/7ffdbd4) Judges' rules: ten settled cases from a consistency check of all 14,581 distinct verdicts, and the 142 verdicts they contradict
- 2026-11-27 22:01 [`aef741e`](https://github.com/ml-circuits-research/soplang-nlu/commit/aef741e) Pooled 2% audit of the third refill of the conversion: 114 of 119 accepted
- 2026-11-27 21:54 [`9408a8d`](https://github.com/ml-circuits-research/soplang-nlu/commit/9408a8d) History: VSS after c080ce8
- 2026-11-27 21:54 [`0dd21c3`](https://github.com/ml-circuits-research/soplang-nlu/commit/0dd21c3) Benchmark: verdicts on the 33 new VSS circuits after c080ce8, packet 56

- 2026-11-27 21:49 [`c080ce8`](https://github.com/ml-circuits-research/soplang-nlu/commit/c080ce8) VSS: lists after 'with' and colons, dashes setting a part aside, -ing verbs after verbs that take them (learned), and more
- 2026-11-27 21:43 [`aac8dc2`](https://github.com/ml-circuits-research/soplang-nlu/commit/aac8dc2) History: spaCy after 0f20f16
- 2026-11-27 21:43 [`c4e5db7`](https://github.com/ml-circuits-research/soplang-nlu/commit/c4e5db7) Benchmark: verdicts on the 18 new spaCy circuits after the fifth round (0f20f16), packet 55
- 2026-11-27 21:39 [`0f20f16`](https://github.com/ml-circuits-research/soplang-nlu/commit/0f20f16) spaCy writer: a fifth round of general repairs
- 2026-11-27 21:26 [`5926959`](https://github.com/ml-circuits-research/soplang-nlu/commit/5926959) History: the times of the last six measurements set to the commits of their verdicts (they had been written by hand, wrongly)
- 2026-11-27 21:06 [`97a1b83`](https://github.com/ml-circuits-research/soplang-nlu/commit/97a1b83) History: spaCy after fa4452c
- 2026-11-27 21:06 [`95cb2a4`](https://github.com/ml-circuits-research/soplang-nlu/commit/95cb2a4) Benchmark: verdicts on the 32 new spaCy circuits after the fourth round (fa4452c), packet 54
- 2026-11-27 20:59 [`fa4452c`](https://github.com/ml-circuits-research/soplang-nlu/commit/fa4452c) spaCy writer: a fourth round of general repairs, and describing words learned from the raw text
- 2026-11-27 20:51 [`f5be34c`](https://github.com/ml-circuits-research/soplang-nlu/commit/f5be34c) strict-vss: design of a formalizer that reads through a VSA sentence state (DESIGN.md) and the first measurements (m0)
- 2026-11-27 20:48 [`1ca6fbb`](https://github.com/ml-circuits-research/soplang-nlu/commit/1ca6fbb) History: VSS after 85de0bb
- 2026-11-27 20:48 [`8a84ba9`](https://github.com/ml-circuits-research/soplang-nlu/commit/8a84ba9) Benchmark: verdicts on the 23 new VSS circuits after 85de0bb, packet 53
- 2026-11-27 20:44 [`85de0bb`](https://github.com/ml-circuits-research/soplang-nlu/commit/85de0bb) VSS: a round of rules from fault groups found inside and outside the benchmark
- 2026-11-27 20:27 [`b95ee6d`](https://github.com/ml-circuits-research/soplang-nlu/commit/b95ee6d) History: spaCy after the third round of repairs
- 2026-11-27 20:26 [`730cccc`](https://github.com/ml-circuits-research/soplang-nlu/commit/730cccc) Benchmark: verdicts on the 42 new spaCy circuits after the third round of repairs (730c906), packet 52
- 2026-11-27 20:20 [`9b4fc26`](https://github.com/ml-circuits-research/soplang-nlu/commit/9b4fc26) Journal and history: VSS 77.2% (71f0dd2), DistilBERT syntax-v3 77.3%, the origin of VSS
- 2026-11-27 20:17 [`730c906`](https://github.com/ml-circuits-research/soplang-nlu/commit/730c906) spaCy writer: a third round of general repairs, and command openers learned from the raw text
- 2026-11-27 20:17 [`6af9b97`](https://github.com/ml-circuits-research/soplang-nlu/commit/6af9b97) Benchmark: DistilBERT syntax-v3 (trained on the grown labels, benchmark held out), 498 new circuits judged, packets 48-50
- 2026-11-27 20:12 [`ef0d42b`](https://github.com/ml-circuits-research/soplang-nlu/commit/ef0d42b) Benchmark: verdicts on the 45 new VSS circuits after 71f0dd2, packet 51
- 2026-11-27 20:05 [`71f0dd2`](https://github.com/ml-circuits-research/soplang-nlu/commit/71f0dd2) VSS: subject-verb agreement learned from the text, fronted clauses, comma-set nominals, 'one' as head
- 2026-11-27 20:04 [`5b7a1b7`](https://github.com/ml-circuits-research/soplang-nlu/commit/5b7a1b7) docs/README.md: a guided tour from zero, second iteration

**webmeet-dataset**: the last 30 commits, newest first ([all](https://github.com/ml-circuits-research/webmeet-dataset/commits)).

- 2026-11-27 22:54 [`c6b11f6`](https://github.com/ml-circuits-research/webmeet-dataset/commit/c6b11f6) Syntactic labels: the source name vss rewritten to hmm-rules (87,946 cells), as the strategy was renamed
- 2026-11-27 22:35 [`055a115`](https://github.com/ml-circuits-research/webmeet-dataset/commit/055a115) Re-judgments under the ten new settled cases published: 144 circuits, 46 accepted, 98 rejected
- 2026-11-27 22:28 [`45cbc92`](https://github.com/ml-circuits-research/webmeet-dataset/commit/45cbc92) Registry README: the 'supersedes' field of a re-judgment
- 2026-11-27 22:01 [`0a01d23`](https://github.com/ml-circuits-research/webmeet-dataset/commit/0a01d23) Syntactic labels: 89,855 of 183,497 messages have a circuit (49.0%, was 45.6%)
- 2026-11-27 19:26 [`596ff1d`](https://github.com/ml-circuits-research/webmeet-dataset/commit/596ff1d) Syntactic labels: 83,619 of 183,497 messages have a circuit (45.6%, was 33.8%)
- 2026-11-27 17:45 [`7f8346b`](https://github.com/ml-circuits-research/webmeet-dataset/commit/7f8346b) Registry: 306 agreement circuits that the benchmark publication replaced as labels, kept as accepted readings
- 2026-11-27 16:57 [`6e81e6c`](https://github.com/ml-circuits-research/webmeet-dataset/commit/6e81e6c) Syntactic layer: labels from the judged 1% benchmark (1,470 messages)
- 2026-11-27 16:51 [`95e7739`](https://github.com/ml-circuits-research/webmeet-dataset/commit/95e7739) Remove duplicated data: the syntactic files are the only store of labels; the registry keeps only what a judge read or wrote
- 2026-11-27 16:13 [`0b58c84`](https://github.com/ml-circuits-research/webmeet-dataset/commit/0b58c84) Syntactic layer: every file now exists, with 60,914 of 183,497 messages settled (33%)
- 2026-11-27 15:03 [`7be6e99`](https://github.com/ml-circuits-research/webmeet-dataset/commit/7be6e99) Syntactic layer: four more files (598 messages) from conversion round 2

- 2026-11-27 14:40 [`d44ab91`](https://github.com/ml-circuits-research/webmeet-dataset/commit/d44ab91) No file over 1,000 messages: 49 large semantic files split into 187 parts; a script keeps the two layers mirrored
- 2026-11-27 14:39 [`0124ab9`](https://github.com/ml-circuits-research/webmeet-dataset/commit/0124ab9) Syntactic layer: the first 17 files (575 messages) from conversion round 1
- 2026-11-27 14:34 [`aff01cb`](https://github.com/ml-circuits-research/webmeet-dataset/commit/aff01cb) Semantic layer: partial work of an earlier session, kept for the record
- 2026-11-27 14:07 [`66e68b2`](https://github.com/ml-circuits-research/webmeet-dataset/commit/66e68b2) Syntax annotations: how agreement and written circuits are recorded
- 2026-11-27 13:47 [`9d87f2b`](https://github.com/ml-circuits-research/webmeet-dataset/commit/9d87f2b) Split the dataset into semantic/ and syntax/train/
- 2026-11-27 13:46 [`b85fe78`](https://github.com/ml-circuits-research/webmeet-dataset/commit/b85fe78) Judged nlu readings: the last 59 verdicts of 2026-11-27 (kept for the record; the nlu schema is no longer used)
- 2026-11-27 13:45 [`e0a20ad`](https://github.com/ml-circuits-research/webmeet-dataset/commit/e0a20ad) Syntax labels: 1,160 circuits accepted by judges on the fixed sample become labels; 671 rejected circuits recorded
- 2026-11-27 13:33 [`5c45966`](https://github.com/ml-circuits-research/webmeet-dataset/commit/5c45966) Syntax registry: reference circuits rewritten from nlu are kept apart and no longer count as accepted
- 2026-11-27 13:26 [`73dc89e`](https://github.com/ml-circuits-research/webmeet-dataset/commit/73dc89e) Syntax registry: 2,290 reference circuits rewritten from the nlu circuits that judges accepted
- 2026-11-27 11:57 [`6f1b84b`](https://github.com/ml-circuits-research/webmeet-dataset/commit/6f1b84b) Judged readings: 158 changed readings of the fixed 1% sample (plausible standard), 47 accepted and 118 rejected
- 2026-11-27 11:43 [`d8993ec`](https://github.com/ml-circuits-research/webmeet-dataset/commit/d8993ec) Judged readings under the plausible standard: 912 texts of the fixed 1% sample, 197 accepted and 830 rejected circuits
- 2026-11-27 11:24 [`6add49d`](https://github.com/ml-circuits-research/webmeet-dataset/commit/6add49d) Judged readings of the fixed 1% sample: 2,216 accepted and 1,154 rejected nlu circuits (strict standard)
- 2026-11-27 09:51 [`cd70fee`](https://github.com/ml-circuits-research/webmeet-dataset/commit/cd70fee) Convert WebMeet raw drafts for short-diagram-nodes-13-01-3f274e98c466 via deepseek-v4-1-flash-1017
- 2026-11-27 09:47 [`b3c2770`](https://github.com/ml-circuits-research/webmeet-dataset/commit/b3c2770) Convert WebMeet raw drafts for short-diagram-nodes-13-00-5a39590602d5 via deepseek-v4-1-flash-1017
- 2026-11-27 09:42 [`e9cf950`](https://github.com/ml-circuits-research/webmeet-dataset/commit/e9cf950) Convert WebMeet raw drafts for short-diagram-nodes-12-08-634dbfda938f via deepseek-v4-1-flash-1017
- 2026-11-27 09:38 [`4236017`](https://github.com/ml-circuits-research/webmeet-dataset/commit/4236017) Convert WebMeet raw drafts for short-diagram-nodes-12-07-9410d8c0bfd8 via deepseek-v4-1-flash-1017
- 2026-11-27 09:33 [`840515c`](https://github.com/ml-circuits-research/webmeet-dataset/commit/840515c) Convert WebMeet raw drafts for short-diagram-nodes-12-06-b56ae9afe468 via deepseek-v4-1-flash-1017
- 2026-11-27 09:30 [`66ac027`](https://github.com/ml-circuits-research/webmeet-dataset/commit/66ac027) Convert WebMeet raw drafts for short-diagram-nodes-12-05-7f270dd21764 via deepseek-v4-1-flash-1017
- 2026-11-27 09:26 [`24fd6ad`](https://github.com/ml-circuits-research/webmeet-dataset/commit/24fd6ad) Convert WebMeet raw drafts for short-diagram-nodes-12-04-462d36166e59 via deepseek-v4-1-flash-1017
- 2026-11-27 09:20 [`b49668f`](https://github.com/ml-circuits-research/webmeet-dataset/commit/b49668f) Convert WebMeet raw drafts for short-diagram-nodes-12-03-7bd9ddb0809d via deepseek-v4-1-flash-1017

---

Next: [Home](../README.md) · Up: [Status](../STATUS.md)
