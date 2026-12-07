# Why brainVSS v7c-k14 is rejected on the official benchmark (seed 1)

Kind: Explanation. Date: 2026-12-01.

brainVSS v7c-k14 (the learned step-by-step reader of `strategies/brainvss/e1/`, model `v7c-k14`: 14 training stages,
the last five on the large labelled set "v7") reached **GOAL 80.9%** (share of messages with an acceptable circuit) on
the 1,600 messages of the official benchmark run `docs/results/2026-11-30-official-1/` (fresh 10% of the held-out NLU
messages). This page looks at the **287 messages whose circuit the judge rejected** (levels L1-L6: Codex Sol graded the
circuit as wrong) and asks what kind of mistakes they are, whether spaCy or rVSS read them right, and what would fix
them. Not counted here: 12 messages with no circuit (L0, level 0) and 6 still waiting for a judge.

## How the list was made

The level of every message is decided with the same code as `tests/benchmark/syntax/official/run-official.mjs`
(`report()`): `levelOf` of `tests/benchmark/syntax/lib.mjs` with the registry of earlier verdicts plus the verdicts of
earlier runs (`memoryOf`), the run's own verdicts (`readRunVerdicts`), the labels as they were before the run
(`key/labels-before.jsonl`), the readings as `readingsOf` builds them and the outcome as `outcomeOf`. The script
(`$SOP_NLU_LOCAL_DATA/brainvss/k14-errors/extract.mjs`, not in git) reproduces the README's counts exactly: brainVSS-k14
accepted 1,295, rejected 287, no circuit 12, waiting 6; spaCy accepted 1,389, rVSS 1,180.

For each rejected message the list holds: text, corpus, brainVSS's circuit, the label variants, the judge's grade and
note, and the judge's corrected circuit when there is one (239 of 287). The reader's circuit was compared with the
correction (else the nearest label variant) line by line on the normal-form core (the circuit written as word
positions with their keys, independent of node names). Every message was then given **one main error type** by
reading the judge's note together with that difference (`cats.txt` in the same folder). A message often has more than
one mistake; the type is the one the judge names first, which is usually the one the others follow from.

Judge grades of the 287: L1 (the main clause structure is wrong) 139, L3 (a wrong attachment or key, the structure
otherwise right) 128, L5 (a word or part left out or misplaced) 12, L6 (the wires in a wrong order or a part left
untied) 6, L2 and L4 one each.

## 1. Error types

| Type | Messages | Of them spaCy right | rVSS right | Median length (words) |
| --- | ---: | ---: | ---: | ---: |
| C. Verb read as a noun, or a noun read as a verb | 79 | 41 | 18 | 13 |
| A. Verb chain: the auxiliary ("is", "has", "do") or the copula taken as the main verb | 43 | 33 | 15 | 9 |
| E. Grouping inside a nominal: compounds, names, numbers, times, quoted titles | 32 | 23 | 11 | 8 |
| D. Attachment of a preposition phrase (the relation starts at the wrong wire) | 27 | 20 | 6 | 12 |
| B. Clause form: question, command, statement, relative clause marked as a question | 24 | 14 | 5 | 11 |
| H. Embedded clause missing or untied (causatives "make X do", "like"/"that" clauses, relative clauses) | 23 | 12 | 5 | 12 |
| F. Coordination scope (what "and"/"or" joins) | 19 | 11 | 7 | 14 |
| I. Hesitations and self-corrections ("um", "no I mean", restarts) | 18 | 9 | 3 | 10 |
| G. Fronted question word or stranded preposition ("what do I need to do", "what is that for") | 16 | 11 | 6 | 9 |
| J. Wires written in a wrong order | 3 | 2 | 1 | 11 |
| K. Subject and complement swapped (no other error) | 3 | 3 | 3 | 14 |
| **All** | **287** | **179** | **80** | |

