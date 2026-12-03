# Public prompt evaluation · 3 December 2026

This part has **807 distinct whole prompts**. MT-Bench contributes 160 user turns, ARC-Challenge 100 questions with their choices, IFEval 220 instructions and its separate holdout 321. Seven public structure reports supply expected attachment notes. One describes an ARC question already in the pool, and six add new texts. Private review material is excluded.

## Sources and evaluation boundary

The manifest preserves the exact prepared turns, including their whitespace and case. A case key is SHA-256 of the UTF-8 text. MT-Bench follow-ups are read independently. The public structure reports concern the kinetic-energy question, three qualified objects, the opening clause of the ARC palms question and two article-bearing names. The two names were identified by inspecting the frozen circuits and checking the wording against the fixture generator. The source checkout was `sop-to-action` at `af7b7888a8ae05f3496d89c6d9b59787821fb075`. See [the manifest with attachment notes](prompts.jsonl) and [attribution, pinned sources and licenses](ATTRIBUTION.md).

The four prepared pool files are `mtbench.json`, `arc.json`, `ifeval.json` and `ifeval-transfer.json` under `sop-to-action/.cache/official-a2/`. Each `a1-<pool>-diagnostics.json` supplies the SHA-256 prompt and error digests. The fixture evidence comes from `reports-erros-formaliser.md`, `eval/fixtures/qualified-objects/panel.json` and the frozen `eval/fixtures/article-identity/` panel.

MT-Bench and IFEval carry Apache-2.0, and ARC-Challenge carries CC-BY-SA-4.0. The additional local fixtures carry the source project's MIT license. All prompts, circuits and judgments in this part are evaluation only. The training audit checks case-folded, whitespace-normalized complete texts. It found zero overlaps in 1,149,070 syntax-source rows, 781,759 rVSS d20 training-input rows and 805,173 brainVSS v10 training-text entries. The script also checks other local brainVSS training-text manifests. [Training audit](check-training.py)

## Reader and judge settings

Each public API call received a complete turn. This follows the whole-text unit of the official long-text evaluation and keeps cross-sentence decisions visible. All three readers ran locally on CPU with one numerical thread per worker. brainVSS used installed `v10-ka-c7-slim`, greedy first plus the beam (width 8, delta 1, up to three valid readings). rVSS used installed `vsa2k2hmm-d20-e8` and its shipped reading configuration. Both used the `webmeet-2026-11-27` stations. spaCy used the rule-101 writer and `en_core_web_trf-3.8.0`. [Official whole-text protocol](../../docs/validation/official-benchmark.md)

Codex `gpt-6.2-sol` judged each distinct prompt and circuit core with the official syntax rubric at medium reasoning effort. The verdict-only mode records L8 for acceptance and L1–L6 for rejection. The blind packets contain the text and proposed circuit. The official sample also credits matches to frozen labels and accepted variants. This part sent every distinct reading to the judge. Fixture notes serve as review evidence outside those packets. GOAL counts a prompt once when any published reading passes. Combinations use the official round-robin order in the table, deduplicate by normalized core, and keep at most three. First-reading acceptance uses the first available candidate in that order. [Rubric](../../tests/benchmark/syntax/rules.md) · [Official combination rule](../../tests/benchmark/syntax/official/official-lib.mjs)

## Missing readings

The pre-fix greedy calls reproduced all 36 upstream misses, with an exact match to each archived error digest. The original 480 turns contributed 22 (nine MT-Bench, six ARC and seven IFEval). The 321-turn IFEval holdout contributed 14. Thirteen returned `RuntimeError: no finished reading`. The remaining 23 completed a decode whose circuit failed native validation. Six had a malformed coordination, six a repeated key, five ellipsis on a non-fragment, four a missing key and two an unknown key.

