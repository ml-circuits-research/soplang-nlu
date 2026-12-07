[Home](../../../README.md) › [brainVSS](../../brainvss/README.md) › c21 diagnosis

# Why brainVSS c21 + selector + cut is rejected on normal text (official v3, one judge), 2026-12-06

This page: every normal-text piece that the installed brainVSS reader gets rejected, sorted by cause. It also checks
whether rVSS, spaCy or another brainVSS beam circuit has an accepted reading, and ranks what to fix next. It is a
diagnosis only: CPU, no training, and no evaluation text goes into training data. Kind: Reference (measurement record).

The reader is `brainvss-c21-cut` (model `v20-ka-c21-slim`, its first-reading selector, and the long-piece cut of
`../2026-12-06-long-piece-cuts/`). It reads **4,162 of 4,991 normal-text piece occurrences (83.4%)**. rVSS d21seg reads
81.5%, spaCy 86.9%. The goal is above 95% (4,742), so 580 more occurrences are needed.

Short names:

| Name | Meaning |
| --- | --- |
| normal text | a real piece that `tests/benchmark/syntax/official/prose-filter.mjs` keeps |
| occurrence / text | the benchmark counts piece occurrences. One text can occur several times (one Midjourney instruction occurs 20 times). |
| L1 ... L6 | judge grades (rules.md "Grades"). L1: wrong clause form or verb. L2: a content word held as discourse. L3: wrong wire or tie. L4: a tie the message does not state. L5: a clause not written. L6: something left untied. |
| pool | every distinct valid circuit that c21's greedy pass and beam give for the whole text (up to 9; `$SOP_NLU_LOCAL_DATA/brainvss/reranker/c21/official.*.jsonl`, the selector's own candidates) |
| selector ceiling | rejected pieces for which another pool circuit is accepted: what a perfect chooser could recover |

## 1. The rejected pieces

All 745 rejected texts (829 occurrences), each with its grade, judge note, length band, source, cause and the other
readers' grades: [`rejected.md`](rejected.md) (table) and `rejected.jsonl` (with the circuit).

| Grade | 1-5 | 6-10 | 11-20 | 21-40 | 41+ | all |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| L1 | 12 | 46 | 66 | 45 | 38 | 207 |
| L2 | 2 | 2 | 6 | 4 | 1 | 15 |
| L3 | 23 | 82 | 214 | 141 | 21 | 481 |
| L4 | 1 | 4 | 4 | 1 | 0 | 10 |
| L5 | 3 | 28 | 32 | 38 | 4 | 105 |
| L6 | 0 | 3 | 3 | 3 | 0 | 9 |
| no valid reading | 0 | 0 | 0 | 1 | 1 | 2 |
| **rejected** | 41 | 165 | 325 | 233 | 65 | **829** |
| normal-text occurrences | 813 | 1,509 | 1,911 | 671 | 87 | 4,991 |
| accepted share | 95.0% | 89.1% | 83.0% | 65.3% | 25.3% | 83.4% |

Pieces of 21+ words are 15% of normal text but 36% of the rejections (298).

| Source | rejected | normal-text occurrences | accepted |
| --- | ---: | ---: | ---: |
| wildchat | 370 | 1,450 | 74.5% |
| ifeval-transfer | 158 | 973 | 83.8% |
| ifeval | 76 | 652 | 88.3% |
| gsm8k | 71 | 674 | 89.5% |
| arc | 57 | 548 | 89.6% |
| mtbench | 56 | 361 | 84.5% |
| oasst2 | 41 | 327 | 87.5% |

WildChat is 29% of normal text and 45% of the rejections.

## 2. Causes (all 745 rejected texts)

**Method.** `classify.mjs` sent every rejected text, with its circuit, grade and judge note, to DeepSeek Flash
(`deepseek-v4-1-flash-1017` through Vibe, thinking low). The prompt held the cause codes of the c19 diagnosis, two
hand-labelled c19 examples per cause and the judges' rules.md, with 60 rows per call. The answer is a main cause, an
optional second cause, a doubt flag and a short comment. I read 40 rows by hand (a seeded random draw, `hand.tsv`). My
cause replaces DeepSeek's for those rows.

