[Home](../../README.md) › [Semantic-goal layer](../../semantic-goal/README.md) › Hint heads from human labels

# Hint heads trained on the human labels of the public corpora (2026-12-08)

**Question.** The [train-data audit](../2026-12-08-train-data-audit/README.md) found about half of the goal labels in
`semantic-goal/train` wrong, while its reference labels are mostly right. The new layer
`webmeet-dataset/corpus-annotations/` holds 1.07 million human-annotated training turns (dialogue acts, intents,
coreference). If the hint heads of syntacticSegmenter learn from those labels, are they better than h4?
A second part (requested during the run) trains a separate head that says whether a noun stands for a person, an animal,
a group or a thing. Kind: Reference.

**Answer in short.**

- **No variant clearly beats h4 on h4's own held-out pieces, so no `hints/h6-*` was saved and nothing was switched on.**
  The best on those pieces: references 71.6% with H-mix against 70.6% for h4 (3 more right of 313: noise); acts
  71.2% with H-mixall against 75.2% (worse).
- **On the held-out rows of the corpora the new heads are far better than h4:** references 69.0-69.7% against 52.5%
  (antecedent in the piece 50% against 33%; "outside the piece" 91-92% against 75%), acts 86-87% against 63%,
  the rarer act types (answer, agreement, correction, ...) 65-68% against 18%. Part of the act gain is the convention
  of the labels (which word carries the type, see Limits), not only the human labels.
- **Why they lose on h4's pieces:** the corpora give one act type per turn, put on its main word; h4's labels put a type
  on every goal wire's word, most of them `info` (inner things) or types the corpora never have (constraint, profile,
  preference). A head trained without semantic-goal acts never predicts those (H-human and H-mix: 30-31% on h4's act
  words). Adding the semantic-goal acts back (H-mixall) recovers most, but stays 4 points below h4.
- **Noun kind head (separate file, not wired):** on held-out GUM, GAP and LitBank mentions, 88.6% over the four kinds;
  person vs not person 83.4% on common nouns, 93.3% on names. On the gold antecedent nouns of the 1,751 hard pronoun
  decisions (453 that are nouns with a he/she or it pronoun), the head is right about person / not person in 84.4% of
  common nouns, where the rules' current person signs are right in 69.1%; of 88 gold persons with no person sign in the
  rules, the head says person for 68.

## Terms used here

| Term | Meaning |
| --- | --- |
| Hint heads | The small layer (0.76 MB) on the frozen syntacticSegmenter trunk that gives per word: act type, where a pronoun points (`ref`), person or group ([h4](../2026-12-08-segmenter-hints-h4/README.md)) |
| h4 | The current hint heads, trained on 11,458 pieces from `semantic-goal/train` |
| h4's held-out pieces | The 1,336 pieces of h4's data file with split `eval` (10% of the source ids); the same pieces for every row of the tables |
| Corpus eval | Pieces from `corpus-annotations/eval/` (official test splits, never trained on): references of GUM, GAP, SMCalFlow, PRESTO, TreeDST; acts of a draw of at most 400 one-goal turns per source |
| Rarer act types | Every type other than info, query, task |
| ref in piece / outside / none | The antecedent is a word of the same piece; it is not in the piece (earlier sentence or turn); the pronoun refers to nothing ("it" in "may it please the court") |

## Data (`strategies/syntactic-segmenter/hints-data-corpus.mjs`)

Labels in the same piece format as `hints-data.mjs` (whose functions are imported, not changed).

| Head | How the label is made |
| --- | --- |
| act | Only turns with **one** goal type that are **one** piece. The type goes on the word the turn's goal stands for, found in the **syntax reading** of the text: an answer or greeting word from a closed list for agreement/disagreement/acknowledgement/expressive ("yes", "no", "okay", "thanks"); "mean"/"meant" for a correction; otherwise the interrogative clause before the imperative one before a declarative one with a wish verb ("want", "like", "need": its "to" clause is taken, "I need to post" -> post) before another declarative clause before a fragment; in that clause the verb, or for "be" the head of its complement or subject ("what is the best receiver" -> receiver). Several clauses of the same rank, or no reading: no label |
| ref | `refs` entries whose word is a third-person pronoun or a pointing word said alone. `same` with offsets in the piece -> the antecedent's head word (the named antecedent when the nearest one is a pronoun); antecedent in another piece -> outside; `outside` -> outside; GAP "neither" and WinoGrande blanks left out; a person pronoun chosen by `word_by` (SMCalFlow, TreeDST guesses) after a capitalised word of the piece left out ("Cora and her boss"). "none" only from GUM (every mention is marked there): an "it" that is no mention or a lone new mention |
| person | At pronouns only: speaker, addressee, third, group |