Commit `004b83a` recognizes consecutive lettered or numbered lines in shared reader input. It retains the label as a word, removes its delimiter from the gap before the item text, and supplies a semicolon gap before the label when the boundary has no punctuation. This recovered seven of the 36 greedy cases, five ARC and two MT-Bench. Across all 112 prompts whose list gaps changed, the normalized input alone also lost three previously valid greedy readings. Commit `3cc54f4` retries the original gaps only when the normalized list yields no candidate. The replay recovered all three. In the paired audit, a null error denotes a valid reading, and `normalized` records the list representation before retry. Greedy misses on these 112 fell from **10 to 3**, with all previously readable prompts still readable. [Paired list audit](list-audit.jsonl)

Among the eight prompts with otherwise unmarked paragraph breaks, an experiment inserting a full stop at those breaks recovered zero additional greedy readings and lost one. The evaluation uses the original text throughout. The per-case diagnostic file preserves the actual public errors and reading counts at both budgets. [Before/after error and input-feature counts](diagnostics.md) · [Machine-readable replay](diagnostics.jsonl)

With up to three readings, misses on the 36 reported turns fell from **9 to 8**. The wider search already recovered 27 before the input fix and recovered 28 afterward. The blind judge accepted at least one brainVSS reading on **4 of those 36 turns**. It graded all seven newly recovered greedy circuits L1. All eight remaining public errors report invalid circuits. None of the 36 produced a transport, timeout or explicit length-limit error. Nineteen contained a physical newline, ten triggered the list rule, sixteen contained quotation, eight had Markdown indicators and seven exceeded 100 library words. These overlapping counts describe what the decoder received.

The shared syntax contract and fallback regression passed all 12 tests. The six active contract, station, spaCy, long-text and benchmark suites passed all 94 tests with the installed transformer. The package suite had 197 passes, 27 skips and 27 failures. A control with the original input code and the new list tests excluded reproduced the same 27 failures, including archived Prolog and Z3 interfaces, retired strategy exports and spaCy beam expectations.

## Reproduction

Run from the repository root. Keep scratch CSV packets and any new outputs in an evaluation-only directory. The checked-in reader and verdict files are resumable. To recompute from zero, use a fresh copy of this part inside a checkout with empty reader and verdict output paths. The source preparation and training audit read their inputs locally.

```sh
R=eval-results/2026-12-03-public-prompts
W=.local-data/public-prompts-replay
mkdir -p "$W"
cp "$R/ATTRIBUTION.md" "$R"/LICENSE-* "$W/"
export CUDA_VISIBLE_DEVICES="" OMP_NUM_THREADS=1 OPENBLAS_NUM_THREADS=1 MKL_NUM_THREADS=1
export SOP_NLU_BRAINVSS_PYTHON="$HOME/nlp-venv/bin/python" SOP_NLU_RVSS_PYTHON="$HOME/nlp-venv/bin/python"
export SOP_NLU_BRAINVSS_MODEL="$PWD/.local-data/brainvss/model/v10-ka-c7-slim"
export SOP_NLU_RVSS_MODEL="$PWD/.local-data/rvss/model/vsa2k2hmm-d20-e8" SOP_STATIONS=webmeet-2026-11-27
T="$HOME/models/sop-nlu-trf"
export SOP_NLU_SYNTAX_PYTHON="$T/python-trf-one"
export SOP_NLU_SYNTAX_MODEL="$T/venv/lib/python3.12/site-packages/en_core_web_trf/en_core_web_trf-3.8.0"

python3 "$R/prepare.py" ../sop-to-action
python3 "$R/check-training.py" ../webmeet-dataset
for budget in 1 3; do
  node --experimental-loader "./$R/before-input.mjs" "$R/read.mjs" brainvss "$W/before-$budget.jsonl" "$budget" missing
done
node "$R/read.mjs" brainvss "$W/after-1.jsonl" 1 missing
for reader in brainvss spacy rvss; do
  node "$R/read.mjs" "$reader" "$R/$reader.jsonl"
done
node "$R/diagnose.mjs" "$W/before-1.jsonl" "$W/before-3.jsonl" "$W/after-1.jsonl" "$R/brainvss.jsonl"
python3 "$R/judge.py" "$W/judge"
node "$R/score.mjs"
```

