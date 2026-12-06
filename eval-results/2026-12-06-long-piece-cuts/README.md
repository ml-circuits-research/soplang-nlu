[Home](../../README.md) › [brainVSS](../../docs/brainvss/README.md) › [Long texts](../../docs/brainvss/long-texts.md) › Long-piece cuts

# Long pieces cut further at quotes, brackets, colons and line breaks (2026-12-06)

This page: one change to how brainVSS reads a long piece, and its effect on official benchmark v3 under the one-judge
protocol. Kind: Reference (measurement record).

## The change

A piece of more than 20 words is cut further before brainVSS reads it (`lib/long-piece-cut.mjs`, called by
`lib/segmented-reader.mjs`). Only punctuation decides a cut. No rule names a noun or an adjective.

| Cut | What happens |
| --- | --- |
| Quoted passage of 3+ words (`"…"`, `“…”`, `'…'`, `‘…’`) | Read alone. In its host it is replaced by the placeholder word `X`, so the host keeps its grammar (`include the phrase X`, `he says X and leaves`). |
| Passage of 3+ words in round brackets | Read alone and left out of its host (an aside). |
| Colon followed by a space, with 3+ words before it on its line | The host is cut after the colon. |
| Line break | The host is cut at the line break. |

Shorter quotes and brackets (1-2 words, such as `"Netflix"` or `(Mg)`) stay in the host: they are units. A passage that
would leave its host with no words of its own is not cut out. Code spans in backticks are not cut.

The circuits are joined in code, the way part-by-part reading already ties a list label to its item:

| Part | Join |
| --- | --- |
| Quoted passage that reads as a bare nominal fragment | Its nominal takes the place of the `X` nominal (same subject, complement or relation end). |
| Quoted passage that reads as a clause | Tied to the clause or nominal that held `X` by a relation without a marker (rules.md: "Use an unmarked relation when a quoted clause is a grammatical argument"). |
| Bracketed passage | Tied by a relation without a marker to the host wire that holds the word before the bracket. |
| Parts cut at a colon or line break | Stand side by side in order, like sentences (rules.md L6: ties across a colon are recommended, not required). |

If any part gets no valid reading, or the join cannot place a value, the piece is read whole as before. The wires are
written in message order (`writeCircuit`). Only engines that declare `cutLongPieces` use the cut: brainVSS does, since it
is the reader measured here. rVSS, spaCy and the other syntax strategies are unchanged. `SOP_NLU_LONG_CUTS=0` turns the
cut off.

Unit tests: `tests/long-piece-cut.test.mjs` (13 tests). They check the cuts, the short-passage and colon guards, the
three joins, the fallback to a whole reading, the opt-in and the switch.

## Result

Reader `brainvss-c21-cut`: the installed model (`v20-ka-c21-slim`, c21 + selector) with the cut. Only the official v3
texts that the cut changes were read again. Every other text keeps its `brainvss-c21-sel` reading. Tables:
`results-one-judge.md`, `.json`.

| Measure | c21 + sel (installed) → **c21 + sel + cut** |
| --- | --- |
| NLU messages (1,600) | 1,538 (96.1%) → **1,538 (96.1%)**: no NLU message has a segment of 21+ words that the cut changes |
| Normal text (4,991) | 4,136 (82.9%) → **4,162 (83.4%)**, +26 |
| Real pieces (5,250) | 4,310 (82.1%) → **4,357 (83.0%)**, +47 |
| 1-5 / 6-10 / 11-20 words | unchanged (812 / 1,411 / 1,644) |
| 21-40 words (705) | 426 (60.4%) → **465 (66.0%)**, +39 |
| 41+ words (93) | 17 (18.3%) → **25 (26.9%)**, +8 |
| Non-prose pieces (259) | 174 (67.2%) → 195 (75.3%), +21 |
| Real turns, every piece accepted (1,533) | 1,002 (65.4%) → **1,022 (66.7%)**, +20 |
| No valid reading, 41+ words | 20 → 1 |
| spaCy, for reference | normal text 86.9%, 21-40 71.3%, 41+ 36.6% |

**Decision: kept, on by default for brainVSS.** Normal text, 21-40 and 41+ all rise, and NLU does not move. The
normal-text gain (+0.5 points) is small. The long bands gain a lot: 21-40 words closes about half of the gap to spaCy
(11 points → 5.3).

### The changed pieces only

200 of the 6,352 texts read have a segment that the cut changes. 191 were read part by part. 9 fell back to a whole
reading, and those keep their c21 + selector reading. The 191 texts are 229 piece occurrences
(`node compare.mjs` → `compare.md`, `compare.json`).

| Group | Occurrences | Accepted before → after | Fixed / broken |
| --- | ---: | --- | --- |
| all changed | 229 | 86 → 133 | 60 / 13 |
| normal text | 194 | 78 → 104 | 37 / 11 |
| 21-40 words | 168 | 79 → 118 | 52 / 13 |
| 41+ words | 61 | 7 → 15 | 8 / 0 |
| colon or line break only | 99 | 30 → 44 | 18 / 4 |
| quote only | 50 | 23 → 36 | 14 / 1 |
| bracket only | 40 | 22 → 24 | 6 / 4 |
| colon or line break + bracket | 31 | 8 → 24 | 18 / 2 |

Quotes give the cleanest gain (14 fixed, 1 broken). Brackets alone are nearly even (6 / 4).

Still rejected after the cut: 64 texts, mostly a part read wrongly by brainVSS (L1 39, L3 37 occurrences). Many of the
41+ pieces that had no valid reading now have one, but it is wrong (L1).