**Syntax readings.** The readings of the syntax layer's training messages (`syntax/train/general/`, many imported from
the same corpora, matched by normalised text): 373,342 of 399,603 one-goal one-piece training texts (93.4%) have one.
The eval texts are not training messages: 2,667 of them were read by brainVSS on the CPU (greedy, beam 1; 12 without a
reading).

**Caps.** At most 20,000 pieces a source (pieces with a reference label first), MultiWOZ 5,000 (its user acts were
written by heuristics). Taskmaster (no acts) and WinoGrande (blanks) give nothing. Left out: 55,226 rows and 24,863
pieces whose text is held out (every eval folder, near duplicates of eval texts) and h4's held-out pieces.

| Source | One-goal one-piece turns | With a reading | Pieces with labels | Written |
| --- | ---: | ---: | ---: | ---: |
| SGD | 97,063 | 93,901 | 76,166 | 20,000 |
| TOPv2 | 131,807 | 122,946 | 112,612 | 20,000 |
| TreeDST | 104,835 | 100,241 | 85,670 | 20,000 (5,451 refs) |
| SMCalFlow | 77,532 | 69,592 | 62,629 | 20,000 (2,076 refs) |
| PRESTO | 30,442 | 27,350 | 23,109 | 20,000 |
| 2019 multilingual | 33,053 | 31,111 | 28,028 | 20,000 |
| CLINC150 | 17,738 | 16,187 | 14,900 | 14,900 |
| SNIPS (both) | 13,787 | 12,449 | 11,953 | 11,953 |
| MultiWOZ | 15,370 | 14,664 | 12,003 | 5,000 |
| NLU++ | 1,783 | 1,624 | 1,500 | 1,500 |
| LitBank / GAP / GUM | (refs only) | | 4,224 / 2,068 / 901 | all (8,781 / 2,068 / 1,314 refs) |
| **All** | | | | **160,546 pieces** |

Labels written: act 150,270 (task 61,384, query 60,089, answer 13,624, agreement 7,469, correction 3,868,
expressive 3,033, disagreement 760, opinion 34, acknowledgement 9); ref 19,737 (in piece 6,378, outside 13,324,
none 35); person 142,620 (at pronouns). h4 had 38,292 act words and 3,183 ref labels.

**Hand check** (random draw, read by me): act words 37 of 40 sensible (wrong: "Next **task** set up a reminder",
"what is the **third**" typed agreement by the source mapping, one doubtful). References 26 of 30 right; the 4 wrong
are all TreeDST/SMCalFlow `word_by` "it" labelled outside while the thing is named earlier in the same piece
("Create a calendar event at 2 PM and remind me about it", "change it to Thursday"): a known noise class, not filtered.

## Variants and training

Same recipe as h4 (1 own layer, frozen trunk `combvss-current`, tokens 1024, lr 1e-3, CPU, 6 threads), but **15 epochs**
instead of 40: the data is 14 times larger, so 15 epochs are about 3.5 times h4's optimiser steps (20,685-23,055 against
6,200). 21-39 minutes each on the loaded CPU. Parity: 300 of 300 channels bit-identical for each variant.

| Variant | Training pieces |
| --- | --- |
| H-human | the 160,546 corpus pieces only |
| H-mix | corpus + h4's training pieces with their act labels removed (references and person kept) |
| H-mixall | corpus + h4's training pieces as they are (extra variant: shows what the semantic-goal acts add) |

## Results

**(i) h4's 1,336 held-out pieces** (semantic-goal labels: the act labels there are the noisy ones of the audit).

| Heads | act (3,942 words) | info/query/task | rarer types | ref (313) | in piece (102) | none (20) | outside (191) | person |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| h4 | **75.2%** | **78.8%** | **47.0%** | 70.6% | **48 (47.1%)** | 4 | 169 (88.5%) | **95.5%** |
| H-human | 30.1% | 32.5% | 10.8% | 67.1% | 31 (30.4%) | 1 | **178 (93.2%)** | 65.6% |
| H-mix | 31.4% | 33.9% | 10.8% | **71.6%** | 45 (44.1%) | **5** | 174 (91.1%) | **95.5%** |
| H-mixall | 71.2% | 74.4% | 45.4% | 69.0% | 38 (37.3%) | 3 | 175 (91.6%) | 95.0% |

