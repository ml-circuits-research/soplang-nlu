[Home](../../docs/README.md) › [Semantic-goal layer](../../docs/semantic-goal/README.md) › Segmenter hints

# Semantic-goal hints from syntacticSegmenter, in the same pass as brainVSS (2026-12-07)

**Question.** The owner decided (2026-12-06/07) that syntacticSegmenter, the small neural model that gives brainVSS its
word-role hints, must also give hints to the semantic-goal layer in the same single pass. Three heads: the act type of
each goal wire, where a pronoun points, and the person or group of the referent. Do the hints help the rules
(`strategies/goal-rules`)? Kind: Reference.

**Answer in short.**

- **Built and wired, one pass, parity holds.** The heads sit on the frozen segmenter that brainVSS already carries; the
  channel and the hints come from one encoder pass (`hints.py channel_and_hints`). brainVSS readings are identical with
  the heads on: 311 of 311 benchmark-1 pieces (combVSS) and 100 of 100 normal-text pieces of official v3 (brainVSS alone).
- **On their own held-out data the heads learn:** act type 79.3% (baseline 56.5%), reference 74.2% (baseline 51.5%),
  person or group 94.3% (baseline 92.2%).
- **On benchmark 1 they do not help the rules yet.** Wires plausible: rules alone 86.5%, rules + hints 84.8%, hints
  alone 80.6%. Pronouns right: 58.1%, 54.8%, 33.3%. Type accuracy against the labels: 82.7%, 83.5%, 69.3%. Both parts
  are negative alone too (act part 84.8%, reference part 85.1%). The hints stay off by default.
- **Why: too little data.** 1,172 training pronouns, and 0 to 8 examples of the rarest types. The corpus-mining task for
  the data session is written (`management/tasks-worker.md`, TASK-SG-HINTS-1).
- **Cost:** about 1 ms per piece on the CPU (one thread) on top of the reading; the heads file is 0.76 MB.

## Terms used here

