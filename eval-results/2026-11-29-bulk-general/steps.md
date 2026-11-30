# Codex steps of the bulk labelling

One pass, no self-check (owner 2026-11-29). Judge steps: `judge-batch.mjs --mode full` on spaCy's circuit (alt = rVSS's
where it differs), lowest verifier score first; published with `publish-opus.mjs --keep-judged`. Write steps:
`write-batch.mjs` on messages the readers have not reached, only circuits that pass validateSyntax kept; published
with `publish-written.mjs` (source and accepted_by codex). Codex gpt-6.2-sol, medium effort. Process time = the sum of
the seconds of every call.

| Step | Kind | Rows | Judged or written | Accepted | Corrected | No valid answer | Calls | Process time | Wall time | Dataset commit |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 01 | judge (scores 0.00004-0.9998, held back: agree >= 0.9) | 23,167 | 23,103 | 16,883 | 6,220 | 64 | 224 | 11.2 h (6 parallel) | 16:29-19:50 | see git log |
| 02 | judge (scores 0.00001-0.955) | 50,000 | 49,874 | 35,133 | 14,741 | 126 | 390 | 24.0 h (6 parallel) | 20:00-00:02 | f0b15800 |
| write-01 | write (50,000 unread messages from the end of the reading order) | 50,000 | 41,331 valid circuits | - | - | 8,669 (left for the readers and the judge queue) | - | 4 parallel | 16:33-00:18 | 83abaaa86 |

Owner 2026-11-30: no more write steps (Codex only verifies the readers' circuits); both lanes judge (6 + 4 processes);
at most ~170,000 judge rows after step 02 (the Codex window minus a 10% reserve; the 299 rows of the pick check count).

## Provisional picks (owner 2026-11-30)

Every read and scored message that rule b does not label and no Codex verdict has reached gets a provisional label:
the agreed circuit when spaCy and rVSS write the same core; else the circuit with the higher ModernBERT score (spaCy's
on a tie or a missing score); else the only valid circuit. `accepted_by` pick; provenance in webmeet-dataset
`annotations/syntax/v1/provisional/` (both circuits, both scores, the rule), kept locally since 2026-11-30 (git-ignored; `pick.mjs` regenerates it). A Codex verdict replaces a pick; the judge
queue treats a pick as no label. `pick.mjs apply` runs every hour in `supervise.sh`.

| Pick check (300 random picks, Codex gpt-6.2-sol, full mode) | Judged | Accepted | Share (95%) | Lower bound |
| --- | --- | --- | --- | --- |
| readers agree, below the rule-b threshold | 150 | 139 | 92.7% (87.7%-96.0%) | 88.6% |
| readers differ | 149 | 125 | 83.9% (77.4%-89.1%) | 78.5% |
| differ, spaCy picked | 100 | 89 | 89.0% (81.8%-94.0%) | 83.0% |
| differ, rVSS picked | 49 | 36 | 73.5% (60.0%-84.2%) | 62.3% |

Weighted by the two populations (175,087 agreeing and 159,089 differing candidates): 88.5%. On the calibration rows where
both circuits were judged (475), picking by score and always picking spaCy are equally good (336 acceptable each).
First application: 456,616 picks (agreed 209,038, spaCy 149,037, rVSS 98,541), dataset d2706d6cf.

| Step | Kind | Rows | Judged | Accepted | Corrected | No valid answer | Calls | Process time | Wall time | Dataset commit |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 04 | judge (scores 0.255-0.752; 4 parallel; replaces picks: 28,321 confirmed, 21,554 replaced) | 50,000 | 49,875 | 34,359 | 15,516 | 125 | 411 | 24.7 h | 00:22-06:44 | ca9565529 |
| 03 | judge (scores 0.000005-0.255; 6 parallel; picks: 17,588 confirmed, 32,146 replaced) | 50,000 | 49,734 | 18,698 | 31,036 | 266 | 459 | 41.0 h | 00:10-07:02 | b1b516964 |
| 05 | judge (scores 0.00002-0.78, newly read chunks first; 6 parallel; picks: 24,796 confirmed, 25,022 replaced) | 50,000 | 49,818 (+4 rVSS rows) | 28,540 | 21,278 | 178 | 426 | 31.2 h | 07:05-12:20 | 36f0bb36c |
| 07 | judge (scores 0-0.845; 4 parallel; picks: 25,794 confirmed, 24,034 replaced) | 50,000 | 49,830 (+1 rVSS row) | 30,052 | 19,777 | 170 | 416 | 29.5 h | 09:17-16:42 | 57add6a7e |
| 08 | judge (scores 0.845-0.903; 6 parallel; picks: 36,290 confirmed, 13,639 replaced) | 50,000 | 49,930 | 42,269 | 7,660 | 70 | 355 | 16.9 h | 12:48-15:39 | f6d4db3c6 |
| 09 | judge (scores 0.903-0.918; 6 parallel; the last rows of the budget; picks: 15,236 confirmed, 4,742 replaced) | 20,000 | 19,978 (+1 rVSS row) | 17,406 | 2,572 | 21 | 127 | 6.1 h | 16:07-17:11 | a951fc30d |
| 06 | judge (scores 0.78-0.835; 4 parallel; picks: 13,419 confirmed, 6,246 replaced) | 19,700 | 19,665 | 15,736 | 3,929 | 35 | 147 | 7.6 h | 07:07-09:02 | 30094652a |

Owner 2026-11-30 (later): budget raised to ~290,000 judge rows after step 02 (289,700 with the pick check); the
supervisor was restarted with BUDGET=289700.

## End state (2026-11-30 17:46)

The supervisor ended: every chunk read, scored and routed; 289,700 judge rows after step 02 (the budget) plus steps 01-02
(73,167 rows) and write-01. Labels of the 937,166 population messages (`accepted_by`):

| accepted_by | Messages |
| --- | --- |
| judge (Codex accepted the circuit) | 241,097 |
| written (Codex corrected it) | 123,004 |
| codex (Codex wrote it, write-01) | 41,331 |
| agreement (rule b: spaCy and rVSS agree, score over the corpus threshold) | 87,422 |
| pick (provisional: agreed circuit or higher score, ~88% acceptable) | 444,312 |
| no label | 0 |

About 443,000 picks remain in the judge queue (lowest score first) for a later Codex window.
