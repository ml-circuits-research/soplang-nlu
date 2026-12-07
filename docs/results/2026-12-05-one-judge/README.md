# Official benchmark v3 measured by one judge (2026-12-05)

Official v3 (`../2026-12-04-official-3/`) used to score each reading with whatever verdict existed first: the frozen
NLU label, a v3 verdict (Codex `gpt-6.2-sol` or DeepSeek), a cached whole-message verdict from v2 or earlier runs,
or the dev set. The two judges differ in strictness, so the NLU number mixed them (`../2026-12-05-ceiling/`). Here
every distinct circuit of four readers is judged again by ONE judge with ONE rubric.

- **Judge:** DeepSeek `deepseek-v4-1-flash-1017` through Mistral Vibe, thinking low, `judge-batch.mjs --mode verdict
  --rows 50` (50 rows per call), at most 3 calls at a time.
- **Rubric:** `tests/benchmark/syntax/rules.md` with six conventions added (below), each set to what the training
  labels do by majority (owner rule 2026-12-02).
- **Readers:** brainVSS c14, c17ns (installed), c19 (`v16ns-ka-c19`, read by its chain; read only, not touched),
  spaCy (`spacy-lab`). Inputs: the 1,600 NLU messages and the 5,250 real piece occurrences (4,752 distinct texts).
- **Circuits:** 12,218 distinct (text, circuit core) pairs; a circuit that several readers write is judged once.
- **Three votes where it matters:** a circuit is judged 3 times (each time in another random batch) only when its
  first one-judge verdict disagrees with its old verdict (1,421 circuits); the majority is kept.
- **Cost:** 310 calls, about 7.7M input and 6.2M output tokens: **about $9.5** at $0.30 / $1.20 per million
  (cached input $0.03; Vibe itself reports $0). `node cost.mjs`.

## Result: old protocol against one judge

"Old" is the mixed-verdict score of `score-v3.mjs` as published; "one judge" is `score-v3.mjs --verdicts
$SOP_NLU_RUNS/2026-12-05-one-judge/verdicts.jsonl` (only these verdicts; no frozen labels, no cached verdicts).

| Measure | c14 old | c14 one judge | c17ns old | c17ns one judge | c19 old | c19 one judge | spaCy old | spaCy one judge |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| NLU messages (1,600) | 90.5% | **94.2%** | 91.0% | **94.9%** | 91.6% | **95.1%** | 89.1% | **92.1%** |
| Real pieces (5,250) | 69.0% | **73.6%** | 70.6% | **74.9%** | 73.1% | **76.9%** | 82.3% | **85.7%** |
| Normal-text pieces (prose filter, 4,991) | 69.8% | **74.5%** | 71.2% | **75.8%** | 74.7% | **78.6%** | 83.6% | **86.9%** |
| Real pieces, 1-5 words | 86.5% | **90.2%** | 84.8% | **90.4%** | 90.2% | **93.4%** | 88.2% | **91.7%** |
| Real pieces, 6-10 words | 80.2% | **84.4%** | 82.6% | **86.3%** | 81.1% | **85.3%** | 85.5% | **89.4%** |
| Real pieces, 11-20 words | 65.8% | **71.9%** | 67.7% | **72.7%** | 71.7% | **76.0%** | 84.5% | **87.5%** |
| Real pieces, 21-40 words | 38.7% | **41.8%** | 42.0% | **45.1%** | 46.0% | **49.1%** | 67.7% | **71.3%** |
| Real pieces, 41+ words (93) | 14.0% | **10.8%** | 14.0% | **10.8%** | 15.1% | **14.0%** | 35.5% | **36.6%** |
| Real turns, every piece accepted | 43.8% | 51.9% | 46.1% | 53.4% | 50.6% | 57.3% | 64.5% | 71.4% |

Counts (accepted, old -> one judge): NLU c14 1,448 -> 1,507, c17ns 1,456 -> 1,518, c19 1,465 -> 1,522, spaCy
1,426 -> 1,474; real pieces c14 3,621 -> 3,862, c17ns 3,707 -> 3,934, c19 3,839 -> 4,039, spaCy 4,319 -> 4,498.
Full tables: `results-old.md`, `results-one-judge.md`; side by side: `compare.md`.

What it means:

- **Every reader gains 3-6 points, and the order does not change.** c19 > c17ns > c14 on NLU, real pieces and normal
  text under both protocols; spaCy stays far ahead on real text (+9 to +11 points over c19) and behind on NLU. The
  one judge is the more lenient one (DeepSeek), so the higher numbers are a change of yardstick, not progress.
- **NLU is now about 95% for c17ns and c19** (one judge). The goal 98-99% is still 3-4 points away.
- **Only 41+ words goes down** for brainVSS (93 occurrences; -3 for c14 and c17ns): long pieces that the old protocol
  had accepted with a Codex or earlier DeepSeek verdict are rejected now.
- From now on, compare readers only within one protocol. Scoring a new reader with the one-judge protocol needs its
  new circuits judged the same way (first pass, and 3 votes where it disagrees with its old verdict, if any).