| Term | Meaning |
| --- | --- |
| syntacticSegmenter, trunk | The small transformer (6 layers, 19 MB) inside brainVSS's `model.pt` that gives the word-role channel; "trunk" = its encoder and syntax heads. The same trunk (SHA-1 `5675b7f…`) is in c23 (`combvss-current`) and c24 (`current`). |
| Hint heads | The three new outputs (`hints.py`): one small transformer layer of their own on the trunk's encoder states, then act (20 types), ref (pointer) and person (4 classes). Trained with the trunk frozen. |
| Piece | What the syntax reader reads: a sentence or layout part of a message (`goal-rules piecesOf`). The segmenter sees one piece at a time, so a reference to another sentence is "outside the piece" for the hint. |
| act | The wire type of the goal wire a word stands for (the 20 types of the [layer page](../../docs/semantic-goal/README.md#the-kinds)). |
| ref | At a third-person pronoun or "this"/"these"/"those" said alone: the antecedent word in the same piece, none (no referent: "it" in "how long does it take"), or outside (not in this piece: an earlier sentence or turn, or outside the text). Never a guess: "outside" is a class of its own. |
| person | Speaker (I), addressee (you), third (one thing or person), group (we, they, a plural). |
| Benchmark 1 | 100 held-out real rows (40 long, 30 medium, 30 with context), the semantic-goal benchmark ([results](../2026-12-04-semantic-goal-1/README.md)). |
| Local judge | Local Qwen4-35B-A3B through pworker, wire by wire, the rules of steps 1-3; verdicts already in the store are reused. |
| off / with / alone | The three ways measured (`SOP_GOAL_HINTS`): rules alone; rules using the hints as hints; the hints deciding what they cover (every goal type, every pronoun) with the rules' circuits around them. |

## Data (`strategies/syntactic-segmenter/hints-data.mjs`)

Labels are computed by code from the judged goal circuits of `webmeet-dataset/semantic-goal/train/` (4,464 rows written
by Codex or the rules and accepted by a judge; the `typed` column, the 20-type conversion accepted by the local judge,
is read first). Each goal is anchored to the piece that holds its head word; a word gets the type of the goal wire whose
concept or name it is. A pronoun gets a reference label by counting: when the goals of its piece refer to an entity
more often than the piece says its word, the extra reference is the pronoun's (filtered by number and by name or not;
only when exactly one entity fits). Split by source id (10% held out). Excluded: benchmark 1, `real-pending-eval/`, the
semantic-goal sample, the real-segment dev set, nlu/, the official benchmarks, public prompts, benchmark folders and the
qa-formaliser rows (35 rows and 187 pieces left out).

| Head | Training words | Held-out words | Note |
| --- | --- | --- | --- |
| act | 16,041 | 1,780 | rare types (all splits): profile 77, desire 52, preference 33, intention 32, opinion 24, agreement 20, disagreement 8, acknowledgement 7, commitment 5, answer 3, suggestion 2, declaration 1, correction 0, topic 0 |
| ref | 1,172 | 132 | all splits: 477 antecedent in the piece, 99 no referent, 728 outside the piece |
| person | 15,493 | 1,753 | |

A hand check of 30 random reference labels found 29 right (one "they" given to "rocks" instead of the two persons).
Every class stays in the heads even with no example (the schema is general).

## Training (`hints.py train`, pworker job kind `segmenter-hints-train`)

On the CPU, as a pworker job (priority 60): the trunk is frozen and its encoder states are computed once, so 40 epochs
take about 2 minutes and the GPU stays with the Qwen server. Two shapes were trained; h1 (one own layer) is kept.

| Measure (held out by source id) | h1 (1 layer) | h2 (2 layers) | Baseline |
| --- | --- | --- | --- |
| act, all labelled words | 79.3% | 80.0% | 56.5% (the word's most frequent type) |
| act, the 17 types beyond info/query/task | 48.0% (75 words) | 45.3% | |
| ref, all | 74.2% (132) | 73.5% | 51.5% (always outside) |
| ref: antecedent in the piece / none / outside | 27 of 46 / 11 of 18 / 60 of 68 | 28 / 8 / 61 | |
| person | 94.3% | 93.8% | 92.2% (the word's most frequent class) |

The main act confusions are info against query (87 and 86 words) and query against task (41, 33): the
known-or-new distinction and the query/task border, both soft by the layer's own rules.

## Parity: the syntax reading is unchanged

| Check | Result |
| --- | --- |
| `hints.py parity`: channel from `channel_and_hints` against `tagger.py channel`, held-out pieces | 300 of 300 bit-identical |
| Benchmark 1 read by combVSS with and without `SOP_NLU_SEGMENTER_HINTS` | 311 of 311 pieces the same circuit |
| Normal text: 100 prose pieces of official v3 (first by SHA-256), brainVSS alone, without and with hints (`parity-normal-text.mjs`) | 100 of 100 the same candidates; 1,493 against 1,505 ms per piece |

Note: the readings of today differ from the step-3 files on 52 of the 311 pieces with and without the hints alike
(reader changes since step 3), so all three modes below use today's readings.

## Benchmark 1: rules alone, rules + hints, hints alone

Readings: combVSS with hints (`syntax.combvss.*.jsonl`); goals `baseline.<tag>.jsonl`; verdicts in
`webmeet-dataset/annotations/semantic-goal/judged/2026-12-07-segmenter-hints.jsonl` (335 new; the rest reused).

| Mode | Wires plausible | Wrong wires | References right (pronouns) | Type accuracy (paired goals) | Rules ms per turn |
| --- | --- | --- | --- | --- | --- |
| off: rules alone | **86.5%** (1,181 of 1,366) | 185 | **79 of 127** (54 of 93, 58.1%) | 82.7% (191 of 231) | 2.1 |
| with: rules + hints | 84.8% (1,155 of 1,362) | 207 | 76 of 127 (51 of 93, 54.8%) | **83.5%** (193 of 231) | 2.2 |
| alone: hints decide | 80.6% (1,112 of 1,380) | 268 | 56 of 127 (31 of 93, 33.3%) | 69.3% (160 of 231) | 1.9 |
| with, act part only | 84.8% (1,159 of 1,366) | 207 | 79 of 127 | 83.5% | |
| with, ref part only | 85.1% (1,156 of 1,359) | 203 | 76 of 127 | 82.7% | |

Plus, for every mode with hints, the hint heads in the reader: about 1.0 to 1.3 ms per piece (one CPU thread,
pieces of 12 words on average; 2.3 pieces per turn here, so about 3 ms per turn). The reading itself is about 1.5 s per
piece.

**References by where they point** (the judge's blind answer, right of all).

| Mode | Same sentence | Another sentence of the turn | Earlier turn | Outside the text |
| --- | --- | --- | --- | --- |
| off | 16 of 33 | 51 of 63 | 5 of 9 | 5 of 14 |
| with | 16 of 34 | 47 of 62 | 5 of 9 | 6 of 14 |
| alone | 14 of 35 | 29 of 61 | 4 of 9 | 7 of 14 |

**What the hints changed (rules + hints).**

| Part | Changes | Judged |
| --- | --- | --- |
| act: 17 type changes, 16 of them on goals of benchmark 1 (4 info → constraint, 3 task → constraint, 4 to expressive, 2 task → preference, 2 info → profile, 1 info → desire) | wrong wires in the retyped goals 13 → 19; in the goals that copy them as `given` 23 → 40 | "Hello ChatGPT" → expressive is right; "You need …" → desire and "The result is 40" → profile are wrong |
| ref: 18 pronoun decisions changed (17 preferred words, 55 "outside" down-weightings, 3 "it" left without referent) | 2 fixed, 5 broken, 11 wrong before and after | the "outside" class pulls "its", "it" away from the right word in the same turn |

**Reading.** The heads learn on their own held-out data, but what they learned does not transfer to benchmark 1 well
enough to beat the rules: the rules already reach 82.7% type agreement and 58% of pronouns, while the heads, trained on
1,172 pronouns and a handful of examples of each rare type, are wrong more often than the rules where they disagree.
The act hint raises agreement with the labels by 2 goals but the judge finds more wrong wires in the retyped goals and in
their copies. "Hints alone" shows the gap plainly: 69% of types and 33% of pronouns. Nothing here is kept on by default;
the code stays so the heads can be retrained when more data arrives.

## What is left

1. **More data** (the task for the data session): 200+ accepted goals of each rare type and 5,000+ judged pronoun
   decisions, most in long texts. Then rebuild `hints-data.mjs`, retrain (2 minutes) and measure again.
2. **Pronouns across sentences.** The segmenter reads one piece, so 64 of the 127 references (another sentence of the
   turn) are only "outside the piece" for it. A turn-level pass would change brainVSS's input and break parity; a better
   use is the person and number hints feeding the session's entity registry.
3. **Thresholds** (`goal-rules/hints.mjs`: act 0.6, ref 0.5, outside 0.6, none 0.8) are fixed, not fitted; with more
   data they can be fitted on a training-split set, never on benchmark 1.

## How to repeat

| Step | Command |
| --- | --- |
| Data | `node strategies/syntactic-segmenter/hints-data.mjs .local-data/syntactic-segmenter/hints/data.jsonl` |
| Train, measure, parity (pworker, CPU) | `pworker gpu-job submit --kind segmenter-hints-train --kinds workflows/jobs --priority 60 --param out=.local-data/syntactic-segmenter/hints/h1` |
| Read with hints | `SOP_NLU_SEGMENTER_HINTS=$PWD/.local-data/syntactic-segmenter/hints/h1/hints.pt node tests/benchmark/semantic-goal/run-baseline.mjs read <sample> <out> --reader combvss --part i/4` |
| Goals | `SOP_GOAL_HINTS=off\|with\|alone [SOP_GOAL_HINT_PARTS=act\|ref] node tests/benchmark/semantic-goal/run-baseline.mjs goals <sample> <out> --reader combvss --tag <tag>` |
| Judge (pworker) | `SOP_LLM_URL=http://127.0.0.1:18080/u/qwen SOP_LLM_PURPOSE=sop:semantic-judge SKIP_GOALS=1 tests/benchmark/semantic-goal/measure-step.sh <out> <tag> off,with,alone` |
| Normal-text parity | `node eval-results/2026-12-07-segmenter-hints/parity-normal-text.mjs <hints.pt> 100` |

The model files (`hints.pt`, 0.76 MB) and the data are in `.local-data/syntactic-segmenter/hints/` (not in git, rebuilt
by code).

---

Up: [Semantic-goal layer](../../docs/semantic-goal/README.md) · Previous: [Step 3](../2026-12-07-semantic-goal-step3/README.md)

## Where the missing data comes from (2026-12-07, owner decision)

No separate mining or generation task: no data session reads a task file any more, and the owner chose to build data by judging outputs. The judged semantic-goal loop (a fresh 10% draw of held-out real rows per run, local Qwen judge, accepted circuits saved in the dataset) adds judged goals and reference decisions each run; the heads are retrained (`hints-data.mjs`, about 2 minutes) when the rare types and pronoun decisions have grown enough to measure again.
