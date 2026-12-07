# qa-formaliser: syntax circuits from small questions to cheap models (2026-12-05)

The method is described in [strategies/qa-formaliser/README.md](../../../strategies/qa-formaliser/README.md). A model
answers four pointed questions: clauses, noun phrases, coordination and ties. Code assembles the circuit and checks
it.

This run measures three things on real text:

- how often one question alone gets the label's answer;
- how often the whole circuit equals the accepted label (exact core);
- how often the circuit is accepted (exact, or accepted by the judge).

Engines: DeepSeek Flash through Vibe (`vibe:deepseek-v4-1-flash-1017`), Gemini 4 Hydrogen low through agy
(`agy:gemini-4-hydrogen-low`), Qwen3 Coder Next through kiro-cli (`kiro:qwen3-coder-next`), and the local Qwen4-35B-A3B
(`local:qwen4-35b-a3b`; section below).

## Data

`dev-set.mjs` draws the rows from webmeet-dataset `syntax/train/general/real-segments/`. These are training texts: pieces
of real WildChat, oasst2 and GSM8K turns. No evaluation text is used. The draw takes only rows whose label a judge
accepted (`judge`, `judge-codex-written`, `judge-deepseek-written`); rows settled by agreement are left out. It is
fixed by a seed and stratified by length in words.

- `dev.jsonl`: 40 rows (10 per bucket), used to tune the questions.
- `measure.jsonl`: 100 rows (25 per bucket), used for the numbers below.

The questions were changed once (v2 to v3) after a look at about ten measure errors, so v3 is not fully blind on
these rows. The worked examples in the prompts are invented sentences.

**Read exact match with care.** The labels come from different writers: 33 measure rows hold spaCy's circuit, 63
Codex's and 4 rVSS's. They differ in conventions that the rules allow either way: where a relation starts (the
clause or the noun phrase), `$8` as one head or `$` as a dependent, `who`/`which`/`that` as a marker or as a noun
phrase, multi-word names whole or split. Two engines that agree with each other still differ from the label on 3-8%
of items (table below). spaCy's exact match is inflated: a third of the labels are its own circuits (100% there). It
falls to 24% on Codex's labels. brainVSS c14 was trained on the real-segment labels, which probably include many of
these rows.

## Each question alone (probe.mjs)

Each question was given the label's answers to the earlier questions. Its answer was compared with the label item by
item. Measure set, v3 questions; 99 of 100 rows can be expressed by the four answers.

| Question (items) | Gemini Hydrogen low | DeepSeek Flash | Both agree | Right when both agree |
| --- | ---: | ---: | ---: | ---: |
| clauses: verb, auxiliary, negation, form; parts with no verb; words said to the listener (504) | 93.5% | 90.7% | 94.0% | 95.1% |
| noun phrases: words and head (726) | 92.0% | 90.5% | 97.4% | 92.4% |
| coordination (71) | 95.8% | 87.3% | 90.1% | 96.9% |
| ties (1,606) | 96.6% | 93.0% | 94.5% | 97.6% |

v2 questions, same rows: Gemini 93.3 / 89.9 / 95.8 / 94.9%, DeepSeek 90.7 / 89.3 / 87.3 / 88.5%. The v3 changes are
three:

- a participle right after a noun is a clause;
- a linking word of several words ("such as", "due to") gives every word the same marker answer;
- "to" before a verb is always a marker.

Ties by kind (Gemini v2): a noun phrase after a marker, a member, a main clause and a subject were nearly always
right (99-100%). The weak kinds were the start of a marker (87%), a tie with no linking word (71% for noun phrases,
81% for clauses) and parts with no verb (85%). Most of these misses are choices the rules accept either way: the
start of a relation, or a time noun phrase as a complement or as a tie.

**Are the misses real errors?** I read 25 noun-phrase and 25 tie items where both engines gave the same answer and
the label gave another. About two thirds are label conventions or attachments the rules accept:

- `$15000` whole as head, against the majority convention of `$` as a dependent;
- multi-word heads of names;
- the start of a relation at the clause or at the noun phrase;
- "However" or "So" as a modifier or as a discourse word.

