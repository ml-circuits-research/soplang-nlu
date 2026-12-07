[Home](../../../README.md) › [brainVSS](../../brainvss/README.md) › Targeted training data

# Targeted training data: pieces chosen by error pattern and reader disagreement (2026-12-06)

This page: how the targeted labelling queue is built, what is in its top, what it costs, and how to resume the jobs.
Kind: How-to and Reference.

Owner decision 2026-12-06: no more general data generation. Label only pieces that look like the errors of
[the c21 diagnosis](../2026-12-06-c21-diagnosis/README.md), most useful first. If the budget or the night ends early, the
best cases are already done. DeepSeek Flash takes the top of the queue (at most $100, its own ledger). Local Qwen takes
the next slice.

## Method

| Step | What | Code |
| --- | --- | --- |
| 1. Turns | 81,765 training-side turns: WildChat-1M (ODC-BY-1.0, user turns and answers outside the evaluation bucket), oasst2 (Apache-2.0, train split), GSM8K (MIT, train split). Raw text with line breaks and source ids (webmeet-dataset `tools/real-prose/dump-turns.py`). | `$SOP_NLU_LOCAL_DATA/silver/turns.jsonl` |
| 2. Pieces | The official benchmark's piece cut (`readerInput(text, {segments: true})`). Kept: pieces of 8-40 words that are not literal. Also kept: the screens of webmeet-dataset `tools/real-prose/pieces.mjs` (no links, English, `isProse`), with code and markup left out. | `pool.mjs` |
| 3. Pattern prefilter | A piece needs at least one category (table below). The rules name only function words, punctuation and layout. | `pool.mjs` `categories` |
| 4. Held out | Evaluation texts are left out by text: equal to a text, sentence or line, or sharing a run of 8 words. The held-out files are webmeet-dataset `nlu/`, `tests/benchmark/`, and every eval-results folder of the official benchmarks 1-4, public prompts, real-segments dev, qa-formaliser, qa-pipeline, the syntax and NLU benchmarks, the diagnoses and one-judge. Also the v11 dev lists. They are also left out by hash: the evaluation inventory (`evaluation-normalized.txt`), checked for the piece and for its whole turn. Pieces that are already labelled or queued are left out when they equal a text of webmeet-dataset `syntactic/` (real-segments and real-text-qa included) or of the silver units, pieces and leftover files. | `pool.mjs` |
| 5. Reader disagreement | Each candidate is read on the CPU by the installed brainVSS (c22, greedy) and the installed rVSS. Different circuits, or one with no circuit, mark an uncertain piece. The candidates are read in pattern-score order, in 10 shards. | `score.mjs` |
| 6. Rank | Score = pattern weight x reading. Pattern weight: the strongest category, plus 0.1 per further category, up to 3. Reading: disagree (or one reader gives no circuit) 1, unread 0.5, agree 0.25. Categories take turns by a target share (table below). Within a category, source x length cells take turns: sources WildChat 60%, oasst2 25%, GSM8K 15%; lengths 8-10 words 20%, 11-20 50%, 21-30 20%, 31-40 10%. Each cell is in score order. A template (the first three words) or a turn appears at most twice before the overflow. | `rank.mjs` |
| 7. Label | `strategies/qa-formaliser/label-rows.mjs`: four questions, code builds the circuit, `validateSyntax`. DeepSeek re-ranks after every tranche of 2,400 rows, so it always takes the current top. | `deepseek.sh`, `slice.mjs` |

**Why greedy brainVSS.** The installed brainVSS (beam 8 + selector) took 2.9 s a piece on the loaded machine (load
about 25 on 20 cores), about 3,000 pieces an hour on 10 shards. Greedy reads about 11,000 an hour. Disagreement is
common on these pieces. brainVSS and rVSS agree on only 15% of the first 6,220 (917), and 303 have no circuit from
one of them. On official normal text they agree on 57%. So the pattern prefilter already picks hard pieces, and the
signal mostly demotes the agreeing ones. On 200 pieces read both ways, greedy and the beam selector gave the same circuit for 97.
The beam readings of those 200 are kept in `scores-beam/`.

**First version, corrected.** The first ranking weighted WildChat 1.25 and 11-20 words highest. Its top 10,000 were
all WildChat, with no piece of 8-10 or 31-40 words. The source and length cells replaced those weights after the first
1,000 labels. The first DeepSeek tranche (2,400 rows, all WildChat) still comes from the first ranking.

