# hmm-rules on the official sample, and a retraining trial (2026-11-30)

Two questions about the old reader hmm-rules (`strategies/hmm-rules`: a hidden Markov model learned from raw text
with no labels, plus hand-written rules; Node.js only):

1. How does it score on the sample of the last official benchmark run, next to the other readers? The numbers are in
   the run itself: [2026-11-30-official-1](../2026-11-30-official-1/README.md), reader `hmm-rules`, sample part only.
2. Should its model be retrained, or does it not matter? This folder holds the trial.

Nothing here changed `strategies/hmm-rules/model/model.json`. The retrained model is not part of the official run
and was not read by a judge.

## hmm-rules as it is, on the 1,600 sample messages

GOAL is the share of messages with an acceptable reading. L9: the circuit equals a variant of the label. L10: the
judge (Codex Sol, `gpt-6.2-sol`) accepted it in this run and it differs from every variant. L8: accepted by an
earlier verdict.

| Reader | GOAL | L9 | L10 | L8 | Rejected | No circuit | Waiting |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| spacy | 86.8% | 787 | 0 | 602 | 211 | 0 | 0 |
| rvss | 73.8% | 678 | 0 | 502 | 412 | 8 | 0 |
| brainvss | 60.5% | 572 | 167 | 229 | 597 | 35 | 0 |
| hmm-rules | 56.3% | 524 | 271 | 106 | 696 | 0 | 3 |
| spacy+hmm-rules | 89.8% | 893 | 171 | 372 | 162 | 0 | 2 |
| rvss+hmm-rules | 78.4% | 806 | 184 | 264 | 344 | 0 | 2 |

| Measure | Value |
| --- | --- |
| Time per message, hmm-rules | median 0.62 ms and 0.65 ms in two runs, 90% under 1.8 ms, longest 24 to 28 ms (Node.js, one CPU core; model load 0.1 s) |
| Messages only hmm-rules reads acceptably (spaCy, rVSS and brainVSS all not) | 15 |
| Messages hmm-rules reads acceptably and both spaCy and rVSS do not | 17 |
| Messages no one of the four reads acceptably | 129 |
| Messages all four read acceptably | 689 |
| hmm-rules circuits equal to spaCy's, rVSS's, brainVSS's | 510, 493, 483 |
| Circuits sent to Codex for hmm-rules | 884; 881 judged (251 accepted, 630 rejected), 3 with no valid verdict after two tries (they wait) |

Per source and the examples: `hmm-rules-compare.json` (made by `hmm-rules-compare.mjs`). The output file was made by
`hmm-rules-read.mjs` (`hmm-rules-outputs.summary.json`).

## Words the model does not know

The model in the repository was learned from the text of the WebMeet messages only (183,497 messages; vocabulary:
the words seen at least 3 times, 9,057 words plus 16 classes for unseen words). The sample is from other domains
(banking, assistants, charts, image editing). Words are counted as the reader tokenises and looks them up
(`unknown-words.mjs`); punctuation, numbers, dates, clock times and codes are not counted as words.

| Words of the sample (13,632) | Model as it is | Retrained model |
| --- | ---: | ---: |
| In the vocabulary | 88.2% | 98.8% |
| Read as a known word they are a form of | 1.3% | 0.1% |
| Unknown (read only through a class for unseen words) | 10.5% (1,429) | 1.1% (147) |
| Distinct words unknown | 921 of 2,445 (37.7%) | 106 of 2,445 (4.3%) |
| Messages with at least one unknown word | 905 of 1,600 (56.6%) | 133 of 1,600 (8.3%) |

The most frequent unknown words of the model as it is: alarm, attribute, song, movie, cash, Uber, tweet, movies, buy,
visualize, x-axis, pm, music (`unknown-words-as-is.json`).

## The retraining trial

