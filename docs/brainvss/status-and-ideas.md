[Home](../README.md) › [brainVSS](README.md) › Status and open ideas

# Syntax status and open ideas (2026-12-07)

This page: where the syntax readers stand today (installed models, latest numbers by length, speed, size), why the
default reader brainVSS still fails on long pieces, and the ideas still open, each with an estimated cost and
expected gain. Kind: Reference (the state) and Explanation (the causes and ideas).

Syntax work is parked for now (owner, 2026-12-07): the focus moves to the semantic-goal layer. We may come back; this
page is where to start.

## Short names used on this page

| Name | Meaning |
| --- | --- |
| brainVSS | the vector-symbolic reader built from the owner's book (`strategies/brainvss`); **the default, recommended syntax strategy** since the owner's decision of 2026-12-07 |
| combVSS | brainVSS + rVSS: a fitted chooser picks one reading among both readers' candidates (`strategies/combvss`) |
| rVSS | the smaller, faster vector-symbolic reader (`strategies/rvss`) |
| spaCy | spaCy's pretrained transformer parser plus this project's circuit writer: the reference (`strategies/spacy`) |
| c23, c24 | brainVSS training runs 23 and 24; c24 = c23's recipe plus 28,627 targeted real-text rows ([c24](../../eval-results/2026-12-07-c24/README.md)) |
| d22seg | the installed rVSS model (`vsa2k2hmm-d22seg-e1`): reads with the syntacticSegmenter's per-word hints |
| syntacticSegmenter | one small neural model that gives word roles, cuts and noun phrases; brainVSS carries a copy as its word-role channel ([page](syntactic-segmenter.md)) |
| selector | the small fitted model that picks brainVSS's first reading among its beam candidates (`first-reading.json`) |
| chooser | combVSS's fitted model that picks among both readers' candidates (`first-reading-ens.json`) |
| official v4 | the benchmark with a fresh random draw every run, all four readers on the same draw, one judge ([protocol](../validation/official-benchmark.md)) |
| official v3 | the earlier, frozen sample: 1,600 NLU messages and 5,250 real pieces |
| NLU | short request messages from public intent datasets (banking77, massive, …) |
| normal text | real pieces of chat turns that are prose (code, formulas and tables left out by `prose-filter.mjs`) |
| L1-L6 | the judge's rejection grades: L1 a clause written wrongly (form, verb), L2 a content word held as `discourse`, L3 words in the wrong wire or a wrong tie, L4 the circuit states what the text does not say, L5 a clause not written (its verb held elsewhere), L6 something left untied ([rules](../../tests/benchmark/syntax/rules.md)) |

## The target

| Target | State (official v4, 2026-12-07) |
| --- | --- |
| One small brainVSS reader above 95% on normal text, toward 99%; ideally under about 50 MB (owner, 2026-12-05) | 87.9% on normal text with a 49 MB model; 7.1 points to go |

## Installed models

| Strategy | Model |
| --- | --- |
| brainVSS (default) | c24, `.local-data/brainvss/model/current` → `v24-ka-c24-slim`, 49 MB, installed 2026-12-07 |
| combVSS | brainVSS c23 (`combvss-current` → `v20-ka-c23-slim`, 48 MB, with its chooser) + rVSS d22seg (28 MB): 76 MB |
| rVSS | d22seg, `.local-data/rvss/model/current` → `vsa2k2hmm-d22seg-e1`, 28 MB |
| spaCy | `en_core_web_trf` 3.8 in `~/models/sop-nlu-trf` (about 6 GB with its Python environment) |
| All VSS readers | also read the station model `models/stations/webmeet-2026-11-27` (3.2 MB, in git) |

Why combVSS keeps c23: with c24 inside it tied on normal text (112 fixed / 112 broken) and lost 10 NLU messages; the
chooser was fitted on earlier verdicts only, not on c24's own pool ([c24](../../eval-results/2026-12-07-c24/README.md)).

## Latest numbers by length

