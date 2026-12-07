# Why brainVSS c19 is rejected on normal text (official benchmark v3, one judge), 2026-12-06

brainVSS c19 (`v16ns-ka-c19`, the c17ns recipe plus a contextual word-role channel, `../2026-12-05-c19-ctx-role/`) reads
**78.6%** of the 4,991 normal-text real pieces of official benchmark v3 acceptably under the one-judge protocol
(`../2026-12-05-one-judge/`: DeepSeek Flash judges every circuit with `tests/benchmark/syntax/rules.md`); spaCy reads 86.9%.
The goal is above 95%. This note asks what goes wrong in the other 21.4% (1,070 piece occurrences, 982 distinct texts),
why the L6 count rose, why long pieces stay low, and how much a reranker over the beam could gain. CPU only; no training.

Short names used below:

| Name | Meaning |
| --- | --- |
| normal text | a real piece that `tests/benchmark/syntax/official/prose-filter.mjs` keeps (code, formulas, tables, markup lines, other scripts are out of scope) |
| L1 ... L6, L8 | the judge's grades (rules.md "Grades"): L1 wrong clause (form, verb, auxiliary), L2 content word held as discourse, L3 wrong wire or tie, L4 a tie the message does not state, L5 a clause not written, L6 something left untied inside a clause; L8 accepted |
| greedy / beam | the reader's default one-pass decoding / the 8 best partial histories kept at each step (`strategies/brainvss/index.mjs`, beam 8, branch 4) |
| `readings: 3` | the reader option that returns up to 3 circuits: greedy first, then beam circuits within 1 nat (log-probability) of the best |
| pool | every distinct valid circuit the greedy pass and the beam produce for one text (up to 9) |
| reranker ceiling | the share of rejected texts for which some other circuit of the pool is accepted: what a perfect chooser could recover |

## 1. Causes of the rejections (200 sampled pieces)

**Sample.** 200 distinct normal-text pieces that c19 gets rejected under the one-judge verdicts, drawn with
`random.Random(20261206)` from the sorted texts of each length bucket (`draw-sample.py`): 50 of 1-10 words, 55 of 11-20,
55 of 21-40, 40 of 41+ (words as `wordsOf` of `lib/syntax.mjs` counts them). I read every circuit next to the judge's note
and rules.md and gave each one main cause and an optional second, with the categories of the c17ns diagnosis
(`../2026-12-05-c17ns-diagnosis/`) plus three that the c17ns note folded elsewhere (parenthesis or interruption, noun phrase
split or merged, no valid reading). Shares are weighted back to the rejected occurrences (each sampled text stands for
distinct-rejected / sample-size texts of its bucket, with its own occurrence count; `tally.py`). One case is about 0.5%;
a share has a margin of about ±3 to ±5 points. One 41+ case (an image-prompt template that occurs 19 times) carries a large
weight, so "odd text" is a little overstated.

| Cause | 1-10 (n=50) | 11-20 (n=55) | 21-40 (n=55) | 41+ (n=40) | all | est. share of rejected occurrences | spaCy accepted (cases) | spaCy accepted (weighted) |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| clause boundary / clause form | 9 (18%) | 9 (16%) | 10 (18%) | 6 (15%) | 34 | 16.6% (~178) | 22/34 | 64% |
| part of speech of a known word | 16 (32%) | 10 (18%) | 3 (5%) | 3 (8%) | 32 | 16.0% (~172) | 24/32 | 78% |
| odd text (heading, item label, list, template, broken grammar, foreign) | 7 (14%) | 5 (9%) | 8 (15%) | 10 (25%) | 30 | 15.0% (~160) | 14/30 | 41% |
| coordination | 3 (6%) | 7 (13%) | 9 (16%) | 4 (10%) | 23 | 11.9% (~127) | 18/23 | 75% |
| quotation or mentioned expression | 3 (6%) | 5 (9%) | 9 (16%) | 6 (15%) | 23 | 11.2% (~120) | 12/23 | 58% |
| fixed phrase / linking word / quantity phrase | 4 (8%) | 6 (11%) | 3 (5%) | 0 | 13 | 7.7% (~82) | 10/13 | 78% |
| attachment | 1 (2%) | 4 (7%) | 5 (9%) | 2 (5%) | 12 | 6.4% (~68) | 5/12 | 49% |
| parenthesis or interruption | 0 | 4 (7%) | 3 (5%) | 5 (12%) | 12 | 5.3% (~57) | 6/12 | 50% |
| noun phrase split or merged | 3 (6%) | 2 (4%) | 2 (4%) | 0 | 7 | 3.8% (~41) | 5/7 | 70% |
| rare or misspelt word, token shape | 2 (4%) | 1 (2%) | 2 (4%) | 1 (2%) | 6 | 2.8% (~30) | 4/6 | 80% |
| judge error (attachment that only world knowledge decides) | 2 (4%) | 2 (4%) | 0 | 0 | 4 | 2.3% (~25) | 4/4 | 100% |
| no valid reading | 0 | 0 | 1 (2%) | 3 (8%) | 4 | 1.0% (~10) | 2/4 | 70% |
| all | 50 | 55 | 55 | 40 | 200 | 100% (1,070) | 126/200 | 64% |