## Results

<!-- scored results -->

Codex judged all **3,362 distinct readings**. All 807 cases have a recorded outcome for each reader. Percentages include cases with zero readings.

### Comparison with the official short-message sample

| Reader | All 807 public-part cases | Official sample (1,600) | Difference (percentage points) |
| --- | ---: | ---: | ---: |
| brainVSS | 272 (33.71%) | 1499 (93.69%) | -59.98 |
| spaCy | 361 (44.73%) | 1443 (90.19%) | -45.45 |
| rVSS | 218 (27.01%) | 1419 (88.69%) | -61.67 |

The official seed-1 sample contains short messages from WebMeet’s held-out NLU collection. The public pools contain complete instructions, passages, and answer lists. Each additional clause or option is another opportunity for the entire reading to fail the rubric. The spaCy comparison uses the rule-101 replay. The earlier published writer scored 86.8%. [brainVSS c7](../../strategies/brainvss/e1/RUNS.md) · [spaCy rule 101](../2026-11-30-spacy-errors/r101/README.md) · [rVSS d20](../2026-11-30-rvss-d20/README.md)

### All cases · 807 cases

| Reader | GOAL | First reading accepted | No reading |
| --- | ---: | ---: | ---: |
| brainVSS | 272 (33.71%) | 225 (27.88%) | 8 |
| spaCy | 361 (44.73%) | 361 (44.73%) | 0 |
| rVSS | 218 (27.01%) | 218 (27.01%) | 17 |
| rVSS + brainVSS | 308 (38.17%) | 220 (27.26%) | 2 |
| spaCy + brainVSS | 428 (53.04%) | 361 (44.73%) | 0 |
| spaCy + rVSS + brainVSS | 437 (54.15%) | 361 (44.73%) | 0 |

### Four public pools · 801 cases

| Reader | GOAL | First reading accepted | No reading |
| --- | ---: | ---: | ---: |
| brainVSS | 267 (33.33%) | 220 (27.47%) | 8 |
| spaCy | 356 (44.44%) | 356 (44.44%) | 0 |
| rVSS | 214 (26.72%) | 214 (26.72%) | 17 |
| rVSS + brainVSS | 303 (37.83%) | 216 (26.97%) | 2 |
| spaCy + brainVSS | 422 (52.68%) | 356 (44.44%) | 0 |
| spaCy + rVSS + brainVSS | 431 (53.81%) | 356 (44.44%) | 0 |

### MT-Bench · 160 cases

| Reader | GOAL | First reading accepted | No reading |
| --- | ---: | ---: | ---: |
| brainVSS | 74 (46.25%) | 68 (42.50%) | 2 |
| spaCy | 110 (68.75%) | 110 (68.75%) | 0 |
| rVSS | 66 (41.25%) | 66 (41.25%) | 6 |
| rVSS + brainVSS | 84 (52.50%) | 67 (41.88%) | 1 |
| spaCy + brainVSS | 120 (75.00%) | 110 (68.75%) | 0 |
| spaCy + rVSS + brainVSS | 120 (75.00%) | 110 (68.75%) | 0 |

### ARC-Challenge · 100 cases

| Reader | GOAL | First reading accepted | No reading |
| --- | ---: | ---: | ---: |
| brainVSS | 4 (4.00%) | 2 (2.00%) | 0 |
| spaCy | 19 (19.00%) | 19 (19.00%) | 0 |
| rVSS | 4 (4.00%) | 4 (4.00%) | 3 |
| rVSS + brainVSS | 5 (5.00%) | 4 (4.00%) | 0 |
| spaCy + brainVSS | 22 (22.00%) | 19 (19.00%) | 0 |
| spaCy + rVSS + brainVSS | 23 (23.00%) | 19 (19.00%) | 0 |