**Not done:** segmenter part-of-speech uncertainty (no cheap per-word margin is exposed by the reader API), and the
tokenised segmenter-pretrain corpus (8.7 M units, but line breaks and bullets are lost and there are no source ids).
The raw turns hold far more candidates than the budget can label.

### Categories and target shares

The shares follow the cause shares of the diagnosis. Noun-phrase errors (12%) have no pattern of their own and come
with every category.

| Category (cause it targets) | Pattern | Weight | Share |
| --- | --- | ---: | ---: |
| line-start (part of speech: imperative or subject at a line or bullet start) | piece starts a line, follows a bullet or item label, first word not a function word | 1.0 | 12% |
| bare-start (part of speech) | capitalised first word that is not a function word | 0.9 | 12% |
| clause-link (clause boundary) | a subordinating word with a comma or semicolon, or two subordinating words | 0.75 | 15% |
| coord-clause (coordination of clauses) | "and" / "or" / "but" before a pronoun, determiner or auxiliary | 0.75 | 8% |
| coord-list (3-item lists) | "X, Y, and Z" or "X and Y and Z" | 0.65 | 7% |
| prep-chain (attachment) | three or more prepositions | 0.6 | 13% |
| fixed-phrase (linking words) | such as, i.e., e.g., as well as, rather than, in order to, according to, instead of, based on, ... | 0.55 | 7% |
| quote (quotation, mentioned word) | double quotes, or a short single-quoted span | 0.65 | 7% |
| bracket (short pieces only) | round or square brackets, 20 words or fewer | 0.7 | 7% |
| colon (short pieces only) | colon or semicolon, 20 words or fewer | 0.65 | 5% |
| odd-layout (headings, labels) | a line break inside, or a capitalised piece of 14 words or fewer with no final mark | 0.55 | 7% |

## Pool

| Stage | Pieces |
| --- | ---: |
| pieces outside 8-40 words | 138,255 |
| no pattern | 57,204 |
| code or markup | 45,569 |
| duplicates (same letters and digits) | 24,874 |
| other screens (literal, not prose, not English) | 10,107 |
| **candidates before the held-out scan** | **241,501** |
| already labelled or queued (equal text) | 40,834 |
| evaluation: equal text 537, 8-word overlap 907, inventory hash 4, turn in inventory 460 | 1,908 |
| **kept (the queue)** | **198,759** |

Every candidate is in the queue. 54,099 make up the diverse part, and the 144,660 that break the template or turn cap
follow as overflow.

Top 10,000 of the queue at 20:45 (6,040 pieces read):

| Category | Top 10k | | Source | Top 10k | | Length | Top 10k |
| --- | ---: | --- | --- | ---: | --- | --- | ---: |
| clause-link | 1,500 | | WildChat | 6,095 | | 8-10 words | 2,467 |
| prep-chain | 1,300 | | oasst2 | 2,591 | | 11-20 | 4,655 |
| line-start | 1,200 | | GSM8K | 1,314 | | 21-30 | 2,173 |
| bare-start | 1,200 | | | | | 31-40 | 705 |
| coord-clause | 800 | | | | | | |
| coord-list, fixed-phrase, quote, bracket, odd-layout | 700 each | | | | | | |
| colon | 500 | | | | | | |

Reading state of the top 10,000: 3,009 disagree, 187 with one circuit missing, 6,804 not read yet. The scorers read in
pattern order, so the top fills with read pieces as they go: about 11,000 an hour, so the whole pool takes about 18
hours. Each DeepSeek round re-ranks.

## Examples (top of the queue, brainVSS and rVSS disagree)

| Category | Piece |
| --- | --- |
| line-start | Achievable: All coalition members have agreed to actively participate and contribute to the coalition's efforts. |
| bare-start | Ian worked on the hotdog while Anthony prepared the grilled cheese sandwich, and the smells of the cooking food wafted through the air, making everyone's mouths water. |
| clause-link | Ensuring that feedback is provided to researchers, educators, and professionals in a constructive manner, offering insights and suggestions for improvement. |
| coord-clause | Cyber technology has critically transformed advertising, marketing, and commerce, and it continues to change business and consumer behavior ... |
| coord-list | Create a schedule: Make a weekly timetable that includes your classes, study time, breaks, and social activities. |
| prep-chain | Confidence level in providing an answer: 6/10, due to the subjective nature of the question. |
| fixed-phrase | Adapt your studying strategies: Experiment with different studying techniques, such as active reading, self-testing, mnemonics, or teaching the material ... |
| quote | Yes, in the movie "Catch Me If You Can," the main character Frank Abagnale Jr., played by Leonardo DiCaprio, uses the reciprocation rule ... |
| bracket | Contributing to the development of key performance indicators (KPIs) and other metrics to track equipment performance, reliability, and maintainability ... |
| colon | Attend workshops, conferences, and seminars: Participate in industry events and workshops to learn from experts and network with other professionals. |
| odd-layout | Borealund / Prefix: Wudu-baer, (Anglo-Saxon for "Woodlands" or "Pasture") / Suffix: Ager ... |