**Spot check.** DeepSeek's main cause matched mine on **31 of 40** rows. My cause was DeepSeek's main or second cause on
37 of 40. The disagreements lean one way. DeepSeek names the word-level symptom (part of speech, noun phrase,
attachment), while I name the layout that caused it (heading, placeholder, quotation, dash). So **odd text, quotation and
parenthesis are undercounted** in the table below, by about 2 to 3 times for odd text. In the hand sample they are 9 of
40 (odd 5, paren 2, quote 4 against DeepSeek's 2, 0 and 3). Section 4 counts them a second way, by punctuation.

| Cause | 1-5 | 6-10 | 11-20 | 21-40 | 41+ | all | share | spaCy accepted | rVSS accepted | other pool circuit accepted | any of the three |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| part of speech of a known word | 14 | 46 | 57 | 54 | 31 | 202 | 24.4% | 126 | 58 | 80 | 144 |
| clause boundary / clause form | 2 | 26 | 49 | 46 | 9 | 132 | 15.9% | 93 | 46 | 58 | 111 |
| coordination | 1 | 29 | 39 | 49 | 8 | 126 | 15.2% | 79 | 33 | 65 | 91 |
| attachment | 0 | 16 | 64 | 24 | 4 | 108 | 13.0% | 86 | 59 | 84 | 105 |
| noun phrase split or merged | 6 | 9 | 47 | 34 | 4 | 100 | 12.1% | 70 | 40 | 54 | 89 |
| fixed phrase / linking word | 2 | 10 | 27 | 8 | 3 | 50 | 6.0% | 37 | 27 | 33 | 47 |
| odd text (heading, label, placeholder, broken grammar) | 15 | 12 | 6 | 11 | 1 | 45 | 5.4% | 22 | 19 | 35 | 38 |
| quotation or mentioned expression | 1 | 13 | 22 | 4 | 2 | 42 | 5.1% | 26 | 9 | 31 | 38 |
| parenthesis or interruption | 0 | 0 | 8 | 1 | 0 | 9 | 1.1% | 7 | 3 | 6 | 9 |
| rare or misspelt word, token shape | 0 | 2 | 2 | 1 | 2 | 7 | 0.8% | 6 | 4 | 3 | 6 |
| judge error | 0 | 2 | 4 | 0 | 0 | 6 | 0.7% | 5 | 3 | 5 | 6 |
| no valid reading | 0 | 0 | 0 | 1 | 1 | 2 | 0.2% | 0 | 0 | 0 | 0 |
| all | 41 | 165 | 325 | 233 | 65 | 829 | 100% | 557 | 301 | 454 | 684 |

Second causes: clause 107, noun phrase 53, coordination 49, odd 40, attachment 39, part of speech 38, quotation 33,
fixed phrase 17, parenthesis 11, rare 6.

What stands out against c19 (`../2026-12-06-c19-diagnosis/`, 200 hand-labelled cases):

- **Part of speech is now the largest cause** (24%, 202). It splits into three kinds, counted from the comments: a
  finite verb after its subject read as a noun or a dependent, 64 ("A plague infects ten people", "Organizations share",
  "algae decays", "Jewel processes"; many ARC answer options); an imperative read as a noun, 60 ("Separate paragraphs by
  ...", "Round to the nearest integer", "Comment", "Attend"); a noun, adjective or participle read as a verb, 45 ("heat
  energy", "aluminum can", "boiling", "pay-per-click"). spaCy reads 126 of the 202 correctly. The beam has an accepted
  circuit for only 80: the alternatives share the same word roles, as for c19.
- **Coordination, attachment and noun phrase** together are 334 (40%). Here the pool already holds an accepted circuit
  for 203. This is a choosing problem more than a knowledge problem.
- **The c19 quotation and layout problems shrank** after the long-piece cut and the c21 channel. But see the
  undercount above, and section 4: short pieces with brackets or colons are still weak.
- **Judge error is small**: DeepSeek calls 6 occurrences judge errors and flags 7 as doubtful. In my 40 I found one
  questionable text ("Part 2: Is the person you are best without.", where the text itself is odd) and no clear judge
  error. Judge noise as such is larger: one DeepSeek verdict flips in about 8.5% of re-judgements
  (`../2026-12-05-one-judge/`). That moves a total by about ±1 point in either direction. It does not hide a block of
  wrongly rejected pieces.

## 3. Oracle: is an accepted reading somewhere?

**Method.** For the pool, every pool circuit that already had a one-judge verdict was used: the scoring verdicts, the
c19 pool packet `a1`, the c19/c21 selector packets, and the one-judge set. Then, for every rejected text with no accepted
pool circuit yet, the 4 most probable pool circuits by beam log-probability that had no verdict were judged (packet
`packets/b1`, 1,046 circuits: `pool-packet.mjs`, then `../2026-12-05-one-judge/judge-dir.sh`, DeepSeek Flash, rules.md, 50
rows per call). After that, 2,821 of the 5,530 pool circuits of the rejected texts have a verdict, so **(a) is a lower
bound**. The pool comes from the whole text, not from the cut parts. rVSS d21seg and spaCy readings all have verdicts.
The scoring verdict file is the union of `../2026-12-06-long-piece-cuts/scratch/verdicts-scored.jsonl` and
`../2026-12-06-rvss-segmenter/verdicts-scored.jsonl`. It reproduces the official totals exactly: brainVSS 4,162, rVSS
4,067, spaCy 4,338.

| Accepted reading present in (occurrences, distinct texts) | 1-5 | 6-10 | 11-20 | 21-40 | 41+ | all |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| (a) brainVSS pool, another circuit (**selector ceiling**) | 37 | 99 | 200 | 103 | 15 | **454** (433) |
| (b) rVSS d21seg reading | 22 | 61 | 139 | 71 | 8 | 301 (279) |
| (c) spaCy reading | 30 | 106 | 254 | 147 | 20 | 557 (533) |
| (a) or (b): **perfect selector over brainVSS + rVSS** | 37 | 116 | 237 | 129 | 20 | **539** (516) |
| (b) but not (a): rVSS adds over the pool | 0 | 17 | 37 | 26 | 5 | 85 (83) |
| (a) or (b) or (c) | 39 | 138 | 296 | 181 | 30 | 684 (660) |
| none of them | 2 | 27 | 29 | 52 | 35 | 145 (85) |
| **brainVSS and rVSS both rejected** | 19 | 104 | 186 | 162 | 57 | **528** (466) |
| brainVSS, rVSS and the pool all rejected | 4 | 49 | 88 | 104 | 45 | 290 (229) |

On all normal text:

| Measure | Occurrences |
| --- | ---: |
| brainVSS c21-cut accepted | 4,162 (83.4%) |
| rVSS d21seg accepted | 4,067 (81.5%) |
| both accepted / either accepted | 3,766 / 4,463 (89.4%) |
| perfect selector over the brainVSS pool | ≥ 4,616 (92.5%) |
| perfect selector over the brainVSS pool + rVSS | **≥ 4,701 (94.2%)** |
| the same, with spaCy's reading added | ≥ 4,846 (97.1%) |
| brainVSS and rVSS give the same circuit | 2,859, of which 2,718 accepted (**95.1%**) |
| they differ | 2,132: brainVSS accepted 1,444 (67.7%), rVSS 1,349, either 1,745 |
| brainVSS gives the same circuit as spaCy | 2,376, of which 98.9% accepted |

**Cheap ensembles, measured.** Simple rules that pick rVSS's reading when the two disagree do not help.

| Rule (when the circuits differ) | Switched | Fixed | Broken | Normal text |
| --- | ---: | ---: | ---: | ---: |
| rVSS when its circuit is also in the brainVSS pool | 898 | 90 | 121 | 4,131 (82.8%) |
| the same, rVSS's circuit among the 2 most probable of the pool | 450 | 43 | 56 | 4,149 (83.1%) |
| rVSS when its beam log-probability ≥ that of brainVSS's pick | 108 | 14 | 11 | 4,165 (83.5%) |
| rVSS when spaCy gives the same circuit as rVSS (spaCy as tie-break; for reference) | 277 | 69 | 16 | 4,215 (84.5%) |

So **the ensemble's value is in its ceiling (+539) and in the agreement signal**. When the two readers agree, 95.1% are
accepted; when they disagree, 67.7%. Turning that into accepted pieces needs a learned chooser. Pool membership and beam
probability do not tell the right circuit apart.

**How often brainVSS and rVSS fail together:** 528 of brainVSS's 829 rejected occurrences (64%) are also rejected for
rVSS. In 238 of those the brainVSS pool still holds an accepted circuit. 290 occurrences (5.8% of normal text) have no
accepted circuit from either model. 145 have none from spaCy either: mostly 21+ words (87) and lyrics, templates and
run-ons.

## 4. Structure counted by punctuation (independent of the cause labels)

| Piece holds | Words | Occurrences | brainVSS | rVSS | spaCy |
| --- | --- | ---: | ---: | ---: | ---: |
| round or square brackets | ≤ 20 | 172 | **107 (62%)** | 144 (84%) | 127 (74%) |
| round or square brackets | 21+ | 121 | 52 (43%) | 41 | 50 |
| a colon or semicolon | ≤ 20 | 117 | **72 (62%)** | 93 (79%) | 87 (74%) |
| a colon or semicolon | 21+ | 98 | 46 (47%) | 35 | 37 |
| a double quote | ≤ 20 | 307 | 230 (75%) | 234 | 224 |
| a double quote | 21+ | 137 | 75 (55%) | 63 | 80 |
| none of quote, bracket, colon, line break, dash, second sentence, item label ("plain") | all | 3,536 | 87.7% | | 91.6% |

Short pieces with brackets or colons are where brainVSS falls furthest behind rVSS: 65 + 45 rejected, of which rVSS
reads 41 + 21. The long-piece cut works only above 20 words. Among the 46 short bracket texts there are 5 lines of the
form "Heading" + line break + "[put details here]", where the heading is made the complement of "put". There is also the
Midjourney instruction "Your task: Create 4 distinct prompts for each concept [1], varying in ..." that **occurs 20
times**. rVSS reads it acceptably and brainVSS does not, so this one text is 0.4 points.

Even plain pieces are only 87.7% for brainVSS (436 rejected of 3,536). Punctuation handling alone cannot reach 95%.

## 5. Top five levers, ranked by the pieces they could fix

Estimates are occurrences of the 4,991 (50 = 1 point). They overlap and do not add up. "Could fix" is the measured
ceiling, and "plausible" is my estimate of what a first version reaches.

| Rank | Lever | Kind | Ceiling (measured) | Plausible |
| ---: | --- | --- | ---: | ---: |
| 1 | Learned chooser over the brainVSS pool + rVSS | model (decoding, no retraining of the readers) | 539 | 130-210 |
| 2 | Word-category data: verb or noun, imperative at line start | data + retraining (and maybe the segmenter) | 202 (spaCy 126) | 60-100 |
| 3 | Punctuation cut for short pieces (brackets, colons, heading lines) | cutting (joining code, punctuation only) | ~110 (rVSS reads 62) | 30-60 |
| 4 | Clause-level cut and more long real text for 21+ word pieces | cutting + data | 298 rejected 21+ (spaCy reads 167) | 40-70 |
| 5 | Instruction conventions: cited words, i.e./e.g., such as, word-for-word phrases | joining rule (function words) + data | ~85 | 40-60 |

### 1. A learned chooser over brainVSS's beam and rVSS's reading

- **Why.** The ceiling is the largest number on this page: an accepted circuit is among brainVSS's other pool circuits or
  rVSS's reading for 539 of the 829 rejected occurrences (a lower bound). It covers 203 of the 334 coordination,
  attachment and noun-phrase errors. The installed selector already chooses in the pool but uses only the model's own
  scores, and the simple rules in section 3 do not help.
- **Proposal.** Add rVSS's circuit as one more candidate and give the chooser features that look across the two models:
  - brainVSS's log-probability of rVSS's circuit by forced decoding, and rVSS's score of each brainVSS candidate;
  - whether the two readers agree;
  - the existing segmenter agreement features (segTag, segNp, segSlot, segTie);
  - structure counts.
- **Fitting data.** Fit it on judged dev candidates that are not evaluation texts (the c21 fit and seg sets, plus rVSS
  readings of the same dev texts, judged with the same one-judge command).
- **Estimate.** If a first version captures a quarter to two fifths of the ceiling: +130 to +210 (+2.6 to +4.2 points).
- **Protocol option for the owner.** The owner's ambiguity rule allows 2-3 readings, with success when one of them is
  right. Under it, returning brainVSS and rVSS when they disagree would score 89.4% today (+301). The 95.1% agreement
  rate is also a ready confidence signal.

### 2. Word-category data (verb or noun; imperatives at the start of a line)

- **Why.** 202 occurrences (24%) are word-category errors: 64 verbs after a subject read as nouns, 60 imperatives read
  as nouns, 45 nouns or participles read as verbs. spaCy reads 126 of them correctly, but the beam rescues only 80,
  because its alternatives share the same word roles.
- **Proposal: a data task for the data session.** Mine real, non-evaluation text (ARC, GSM8K, IFEval train splits;
  WildChat ids outside the evaluation) for words that occur both as noun and verb. Formalise them with the local Qwen
  teacher step by step. Focus on three shapes:
  - short declaratives with a bare plural or name subject ("Plants absorb ...", ARC answer options);
  - imperatives at the start of a line, after a bullet, item label or bracket;
  - noun-noun compounds.
- **Segmenter check.** First measure the syntacticSegmenter's role accuracy on exactly these words. If its roles are
  wrong, retrain the segmenter (c21's word-role channel). If its roles are right, the decoder is ignoring them: weight
  the channel.
- **Estimate.** +60 to +100.

### 3. The punctuation cut for short pieces

- **Why.** Short pieces with brackets or colons: brainVSS 62% against rVSS 84% / 79%. About 110 rejected occurrences;
  rVSS reads 62 of them.
- **Proposal.** Apply the existing cuts of `lib/long-piece-cut.mjs` below 21 words:
  - a passage of 3+ words in brackets;
  - a colon with 3+ words before it;
  - a line break before a line that is wholly in square brackets.

  Every rule names only punctuation, as now.
- **Fitting.** The threshold must be chosen on dev real segments, not on these texts. The long-cut page already noted
  that bracket cuts were nearly even (6 fixed / 4 broken), so measure brackets and colons apart.
- **Estimate.** +30 to +60, of which 20 hang on the one Midjourney text.

### 4. Long pieces: a clause-level cut and more long training text

- **Why.** 298 rejected occurrences have 21+ words (21-40: 65.3%, spaCy 73.8%; 41+: 25.3%, spaCy 37.9%).
- **Proposal.** After the punctuation cut, cut remaining parts of 21+ words at clause boundaries with the
  syntacticSegmenter cut head. In the c20-c21 end-to-end run it gave 50 of 50 valid joined circuits. Join in order, as
  the colon cut does. Also raise long real messages in training, from 7% to about 15-20% of the records (c19
  diagnosis 2b).
- **Estimate.** Reaching spaCy's rate at 21-40 and 41+ gives +68. Plausible: +40 to +70.

### 5. Instruction conventions (mostly IFEval)

- **Cited words.** About 37 occurrences follow the settled case of rules.md (line 80): in "the word X", "the letter X"
  and "the keywords X and Y", the noun is the head and the cited expression a dependent or its own nominal. The reader
  makes the cited word the head, a verb or a modifier, or merges a list of quoted keywords into one head.
  - These are nouns, so no rule may name them: **data**. Generate IFEval-style constraints with cited words, letters
    and quoted keyword lists, labelled by that case.
- **Function-word units.** "i.e." / "e.g." split into the marker "i" and the nominal "e" (18). "such as" split into a
  marker and a nominal (9). Stranded prepositions before a colon held as modifiers (about 10). These may be **joining
  and tokeniser rules**:
  - keep an abbreviation with inner periods ("i.e.", "e.g.", "etc.") as one word;
  - treat "such as" as one marker.

  "word for word" and "step by step" (11) contain nouns, so they go to data.
- **Estimate.** +40 to +60.

### Where it is judge noise or a questionable convention

- **"The word X" with the noun as head** is a settled rule (rules.md line 80), not judge noise. spaCy fails it too. It
  is a convention the reader must learn.
- **Headings above a placeholder line** ("Timeline" + "[put details here]") and **clauses after a dash** ("---", " - ")
  are rejected as wrong ties (L3/L4). rules.md L6 says such cross-sentence ties are optional and that punctuation alone
  never decides a tie. So a circuit that leaves these parts side by side would pass. That makes these fixable by cutting
  (lever 3), not a fault of the judge.
- **Judge noise** is about ±1 point on any total (8.5% verdict flips). The 6 judge-error and 7 doubtful cases are not a
  lever.

**Honest outlook.** The five levers at their plausible values come to roughly +250 to +400, which gives about 88-91%.
95% (+580) needs most of lever 1's ceiling, or the 2-reading protocol, on top of levers 2-5. The plain-text rate (87.7%
against spaCy's 91.6%) says the reader's core accuracy on ordinary sentences must also rise. Levers 2 and 4 address
that.

## How to rebuild

```sh
D=$SOP_NLU_RUNS/2026-12-06-c21-diagnosis; mkdir -p $D/scratch
node $D/union.mjs > $D/scratch/verdicts-union.jsonl   # long-piece-cuts wins on the 105 pairs judged differently in both
node tests/benchmark/syntax/official/score-v3.mjs $SOP_NLU_RUNS/2026-12-04-official-3 \
  --readers brainvss-c21-cut,rvss-d21seg,spacy-lab --verdicts $D/scratch/verdicts-union.jsonl --out ../2026-12-06-c21-diagnosis/scratch/res
node $D/build-table.mjs $D/scratch/verdicts-union.jsonl $SOP_NLU_RUNS/2026-12-05-one-judge/verdicts.jsonl \
  $SOP_NLU_LOCAL_DATA/brainvss/reranker/c19/a1-verdicts.jsonl $SOP_NLU_LOCAL_DATA/brainvss/reranker/c19/off-verdicts.jsonl \
  $SOP_NLU_LOCAL_DATA/brainvss/reranker/c21/seg-verdicts.jsonl > $D/scratch/table.jsonl
node $D/pool-packet.mjs $D/scratch/table.jsonl $D/packets/b1 4 && bash $SOP_NLU_RUNS/2026-12-05-one-judge/judge-dir.sh $D/packets/b1
for i in 0 1; do node $D/classify.mjs $D/scratch/table.jsonl $D/classify $i/2 < /dev/null & done; wait
python3 $D/analyze.py $D/scratch/table.jsonl $D/classify $D/packets/b1 $D/hand.tsv > $D/scratch/tables.md   # also writes rejected.jsonl
```

`union.mjs` reads `../2026-12-06-rvss-segmenter/verdicts-scored.jsonl`, then
`../2026-12-06-long-piece-cuts/scratch/verdicts-scored.jsonl` (rebuilt by that page's `merge-verdicts.mjs`), and keeps the
last verdict per (text, core). Cost: DeepSeek **$1.29** (pool packet b1 $0.89, classification $0.40). No GPU.

## Files

| File | What it holds |
| --- | --- |
| `rejected.md`, `rejected.jsonl` | the 745 rejected texts: grade, note, length, source, cause, comment, rVSS / spaCy grades, pool flag, circuit |
| `hand.tsv` | the 40 spot-checked rows with my cause |
| `classify/` | DeepSeek's cause answers (`NNN.tsv`) and costs (`NNN.log`) |
| `packets/b1/` | the 1,046 pool circuits judged for section 3, with verdicts and logs |
| `union.mjs`, `build-table.mjs`, `pool-packet.mjs`, `classify.mjs`, `analyze.py` | the chain |
| `scratch/` (not in git) | the verdict union, the per-text table with pools, the score tables |

---

Up: [brainVSS](../../brainvss/README.md) · Earlier: [c19 diagnosis](../2026-12-06-c19-diagnosis/README.md) ·
[Long-piece cuts](../2026-12-06-long-piece-cuts/README.md)