### Fixed (examples)

| Piece | Before → after |
| --- | --- |
| `Your article must end with the exact phrase "Is there anything else I can help with?". No other words …` | L1 (the quoted question written declarative) → L8 |
| `Given the sentence "The dog barked at the cat, but the cat ignored it because the". Can you finish the sentence?` | L3 ("but" joined the quoted clause with the host) → L8 |
| `End your whole response with the phrase "Let me know how it works. I can give you next steps …"` | L5 → L8 |
| `How much more likely is it (expressed as a percentage) that he rolls a number greater than 3 …` | L1 ("expressed" made the verb) → L8 |
| `- TechRadar's review of the latest iPhone: The new iPhone is a stunning triumph of engineering …` | L3 (no subject) → L8 |
| `Write a detailed review of the movie "The Social Network". Your entire response should be in English and all lower case (no capital letters whatsoever).` | L1 (title and "Your" in one nominal) → L8 |
| `Keep burstiness as low as possible\nKeep perplexity as low as possible\nGo to extraordinary lengths …` | L3 → L8 |
| `Andy's car fuel efficiency is 10 MPG (miles per gallon). If the current price …` | L3 ("10 MPG (miles per gallon)" one nominal) → L8 |

### Broken (examples)

| Piece | Before → after |
| --- | --- |
| `Calculate the\nprobability that this particle will be found …` | L8 → L1: the line break wraps a phrase, and "probability" became a verb |
| `… an association rule is established between the\nwatermark bit w …` | L8 → L1: the same kind of wrapped phrase |
| `I need a script / service that is always running (and autostarted at boot, possibly) that checks …` | L8 → L1: the bracketed part read alone made "autostarted" a command |
| `Paragraphs … should be separated by two new lines (like "\n\n"). …` | L8 → L1: "like" read as a verb in the bracketed part |
| `"The main points to consider are the following: First, the ECB's own forecasts … must be revised downwards.` | L8 → L3: the subject became a complement in the part after the colon |
| `Focus on digital/ online learning for the "up-and-coming" solutions, …` | L8 → L2: a hyphenated quoted unit of 3 words was cut out |

Four of the 13 broken pieces are line breaks inside a phrase (rules.md: "A single line break can wrap a phrase"). A
guard was considered: no cut at a line break when the next line starts in lower case and the line before ends with no
mark. On these texts it would undo 4 broken pieces but also 5 fixed ones, so it was not added. Tuning it on the
evaluation texts would also fit the benchmark.

## How it was measured

| Step | Tool |
| --- | --- |
| 1. List the changed texts | `node changed.mjs` → `changed.csv` (200 texts; 0 NLU) |
| 2. Read them with c21 + selector and the cut | `read-cut.mjs` (3 CPU shards; the environment of webmeet-dataset `tools/real-turns/read-segments.mjs`, called through `analyseSegments` so the log says whether the cut was used) → `read.jsonl` |
| 3. Build the reader | `make-reader.mjs` → `../2026-12-04-official-3/readers/brainvss-c21-cut.jsonl` (c21-sel readings, the 191 cut texts replaced) |
| 4. Judge the new circuits | `judge.sh`: score-v3 `--pairs` lists 162 (text, core) pairs with no verdict in `../2026-12-06-c20-c21/verdicts-scored.jsonl`; packet `../2026-12-05-one-judge/packets/p9`, DeepSeek Flash `deepseek-v4-1-flash-1017` through Vibe, thinking low, `tests/benchmark/syntax/rules.md`, 50 rows per call |
| 5. Three votes where the outcome changes | New circuits have no old verdict to disagree with. In its place, the 62 whose first verdict differs in acceptance from the c21 + selector reading of the same text were judged twice more (`r2-cut`, `r3-cut`), and the majority was kept. 5 of 62 flipped back. |
| 6. Score | `merge-verdicts.mjs` writes `verdicts-new.jsonl` (the 162 p9 verdicts) and `scratch/verdicts-scored.jsonl` (the c20-c21 file + those, rebuilt, not in git); `score-v3.mjs --verdicts scratch/verdicts-scored.jsonl` |

Three reads hit the 120 s worker timeout. After a timeout, the worker answers late and its replies no longer match the
requests. `read-cut.mjs` now replaces the worker after such an error, as `read-segments.mjs` does, and those texts
were read again. One text (n 5187, a song lyric of 41+ words) still times out and keeps its c21-sel reading.

Cost: DeepSeek $0.28 (p9 $0.15, r2-cut $0.06, r3-cut $0.07; `node ../2026-12-05-one-judge/cost.mjs`). No GPU.

## Files

| File | What it holds |
| --- | --- |
| `results-one-judge.md`, `.json` | score-v3 tables: c21 + sel, c21 + sel + cut, spaCy |
| `compare.md`, `compare.json` | the changed pieces, before and after, with every fixed and broken example and the judge's notes |
| `verdicts-new.jsonl` | the new verdicts; with `../2026-12-06-c20-c21/verdicts-scored.jsonl` they are the verdicts the tables use |
| `changed.csv`, `read.jsonl` | the changed texts and their readings (`longCut` false = fell back) |
| `scratch/` (not in git) | per-shard reads, the reader's pairs, the pairs judged in p9, the 62 judged three times, the combined verdict file |
| `changed.mjs`, `read-cut.mjs`, `make-reader.mjs`, `merge-verdicts.mjs`, `compare.mjs`, `judge.sh` | the chain |
| `logs/` | read and judge logs |

---

Up: [Long texts](../../docs/brainvss/long-texts.md) · [Reader](../../docs/brainvss/reader.md)