## Cost and speed

| Measure | Value |
| --- | --- |
| First 1,000 DeepSeek rows | 1,000 schema-valid (100%); 67 with an assembler problem note, 69 flagged by a code check (kept, recorded) |
| Of those rows | 948 brainVSS/rVSS disagree, 52 one circuit missing; all WildChat (first ranking) |
| Speed | chunk of 400 rows in 392-424 s (width 24): about 3,400 rows an hour |
| Cost | $4.93 for the first 1,000 rows (own ledger, including about 200 rows of a stopped width-12 start): about $0.005 a row, so $100 buys about 20,000 rows, about 6 hours |
| Engine failures | some Vibe calls fail ("tool call denied", turn limit). The formaliser asks again, as in the general job. |
| Qwen | not started here: the local server is down for GPU training. The night agent starts label-rows on `QWEN_SHARD_PATH` when it restarts the server. |

## Files (`$SOP_NLU_LOCAL_DATA/silver/targeted/`, not in git)

| File | What |
| --- | --- |
| `candidates.jsonl` | the pool (text, source, source_id, licence, categories) |
| `queue1.jsonl`, `queue.jsonl` | pattern-only order (the scorers' reading order); current ranked queue (re-written every round) |
| `scores/g*.jsonl` | brainVSS (greedy) and rVSS circuits per candidate (`n` = line of candidates.jsonl) |
| `deepseek-rows.jsonl`, `units-deepseek.jsonl`, `deepseek.log`, `cache/` | current DeepSeek tranche, its labels, log, answer cache and **own ledger** (`cache/ledger.jsonl`, $100 cap) |
| `qwen-shard.jsonl`, `units-qwen.jsonl` | Qwen's slice: 30,000 rows from rank 18,001 not yet labelled by either engine, re-written every round. DeepSeek's $100 reaches about rank 20,000. Rows labelled by both engines are skipped by both. and its labels |
| `QWEN_SHARD_PATH` | line 1: Qwen's shard; line 2: its output file |
| `score.pids`, `deepseek-driver.pid` | exact PIDs of the 10 scorers and the DeepSeek driver |

## Resume

```sh
N=/home/salboaie/work/sopworlds/soplang-nlu; T=$N/$SOP_NLU_LOCAL_DATA/silver/targeted; cd $N
# scorers (resume from their output files)
for i in $(seq 0 9); do SOP_NLU_BRAINVSS_BEAM=1 SOP_NLU_RVSS_PYTHON=$HOME/nlp-venv/bin/python setsid nohup node $SOP_NLU_RUNS/2026-12-06-targeted-data/score.mjs \
  $T/candidates.jsonl $T/scores/g$i.jsonl $i 10 --order=$T/queue1.jsonl < /dev/null > $T/scores/g$i.log 2>&1 & done
# DeepSeek driver (re-rank, label the top 2,400 not yet labelled, repeat; stops at $100 on its own ledger)
setsid nohup bash $SOP_NLU_RUNS/2026-12-06-targeted-data/deepseek.sh < /dev/null >> $T/deepseek.log 2>&1 &
# Qwen (only while the local server runs)
setsid nohup node strategies/qa-formaliser/label-rows.mjs $T/qwen-shard.jsonl $T/units-qwen.jsonl --model=local:qwen4-35b-a3b \
  --cache=$N/$SOP_NLU_LOCAL_DATA/silver/cache --width=8 --chunk=400 --others=$T/units-deepseek.jsonl < /dev/null >> $T/qwen.log 2>&1 &
```

Each engine skips the rows the other has labelled. To stop, kill the exact PIDs in `score.pids` and
`deepseek-driver.pid` (and the driver's child `label-rows.mjs`).

## Reaching training

The units files have the same row form as `$SOP_NLU_LOCAL_DATA/silver/newsrc/units-*.jsonl`, with source, source_id and
licence, so they go to webmeet-dataset the way real-text-qa does (`tools/real-prose/export.mjs`). From there they reach
the records through the v20 recipe (`$SOP_NLU_LOCAL_DATA/brainvss/e1/v20/build.sh`). Its `eval-filter.mjs` checks once more for
overlap with evaluation texts before training. Not done here.