`train.mjs` reads four fixed folders of a dataset and pools their distinct texts, so it can be pointed at other
text with `--dataset` and no code change. `make-corpus.mjs` wrote the `text` column of
`webmeet-dataset/syntax/train/` (the four WebMeet tabs and `general/`; `nlu/` is never read) into such a folder:
1,125,891 distinct texts (`corpus.json`). No text of the sample is among them.

| Item | Value |
| --- | --- |
| Command | `node --max-old-space-size=8000 strategies/hmm-rules/train.mjs --dataset $SOP_NLU_LOCAL_DATA/hmm-rules/corpus-syntactic --out $SOP_NLU_LOCAL_DATA/hmm-rules/model-syntactic-full/model.json` |
| Training text | 1,125,891 messages, 13.4 million tokens (all of it, no subset) |
| Time and memory | 16 minutes, 6.0 GB at the peak, one CPU process, no GPU |
| Model | 32,011 symbols, 10.0 MB (the model in the repository: 9,073 symbols, 3.3 MB); kept locally in `$SOP_NLU_LOCAL_DATA/hmm-rules/model-syntactic-full/model.json`, not in git |
| Time per message | median 0.34 ms |

Compared on the same 1,600 messages with no judge (`compare-models.mjs`, `known-levels.mjs`):

| Measure | Model as it is | Retrained model |
| --- | ---: | ---: |
| Circuits equal to a label variant (L9) | 524 (32.8%) | 599 (37.4%) |
| L9 only with this model | 82 | 157 |
| Accepted by a verdict already in the run (not L9) | 377 | 249 |
| Rejected by a verdict already in the run | 696 | 168 |
| Never judged | 3 | 584 |

828 of the 1,600 circuits changed; 772 stayed the same. L9 rises in every source except smcalflow (69 and 69).

What this says: retraining matters. It gives 75 more exact matches with the labels (+14%) and changes half of the
circuits. It does not give GOAL for the retrained model: 584 of its circuits were never read by a judge, so its GOAL
is between 53.0% (848 accepted so far) and 89.5%; a judge pass over those 584 rows would settle it
(`outputs-syntactic-full.jsonl` is the output to judge).

## A defect found in the training code

The first training run stopped after 16 minutes with `TypeError: function is not iterable` in
`strategies/hmm-rules/src/habits.mjs` line 253 (`learnIng`): `kinds[verb.word] ?? [0, 0, 0]` reads a plain object,
and for the word "constructor" JavaScript returns the object's built-in `constructor` function. One text of
`general/long-texts` holds that word ("… you just call constructor and call the load thing …"). The code was not
changed: `make-corpus.mjs --without-word constructor` leaves that one text out
(`train-syntactic-full.failed-constructor.log`, `train-syntactic-full.log`). The fix in the code would be a lookup of
own keys only (`Object.hasOwn`), there and in the other word-keyed objects of the model.

## Files

| File | What |
| --- | --- |
| `hmm-rules-read.mjs`, `hmm-rules-outputs.summary.json` | runs hmm-rules on the sample messages; counts and times of the run with the model as it is |
| `hmm-rules-compare.mjs`, `hmm-rules-compare.json` | hmm-rules against the other three readers, per message |
| `make-corpus.mjs`, `corpus.json` | the training text and its counts per source |
| `train-syntactic-full.log`, `train-syntactic-full.failed-constructor.log` | the training run and the failed first run |
| `outputs-syntactic-full.jsonl`, `outputs-syntactic-full.summary.json` | the retrained model's circuits on the 1,600 messages |
| `unknown-words.mjs`, `unknown-words-as-is.json`, `unknown-words-syntactic-full.json` | the unknown-word counts |
| `compare-models.mjs`, `compare-as-is-vs-syntactic-full.json` | L9 of both models and the circuits that changed |
| `known-levels.mjs`, `known-levels.jsonl` | both models against the verdicts already known |

The scripts were run from `$SOP_NLU_LOCAL_DATA` (the official run's work folder and `$SOP_NLU_LOCAL_DATA/hmm-rules/`) and name
those paths.
