# spaCy rules 93–101 on the official sample

The CPU reader accepted **1,443 of 1,600 messages (90.2% GOAL)** on the November 30 official sample. The published spaCy reader accepted 1,389 (86.8%). All 54 changes in acceptance were gains. Rule 92 at the start of this experiment already accepted 1,420. The nine new rules added 23. These results measure repairs developed with access to this fixed sample. [Official reader rows](../../2026-11-30-official-1/README.md#fresh-10-of-nlu)

## The 211 original rejections

Each record in the ledger contains the official message ID and text, the rejected spaCy reading, the pre-run primary SOP, the historical judge grade and note, the primary diagnosis, the construction and the final grade. All 211 primary references passed syntax validation. The original grades were 92 L1, 4 L2, 104 L3, 7 L5 and 4 L6. Every message had a circuit. Per-message ledger (`$SOP_NLU_RUNS/2026-11-30-spacy-errors/r101/rejections.jsonl`)

| Primary diagnosis | Original failures | Recovered through rule 101 | Still rejected |
| --- | ---: | ---: | ---: |
| Parser error | 142 | 33 | 109 |
| Writer gap | 53 | 21 | 32 |
| Reader-input error | 10 | 0 | 10 |
| Label/judge dispute | 6 | 0 | 6 |
| **Total** | **211** | **54** | **157** |

The classification follows the particular error cited by the judge. For example, the parser tagged *play* as a compound noun in “play lady by kenny roger”. In “Tell me how to cancel a transfer”, it already attached *how* to *cancel*, and the writer moved it to *Tell*. “Which grocery stores have I mad a list with” has a spelling error that changes the apparent verb. In “Let Mary know”, the historic judge required *Mary* as an explicit complement of *Let* as well as the subject of *know*. The current whole-clause convention permits the original reading. The ledger retains the official verdict in each dispute. [Judging conventions](../../../../tests/benchmark/syntax/rules.md)

The most frequent constructions were speech repairs and hesitations (26), command verbs read as nominals (20), compound nominals (20), clause boundaries or coordination scope (19), numbers, times and literals (18), and joined commands (17). The parser-error count identifies the origin of the error. For many unresolved bare compounds and commands the parse gives little evidence to distinguish the two. The comparison with the c5 study and the training-convention audit informed the WH, relative-clause and shared-subject diagnoses. [Construction inventory](../README.md#the-kinds-of-error) · C5 audit (`$SOP_NLU_LOCAL_DATA/brainvss/analysis-c5-2026-12-02.md`) · [Training conventions](../../../history/conventions-2026-12-03-report.md)

## Rule checks

The official column gives newly accepted messages over the immediately preceding writer. Each step preserved all previous official acceptances. The training columns count exact matches to a saved SOP variant on 2,000 syntactic training messages. The two sets have zero texts in common. Training set (`$SOP_NLU_RUNS/2026-11-30-spacy-errors/devset.jsonl`) · Replay and comparison tool (`$SOP_NLU_RUNS/2026-11-30-spacy-errors/measure.mjs`)

| Rule | Example and change | Official gains | Training gained | Training lost |
| --- | --- | ---: | ---: | ---: |
| 93 | “I want to play Roblox I mean Cuphead” gives the replacement to *mean*. | 4 | 1 | 1 |
| 94 | “and group by attribute name” recovers a command tagged as a singular noun, using the governed *by* phrase and existing training counts. | 2 | 0 | 0 |
| 95 | “today is which date” gives the independent copula interrogative form with a WH complement in place. | 4 | 0 | 0 |
| 96 | “let’s add a drawing” recovers imperative *let*, its contracted object and its infinitival complement. | 1 | 2 | 0 |
| 97 | “I am travelling … but really need” lets a finite predicate share the subject. Bare coordinated commands can also share imperative form. | 2 | 3 | 0 |
| 98 | “tweet complaint to samsung” recovers a transitive opener from its position and existing command-opening counts. | 4 | 0 | 0 |
| 99 | “What does Applewatch say my heart rate is?” gives the fronted complement to the embedded predicate. | 1 | 0 | 0 |
| 100 | “a wake up alarm” and “a new to do list” keep the attributive verb and particle inside the nominal. | 3 | 2 | 0 |
| 101 | “alexa remove dinner with mike” recognizes a bare proper name addressing the listener before an imperative with its own object. | 2 | 0 | 0 |
| **Total** | | **23** | **8** | **1** |

Training exact matches rose from 1,335 to 1,342. Rule 93 lost the old exact match for “Take a picture of my dogs, I mean cats.” It gives *cats* to *mean*. Fifteen other training circuits changed while remaining outside the saved variants. A trial rule for prepositions before *here/there* gained one training match and lost two, so it was dropped.

The standard spaCy and neural-syntax regression suite had the same outcomes after every rule as at rule 92. With the local transformer enabled, both endpoint revisions had 65 passes, 3 failures and 2 skips. The pre-existing failures were the two spaCy beam alternative-selection tests and the legacy spaCy-direct public adapter test. Two optional selector tests skipped because their dependencies were unavailable.

## Reading and judging

A single worker ran the public spaCy reader with the English transformer 3.8.0, with CUDA disabled, on the 1,600 texts in the locked sample. Its circuits matched the recorded greedy-and-beam parse replay byte for byte. The baseline replay also reproduced all 1,600 historical SOPs. The run used the saved official labels and the benchmark verdict memory. It did not access the live NLU tree. Sample (`$SOP_NLU_RUNS/2026-11-30-official-1/sample.json.gz`) · Reader output (`$SOP_NLU_RUNS/2026-11-30-official-1/readers/spacy-r101.sample.jsonl`)

The 11 remaining circuits were judged by `judge-batch.mjs` in full mode with `gpt-6.2-sol`. Seven passed and four were rejected. The final levels are 811 L9, 33 L10 and 599 L8, with 157 rejected, zero waiting and zero L0. A separate verdict on the one superseded rule-92 circuit completed the attribution between existing and new rules. The official report ran on a scratch copy, with a filesystem guard against the live NLU tree. Packet (`$SOP_NLU_RUNS/2026-11-30-official-1/judging/packet-73.jsonl`) · Verdicts (`$SOP_NLU_RUNS/2026-11-30-official-1/judging/verdicts-73.jsonl`) · [Rule-92 comparison verdict](r92-verdict.json)