### IFEval · 220 cases

| Reader | GOAL | First reading accepted | No reading |
| --- | ---: | ---: | ---: |
| brainVSS | 96 (43.64%) | 75 (34.09%) | 0 |
| spaCy | 109 (49.55%) | 109 (49.55%) | 0 |
| rVSS | 82 (37.27%) | 82 (37.27%) | 4 |
| rVSS + brainVSS | 107 (48.64%) | 83 (37.73%) | 0 |
| spaCy + brainVSS | 135 (61.36%) | 109 (49.55%) | 0 |
| spaCy + rVSS + brainVSS | 135 (61.36%) | 109 (49.55%) | 0 |

### IFEval holdout · 321 cases

| Reader | GOAL | First reading accepted | No reading |
| --- | ---: | ---: | ---: |
| brainVSS | 93 (28.97%) | 75 (23.36%) | 6 |
| spaCy | 118 (36.76%) | 118 (36.76%) | 0 |
| rVSS | 62 (19.31%) | 62 (19.31%) | 4 |
| rVSS + brainVSS | 107 (33.33%) | 62 (19.31%) | 1 |
| spaCy + brainVSS | 145 (45.17%) | 118 (36.76%) | 0 |
| spaCy + rVSS + brainVSS | 153 (47.66%) | 118 (36.76%) | 0 |

### Additional fixtures · 6 cases

| Reader | GOAL | First reading accepted | No reading |
| --- | ---: | ---: | ---: |
| brainVSS | 5 (83.33%) | 5 (83.33%) | 0 |
| spaCy | 5 (83.33%) | 5 (83.33%) | 0 |
| rVSS | 4 (66.67%) | 4 (66.67%) | 0 |
| rVSS + brainVSS | 5 (83.33%) | 4 (66.67%) | 0 |
| spaCy + brainVSS | 6 (100.00%) | 5 (83.33%) | 0 |
| spaCy + rVSS + brainVSS | 6 (100.00%) | 5 (83.33%) | 0 |

### Coverage if every available reading is retained

The official tables cap each combination at three. The counts below measure the effect of lifting that cap on all 807 cases.

| Readers | GOAL with all distinct candidates |
| --- | ---: |
| rVSS + brainVSS | 317 (39.28%) |
| spaCy + brainVSS | 433 (53.66%) |
| spaCy + rVSS + brainVSS | 449 (55.64%) |

### Public structure reports

The ARC row also counts in the ARC pool. Each cell lists the blind verdicts in reader order. The notes describe the attachment the upstream fixture tests. A plausible alternative can pass the official rubric.

| Prompt | Expected structure | brainVSS | spaCy | rVSS |
| --- | --- | --- | --- | --- |
| A student rapidly rubs the palms of both hands together. … | The opening declarative has student as the subject of rubs and palms as its object. The following question has its own clause. | L1, L1, L1 | L1 | L1 |
| What does kinetic energy mean? | Keep What in the interrogative headed by mean, with kinetic energy as its subject. | L8 | L8 | L8 |
| Draft an email to Rowan requesting the cabinet with the glass doors. | Attach with the glass doors to cabinet. | L8, L8, L3 | L8 | L8 |
| Write a note to Keira requesting the receipt from the repair shop. | The fixture expects from the repair shop to modify receipt. A predicate attachment is also grammatically plausible. | L8 | L8 | L8 |
| Write an email to Ellis requesting the parcel in the side locker. | Attach in the side locker to parcel and retain locker as the location head. | L1, L3 | L8 | L3 |
| Could you describe the River Of No Return? | Keep Of No Return inside the name that is the object of describe. | L8, L3 | L3 | L3 |
| Could you describe the Shark Tank? | Keep Shark Tank together as one named complement of describe. | L8 | L8 | L8 |