## Agreement with the old verdicts and judge stability

| Measure | Result |
| --- | ---: |
| First one-judge verdict agrees with the old verdict (12,218 circuits) | 88.4% (10,797) |
| old accepted, first one-judge verdict rejects | 429 |
| old rejected, first one-judge verdict accepts | 992 |
| after 3 votes: old rejected, now accepted / still rejected | 811 / 181 |
| after 3 votes: old accepted, now rejected / accepted again | 275 / 154 |
| **Stability: 200 random circuits judged twice (different batches), verdict flips** | **8.5% (17: 6 accept->reject, 11 reject->accept)** |

Agreement with the old verdict by where the old verdict came from: frozen NLU labels 99.7% (1,051 of 1,054), v3
verdicts 87.8% (8,205 of 9,347), v2 83.5% (637 of 763), earlier official runs 86.4% (729 of 844), public prompts
84.1% (174 of 207). The one judge rejects 1 frozen label after 3 votes.

**Judge noise.** One DeepSeek verdict flips in about 1 of 12 circuits when judged again (8.5%, about ±4 points on
200). Since accepted and rejected circuits flip in both directions, the noise mostly cancels in a reader's total, but a
difference of about 1 point between two readers is within it. The 3-vote majority is applied only where the first
verdict disagrees with the old one; the other circuits keep a single verdict.

## The conventions added to the rubric

Counted over every valid label of `webmeet-dataset/syntax/train/**/*.csv` (1,234,976 distinct text and circuit rows) by
`count-conventions.mjs` (`conventions.json` holds the counts and examples). Each rule states the majority form; the
minority form also passes where grammar allows it, except where it loses a tie.

| Convention | Label majority (against minority) |
| --- | --- |
| "9:00 am", "6 p.m.": the half-day word is the `head` | 31,901 against 3,576 |
| "the water and light bill": "and" a `dependent` in the nominal | 5,627 against 773 (coordination) |
| "tell me what are they about": inner clause `declarative` (`interrogative` passes too) | 1,053 against 234 |
| "thank you": both words `discourse` (a clause of "thank" passes too) | 20,669 against 943 |
| leading "alexa", "siri", "hey google", "assistant": `discourse` or a nominal in a fragment; as subject or complement of the verb fails (L3, wrong wire or tie) | "hey" + name 4,040 / 64; siri 124 / 35; alexa 70 / 61 |
| "where do you get your rates from": final preposition the `marker` of a relation to the question word; as a clause `modifier` fails (L3) | 7,420 against 685 |

The embedded-question count is approximate (a word pattern: a verb of telling, a question word, an auxiliary, a
subject; a few matches are direct questions after "ask:").

## How to rebuild

```sh
R=$SOP_NLU_RUNS/2026-12-04-official-3; O=$SOP_NLU_RUNS/2026-12-05-one-judge
node tests/benchmark/syntax/official/score-v3.mjs $R --readers brainvss-c14,brainvss-c17ns,spacy-lab --pairs $O/pairs-old-3.jsonl --out ../2026-12-05-one-judge/scratch
node tests/benchmark/syntax/official/score-v3.mjs $R --readers brainvss-c19 --pairs $O/pairs-old-c19.jsonl --out ../2026-12-05-one-judge/scratch
cd $O
node make-packets.mjs packets/p1 --pairs pairs-old-3.jsonl && bash judge-dir.sh packets/p1
node make-packets.mjs packets/p2 --pairs pairs-old-c19.jsonl --skip packets/p1/index.jsonl && bash judge-dir.sh packets/p2
node finalize.mjs --disagreements disagreements.jsonl
node make-packets.mjs packets/r2 --pairs disagreements.jsonl --seed 2 && bash judge-dir.sh packets/r2
node make-packets.mjs packets/r3 --pairs disagreements.jsonl --seed 3 && bash judge-dir.sh packets/r3
node make-packets.mjs packets/s1 --pairs pairs-old-3.jsonl --only stability-sample.jsonl --seed 99 && bash judge-dir.sh packets/s1
node finalize.mjs                 # verdicts.jsonl, stats.json
node compare.mjs results-old.json results-one-judge.json
```

The pairs files (old verdict per circuit) and `disagreements.jsonl` are derived and not kept in git; the scripts
above rebuild them from the official run.

## Files

| File | What it holds |
| --- | --- |
| `verdicts.jsonl` | the one-judge verdict set: {text, core, sop, grade, note, votes, judge}, one line per circuit |
| `stats.json` | agreement with the old verdicts, 3-vote outcome, stability |
| `results-old.*`, `results-one-judge.*`, `compare.md` | score-v3 tables under both protocols |
| `packets/p1`, `p2` | first pass (c14, c17ns, spaCy; then c19's new circuits); `r2`, `r3` the two extra votes; `s1` the stability re-judge |
| `count-conventions.mjs`, `conventions.json` | label majority of the six conventions |
| `make-packets.mjs`, `judge-dir.sh`, `finalize.mjs`, `compare.mjs`, `cost.mjs` | the pipeline |
| `stability-sample.jsonl` | the 200 circuits judged twice |