Second causes: odd text 22, quotation 6, coordination 6, rare word 5, attachment 5, part of speech 4, clause 3,
parenthesis 2, fixed phrase 1. c17ns read 27 of the 200 acceptably (c19 regressions); 62 of the 200 circuits are the same as
c17ns's.

Two examples per cause (all 200 with their circuit, judge note and comment: `sample.jsonl`):

| Cause | Example 1 | Example 2 |
| --- | --- | --- |
| clause boundary / clause form | "Any good ones you recommend?" written declarative (spaCy also rejected) | "how far would I have traveled": auxiliary "have" made the verb, "traveled" a separate nonfinite clause |
| part of speech | "Organizations share only data ...": "share" read as a noun (spaCy accepted) | "two sorted lists": "sorted" made a nonfinite verb |
| odd text | "6- Assistant VP": the item label "6-" a dependent of "VP" | "/imagine prompt: cute dog, fluffy fur, ... --ar 1:1 --v 5.2" (19 occurrences) |
| coordination | "Plan a 12-day trip ..., including Rome, Florence, and Venice": "Florence" left out | "placed in a conical flask and 25 ml of ... was added": "25 ml" coordinated with "flask" (also in the c17ns sample) |
| quotation / mention | "The word \"key\" should not appear": the cited word made the head | "... 'The Prism Galaxy Chronicles: ...'. Published in 2028, ...": the title merged with the next sentence (also in the c17ns sample) |
| fixed phrase / linking word | "step by step instructions": "step" the complement of "provide" | "5 days a week she practices": "5 days" tied to nothing (L6) |
| attachment | "What to say for someone asking about my prices": "What" tied to "asking" | "the BEST reason wind farms are not located near forests" (contact clause) merged |
| parenthesis / interruption | "Use iteration (looping) and conditional execution (if statements)" merged into one nominal | "These goals, as in Figure 2 below, align ...": "align" written imperative |
| noun phrase | "your two answers" split into "your two" + "answers" | "American Truck Simulator": "Simulator" a clause modifier |
| rare word / token shape | "11.0ppg" split into "11" and "0ppg" | "As a video script visualiser": unseen "visualiser" made a marker |
| judge error | "complained to the principal about bullying": "about" from "principal" (grammar allows it) | "a song about the summers of my childhood that I spent ...": relative from "song" |
| no valid reading | 94-word run-on with an embedded repeated clause (beam: "no finished reading") | 342 words of song lyrics without punctuation |

What changed since c17ns (same method, c17ns had 141 normal-text cases):

| Cause | c17ns share | c19 share |
| --- | ---: | ---: |
| clause boundary / clause form | 19.2% | 16.6% |
| part of speech | 18.0% | 16.0% |
| odd text | 12.9% | 15.0% |
| attachment (incl. judge error) | 14.1% | 8.7% |
| fixed phrase / linking word | 10.5% | 7.7% |
| coordination | 7.8% | 11.9% |
| quotation (incl. parenthesis) | 8.0% | 16.5% |
| rare word | 7.4% | 2.8% |

The context channel cut part-of-speech and clause-form errors in number (L1 rejections of all real pieces 351 -> 277
under one judge), but they are still a third of what is left. Of the 32 part-of-speech cases, 12 are finite verbs after
their subject read as nouns ("Organizations share", "The warm air evaporates", "a firm prices products"), 4 are
sentence-initial imperatives read as nouns ("Comment", "Refrain", "Separate", "Output") and 4 follow an answer label ("B.",
"C)", "D."): the flips the tagger was built for. Quotation, parentheses and layout (odd text) now
take 31% together, and spaCy also fails half of those: they are partly conventions of the rubric, not only reader skill.

## 2. Three specific questions

### 2a. The L6 rise (18 -> 45) is an artefact of the old verdicts

