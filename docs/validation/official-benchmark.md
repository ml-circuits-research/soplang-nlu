[Home](../README.md) › [Validating circuits](README.md) › The official benchmark

# The official benchmark

This page: what the official benchmark measures, version by version (v4 now, v3, v2 and v1 kept), how a reading is
judged and scored, and how to run it. Kind: Reference.

## Official v4 · owner decision of 2026-12-06: a fresh draw every run, four strategies

**Why.** v3 froze one sample, and every model was tuned while looking at its scores. v4 draws a new random sample at
every run, so a number cannot come from fitting one sample; if results swing between draws, that is information.

| Part | What it holds |
| --- | --- |
| Strategies | Exactly the four supported ones, read on the same draw and compared within the run: brainVSS (explainable; the default, recommended reader since 2026-12-07), combVSS (brainVSS + rVSS with the ensemble chooser, highest on NLU), rVSS (fastest), spaCy (reference). DistilBERT, Prolog, Z3 and the others are archived. |
| NLU | A fresh random 10% of the 16,000 NLU messages (1,600; long texts left out), new seed every run. |
| Real pieces | A fresh random 10% of the eval-only real pool (about 96 of the 957 held-out real turns left of the 1,600 of v2, the only eval-only real pool: [sampling and splits](../../../webmeet-dataset/syntax/eval/real-turns/README.md); on 2026-12-08 the owner moved 643 of them, those with a validated semantic goal, to training: [Fresh evaluation pool](../semantic-goal/README.md#fresh-evaluation-pool)), cut into pieces as in v3 (`readerInput(text, {segments: true})`, literal blocks left out, at most 12 pieces per turn, seeded choice when more). |
| Normal text, non-prose, lengths, sources, turns | As v3 (`score-v3.mjs`, `prose-filter.mjs`). |

**Draw.** `drawShare` (official-lib.mjs): the items ordered by SHA-256 of `official-4 / part / seed / text`, the first
10% kept (owner, 2026-12-07: the 30% run agreed with v3 within about 1 point, so 10% is enough; `SOP_V4_SHARE=0.3` gives the larger draw). Without `--seed`, `prepare` draws a random seed. Two draws overlap by chance (about 10%), which is expected.

**Judging (owner decisions of 2026-12-06 evening).** Each distinct (text, circuit core) pair, in this order:

| Route | Rule |
| --- | --- |
| `label` | the reading equals the NLU row's label or a variant (`sop2`, `sop3`, the published L10 included): L9, no model, also over an earlier verdict |
| `reused` | an earlier verdict for the same pair in the verdict store: kept, no model |
| `qwen-accept` | otherwise the local Qwen judge (`tests/benchmark/syntax/local-judge/judge.mjs`, round 2 defaults since 2026-12-07, shuffled batches, one more client of the shared server on 127.0.0.1:8090) accepts: accepted |
| `deepseek-accept`, `deepseek-reject` | only Qwen's rejections go to DeepSeek `deepseek-v4-1-flash-1017` through Vibe (effort low, rules `tests/benchmark/syntax/rules.md`, 50 rows per call, 3 calls at a time, stdin closed), once; its verdict is final |

**Where verdicts live (since 2026-12-07).** Every verdict of every judge is one line in the dataset:
`webmeet-dataset/syntax/verdicts/` (the *verdict store*; one file per run, named by date and source; each
line has text, circuit, core, accepted or rejected, grade, note, judge, run, source). A reading is looked up there by its
text and normal-form core. `run-v4.mjs judge` writes the run's new verdicts there (`judged/<run>.jsonl`); nothing is kept
in the run folder except the judges' raw answers (`packets/`), the inputs and the logs. The shared code is
`tests/benchmark/syntax/verdict-store.mjs`, with the command line `tests/benchmark/syntax/verdicts.mjs`:
`todo` (the pairs that still need a judge: no verdict in the store, no label or variant), `lookup` (the store's verdicts
of a pairs file, for score-v3 `--verdicts` or the fitting scripts, e.g. `<(node verdicts.mjs lookup pairs.jsonl)`), and
`add` (writes a judge's verdicts into the store and publishes the variants). `docs/results/2026-12-06-noise-revisit/`
`hybrid-judge.sh` (the scheme above for any todo list) and `todo.mjs` use it too. The verdicts kept in side files of
soplang-nlu from 2026-11-29 to 2026-12-07 (one-judge files, `verdicts-new.jsonl`, `scratch/verdicts-*.jsonl`,
`$SOP_NLU_LOCAL_DATA/brainvss/reranker/*/seg-verdicts.jsonl`, ...) were moved into the store on 2026-12-07
(by a one-off tool, in git history; list of the files in `webmeet-dataset/syntax/verdicts/README.md`).
Re-scoring the first v4 run from the store moved each column by at most 0.3 points (more L9 from the variants published
in the move). `judge` refuses when the DeepSeek estimate is above `--max-usd` (default 25). Before the label rule, DeepSeek had
rejected 2 of 1,142 circuits equal to their label (0.18%; [first run](../results/2026-12-06-official-4-s230325456/README.md#notes)).

**Publish (owner decision c of 2026-12-06).** At the end of each run, every judge-accepted circuit in the store of
the NLU pool and of the run's texts (local-judge acceptances alone are not published) that is no variant yet is added
as `sop2`/`sop3` of its row in `syntax/eval/nlu/` or `syntax/train/` (at most 3 variants; the label stays primary; source the
strategies that wrote it, accepted_by `judge`). Real pieces are evaluation only: no eval-only file holds variants, so
their verdicts stay in the store only. Check the dataset with `node tools/layers.mjs check` before committing it.

```sh
S=tests/benchmark/syntax/official/run-v4.mjs
node --max-old-space-size=8000 $S all                 # new random seed: prepare, read, judge, score, publish, report
node --max-old-space-size=8000 $S judge --run $SOP_NLU_RUNS/<date>-official-4-s<seed>   # or any single step
(cd ../webmeet-dataset && node tools/layers.mjs check && git add nlu syntactic syntax/verdicts && git commit)
```

| Step | What it does |
| --- | --- |
| `prepare` | draws the sample; `nlu.csv`, `pieces.csv`, `read.csv` (distinct texts), `build.json` (counts, overlap with v3) |
| `read` | each strategy in turn, in CPU shards (`read-v4.mjs`, library API `createReader` + `propose`, installed models) → `readers/<strategy>.<i>-of-<k>.jsonl` |
| `judge` | label rule, reuse, local Qwen (`packets/qwen`), DeepSeek for Qwen's rejections (`packets/d1`) → the verdict store (`judged/<run>.jsonl`), `cost.json` with the routes |
| `score` | `score-v3.mjs --verdicts <store + label rule, a temporary file>` → `results.md`, `results.json`; the v3 sample with the same rule, for the comparison |
| `report` | the run's `README.md`: four columns, v3 comparison, routes, cost, publish; text after `<!-- notes -->` is kept |
| `publish` | L10 into `webmeet-dataset/syntax/eval/nlu` and `syntax/train/` → `published.json` |

Derived files (pairs, logs) go to `$SOP_NLU_LOCAL_DATA/official-v4/<run>/`; no verdict file is kept there.

| Run (one reading, one judge) | NLU: spaCy / rVSS / brainVSS / combVSS | Normal text: spaCy / rVSS / brainVSS / combVSS |
| --- | --- | --- |
| [2026-12-07, seed 53835861](../results/2026-12-07-official-4-s53835861/README.md) (10% draw; brainVSS c24, combVSS with c23) | 90.9 / 96.9 / 97.4 / 97.9% | 85.9 / 80.3 / 87.9 / 87.1% |
| [2026-12-06, seed 230325456](../results/2026-12-06-official-4-s230325456/README.md) (30% draw; brainVSS c22) | 92.3 / 95.4 / 95.9 / 96.7% | 87.7 / 82.9 / 85.2 / 88.4% |
| v3 frozen sample, for comparison (real pieces no longer held-out for models trained after 2026-12-08) | 92.1 / 94.9 / 96.1 / 97.0% | 86.9 / 82.4 / 84.8 / 87.4% |

> **No longer held-out for models trained after 2026-12-08.** On 2026-12-08 the owner moved the 643 real turns with a
> validated semantic goal to training ([Fresh evaluation pool](../semantic-goal/README.md#fresh-evaluation-pool)); their
> pieces are training texts (`syntax/train/general/real-turns-from-eval/`, released from the run-folder exclusions by
> `lib/dataset-paths.mjs` `releasedTexts`). Overlap with the training texts: official v3, 2,518 of its 5,250 real
> pieces; v4 run seed 230325456, 775 of 1,577; v4 run seed 53835861, 270 of 499. Their NLU part is unchanged. Future
> syntax decisions use v4 draws, which come from the 957 real turns left.

## Official v3 · owner decision of 2026-12-04: syntax judged per piece

**Why.** In v2 a whole real turn (several sentences, lists, Markdown) passed only when one circuit for all of it was
right, so every reader scored low (brainVSS 30.0%, spaCy 49.3%) and the number said little about sentence reading.
The owner decided on 2026-12-04 that syntax is judged on short texts; long texts with their context go to the
semantic-goal benchmark.

| Part | What it holds |
| --- | --- |
| NLU | The same 1,600 held-out NLU messages as v2; one message is one unit. |
| Real pieces | The 1,600 held-out real turns of v2 (643 of them are training texts since 2026-12-08: v3 real-piece scores of models trained after that are no longer held-out scores), each cut into pieces by `readerInput(text, {segments: true})` of `lib/syntax.mjs` (sentences, list items). Literal blocks such as code are left out. At most 12 pieces per turn (a seeded choice when there are more). 6,029 pieces: 5,250 occurrences scored, 4,752 distinct texts. |
| Real turns | Derived: a turn passes when every one of its pieces passes (1,533 turns not capped). |

**How a reading is scored** (`tests/benchmark/syntax/official/score-v3.mjs`). Each reader reads every distinct text
once (`read.csv`) and returns its default single reading. A reading is accepted when a verdict for the same text and
the same core (`coreOf`: what the circuit says with wire names set aside) has grade L8, L9 or L10. Verdicts come from
the frozen NLU label (L9), then the v3 verdicts, then earlier official runs, then the real-segments dev set. A missing
or invalid reading is rejected. Circuits without a verdict go to the judge in packets: Codex `gpt-6.2-sol` at first,
DeepSeek `deepseek-v4-1-flash-1017` through Mistral Vibe from round 2 on (it agreed with Codex on 49 of 50 calibration
circuits).

**Normal text** (since 2026-12-05). The owner's target is above 95% on normal text. The filter
`tests/benchmark/syntax/official/prose-filter.mjs` marks a piece as non-prose by its shape only (punctuation,
symbols, case inside a word, digits, line layout, the script of the letters; no content word): code, formulas,
tables, markup, logs, data records and other scripts. Light markup in a sentence, broken grammar and typos stay
prose. It marks 259 of the 5,250 real pieces; the score adds a "normal text" line for the other 4,991 and a
"non-prose" line.

| Reader (2026-12-05) | NLU / real pieces / normal text / turns |
| --- | --- |
| brainVSS c19 (installed) | 91.6% / 73.1% / 74.7% / 50.6% |
| brainVSS c17ns | 91.0% / 70.6% / 71.2% / 46.1% |
| spaCy | 89.1% / 82.3% / 83.6% / 64.5% |
| rVSS d20 | 86.8% / 60.1% / 61.9% / 35.9% |

**Known limits.** NLU verdicts mix older Codex verdicts with DeepSeek ones, and DeepSeek is more lenient; either judge
flips about 1 verdict in 10 near the boundary, so differences under about 2 points are noise
([label ceiling and judge noise](../results/2026-12-05-ceiling/README.md)). A one-judge protocol
(`score-v3.mjs --verdicts`: verdicts only from one file, borderline cases judged three times) was being built on
2026-12-05.

Results and every model's tables: [official v3](../results/2026-12-04-official-3/README.md). To score a
reader's new readings:

```sh
run=$SOP_NLU_RUNS/2026-12-04-official-3
node tests/benchmark/syntax/official/score-v3.mjs $run --readers brainvss-new,spacy-lab --packet $run/judging/packets/rN
# judge the packet with tests/benchmark/syntax/codex/judge-batch.mjs, then
node tests/benchmark/syntax/official/score-v3.mjs $run merge $run/judging/packets/rN
node tests/benchmark/syntax/official/score-v3.mjs $run --readers brainvss-new,spacy-lab
```

## Official v2 · owner decision of 2026-12-03

**GOAL is the percentage of messages whose reader-selected, default single reading is acceptable.** The primary combined result weights 1,600 fresh held-out NLU inputs and 1,600 whole REAL turns equally. The run also reports each part and source, joined messages, long rows, and a micro-average across all four scored tasks. The latter counts the 160 joined messages a second time in their new context. The separate-row long diagnostic is excluded from both combined measures. [Seed-2 results](../results/2026-12-04-official-2/README.md)

REAL contains all 807 earlier public cases plus 400 WildChat first turns, 193 OpenAssistant prompter turns and 200 GSM8K questions. Within each added source two thirds of its quota targets structural features such as quotations or multiple sentences. Each call receives the unmodified whole turn, including list labels, Markdown and physical newlines. The seed-2 reader code includes the original list-gap retry and the installed brainVSS selector from `c1ca223`. Each reader also receives the complete joined text or document through its public API. V2 projects that result back to the source rows under the linked-span rule. The historical v1 rVSS streaming check is described below. The v2 worker allows ten minutes per response and records a timeout as an empty reading before restarting the worker. [Sampling, splits and licenses](../../../webmeet-dataset/syntax/eval/real-turns/README.md)

The default and up-to-three brainVSS requests are separate API calls. Identical requests to the frozen CPU decoder can reuse the same raw worker response. spaCy and rVSS each publish one candidate. The secondary up-to-three column counts a message if any of those candidates is acceptable. Combinations select one circuit before looking up verdicts. Highest agreement across distinct readers wins, including agreement with a lower-ranked candidate. Rank breaks ties, followed by brainVSS, rVSS and spaCy in that order. With no agreement, choose the default brainVSS reading or the first available peer. For secondary coverage, promote the chosen circuit and fill the remaining slots in round-robin order. A linked-span candidate includes its text and boundaries through its span projection. [Measured combination rule](../results/2026-12-03-speed-and-combination/README.md)

The judge compares distinct circuits under the official normal form. An existing frozen label match earns L9. Previously judged identical text and core reuse the blind grade. Each other distinct reading goes to Codex `gpt-6.2-sol` at medium effort with the syntax rubric, the exact text and the proposed circuit. The linked-span rubric travels only with span packets. Rejections and empty readings count in the denominator. Reader outputs, labels, verdict hashes and denominators stay in the run folder. REAL is evaluation only.

From the reader checkout, with the installed CPU models and adjacent dataset:

```sh
runner=tests/benchmark/syntax/official/run-official.mjs
node --max-old-space-size=8000 "$runner" all --version 2 --date 2026-12-04 --seed 2 --judge
```

The separate `prepare`, `read`, `judge --judge`, and `report` steps resume the same run. The archived seed-1 run uses version 1. Its definitions and commands follow.

## Historical v1 decision

NLU (`webmeet-dataset/syntax/eval/nlu/`, never trained on) becomes the official benchmark for every formalization strategy, and
the **98% target** moves to it; it is no longer measured on webmeet. Webmeet coverage is not required as long as
NLU is diverse: it already has calendar, drawing and image editing, and chart requests; document editing is the
gap (journal, "Official benchmark").

Why: a sample of the dataset is not fresh for a reader that trains on every dataset text
([Held-out measurement](held-out.md)). NLU's messages are in no training layer, by rule.

### What a run contains in v1

| Part | What it measures |
| --- | --- |
| Short messages (`sample`) | A fresh random 10% of NLU's 16,000 messages (1,600), with a new seed every run: GOAL on held-out short messages, the number the 98% target is about. |
| Joined texts (`concat`) | 10% of that sample (160 messages) joined in a random order into about 8 texts of 15-25 messages: whether a reader keeps its accuracy when the message ends are not given, and where it cuts. |
| Real long texts (`long`) | The fixed 100 very diverse real long texts of `syntax/eval/nlu/long-texts/` (263 rows): structure above the sentence, paragraphs of 40-400 words and 5 whole documents. A case is one text: the 95 paragraphs are one row each; each of the 5 documents (168 rows) is read whole, like a joined text (below). |

The other long texts of the same import go to `syntax/train/general/long-texts/` for training. The 100 held-out ones
are 95 paragraphs of 40 to 400 words in fixed quotas by kind (requests, meeting notes and transcripts, how-tos,
news, prose, scene descriptions, encyclopedic text, stories) and 5 whole documents of 1,000 to 3,000 words; the
criterion was fixed before any of them had a circuit
(`webmeet-dataset/syntax/eval/nlu/long-texts/README.md`).

### How it is scored in v1

- **GOAL, judged.** NLU's labels are Codex's alone (written by Codex Sol, checked by a second Sol pass, 300 of 300
  confirmed by Codex Astra), so exact match against them would measure agreement with one model's conventions.
  A circuit equal to a variant is L9; a different circuit a judge finds plausible is **L10 and is added as a
  variant** (`sop2`, `sop3`).
- **Readers may give 1-3 readings**: a message counts when one of them is acceptable. The table also gives GOAL with
  the first reading only, the mean number of readings, how many messages get a single reading and how many of those
  single readings are wrong (rejected by the judge) ([How a circuit is judged](judging-a-circuit.md#readers-may-return-1-3-circuits)).
  A combination such as `spacy+rvss` is scored as one reader: the two-reading rule, one reading when both write the
  same circuit, both otherwise ([The two-reading rule](two-readings.md)).
- **Linked spans in the joined texts.** When a reader's wire or reference crosses a junction (for example a
  coordination or a relation that ties "… Thanks." to "Could you create …"), the messages it ties have no circuit
  of their own: they are **merged**. A link between neighbouring messages is not wrong by itself, so it is judged,
  not counted as a failure. Every maximal run of consecutive messages tied together this way is a **linked span**:
  its text (the messages joined exactly as in the joined text) and the reader's sub-circuit for it (wire ids
  renamed, valid on the span's text) go to the same judge, with one rule added for these rows
  (`tests/benchmark/syntax/official/linked-span-rule.md`: the text is several messages written one after another; a
  link between them is acceptable only when it is a plausible reading of the text as written, such as a real
  coordination or a relation the words support).

  | Verdict on the span | Every message of the span counts as |
  | --- | --- |
  | Accepted (L8) | accepted, level "accepted as part of a linked span" (in GOAL) |
  | Rejected or corrected (L1-L6) | rejected |
  | Not judged yet | waiting |
  | The span's sub-circuit is not valid | merged (not accepted) |

  A span counts as one reading of each of its messages. The report gives, per reader, the linked spans, the
  messages in them, and how many were accepted and rejected. Linked spans are never published to `syntax/eval/nlu/`: they are
  not circuits of single messages (their items carry `span: true`).
- **The 5 documents are read whole.** A benchmark case is one text (owner, 2026-11-30). The rows of a document are
  its source's paragraphs, or the speaker turns of the AMI (meeting corpus) transcript; given row by row, they would
  hand the reader ready-made cuts that nobody checked. So each document's rows are joined in order
  (`long/documents.json`; paragraphs of `documents.jsonl` that are no row are left out) and read like a joined text:
  rVSS streams with its own safe cuts, spaCy reads the whole document. The reading is mapped back to the rows; a
  row with a circuit of its own is scored as before (a label variant is L9, otherwise the judge), rows tied across
  their boundaries form linked spans, judged as above (in packets of 5, since they are long). The rows read one by
  one stay in the report as "rows given separately", for comparison. The long part is also reported per case: the
  95 paragraph cases and the 5 document cases apart, with their words; a case is accepted when every row of it is.
- **The judge is Codex Sol** (`gpt-6.2-sol`, `judge-batch.mjs --mode full`). Codex Astra is never used for judging.
  A circuit equal to the label or a variant needs no judge (L9); a circuit an earlier run judged keeps that verdict
  (L8 when accepted).

The NLU set itself is described on [The datasets](../evaluation/datasets.md#nlu-the-held-out-set).

### How to run it in v1

The suite can run spaCy, rVSS and brainVSS. New runs default to spaCy and rVSS. Saved runs take their reader list from `official.json`.

One command per step, from `soplang-nlu`; each step can be run again and keeps what exists. The run folder is
`$SOP_NLU_RUNS/<date>-official-<seed>/`.

```sh
S=tests/benchmark/syntax/official/run-official.mjs
node --max-old-space-size=8000 $S all --version 1 --seed 7 --readers spacy,rvss,brainvss --combine spacy+rvss   # draw, read, count, table
node --max-old-space-size=8000 $S judge --seed 7 --judge      # Codex Sol judges what waits (refuses above --max-rows 2000)
node --max-old-space-size=8000 $S publish --seed 7            # accepted new circuits become variants (L10) in syntax/eval/nlu/
node --max-old-space-size=8000 $S report --seed 7             # README.md and results.json again, with the verdicts
```

| Step | What it does |
| --- | --- |
| `prepare` | Draws the 10% sample (seeded order of the texts), draws 10% of it for the joined texts (`make-texts.mjs sample`), lists the 263 long-text rows (`make-texts.mjs rows`), keeps the labels before the run. |
| `read` | Runs spaCy (`run.mjs`) and rVSS (`run.mjs` on the sample, `stream.py` with safe cuts on the joined and long texts), one process at a time, or takes a reader's output from a file (`--from brainvss.sample=<file>`), so that brainVSS and rVSS can decode on another machine. |
| `judge` | Collects the readings that are no variant and have no earlier verdict, and the linked spans of the joined texts (packets of their own, judged with the added rule), writes packets and Codex parts, prints how many rows and calls Codex would take. Calls Codex only with `--judge`; `--only-spans` sends only the linked spans. |
| `publish` | Adds every circuit judged acceptable in the run to its message's variants (`addVariant`: `sop2`, `sop3`); the Codex label stays primary; linked spans are skipped. Commit the dataset after `tools/layers.mjs check`. |
| `report` | Writes the folder's README: per part and per reader, GOAL with L8/L9/L10, rejected, waiting, readings, single readings. |

| Input format of `--from` | Lines |
| --- | --- |
| `sample`, `long` | JSONL `{id, text, sop, readings?}`, found by text; `readings` holds 1-3 circuits in order of preference. |
| `concat` | JSONL per joined text `{id, parts: [{a, b, sop}]}` (parts in word positions) or `{id, sop}`, or `stream.py`'s own lines. |

Memory: only the labels of `syntax/eval/nlu/` and the registry lines of the run's messages are read (`readRegistry(dir, {texts})`),
so a run stays near 1 GB; earlier runs' verdicts on nlu come from their folders (nlu circuits are not put into the
registry, since nlu is held out). CPU only.

### The concatenation check in v1

An earlier note of the same day (journal, "Long-text benchmark by concatenation") gives the method for the joined
texts: join a run's sampled messages into long texts in random order, read each long text with the streaming
reader, and check that the result equals the concatenation of the circuits the same reader writes for the messages
one by one (and, separately, of their labels). It tests cutting and stability on long inputs without adding long
sets to the datasets.

Known limits:

- joined messages have no ties across sentences (pronouns, ellipsis, lists over lines), so real long texts are
  still needed for structure above the sentence;
- at a junction a merged reading can be genuinely plausible ("open the file" + "report it"), so a merge is judged
  as a linked span (above), not counted as a failure; messages without a final mark are joined with a sentence
  boundary.

### Splitting long texts in v1

Owner's decision (2026-11-29): very long texts are formalized in parts, never cut arbitrarily.

| Rule | Detail |
| --- | --- |
| Where to cut | Only where no wire crosses: a top-level boundary found from the reader's own structure; punctuation is only evidence. |
| Joining | The parts' circuits are concatenated in text order, wire ids renamed; wire order is kept and matters. |
| Ties across a cut | Recommended, not required; a later pass reads neighbouring parts together to add them. |

The streaming reader for rVSS (`tests/benchmark/syntax/longtext/`) cuts where its stack is empty, nothing is held
aside, no beacon waits, the whole beam agrees on a confident close and a lookahead sees no reopen, point or gather
across the cut; the atlas of the previous part is kept as read-only context. brainVSS needs reopen, point and the
atlas first. The same idea is in brainVSS B0's blocks and the book's "structures of states"
([brainVSS](../brainvss/README.md)).

## State on 2026-11-30

The first NLU runs read all 16,000 messages (`docs/results/2026-11-29-nlu-benchmark/`: GOAL spaCy 86.3%, rVSS 71.5%).
The official run script exists; its first dry run (seed 1, spaCy and rVSS, no Codex call) is
`docs/results/2026-11-30-official-1/`, since judged by Codex Sol. Its linked spans were judged on 2026-11-30 with the
added rule: spaCy 1 span (2 messages), rVSS 12 spans (25 messages; one has no valid sub-circuit); the judge accepted
none, so the joined-texts GOAL did not change (spaCy 81.9%, rVSS 54.4%); the 24 rVSS messages counted as merged
before are now 23 rejected and 1 still merged. The 5 documents were then read whole (7,089 words, 168 rows): document rows
accepted fell from 86 to 63 of 168 for spaCy and from 29 to 16 for rVSS, against the rows given separately; no
document case is accepted either way; 33 linked spans (spaCy 5, rVSS 28) were judged, none accepted, and 21 rows
(12 document rows, 9 long spans) still wait because the judge's corrected circuit was not valid twice.

---

Next: [rVSS: the current model](../rvss/current-model.md) · Up: [Validating circuits](README.md)

Note (2026-12-01): since brainVSS is a library strategy, `run-official.mjs read --readers brainvss` runs it on every
part that has no output yet, including the long texts and the documents (hours on the CPU). When only extra sample
outputs are added with `--from`, leave `brainvss` out of `--readers` or give its other parts with `--from`.