About a third are real errors:

- "such as" split (fixed in v3);
- "done" after "work" not made a clause (fixed in v3);
- "half as many egg rolls" not one noun phrase;
- "such that" and "in which" held as modifiers.

The true per-item accuracy of Gemini on v3 is therefore around 97-98%, not 99.9%. That is too low for long texts:
a text of 40 words has about 30 items, so even 98% per item leaves about half of such texts with one error.

## Whole circuits: exact core (measure, 100 rows)

| Reader | 1-10 | 11-20 | 21-40 | 41+ | all | label by spaCy (33) | label by Codex (63) |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| spaCy | 92% | 52% | 36% | 12% | 48% | 100% (its own) | 24% |
| brainVSS c14 | 64% | 20% | 24% | 4% | 28% | 48% | 16% |
| qa, Gemini, v2 | 56% | 56% | 36% | 12% | 40% | 48% | 35% |
| qa, Gemini, v3 | 56% | 52% | 36% | 12% | 39% | 52% | 33% |
| qa, DeepSeek, v2 | 44% | 44% | 20% | 12% | 30% | 36% | 27% |
| qa, DeepSeek, v3 | 56% | 32% | 24% | 12% | 31% | 42% | 22% |
| qa, vote Gemini + DeepSeek, v2 | 56% | 56% | 36% | 12% | 40% | 48% | 35% |

With two engines the vote always follows the first engine, so it equals Gemini. A vote needs a third engine.

Every circuit is valid (100 of 100 for every engine): code places every word.

Dev set, 40 rows, exact: Gemini v2 35%, v3 43%; DeepSeek v2 28%; Qwen3 Coder Next through kiro v2 8%; spaCy 48%;
brainVSS c14 25%.

## Whole circuits: accepted (exact, or accepted by the judge)

Circuits that match no label were judged once each by the judge that accepted the long-segment labels: DeepSeek
Flash, verdict mode of `judge-batch.mjs`, the rules of `tests/benchmark/syntax/rules.md` (`judge.mjs`; 300 circuits).

| Reader | 1-10 | 11-20 | 21-40 | 41+ | all |
| --- | ---: | ---: | ---: | ---: | ---: |
| spaCy | 92% | 92% | 76% | 40% | 75% |
| brainVSS c14 | 88% | 64% | 40% | 4% | 49% |
| qa, Gemini, v2 | 96% | 100% | 84% | 76% | 89% |
| qa, Gemini, v3 | 96% | 100% | 96% | 72% | **91%** |
| qa, DeepSeek, v2 | 96% | 92% | 56% | 56% | 75% |
| qa, DeepSeek, v3 | 100% | 68% | 72% | 52% | 73% |

**This judge is lenient.** In the long-label calibration it accepted 14 to 44 of 50 circuits that Codex rejected
(docs/results/2026-12-05-long-labels). I read 14 Gemini circuits from 11 to 40 words that DeepSeek accepted and that
differ from the label, and found 3 clear errors:

- "who knows" written as declarative;
- "done" held as a dependent;
- "such as" split, with "how dystopian" misread.

Discounting about 20% of the judge-accepted non-exact circuits gives roughly 80% accepted for Gemini v3 on this
measure set. That is still above spaCy's figure with the same judge (75%, itself inflated in the same way and by its
own labels). A strict judge (Codex) on a sample is the next check before the method writes labels.

## Strict judge (Claude)

To replace the lenient DeepSeek figure, a strict judge (Claude Opus) read all 100 measure texts. It judged the Gemini v3
circuit and the spaCy circuit of each text blind: shuffled, labelled A/B, and normalised so the reader's style does
not show. It used the rules and grades of `judge-batch.mjs`. Any real error in attachment, clause, noun phrase or
coordination rejects; the documented alternative conventions above are accepted. Details, packet, key and verdicts
are in [strict-judge/](strict-judge/README.md).

| Reader | 1-10 | 11-20 | 21-40 | 41+ | all | lenient (above) |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| qa, Gemini, v3 | 96% | 96% | 88% | 64% | **86%** | 91% |
| spaCy | 96% | 80% | 60% | 36% | **68%** | 75% |