H-human never predicts `info` (1,385 of the held-out act words) nor constraint, profile, preference ...: none of them is
in the corpora. Its person head learned only pronouns (65.6%: h4 labels person at nouns too).

**(ii) Corpus eval** (4,706 pieces; act labels made by the same rule as the training labels).

| Heads | act (2,708) | info/query/task | rarer (526) | ref (2,060) | in piece (1,101) | outside (957) | person |
| --- | --- | --- | --- | --- | --- | --- | --- |
| h4 | 62.9% | 73.7% | 17.9% | 52.5% | 366 (33.2%) | 715 (74.7%) | 98.7% |
| H-human | 87.2% | **92.2%** | 66.5% | **69.7%** | **556 (50.5%)** | **879 (91.8%)** | **99.8%** |
| H-mix | **87.4%** | 91.9% | **68.4%** | 69.0% | 547 (49.7%) | 874 (91.3%) | 99.7% |
| H-mixall | 85.9% | 90.8% | 65.4% | 68.1% | 543 (49.3%) | 860 (89.9%) | 99.7% |

"none" has only 2 eval labels (GUM); not reported.

| Per source (right / labelled) | h4 | H-human | H-mix | H-mixall |
| --- | --- | --- | --- | --- |
| GUM ref (154) | 54.5% | 63.0% | **64.9%** | 61.7% |
| GUM ref in piece (86) | 33.7% | 46.5% | **50.0%** | 45.3% |
| GAP ref (1,683) | 46.8% | **66.3%** | 65.3% | 64.6% |
| GAP ref in piece (1,004) | 32.5% | **50.3%** | 49.1% | 49.1% |
| SMCalFlow ref (184) | 94.0% | 99.5% | 99.5% | 98.9% |
| SGD act (346) / rarer (223) | 26.9% / 14.8% | 74.6% / 69.5% | **75.1% / 69.5%** | 72.0% / 67.7% |
| TOPv2 act (605) | 78.5% | **95.2%** | 94.4% | 94.0% |
| CLINC150 act (285) | 61.4% | 83.2% | **83.5%** | 81.8% |
| SMCalFlow act (372) / rarer (84) | 66.4% / 22.6% | 82.5% / **69.0%** | **83.3%** / 66.7% | 80.1% / 59.5% |
| TreeDST act (261) | 48.3% | 69.7% | **73.2%** | **73.2%** |
| PRESTO act (377) | 63.1% | **94.4%** | 93.4% | 92.0% |

## Reading

- The reference part learned from the coreference corpora transfers to h4's semantic-goal pieces about as well as h4's
  own labels (71.6% H-mix against 70.6%, a 3-pronoun difference) and is much better on the corpora's own text
  (GAP, GUM: +10 to +20 points). The "outside" answers improve on both sets; the "in piece" answers improve on the
  corpora and fall on h4's pieces when the semantic-goal references are left out (H-human 30% against 47%).
- The act part trained on the corpora learns the corpora's types well, but h4's held-out act labels follow the
  semantic-goal convention (types on every goal wire, `info` everywhere), which the corpora cannot teach. Whether the
  corpus acts are better **for the rules** cannot be read from h4's held-out labels (half of those goals are wrong by
  the audit); it needs the rules-level measurement.
- Candidate for the rules-level measurement (fresh pool, DeepSeek judge, after the h5 work): **H-mix** for its
  reference part (`local-data/soplang-nlu/syntactic-segmenter/hints/h6-data/run-mix/hints.pt`), possibly with h4's act
  part. Not saved as `h6-*`: it does not clearly beat h4 on the held-out pieces.

## Limits

- The corpus act labels are tied to one word by a rule of mine on the syntax reading, and the corpus eval uses the same
  rule: the corpus-eval act numbers measure agreement with the human type at that word, including the convention.
- The eval readings come from brainVSS greedy, the training readings from the syntax layer's accepted readings
  (different readers).
- 15 epochs instead of 40 (see Variants); one seed each.
- "none" (no referent) has 35 training and 2 eval labels from the corpora: the head learns it almost only from h4's data.