The c19 note counted 45 L6 rejections against 18 (c17ns at that time) under the **old** mixed-verdict protocol. Under one
judge the counts are **c19 17, c17ns 16**: no rise. Of the 45 old L6 occurrences of c19, 20 are one text (the Midjourney
instruction "Your task: Create 4 distinct prompts for each concept [1], varying in details description, ..." that occurs 20
times), graded L6 by Codex `gpt-6.2-sol` in packet r13 for the "varying" clause; the one judge rejects it as L3
(coordination, "details description" left out). The other 25 old-L6 texts: the one judge accepts 14 (Codex's strict
readings of measure pairs such as "four times that many", "600 to 700 words", sentence-initial participles such as "Giving no
name, ..."), keeps 5 as L6 and moves 6 to L3/L1. 13 of the 26 are circuits identical to c17ns's, which only lacked an old
Codex verdict. The real L6 cases left (17 occurrences) are contact relatives left untied ("the amount of fuel the engine
uses"), a sentence-initial participle tied to nothing ("Flowing through ...", "Judging from ...") and an untied measure
("5 days a week", "2 weeks after"). Nothing in c19's channel creates them.

### 2b. Why 21-40 and 41+ word pieces stay low

| Words | normal-text occurrences | c19 | spaCy | c19: share of words without error | spaCy: same |
| --- | ---: | ---: | ---: | ---: | ---: |
| 1-3 | 396 | 96.0% | 95.5% | 0.981 | 0.978 |
| 4-6 | 685 | 92.4% | 89.9% | 0.985 | 0.979 |
| 7-10 | 1,241 | 87.0% | 91.1% | 0.984 | 0.989 |
| 11-15 | 1,184 | 81.7% | 89.6% | 0.984 | 0.992 |
| 16-20 | 727 | 70.4% | 86.0% | 0.981 | 0.992 |
| 21-25 | 376 | 56.1% | 75.5% | 0.975 | 0.988 |
| 26-30 | 178 | 50.0% | 77.5% | 0.975 | 0.991 |
| 31-40 | 117 | 33.3% | 62.4% | 0.969 | 0.986 |
| 41-60 | 50 | 18.0% | 58.0% | 0.965 | 0.989 |
| 61+ | 37 | 2.7% | 10.8% | 0.977 | 0.986 |

"Share of words without error" is accuracy^(1/mean words): if every word had the same independent chance of going wrong, it
would be flat. For spaCy it is flat (0.986-0.992), so spaCy's long-piece accuracy is what its short-piece rate predicts:
fitted on 4-15 words (0.989 per word) it predicts 75.3% for 21-40 (real 73.8%) and 44.2% for 41+ (real 37.9%). **For c19 the
rate falls with length**: fitted on 4-15 words (0.984) it predicts 66.1% for 21-40 and 32.8% for 41+, but the real values are
**50.5% and 11.5%**. So the 21-40 gap to spaCy (23 points) is about 8 points of "more words, slightly weaker per word" and
about 16 points of "the reader gets worse as the piece gets longer"; for 41+ most of the gap is the second kind.

What makes long pieces worse for c19:

- **Training lengths.** The v16ns training records (933,987 messages; words split at spaces) are 60.1% 1-10 words, 31.4% 11-20, **7.2% 21-40 and
  1.3% 41+**; normal-text pieces of the benchmark are 13.4% 21-40. The left-to-right decoder (and the context tagger) see few
  long messages, and an early wrong move (a wrong clause split, a head that runs across a comma) misplaces everything after it.
- **Structure that long pieces carry.** Among 21-40 word pieces, 36% hold a quotation, a parenthesis, a second sentence, a
  colon/semicolon, a line break or an item label; c19 reads those at 22-48% (spaCy 22-81%). The plain rest (64%) is read at
  60.0% (spaCy 83.4%). Among 41+ pieces 77% carry such structure; c19 reads them at 0-25%.
- **Causes by length** (table above): coordination, quotation and parenthesis grow from 6-7% each in 1-10 to 15-16% in
  21-40; odd text is 25% of 41+. Part of speech falls to 5-8%: in long pieces a structural error usually comes first.
- **The beam rescues few of them** (section 2c): an accepted circuit is among readings 2-3 for 28 of 86 sampled 21-40 texts
  and 5 of 21 41+ texts; the rest fail in several places at once.

So long pieces need either a reader that keeps its per-word quality over 20+ words (more long real text in training) or
pieces cut shorter before reading (cut at sentence ends, closing quotes, parentheses, colons; rules.md does not require ties
across sentences).

### 2c. Reranker ceiling: does the beam hold an accepted circuit?

**Method.** `beam-pool.mjs` decodes every rejected normal-text text with the c19 slim model on the CPU exactly as
`strategies/brainvss/index.mjs` does with `readings: 3` (greedy, beam 8, branch 4; the c19 model has no
`first-reading.json` selector, so greedy stays first) and keeps the whole pool. A random 300 of the 982 rejected texts
(the first 50 that each of 6 shards decoded from a seeded shuffle) were checked: every circuit of readings 2-3 that had no
one-judge verdict (291) plus 9 other pool circuits were judged with the one-judge command (`judge-dir.sh`: DeepSeek Flash
`deepseek-v4-1-flash-1017` through Vibe, thinking low, rules.md, 50 rows per call). Cost: 185k input and 219k output tokens,
**about $0.31**. The greedy circuit of my run equals the official c19 circuit for 294 of the 300 texts; the 6 others are
ARC answer options ("C. solute") that the official run read through another input path, and they stay in the count.

| Length | rejected texts (occurrences) | texts with 2-3 readings | accepted circuit among readings 2-3: texts (occ.) | accepted circuit anywhere in the pool, judged so far: texts (occ.) |
| --- | ---: | ---: | ---: | ---: |
| 1-10 | 58 (59) | 32 | 16 (16) | 29 (29) |
| 11-20 | 135 (154) | 102 | 38 (57) | 57 (76) |
| 21-40 | 86 (87) | 75 | 28 (28) | 30 (30) |
| 41+ | 21 (21) | 21 | 5 (5) | 5 (5) |
| all | 300 (321) | 230 | **87 (29.0% of texts)** | **121 (40.3%)**, 1,429 pool circuits still unjudged |

(The 11-20 occurrence count holds one text that occurs 20 times, the Midjourney instruction of 2a; its third reading is
accepted. Shares below use texts, not occurrences, to keep it from dominating.)

- **Reranker ceiling with `readings: 3`: about 29% ± 5 of the rejected texts**, i.e. about 310 of the 1,070 rejected
  occurrences, **+6 points** on normal text (78.6% -> about 85%) if a perfect chooser picked among the 3 readings and broke
  nothing. If the benchmark accepted a piece when one of up to 3 readings is right (owner rule on ambiguity: 2-3 readings,
  success if one is the annotation), c19 would already score about 85% without any reranker.
- **Ceiling over the whole pool: at least 40%** (+8.6 points or more): only the judged circuits count here, so this is a lower
  bound.
- The accepted alternative is the second reading in 69 of 87 cases and the third in 18. In 36 of 87 cases the beam scores
  it **higher** than the greedy circuit (the median gap is only 0.11 nat): greedy decoding itself loses part of these. A
  reranker or plain "most probable beam circuit first" must still be checked on the texts c19 reads correctly today; that
  needs a beam run and judging on accepted texts, not done here.
- By cause (sampled texts whose readings 2-3 are all judged; small numbers): coordination 6 of 13, noun phrase 3 of 5,
  fixed phrase 3 of 5, judge-error cases 2 of 3, part of speech 4 of 16, clause 2 of 15, odd text 2 of 9, quotation 1 of 11,
  parenthesis 1 of 4, no valid reading 0 of 4. The beam repairs structural choices (which conjunct, where a nominal ends);
  it rarely repairs a word-category error or a quotation, because the alternatives share the same first-pass word roles.
- Judge noise: these are single DeepSeek verdicts, which flip in about 8.5% of re-judgements, so the ceiling is uncertain by
  a few points either way.

## 3. Next five changes, ranked by estimated gain on normal text

Gains are in points of the 4,991 normal-text occurrences (1 point = 50 occurrences), from the shares and ceilings above
times the part a change can plausibly reach. They overlap and do not add up; together they would bring c19 to about 87-90%,
not 95%. Kind: **model** (the reader or its decoding), **data** (training material), **cutting** (what the reader is given).

| Rank | Change | Kind | What it reaches | Estimated gain |
| ---: | --- | --- | --- | ---: |
| 1 | **Choose among the beam circuits**: fit a first-reading selector for c19 (the `first-reading.json` hook of `strategies/brainvss/index.mjs`, features margin / greedy / wires / clauses / star cosine) or a small reranker, on dev pieces with judged readings 2-3; check that it keeps the texts read right today. Score with 2-3 readings where the beam is unsure, as the owner's ambiguity rule allows. | model (decoding), no retraining | the 29% ceiling of readings 2-3 (coordination, nominal limits, fixed phrases); 36 of the 87 recoverable cases are already more probable than greedy | **+2.5 to +3.5** (ceiling +6; +6 directly if 2-3 readings are scored) |
| 2 | **Cut long pieces before reading**: at sentence ends, closing quotes, parentheses, colons and line breaks first (rules.md does not require ties across sentences), then at clause boundaries with the planned small cutter; read the parts and join them in order | cutting | the length loss of 21+ word pieces (c19 at 50.5% / 11.5% against 66% / 33% that its short-piece rate predicts), heads merged across a sentence end or closing quote | **+2 to +3** |
| 3 | **Real-text conventions as training data**: quoted passages and mentioned words, parentheses and interruptions, item labels, headings, template and list lines, labelled with rules.md conventions (a corpus-mining task for the data session from wildchat / ifeval / oasst real pieces) | data | odd text, quotation and parenthesis: 31% of rejections (~340 occurrences), where spaCy also fails about half | **+2 to +3** |
| 4 | **A stronger word-role channel**: train the tagger with more real text or feed the syntacticSegmenter roles (role accuracy 95.5% against the tagger's 94.8% on real segments), with attention to sentence-initial imperatives and words after answer labels | model | part of speech and clause form: 33% of rejections (~350), 64-78% read right by spaCy; the beam seldom repairs them | **+1.5 to +2** |
| 5 | **More long real messages in training** (21-40 words from 7% to about 15-20% of the records, real rather than generated) | data (and retraining) | the per-word decline with length inside single long sentences that cutting cannot split: coordination, attachment, contact clauses | **+1.5 to +2** (overlaps 2) |

Smaller items: a closed list of function-word phrases ("step by step", "at least", "in fact", "make sure that", "as well as",
quantity phrases "5 days a week") as a training focus (+1, data); a re-judge of world-knowledge attachments, which rules.md
leaves unjudged (+0.5 to +1, judge). The reranker comes first because it needs no training and its ceiling is measured; cutting
second because it attacks the length loss that is c19's largest gap to spaCy.

## How to rebuild

```sh
D=$SOP_NLU_RUNS/2026-12-06-c19-diagnosis; mkdir -p $D/scratch
node $D/build-table.mjs > $D/scratch/table.jsonl                     # per text: c19/c17ns/spaCy circuit, core, one-judge grade
python3 $D/draw-sample.py $D/scratch/table.jsonl > $D/scratch/draw.jsonl   # the 200 texts (causes added by hand -> sample.jsonl)
python3 $D/tally.py $D/scratch/table.jsonl $D/sample.jsonl            # the cause table
# rejected-texts.jsonl: the 982 rejected normal-text texts, shuffled with random.Random(7)
# beam pool on the CPU, 6 processes (this run was stopped after 755 texts; 2c uses the first 50 of each shard)
for i in 0 1 2 3 4 5; do node $D/beam-pool.mjs $D/scratch/rejected-texts.jsonl $D/scratch/pool.$i.jsonl $i/6 & done; wait
(cd $D/scratch && python3 ../subset.py 50)                                # -> subset-pool.jsonl (300 texts)
node $D/analyze-pool.mjs $D/scratch/table.jsonl $D/scratch/subset-pool.jsonl --packet $D/packets/a1 --max 300
bash $SOP_NLU_RUNS/2026-12-05-one-judge/judge-dir.sh $D/packets/a1   # DeepSeek Flash via Vibe, rules.md, 50 rows per call
node $D/analyze-pool.mjs $D/scratch/table.jsonl $D/scratch/subset-pool.jsonl
```

`scratch/` (derived tables and pools) is not kept in git.

## Files

| File | What it holds |
| --- | --- |
| `sample.jsonl` | the 200 cases: `k`, `id` (sha256 of the text, 12 hex), `text`, `bucket`, `words`, `occurrences`, `source`, `grade`, `judge_note`, `cause`, `second`, `comment`, `spacy_grade`, `c17ns_grade`, `same_as_c17ns`, `sop` (the c19 circuit) |
| `build-table.mjs`, `draw-sample.py`, `tally.py` | the per-text table, the sample draw, the cause table |
| `beam-pool.mjs`, `subset.py`, `analyze-pool.mjs` | the c19 candidate pool on the CPU, the 300-text subset, and the reranker-ceiling count and judging packet |
| `packets/a1/` | the alternatives judged for 2c (`NNNN.csv`, `NNNN.verdicts.jsonl`, `index.jsonl`, logs) |
