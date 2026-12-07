# Bulk labelling of syntax/train/general (2026-11-29)

The owner decided on 2026-11-29 to keep all the new messages imported into `webmeet-dataset/syntax/train/general/` and
label them. Most labels come from the current readers. Where the readers are doubtful, Codex labels instead.
`nlu/` (held out) and `legacy/` are never read. Messages are found by text.

## Summary

| Question | Answer |
| --- | --- |
| Population | 937,166 messages of `syntax/train/general/` without a label: the ~872k imported today (taskmaster 307,010, sgd 147,972, topv2 134,829, treedst 93,430, smcalflow 81,555, multiwoz 56,960, presto 47,729, mistral 18,331, magicbrush 7,147, nlupp 2,602, fb 1,657, ...) and ~65k older unlabelled general rows (clinc150, sgd, snips, glm rests) |
| Readers | spaCy (writer at `3f13f69`, unchanged since; CPU, 2 workers, ~11 msg/s) and rVSS a19b (beam 4, CPU, 2 workers, ~13-15 msg/s, station posteriors per chunk) |
| Verifier | ModernBERT `$SOP_NLU_LOCAL_DATA/verifier/models/final` on the GPU (`tools/gpu-run.sh`), ~550 circuits/s |
| Agreement | spaCy and rVSS write the same core for 49.6% of the messages (webmeet: 64.5%) |
| Calibration | 1,587 spaCy circuits of a stratified sample, and 475 rVSS circuits where the two differ, judged by Codex (full mode) |
| spaCy circuits right | all 79.2% (77.3%-81.1%); agree 91.6% (90.1%-93.0%); disagree 67.0% (63.5%-70.3%) |
| Rule (owner: option b) | spaCy and rVSS agree and the score reaches the corpus threshold (`rule.json`): ~149k messages, estimated right 98.2%, one-sided 95% lower bound 97.1% |
| Fresh check | 400 random auto-labels judged by Codex: 383 accepted, 95.8% (93.4%-97.4%), lower bound 93.8%; sgd 182/195 failed, so its threshold was raised from 0.9 to 0.995 (237/243 = 97.5% of the sample then pass) and 17,281 sgd auto-labels under it were taken back for Codex (`fresh-check/`) |
| End state (2026-11-30) | all 937,166 messages labelled: Codex judge 241,097 / written 123,004 / codex-written 41,331, rule b 87,422, provisional pick 444,312 (`steps.md`) |
| The rest | Codex, one pass, no self-check: `judge-batch --mode full` (accept or correct) where spaCy's circuit is ready; `write-batch` (Codex writes the circuit, only valid ones kept) for messages the readers have not reached; steps of at most 50,000 rows |

## Pipeline

| Step | Code (`tests/benchmark/syntax/bulk/`) | Data (`$SOP_NLU_LOCAL_DATA/bulk-general/`) |
| --- | --- | --- |
| Population and reading order | `population.mjs`: random rank per message (sha256 of seed and text); chunk 00 is the first 1,000 of every corpus, then the rest by rank in chunks of 25,000 | `population.jsonl`, `spacy-messages.jsonl`, `rvss/inputs-XX.jsonl` |
| spaCy | `spacy-run.sh` (`strategies/rvss/data/run-spacy.mjs`, code snapshot `spacy-3f13f69`; 63,088 earlier circuits of the same writer reused) | `spacy-run/run.jsonl` |
| rVSS | `decode-chunks.sh` (`strategies/rvss/model/decode.py`, station posteriors from `strategies/rvss/data/stations.mjs`) | `rvss/outputs-XX.jsonl` |
| Join and score | `join.mjs circuits`, `score-chunks.sh`, `join.mjs scores`; `drive.sh` runs them every 10 minutes | `chunks/messages-XX.jsonl` |
| Calibration | `sample.mjs`, Codex `judge-batch.mjs --mode full --rows 150`, `calibrate.py` | `calibration/` here |
| Rule and labels | `route.mjs route` (auto or Codex per message), `route.mjs apply` (labels, provenance) | `routed/` |
| Codex | `codex-step.mjs` (judge rows, lowest score first), `write-step.mjs` (unread messages, from the end of the reading order), `codex-run.sh`, `publish-opus.mjs --keep-judged`, `publish-written.mjs` | `codex/step-NN/`, `codex/write-NN/` |
| Fresh check | `fresh-check.mjs`: 400 random auto-labelled messages, stratified by corpus, judged by Codex | `fresh-check/` here |

## Calibration

Strata: corpus x agree x score bin of spaCy's circuit. Agreeing messages use the bins 0, 0.9, 0.97, 0.99, 0.995 and
0.998; disagreeing messages use 0, 0.9 and 0.99. The candidates are chunk 00, which is a simple random sample of every
corpus. Every corpus gets a share that grows with the square root of its size (at least 40 rows). Inside a corpus,
70% of the share goes to the agreeing cells and 30% to the disagreeing ones. Cell sizes are estimated from the messages
read so far (`calibration/calibration.md`).

Estimator: cells hold 4-30 judged rows. An independent Jeffreys prior per cell pulls each small cell towards 50%,
so any union of many cells looks far worse than its rows say. The first report used that estimator and said no rule
reached 98% (agree and score >= 0.99: 95.0%). The estimator used now is an empirical-Bayes prior: each cell starts from
the pooled share of its agree x score bin over all corpora, with the weight of 20 judged rows. With a weight of 10 or 40
the results move by at most 0.2 points.

| Rule | Labels without a judge (est.) | Judged | Estimated right (95%) | One-sided 95% lower bound |
| --- | --- | --- | --- | --- |
| agree, score >= 0.9 | 362,630 | 947 | 96.1% (94.8%-97.2%) | 95.1% |
| agree, score >= 0.99 | 126,383 | 498 | 97.5% (96.3%-98.4%) | 96.5% |
| agree, score >= 0.995 | 73,075 | 312 | 98.8% (97.8%-99.5%) | 98.0% |
| option b: 32 agreeing cells chosen greedily (see `rule.json`) | 148,972 | 416 | 98.2% | 97.1% |

Where the two readers differ, Codex accepted rVSS's circuit for 222 of 475 messages and spaCy's for 336. Only rVSS was
right for 40 messages, only spaCy for 154, and neither for 99.

## Fresh check and the clock-time convention

Of the 17 rejected auto-labels of the fresh check, 8 are clock times: in '5 PM', '6:30 am' and '2 o'clock' both readers
make 'PM', 'am' or "o'clock" the head of the nominal, while the judges' rules make the hour the head. These circuits
score high, so no threshold removes them. They are left for the second phase of cleaning (owner 2026-11-29: noise is
accepted now). A routing rule naming those words would break the rule that word lists name only function words.

## Codex steps

`steps.md` (per step: rows, accepted, corrected, Codex time) and `$SOP_NLU_LOCAL_DATA/bulk-general/codex/supervise.log`; `supervise.sh` ran them from step 02 on, with provisional picks (`pick.mjs`) from 2026-11-30.