- Of the 91 Gemini circuits counted as accepted above, the strict judge rejects 7. All 7 were accepted by DeepSeek
  without an exact label match (7 of 52, 13%); no exact match was rejected. It accepts 2 that DeepSeek rejected.
  Gemini v3 is therefore at about 86% strictly, a little better than the ~80% guessed above.
- Gemini's 14 errors grow with length (1, 1, 3, 9 per bucket):
  - linking words or quantity phrases of several words split ("half as many", "as well as");
  - parentheticals, item labels and item numbers placed wrong;
  - wrong coordinations (an imperative joined with a gerund inside a "by" relation);
  - clause structure ("how dystopian stories … tend to be");
  - a lost pairing of numbers with places;
  - code and quoted titles.
- spaCy's 32 errors are mostly lost commands, linking words held as dependents, and swapped subjects. On 24 texts
  only Gemini is accepted, on 6 only spaCy.
- Limits: one judge, one pass. The v3 questions were tuned on about ten of these rows.

## Speed and cost

Each question goes to a batch of up to 8 texts or 220 words, so 100 texts take about 68 calls (17 batches × 4
questions) plus repeats.

| Engine | Per call (mean) | Per text | Failures |
| --- | --- | --- | --- |
| DeepSeek Flash (Vibe, thinking low) | 11.7k tokens in (about 7.4k of them Vibe's own system prompt), 4.9k out, 22.6 s | about 0.7 calls: about $0.006 at $0.30 / $1.20 per M (estimate; Vibe reports $0), about 15 s of call time; 100 texts in about 5 min with 6 calls at once | 9% of calls: the model tried a tool and Vibe stopped it; repeated automatically |
| Gemini Hydrogen low (agy) | 13.4k in, 2.2k out (1.7k of it thinking), 10.8 s | about 0.7 calls: about 7 s of call time; 100 texts in about 3 min with 4 calls at once; cost: the agy subscription, no dollars | 0 |
| Qwen3 Coder Next (kiro) | 0.031 credits, 11.7 s | about 0.02 credits | answers in the wrong format (no block ids, wrong lines); exact 8% on dev |
| Qwen4-35B-A3B local (no thinking) | 4.2k in, 0.5k out; about 10 s of server time (calls waited about 4 min behind another agent) | about 4 s of server time; electricity only | answers outside the closed list now and then |

Spent in this experiment: DeepSeek about $4.3 (formalising and probes $3.94, judge about $0.3). agy 315 calls,
kiro 111 calls (3.4 credits).

## Local Qwen4-35B-A3B

The server (`tools/local-llm.sh`; started by another session, not by this one, and left running) was shared with
another agent's long requests. One llama.cpp slot meant every call waited about 4 minutes in the queue. So the local
model was measured only on a subset: the first 10 measure rows of each bucket 1-10, 11-20 and 21-40
(`measure-local-subset.jsonl`, 30 rows). It was asked each question alone (probe, v3 questions, no thinking:
`reasoning_effort` none, batches of up to 12 texts or 330 words). No whole-circuit run was made.

The same 30 rows, the three engines side by side (`agree.mjs`, v3):

| Question (items) | Gemini | DeepSeek | Qwen4 local | All three agree | Right when all three agree | Majority vote |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| clauses (131) | 96.9% | 97.7% | 90.1% | 90.8% | **98.3%** | 96.9% |
| noun phrases (154) | 95.5% | 96.1% | 93.5% | 97.4% | **96.0%** | 95.5% |
| coordination (16) | 100% | 100% | 87.5% | 87.5% | **100%** | 100% |
| ties (352) | 95.5% | 94.9% | 88.4% | 86.1% | **99.0%** | 95.7% |

**Qwen4 alone does not answer pointed questions anywhere near 99.9% right.** Without thinking, it scores 88-94% per
question against the label. That is below Gemini and DeepSeek on the same rows. Its typical errors:

- "to" before a verb given as an auxiliary;
- answers outside the closed list ("indirect complement");
- the start and end of a marker swapped;
- a participle clause missed ("ranked globally").

The first two can be caught by code (an answer outside the list is already flagged in `problems`) and stated more
firmly in the questions. Qwen4 with thinking was not tried, because of the shared queue.

**Agreement is the useful signal.** Where all three engines give the same answer, it equals the label on 98-99% of
clauses, coordinations and ties, and on 96% of noun phrases. The remaining noun-phrase misses are mostly label
conventions (multi-word heads). The three engines agree on 86-97% of items. A majority vote is no better than
Gemini alone (95.7% against 95.5% on ties). So the vote should not pick an answer. Unanimity should select the
items, and so the circuits, that can be trusted. The disputed items go to a repair question or to a judge.

Speed: the server's own work per call was about 1.6 s of prompt reading (about 1,900 tokens/s) and about 65
tokens/s of writing. The 13 calls for 30 rows took 54k tokens in and 6k out: about 2 minutes of server time, about
4 s per text. The wall time was 56 minutes, almost all of it waiting behind the other agent's requests. Cost:
electricity only. On a free server, 1,000 texts would take roughly 1-2 hours for the four questions.

## Main failure kinds

1. **Convention, not error.** Most exact-match misses are choices the rules accept either way (above). They need a
   judge, or a scoring that accepts the documented alternatives.
2. **Long texts.** Pieces of 41+ words reach 12% exact for every reader. A circuit of 30-60 items holds an error
   almost always, even at 97-98% per item.
3. **Linking words of several words and set phrases**: "such as", "such that", "in which", "for example".
4. **Noun phrases with quantity words**: "half as many egg rolls", "twice as much", "3/5 of the supplies".
5. **Clause boundaries in odd text**: headings, list items, code and tables (parts with no verb), rhetorical
   questions ("who knows").
6. **DeepSeek through Vibe** now and then calls a tool (refused, then repeated). With low thinking it is weaker than
   Gemini on every question.

## Is it worth scaling to make annotations?

Partly. The method produces a valid circuit every time and is cheap. Gemini through agy costs no dollars and takes
about 3 minutes per 100 texts; DeepSeek costs about $6 per 1,000 texts. Up to 20 words its circuits are as good as
spaCy's, by the lenient judge even better. From 21 words up it is clearly better than spaCy and brainVSS c14. Per
question, Gemini is right on about 97-98% of items once label conventions are discounted, not 99.9%.

Recommended use, with a strict check rather than taken as labels directly:

1. Write circuits with Gemini, with the v3 questions.
2. Ask the same questions of a second and a third cheap engine (local Qwen4, DeepSeek). Keep the circuits where all
   engines agree on every item. In the probe, items on which all three agreed were right 98-99% of the time
   (noun phrases 96%, mostly label conventions), against noisy labels.
3. Send only those circuits to the judge. Send texts with disagreement to a repair question on exactly the items in
   dispute.

Before scaling:

- a Codex-judged sample of 100 Gemini v3 circuits, to replace the lenient DeepSeek figure;
- a repair question for the items code flags (`problems`) and for disputed items;
- a scoring that accepts the documented alternative conventions.

## Files

| File | Contents |
| --- | --- |
| `dev.jsonl`, `measure.jsonl` | The rows: text, label variants, writer, bucket. |
| `readings-*.jsonl` | Circuits of each run: id, text, sop, valid, problems, agreement, match. |
| `probe-*.json` | Each question alone: items, right, by kind, every answer and every miss. |
| `measure-local-subset.jsonl` | The 30 rows of the local Qwen4 probe. |
| `readers/` | spaCy and brainVSS c14 circuits of the same texts (`read-segments.mjs` of webmeet-dataset). |
| `judge/` | The circuits sent to the judge (`packets.jsonl`, `to-judge.csv`) and its verdicts. |
| `strict-judge/` | Blind strict judgment (Claude) of the Gemini v3 and spaCy circuits: packet, key, verdicts, scoring. |
| `cache/ledger.jsonl` | Every model call: question, engine, tokens, seconds. The prompts and answers stay in `cache/` and are not in git. |