Examples (the judge's note shortened):

| Type | Examples |
| --- | --- |
| C | "google shuffle playlist": "shuffle" read as a noun, the whole message a fragment. "tell me joke": "joke" made the verb of a second clause. "For those records ... each product's manufacturer, ...": the possessive "'s" written as a verb (8 such). nvbench (charts) messages "..., and group by attribute X": "group" read as a noun coordinated with "a scatter chart" |
| A | "is it raining outside": a clause with verb "is", and "raining" a separate nonfinite clause. "My card has not arrived yet": verb "has" plus a nonfinite clause "arrived yet". "Is it possible to extend that by 30 minutes?": "Is" kept as an auxiliary of a fragment with no verb |
| E | "remove the candle stick": "candle" and "stick" not one nominal. "What's the top up limit?": "up" made a preposition. "Change the time of last Sundays brunch to 10: 30 am.": the time split in two |
| D | "Add a lighthouse to the image": "to the image" tied to "lighthouse", not to "Add". "Reduce time by 10 minutes": "by" tied to "time". "set a meeting event reminder with mona on tuesday": "on tuesday" tied to "mona" |
| B | "The plate could be blue?": a question written as a statement. "For those employees who was hired before 2002-06-21, ...": the relative clause marked as a question (5 nvbench messages). "today is which date": declarative |
| H | "make the sky rain": the clause of "rain" lost. "Make the doll wear a hat.": "a hat" made the complement of "Make". "I feel like too much money was taken": "like" not tied to the clause |
| F | "change the lights ... to green and red": "and" joins the wrong things. "I tried to use my card ... and grab a drink of water!": "grab" coordinated outside the infinitive |
| I | "Take a um groupie.": "um" made a dependent of "groupie". "Write an email to John Smith, no I mean to Jonh Jones and attach ...": "attach" coordinated with "I mean" |
| G | "what do you want to do today": "what" made the complement of "want", not of the second "do". "What currencies do you do exchanges for?": the stranded "for" lost |
| J | "Help. I have a stolen card!": the clause of "Help" written after the second sentence |

Type C splits into: a verb missed (read as a noun or a dependent; mostly commands whose verb looks like a noun:
"email", "message", "tweet", "report", "group", "bin", "list", "rank", "Visualize") **42**; a noun or name read as a verb
("joke", "euro", "Gina", "row M") **20**; both in one message **9**; possessive "'s" read as a verb **8**.

### By corpus

| Corpus (source of the message) | Messages | Rejected | Rejected share | spaCy not accepted |
| --- | ---: | ---: | ---: | ---: |
| massive (voice assistant) | 410 | 66 | 16.1% | 50 |
| nvbench (chart requests over database fields) | 90 | 55 | **61.1%** | 36 |
| banking77 (bank customer questions) | 171 | 46 | **26.9%** | 18 |
| presto (assistant requests with hesitations and corrections) | 279 | 38 | 13.6% | 45 |
| smcalflow (calendar dialogue) | 258 | 37 | 14.3% | 23 |
| mtop (assistant requests) | 199 | 23 | 11.6% | 19 |
| magicbrush (image editing commands) | 139 | 12 | 8.6% | 9 |
| taskmaster-1 (dialogue turns) | 54 | 10 | 18.5% | 11 |

nvbench is 5.6% of the sample but 19% of the rejections; 35 of its 55 are type C (commands after a comma, "group by",
"bin", "'s"). No message of the training data's syntactic folders (`webmeet-dataset/syntax/train/`) contains "group by
attribute": the reader has never seen this style. banking77 is the other weak corpus (17 of its 46 are type A: "has not
arrived", "am still waiting", "is X showing"); its style is close to clinc150, which is in the training data, so the
cause there is the reader, not missing data.

### By length

| Words | Messages | brainVSS rejected | Share | spaCy not accepted | rVSS not accepted |
| --- | ---: | ---: | ---: | ---: | ---: |
| 1-5 | 364 | 33 | 9.1% | 27 | 58 |
| 6-10 | 865 | 98 | 11.3% | 84 | 185 |
| 11-20 | 301 | 107 | **35.5%** | 70 | 123 |
| 21-40 | 67 | 47 | **70.1%** | 30 | 51 |
| 41+ | 3 | 2 | 66.7% | 0 | 3 |

Up to 10 words brainVSS is rejected about as often as spaCy (131 against 111 of 1,229). From 11 words on it is
rejected on 156 of 371 messages against spaCy's 100: more than half of the gap to spaCy lies in the 22% of messages
that are longer than 10 words. In a step-by-step reader one early wrong move is carried to the end, so a long message
has more chances to go wrong (rVSS, also step by step, shows the same climb).

### Against spaCy and rVSS on the same messages

| | Messages |
| --- | ---: |
| brainVSS rejected | 287 |
| of them spaCy accepted | 179 (62%) |
| of them rVSS accepted | 80 (28%) |
| of them spaCy or rVSS accepted | 193 (67%) |
| brainVSS accepted where spaCy is not accepted | 95 |
| spaCy accepted where brainVSS is not accepted | 189 |

spaCy is right on most messages of every type; it is weakest against brainVSS on hesitations (I: 9 of 18) and clause
form (B: 14 of 24). The 95 messages brainVSS reads right and spaCy does not come mostly from presto (26), massive (19),
smcalflow (14) and mtop (13): commands whose verb looks like a noun that spaCy tags as a noun ("tweet that there was
an insect...", "mute sound from speakers", "Search for appointment", "Pause workout, I mean exercise ring"),
self-corrections ("Terminate my jogging session, Oh I mean running"), "do I have X scheduled" (spaCy makes "have" an
auxiliary) and "what's the weather like" questions. That is why the two together reach 92.8%: their errors overlap
little.

## 2. What would fix each type, ranked by expected messages gained

This table ranks fixes inside each type, before the second reading; the ranked plan at the end of section 3 puts
them together with the second reading, which comes first. The estimates are rough: "expected" is the share of the type a fix of this kind would plausibly turn into accepted
readings, not a measurement.

| Rank | Type (messages) | Likely fix in a step-by-step learned reader | Expected gain |
| ---: | --- | --- | ---: |
| 1 | A verb chain (43) | The mistake is made at the auxiliary: at "is" / "has" the reader must choose the key verb or auxiliary before it has seen the main verb ("is it raining", subject in between). It then cannot change the key, so it opens a nonfinite clause for the real verb. Two fixes, both declared, not learned: (a) a repair move, like the existing `head_repair` for nominals: when a clause whose verb is a form of be / have / do or a modal is followed, with no marker, by a nonfinite clause with no subject, the verb is re-keyed as auxiliary and the two clauses merge (a rule that names only function words); (b) let the key of these words branch in the beam (see 3). The data are not the cause: the training labels join the auxiliary in about 69,000 places | 30-35 |
| 2 | C verb / noun (79), of which nvbench 35 | Mostly missing data: (a) messages in the nvbench style (lists of chart instructions joined by ", and", database field names, "group by", "bin ... by") and short commands whose verb is a noun-like word ("email X", "message X", "tweet Y", "report weather"); following the rule "features to worker discovery" this is a corpus-mining task for the data session, not invented sentences. (b) A legality rule for the possessive: "'s" directly followed by a nominal word and preceded by a nominal is never a clause verb (function word only) — 8 messages at once. (c) Longer context helps the comma cases: the open gate of "group" after ", and" needs to see "by attribute" | 35-45 |
| 3 | E nominal grouping (32), D attachment (27), F coordination (19), G fronted words (16) | Typical left-to-right ambiguities where the first choice is near the second: a second reading (beam with n-best, section 3) is the cheap fix, and these are the types where the judge most often accepts another grouping. Numbers and times ("10: 30 am", "six hundred and sixty six") need data with the label convention for numbers. Attachments that depend on meaning ("Add X to the image") are where 1-3 readings are the honest answer (rule "ambiguity: few readings") | 25-35 over the four types, mostly through a second reading |
| 4 | B clause form (24) | The form of a clause is chosen when it closes; 5 nvbench relative clauses ("who was hired") marked as questions and 8 questions without a question word. A clause opened by "who/that/which" after a nominal and closed inside the sentence should not be interrogative — a legality rule naming only function words; plus `--branch-atoms` (E7b: the close atoms branch in the beam) | 10-15 |
| 5 | I hesitations and corrections (18) | A data and label convention question: "um" / "uh" are discourse words in the labels; presto is in the training data but with few hesitations inside nominals. More presto-style lines; possibly a legality rule that "um", "uh", "umm" never take the key dependent (function words) | 8-12 |
| 6 | H embedded clauses (23) | Causatives ("make the sky rain", "have Lyft pick me up") and "like"/"that" clauses: the reader closes the nominal and never opens the clause. Data of causatives exist in magicbrush; this is a learning weakness more than data; a second reading helps a part | 5-10 |
| 7 | J order (3), K swaps (3) | J: the writer places a fragment held aside after the later clause; a fix in the replay / write order (`write.mjs`), not in the model | 3-5 |

Length cuts across all types: the reader is rejected on 36-70% of messages above 10 words. Training records with
longer messages (joined messages and the long texts) and a wider look-ahead window would help every type at once, but
their share of the gain cannot be separated from the rows above.

## 3. Would a second reading help?

**Yes, and it already exists.** `decode.py` has a word-synchronous beam (`--beam`, a decision branches when its second
option is within `--branch` nats of the best) and writes the distinct finished readings with their scores
(`--nbest`); `readings.mjs` turns them into 1-3 readings (every distinct valid circuit within a margin `delta` of the
best, at most 3). The official k14 run used none of it: `decode-k14.sh` decoded **greedy, beam 1** (one reading).

To measure it, the 287 rejected messages were decoded again with the settings of the E1 README (beam 8, n-best 8,
branch 4, `--end-open --valid-rules 1`, same snapshot and model, CPU only; `nbest.sh`, `nbest-check.mjs`). A reading
counts as right here only when it is already known to be acceptable: equal to a label variant, accepted by a judge
for any reader (levelOf, as the report), or equal to the judge's correction. 251 of the 287 messages have at least one
unjudged reading among their top 3, so every number below is a **lower bound**.

| Where the first known-acceptable reading stands among the distinct readings | Messages (of 287) |
| --- | ---: |
| first (the beam alone, one reading, fixes it) | 31 |
| first or second | 81 |
| among the first three | 108 |
| among the first three and within 0.5 nats of the best | 50 |
| among the first three and within 1 nat | 75 |
| among the first three and within 2 nats | 100 |
| anywhere in the 8 | 141 |
| not among the 8 | 146 |

By type (known-acceptable reading among the first three): A verb chain 22 of 43, C verb / noun 26 of 79, E nominals 11
of 32, D attachment 10 of 27, H 9 of 23, B form 4 of 24, F coordination 4 of 19, I hesitations 3 of 18, G fronted
words 2 of 16. So the verb-chain and grouping errors are often a near miss of the search, while clause form,
coordination, fronted words and hesitations are mostly not in the beam at all: they need learning or rules.

Mean readings on these hard messages with at most 3 within delta: 1.62 at 0.5, 2.09 at 1, 2.60 at 2. On all messages
the mean is lower (the E1 README measured 1.35 at delta 0.5 on fresh f), since most messages have one clear reading.

**Cost.** Greedy k14 took 308 ms median per message on the CPU. Beam 8 with n-best 8 took 5.5 s median, 8.8 s mean
on these 287 (longer than average; 3 CPU processes beside a running GPU training job), peak memory under 1 GB per
process. For the whole sample of 1,600 that is roughly 1-2 hours on 3 CPU processes, or minutes on the GPU; a beam of
4 is about half. Two cautions: (a) the beam's best reading differs from the greedy one on 95 of the 287, so a beam
run can also change messages that greedy reads right — the full sample must be decoded and judged again, not just
these; (b) every extra reading of a message with no known-acceptable one must go to the judge (about 250 of these 287
messages carry unjudged readings).

**Conclusion.** Decoding with beam 8 and 1-3 readings at delta 1 would turn at least 75 of the 287 rejections into
accepted messages (GOAL 80.9% → at least about 85.6%, before the judge sees the new readings), at about 2 readings per
hard message. It is the cheapest fix and needs no training. The rule "ambiguity: few readings" allows it.

## Ranked plan

| Rank | Fix | Types it touches | Expected messages (of 287) |
| ---: | --- | --- | ---: |
| 1 | Decode with beam 8, n-best, 1-3 readings at delta 0.5-1 (exists; only a re-run and judging) | all, most A, C, E, D, H | 50-75 known now, up to about 100 when the new readings are judged |
| 2 | Verb-chain repair in the decoder (re-key be / have / do / modal as auxiliary when a subjectless nonfinite clause follows without a marker) | A | 20-30 beyond rank 1 (A has 43; about half are already in the top 3) |
| 3 | Data: nvbench-style chart instructions and noun-like command verbs (a corpus-mining task for the data session) | C, B, F in nvbench | 25-35 |
| 4 | Legality rules naming only function words: possessive "'s" never a clause verb; a who/that/which clause after a nominal is not interrogative; "um"/"uh" never a dependent | C, B, I | 15-20 |
| 5 | Longer training messages (joined messages, long texts) and wider look-ahead | all long messages | not separable; the 11+ word messages hold 156 of the 287 |
| 6 | Hesitation and number/time data with the label conventions | I, E | 10-15 |
| 7 | Write order of a fragment held aside (`write.mjs`) | J | 3 |

The ranges overlap (a message fixed by the beam is not fixed again by a rule), so the gains do not add up.

## Files

| File | What |
| --- | --- |
| `$SOP_NLU_LOCAL_DATA/brainvss/k14-errors/extract.mjs` | levels as run-official.mjs, all 1,600 messages for k14, spaCy and rVSS (`all.jsonl`), rejected list (`rejected.json`) |
| `$SOP_NLU_LOCAL_DATA/brainvss/k14-errors/diff.mjs`, `feats.py` | core difference against the correction or the nearest label |
| `$SOP_NLU_LOCAL_DATA/brainvss/k14-errors/cats.txt`, `rejected-cat.json` | the main error type of each of the 287 |
| `$SOP_NLU_LOCAL_DATA/brainvss/k14-errors/nbest.sh`, `nbest-check.mjs`, `nbest-check.json` | the beam 8 n-best re-decode and where the acceptable readings stand |