Official v4, seed 53835861 ([run](../../eval-results/2026-12-07-official-4-s53835861/README.md)): a fresh 10% draw,
1,600 NLU messages and 499 real pieces (488 normal-text), one reading per text, one judge (local Qwen, DeepSeek Flash
for Qwen's rejections). Values: brainVSS / combVSS / rVSS / spaCy.

| Part (pieces) | brainVSS / combVSS / rVSS / spaCy |
| --- | --- |
| NLU (1,600) | 97.4 / **97.9** / 96.9 / 90.9% |
| Normal text (488) | **87.9** / 87.1 / 80.3 / 85.9% |
| 1-5 words (74) | 95.9 / **98.6** / 94.6 / 90.5% |
| 6-10 words (164) | 89.0 / **89.6** / 84.8 / 89.0% |
| 11-20 words (180) | **89.4** / 85.6 / 81.1 / **89.4**% |
| 21-40 words (70) | **78.6** / 77.1 / 54.3 / 64.3% |
| 41+ words (11) | **63.6** / 36.4 / 27.3 / 54.5% |
| Whole real turns, every piece accepted (154) | **72.7** / 69.5 / 63.6 / 67.5% |

The draw is small at the long end (70 and 11 pieces): one piece is 1.4 and 9 points. The frozen v3 sample has more:
brainVSS c24 alone 80.7% on 705 pieces of 21-40 words and 59.1% on 93 of 41+ words (combVSS with c23: 78.9% and 45.2%).

## Speed

| Reader | Median ms per text (one CPU thread, official v4 read) |
| --- | --- |
| rVSS | 107 |
| spaCy | 147 |
| combVSS | 614 |
| brainVSS | 654 |

99% of brainVSS's decode is the beam (8 candidate readings, about 80 model calls per text). The first speed pass
(2026-12-07) kept the output identical and gained about 1.2x; the 4x target is open
([speed](../../eval-results/2026-12-06-speed/README.md)).

## Why brainVSS fails on long pieces

**Data.** Every brainVSS failure on a real piece of 21+ words, from readings and verdicts already stored (no new
judging): the two official v4 runs (c24 on 2026-12-07: 19 of 80 pieces; c22 on 2026-12-06: 65 of 199) and c24 alone
on the frozen v3 sample (156 of 735 distinct pieces). 240 failures, 197 distinct texts; one main cause each, assigned
by hand from the judge's note and the text. Script, failures and causes:
[2026-12-07-brainvss-long-errors](../../eval-results/2026-12-07-brainvss-long-errors/README.md).

| Cause (failures; 21-40 / 41+ words) | What goes wrong, with examples |
| --- | --- |
| **Coordination scope, lists included** (53; 48 / 5) | "and", "or", "but" join the wrong partners, or a list loses or gains a member. "Write about someone who tried to guess the passcode…, but after 10 failed attempts, they got notified…": "but" joins "Write", not "tried". "Ava sees that her friends Cole and Xavier have both grown": "friends" made a third conjunct. "Write a poem about two people who meet in a coffee shop and end your entire response with…": "end" joined to "meet". |
| **Subject or complement chosen wrongly** (26; 20 / 6) | a far noun phrase takes the role. "But Colin, still shocked at the man who defeated him…, replied": "Colin" not the subject of "replied". "the only thing Pinto has to live for are the attentions…": "the attentions" made the subject. |
| **Layout inside a sentence** (24; 21 / 3) | item labels, coordinates, headings, citations, prompt parameters. "points (0, 0), (-1, 1), and (3, 3)": two points read as one head. "a) An unengaged girl is sitting…": the label merged into the subject. "Question: In view of…, discuss…": the label made the subject. |
| **Attachment of a long modifier** (20; 18 / 2) | a phrase tied to the wrong word, often far away. "depends on the astronaut's distance from the center of the Moon": "from the center" tied to "depends". "He was abducted when he was three years old by an evil drone": "by" tied to "three years old". |
| **Clause form** (20; 16 / 4) | declarative, imperative, question or nonfinite chosen wrongly. "Which of the following is a better way…" written declarative. "Set against the backdrop of an interstellar empire, Zylo's destiny unfolds…": "Set" written as a command. |
| **Quoted text, cited words, fixed phrases** (19; 16 / 3) | "the word "key"" with the wrong head; quoted answers "My answer is no." held as one nominal; "word for word", "such as", "from now on", "in fact" split. |
| **A verb lost** (18; 13 / 5) | a finite verb held as a noun, its clause gone. "Google's Pixel packs cutting-edge specs…": "packs" a dependent of "specs". "the phone has lackluster battery life, lacks expandable storage, and its performance stutters": "lacks" and "stutters" held in nominals. |
| **Noun phrase inside** (17; 17 / 0) | head or span of one nominal wrong. "a catchy, yet scientifically accurate, headline" with head "catchy"; "the local Pick Your Own fruit orchard" split; "An axis of length L" with head "L". |
| **A non-verb made a verb** (17; 14 / 3) | "her condition and needs": "needs" a verb; "The technology's ability": "'s" a verb; a name ("sans") or a participle made the verb. |
| **Relative and subordinate clauses** (14; 13 / 1) | "since", "that", "as" clauses tied wrongly or left untied. "…strange since, as I said in my previous post, I personally…": "since" held as a modifier; "a florist website…, that will be interesting" coordinated with the command. |
| **Abbreviations** (8; 8 / 0) | "i.e." and "eg" read as words: "e" or "eg" made the verb of a clause. |
| **Cut across sentences** (2; 2 / 0) | a reading ties words across a sentence end ("Your" a dependent of "Netflix"). |
| **No valid reading** (2; 0 / 2) | one song lyric of 41+ words, in two sets. |

**What this says.**

- **Coordination is the largest single cause** (22%), then roles, layout, attachment and clause form (8-11% each).
  Most errors are structural decisions far apart in the sentence, as the capacity diagnosis found
  ([capacity](../../eval-results/2026-12-04-brainvss-capacity/README.md)).
- **Cut errors are rare.** Only 2 of 240 failures come from reading across a sentence end. On the v3 long pieces,
  pieces with a line break fail at 20% and pieces with two or more sentences at 20%, against 21% for all long pieces.
  Since c24, quotes and brackets no longer raise the failure rate either. What does raise it: "and"/"or" twice or
  more (27% against 19% without), three or more commas (26% against 20%), a colon or semicolon (27% against 20%)
  ([feature table](../../eval-results/2026-12-07-brainvss-long-errors/features.md)).
- **Word category is still a fifth of the failures** (verb lost, non-verb made a verb, abbreviations: 43), as in the
  diagnosis of 2026-12-05 ([plan](plan.md#what-the-failures-are)).

## Open ideas, in order

Order: expected gain on normal text per unit of cost, with the error causes above as evidence. Gains are estimates;
they overlap and do not add up. GPU work goes through pworker (Ploinky-Worker) and pauses the local Qwen.

| Idea | Cost, expected gain, why |
| --- | --- |
| **1. Targeted rows for the top causes (c25)** | Cost: about 1 day (pattern pool and labels by local Qwen/DeepSeek as for c24, 2.5 h GPU, about 4 h evaluation). Gain: +0.5 to +1.5 normal text, +3 to +5 on 21+ words. Why: c24's targeted rows gave +1.1 normal text and +5.5 / +10.7 on 21-40 / 41+ words. Target coordination scope (lists with ellipsis, "but"/"and" between commands), subject choice across commas and asides, verbs inside long lists, layout labels inside sentences. |
| **2. Refit the combVSS chooser for c24** | Cost: half a day (judge c24's own fitting pool with local Qwen, CPU fit, official v3 read). First look at the 12 NLU messages that combVSS with c24 broke (1 h). Gain: combVSS with c24 above brainVSS alone by 0.5-1.5 normal text (c23: +2.3 on v3) and NLU back to 97%+. Why: the chooser was fitted on earlier verdicts only; with c24 the fit step found no pairs to judge. |
| **3. Half-data learning curve for c24** | Cost: one GPU run (2.5 h) and one evaluation (about 4 h). Gain: no direct gain; it says whether more targeted data still pays (if half the rows give most of the gain, ideas 1 and 5 drop; if not, they rise). |
| **4. 2-3 readings where the beam is unsure** | Cost: half a day (one v4 run with `readings: 3`, Qwen judges the extra circuits). Gain: measurable uncertainty (owner rule: success if one reading is right); the best beam candidate is right far more often than the first reading (c9 dev 83.0% against 67.8%). |
| **5. Word category in long sentences** | Cost: 1 day (rows where a common verb sits inside a long list or after a comma; abbreviations "i.e.", "e.g." as one input word, which needs a retrain). Gain: +0.3 to +1 normal text; 43 of 240 long failures. Measured before: reader units alone gave +3 occurrences (noise) without retrain ([short cuts](../../eval-results/2026-12-06-short-cuts-abbr/README.md)). |
| **6. Size reduction** | Cost: half a day plus a parity check on the 1,120 speed texts. Gain: size only. c24 stores 28 MB of 32-bit numbers (7.0 M) and 19 MB of 16-bit (9.5 M); 16-bit storage for the rest gives about 35 MB, 8-bit about 25 MB, if parity holds. |
| **7. Speed: fused `E1.core` at reading time** | Cost: 1-2 days. Gain: 3-5x per model call (654 ms towards 150-200 ms), same circuits up to float rounding ([speed](../../eval-results/2026-12-06-speed/README.md)). |
| **8. Branched close atoms with a refitted selector** | Cost: half a day (refit on branched pools) and 1.65x decode time. Gain: at most +0.5; tie with positive sign so far (70 texts changed, +1 / +1) ([noise revisit](../../eval-results/2026-12-06-noise-revisit/README.md)). |
| **9. Long-text cutter (cut-then-read)** | Cost: 2-3 days (cut head of the syntacticSegmenter or the tiny cutter, join fixes for lists and jointless noun phrases). Gain: low now: cut errors are 2 of 240, and reading clause by clause gave net +2 of 373 ([long texts](long-texts.md)). Keep for texts far above 40 words. |
| **10. A larger long-piece sample per run** | Cost: 1 h (score the 21+ word pieces of all v4 runs together, or a fixed eval-only long set). Gain: measurement only: one 10% draw has 81 long pieces, too few to see 2-point changes. |

Already in: long-piece cuts at quotes, brackets, colons and line breaks; short cuts at brackets and bracketed lines;
the pretrained syntacticSegmenter as word-role channel (c22); targeted rows (c24).

## Where to read more

| Page | What it holds |
| --- | --- |
| [The plan](plan.md) | the steps toward 95% since 2026-12-05 and the failure causes of the short pieces |
| [The models](models.md) | every brainVSS model and its numbers |
| [Long texts](long-texts.md) | cut-then-read and the long-piece cuts |
| `improvements-ideas.md` (repository root) | the living plan journal |

---

Up: [brainVSS](README.md)