## Part 2: noun kind head (person / animal / group / thing)

**Why.** The [pronoun filters](../2026-12-08-ref-filters/README.md) need a learned person sign for nouns ("actress",
"gentleman" person; "meal", "story" not); rules may not name nouns.

**Data** (`hints-data-corpus.mjs nounkind`): the head word of every mention (pronouns and relative words left out).
GUM entity types (person -> person, animal -> animal, organization -> group, the rest -> thing); LitBank (PER -> person,
ORG -> group, FAC/GPE/LOC/VEH -> thing; LitBank marks only those six types); GAP's two candidate names -> person. Chain
check: a mention whose chain in the document holds he/she/who but whose type is no person, or a person whose chain holds
only it/which, gives no label (72 dropped). Held out: GUM eval, GAP eval and every 10th LitBank document (by hash).

| Split | Pieces | person | animal | group | thing |
| --- | ---: | ---: | ---: | ---: | ---: |
| train | 10,317 | 14,097 | 136 | 1,149 | 12,952 |
| held out | 2,827 | 4,615 | 0 | 146 | 1,416 |

**Model** (`strategies/syntactic-segmenter/nounkind.py`): the hint recipe (frozen trunk, 1 own layer, linear 4-way
head, class weights), 40 epochs, CPU, 13 minutes; **0.70 MB**, saved apart with the trunk SHA:
`local-data/soplang-nlu/syntactic-segmenter/nounkind/n1/nounkind.pt` (n2: same with 8 epochs, about the same, kept
for comparison). Not wired into the rules.

| Held out (6,177 labelled words) | n1 |
| --- | --- |
| all four kinds | 88.6% |
| person (4,615) | 93.2% |
| thing (1,416) | 79.9% |
| group (146) | 28.8% (mostly called thing) |
| animal | no held-out label (136 training labels) |
| common nouns (1,707): four kinds / person vs not | 79.6% / **83.4%** |
| names (4,470): four kinds / person vs not | 92.1% / 93.3% |
| GAP / GUM / LitBank | 96.9% / 73.7% / 79.3% |

**On the hard pronoun decisions** (`local-data/soplang-nlu/semantic-goal/ref-filters/before.jsonl`, batches
b0001-b0004 = the 1,751 decisions): the gold antecedent of each decision whose pronoun is he/she (-> person) or
it/its/itself (-> no person) and whose gold is a noun or name, taken from the full mention list (also mentions a filter
removed): 453. The head is read at the gold word (the occurrence of the label's last word nearest the recorded
index: the recorded index differs from the word in 27% of them). "Rules sign" = any of the candidate's person signs
(`personLike`, `personHint`, `personEvidence`, a name, kind person).

| Gold antecedents (453) | Head (p(person) > 0.5) | Rules sign |
| --- | --- | --- |
| common nouns (307) | **84.4%** | 69.1% |
| names (146) | 76.7% | **82.9%** |
| gold person with no rules sign (88): head says person | 68 (77.3%) | - |
| gold no person with no rules sign (189): head says no person | 164 (86.8%) | - |
| rules sign or head says person, common nouns | 83.1% | |

Wrong examples of the head: "Tim Robins", "Jing", "Scarecrow", "Silver" (names read as things), "manager", "speaker",
"user" (person nouns read as things in their sentence), film and place names read as persons ("Saw III", "Gemini Man",
"Estonia"). Suggested use: as a sign for common nouns only (where it beats the rules' signs), with names left to the
rules.

## Files

| File | What |
| --- | --- |
| `strategies/syntactic-segmenter/hints-data-corpus.mjs` | Builder: `train`, `eval-texts`, `read` (brainVSS greedy), `eval`, `nounkind` |
| `strategies/syntactic-segmenter/hints-mix.py` | Variant data files (h4's held-out pieces kept) |
| `strategies/syntactic-segmenter/hints-measure-by-source.py` | Per-source accuracy |
| `strategies/syntactic-segmenter/nounkind.py` | Noun kind head: train, measure, decisions |
| `local-data/soplang-nlu/syntactic-segmenter/hints/h6-data/` | Data, stats, `run.sh`, `run-{human,mix,mixall}/` (heads, logs, measures), `by-source-corpus-eval.json` |
| `local-data/soplang-nlu/syntactic-segmenter/nounkind/` | Data, stats, `n1/`, `n2/` (heads, measures, decision checks) |
