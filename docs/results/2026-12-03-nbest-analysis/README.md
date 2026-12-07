# What the second and third brainVSS readings contribute

On the 1,600-message official sample, c7’s first published reading was accepted on **1,444 messages (90.25%)**. Allowing all three raised that to **1,499 (93.69%)**, a gain of 55 messages or 3.44 percentage points. Reading 2 supplied the first acceptable circuit on 49 messages and reading 3 on the remaining 6. Of the 55 rejected first readings, 33 had a wrong grouping or tie (L3), 20 a wrong clause (L1), and 2 a missing tie (L6).

Exact agreement with spaCy was the strongest individual signal tested here. Using it to choose one of the published readings recovered 26 of the 55 and displaced 4 accepted first readings elsewhere. These are retrospective counts on the official sample. The four function-word checks below were identified by inspecting the rescues.

## A. What changed on the 55 rescues

Each message counts once. I compared reading 1 with the earliest accepted alternative and classified the main structural change using both circuits and the rejection note. On 11 messages both later readings passed. A case can change several things, so the counts below refer to the assigned primary change. For example, a switch from nominal conjuncts to two clauses also changes their subjects. The examples and all 55 assignments appear in the case table below.

| Primary change | Messages | Recovered by spaCy match | By rVSS match | By beam score |
| --- | ---: | ---: | ---: | ---: |
| Prepositional attachment site or endpoint | 5 | 1 | 3 | 0 |
| Relative or participial clause and its attachment | 7 | 5 | 3 | 0 |
| Question word or embedded question and its attachment | 3 | 0 | 0 | 2 |
| Clause form, including command, statement, question and fragment | 7 | 6 | 3 | 3 |
| Subject choice | 3 | 2 | 1 | 0 |
| Nominal grouping or head | 7 | 4 | 4 | 3 |
| Coordination scope or conjunct type | 8 | 1 | 2 | 2 |
| Other — main verb, auxiliary or clause boundary | 8 | 4 | 3 | 4 |
| Other — preposition, particle or hesitation marking | 5 | 3 | 3 | 2 |
| Other — modifier or complement assigned to a verb | 2 | 0 | 1 | 0 |
| **Total** | **55** | **26** | **23** | **16** |

Attachment of a preposition, relative clause or question word accounts for **15/55**. The preposition rows distinguish moving an existing relation (5) from deciding whether a word introduces a relation at all (5 in “Other”). None of the 55 earliest accepted alternatives simply flips the same verb between imperative and declarative. Clause-form repairs often recover a finite clause from a fragment or a command from a nonfinite clause. In the coordination cases, a command can keep its imperative form in both readings while moving outside an infinitive.

### Which signals choose an accepted circuit?

Each comparison starts from the first published reading and considers **all** published candidates. A tie keeps the earliest position. “Recovered” counts rejected first readings changed to an accepted one. “Lost” counts the reverse. Switches also include accepted-to-accepted and rejected-to-rejected changes. The denominator is all 442 multi-reading messages, including the 334 with an accepted first reading.

| Choice rule | Switched | Recovered of 55 | Lost of 334 | Accepted of 442 | Net gain |
| --- | ---: | ---: | ---: | ---: | ---: |
| Keep reading 1 | 0 | 0 | 0 | 334 | 0 |
| Prefer exact spaCy agreement (`spacy-r101`) | 116 | 26 | 4 | 356 | +22 |
| Prefer exact rVSS agreement (`rvss-d20`) | 109 | 23 | 8 | 349 | +15 |
| Highest recorded beam log score | 81 | 16 | 9 | 341 | +7 |
| Fewest circuit wires | 78 | 16 | 12 | 338 | +4 |
| Most circuit wires | 91 | 17 | 23 | 328 | −6 |
| Fewest of the four function-word violations below | 6 | 6 | 0 | 340 | +6 |

**Reader agreement.** Match means equality of the official normalized circuit core for the same message. spaCy produced one circuit on each of the 442 messages. rVSS produced one on 440 and none on two. In a direct comparison between the wrong first and the earliest accepted reading, spaCy matched the accepted one on 26, the first on 3, and neither on 26. For rVSS these counts were 21, 4 and 30. rVSS recovered two additional messages by matching a different accepted alternative. spaCy matched five of the seven relative-clause rescues and six of the seven clause-form rescues.

**Beam margin.** For each rescue I subtracted the first circuit’s score from the earliest accepted circuit’s score, using the best recorded beam-8 path for each normalized circuit. All 55 pairs had scores. The accepted circuit scored higher in **19**, lower in **36**, with no ties. The median difference was **−0.257 nats** and the range was **−0.971 to +4.905**. In three of the 19 positive-margin pairs, a rejected reading 2 outscored the accepted reading 3. This accounts for the 16 actual recoveries. Extras are admitted within one nat of the **best valid beam circuit**. A valid greedy circuit can occupy slot 1 even when it lies outside that band. For the all-message comparison, two of the 442 first circuits were absent from the saved beam. The score rule kept slot 1 in those cases.

**Circuit size.** Count one wire per normalized clause, nominal, relation or coordination. The earliest accepted alternative was smaller in **17** rescues, larger in **16** and equal in **22**. Joining “the candle stick” removes a nominal wire. Attaching “I didn’t make” to “payments” adds a relation wire. A single direction misses one of these two common repairs.

**Function words.** Each check below favors the candidate with fewer occurrences of the indicated pattern. The last rule in the comparison table sums the four counts. These checks changed six choices in the sample, with no overlap between their switches. Their narrow coverage and retrospective origin limit what the 6/6 result establishes.

| Pattern penalized | Example of the accepted change | Recovered | Lost |
| --- | --- | ---: | ---: |
| `in` alone in a clause modifier slot | “in here” and “in desc” each acquire a relation marked `in` | 2 | 0 |
| A relation marked `to` ends at a coordination with a direct imperative conjunct | “remind Brian to leave … and send him an alert” coordinates `send` with `remind` | 2 | 0 |
| The text contains “or not” and a nominal has the head `not` | “after ten am or not” gives the alternative a fragment with negation and ellipsis | 1 | 0 |
| The text has “between … and …” and a nominal has `and` as a dependent | “between roman and grigorean calendar” supplies two conjuncts | 1 | 0 |

## B. How often the published readings are wrong

Of the 1,600 messages, 1 had no valid reading, 1,157 had one, 290 had two and 152 had three. The following tables use the **442 messages with two or three readings**. The third-position denominator is 152. A missing third slot on a two-reading message is outside that denominator.

The judge accepts a plausible or incomplete reading that the next layer can complete. A rejection requires a wrong assertion or loss of explicit information. Consequently the rubric assigns **zero** readings to “plausible but rejected for preference.” The “implausible / rejected” column counts every L1–L6 structural failure. A local missing link is enough to reject the circuit, so the total does not measure how much of the sentence was misparsed. [Judging rules](../2026-11-30-official-1/judging/RULES.md) · [Judge prompt](../../../tests/benchmark/syntax/codex/judge-batch.mjs)

| Published position | Readings | Accepted (L8–L10) | Plausible-rejected | Implausible / rejected (L1–L6) | Without verdict |
| --- | ---: | ---: | ---: | ---: | ---: |
| 1st | 442 | 334 (75.6%) | 0 | 108 (24.4%) | 0 |
| 2nd | 442 | 321 (72.6%) | 0 | 121 (27.4%) | 0 |
| 3rd | 152 | 90 (59.2%) | 0 | 62 (40.8%) | 0 |
| **Extra readings only (2nd + 3rd)** | **594** | **411 (69.2%)** | **0** | **183 (30.8%)** | **0** |

The judge uses the **first applicable** rejection grade. The grade identifies the kind of fault. Its number carries no severity ranking. The accepted levels below distinguish prior/current acceptance and equality to a label variant.

| Level | What the rubric or scorer records | 1st | 2nd | 3rd |
| --- | --- | ---: | ---: | ---: |
| L1 | Wrong written clause, form, verb, auxiliary, negation, clause membership or required ellipsis | 38 | 36 | 22 |
| L2 | Content lost into a discourse slot | 0 | 1 | 0 |
| L3 | Wrong grouping, head, subject, complement, relation or conjunct | 67 | 75 | 39 |
| L4 | Invented subject, ellipsis, relation or coordination | 0 | 2 | 0 |
| L5 | An entire clause is missing and its verb is held elsewhere | 1 | 6 | 1 |
| L6 | A required internal link, pairing or order is missing | 2 | 1 | 0 |
| L8 | Accepted earlier, accepted on unlabelled text, or subsequently recognized as a variant | 98 | 104 | 11 |
| L9 | Equals a pre-run label variant under the official scorer | 85 | 60 | 14 |
| L10 | Accepted in this run as a different reading of labelled text | 151 | 157 | 65 |

| Readings per message | Messages | First accepted | First rejected, later accepted | All readings rejected |
| --- | ---: | ---: | ---: | ---: |
| Two | 290 | 233 (80.3%) | 25 (8.6%) | 32 (11.0%) |
| Three | 152 | 101 (66.4%) | 30 (19.7%) | 21 (13.8%) |
| **Either** | **442** | **334 (75.6%)** | **55 (12.4%)** | **53 (12.0%)** |

**Cost when the first reading passed.** Those 334 messages account for 23.1% of all 1,444 first-slot successes. They received **435 of the 594 extras (73.2%)**. Of those 435, **345 also passed and 90 were rejected**. On 259 of the 334 messages every reading passed. The other 75 exposed at least one wrong alternative. This cost counts alternatives a downstream consumer must consider.

**Benefit when the first reading failed.** Extras rescued **55 of 108 (50.9%)** multi-reading first-slot failures. In the three-reading subset, only reading 2 passed on 13 rescues, both extras passed on 11, and only reading 3 passed on 6. The other 47 rejected first readings in the full sample had a single reading. Thus the official 100 all-rejected messages comprise 53 multi-reading and 47 single-reading cases, with one additional message yielding no circuit.

## Paired examples and case index

Within each class, each row names the official sample ID (omit the common `nlu/` prefix), quotes the relevant words, and gives the change from reading 1 to the earliest accepted reading. Grades follow publication order. Δ score is accepted minus first in nats. Δ wires uses the same direction. The spaCy/rVSS column gives the positions matching each reader’s full circuit (`–` means no match).

### Prepositional attachment (5)

| Message | Words and circuit change | Grades 1 / 2 / 3 | Δ score | Δ wires | spaCy / rVSS |
| --- | --- | --- | ---: | ---: | --- |
| banking77/0014.csv#33 | “despite it being a small withdrawal” moves the endpoint of `despite` from `it` to the whole `being` clause, where `it` becomes the subject. | L3 / L10 / L3 | -0.298 | -1 | – / – |
| mtop/0014.csv#14 | “performances in Memphis in February” changes the starting point of `in February` from `Memphis` to `performances`. | L3 / L9 | -0.257 | 0 | 2 / 2 |
| smcalflow/0019.csv#56 | “a trip on my calendar for 2 days to alaska” detaches the destination from `2 days` and leaves its attachment open at the main clause. | L3 / L10 / L1 | -0.150 | 0 | – / 2 |
| nvbench/0007.csv#92 | “average of budget in billions over creation” moves the start of `over creation` from `billions` to the plotting clause. | L3 / L10 / L10 | -0.355 | 0 | – / – |
| smcalflow/0008.csv#23 | “the morning of the 26th in Savannah” moves `in Savannah` from `go` to `26th`. Both circuits retain the treatment of `outside` that the rejection note criticizes. | L3 / L8 | -0.518 | 0 | – / 2 |

### Relative or participial clause (7)

| Message | Words and circuit change | Grades 1 / 2 / 3 | Δ score | Δ wires | spaCy / rVSS |
| --- | --- | --- | ---: | ---: | --- |
| banking77/0012.csv#61 | “some payments on my card I didn’t make” gains the missing link from `payments` to `make`. | L6 / L8 / L10 | -0.372 | +1 | 2 / 3 |
| massive/0030.csv#13 | “goals and actions intended” promotes `intended` from an `analyze` modifier to a linked nonfinite clause. The accepted link starts at `analyze` itself. | L3 / L10 / L9 | -0.664 | +2 | – / – |
| banking77/0009.csv#51 | “an item I’ve already received” gains a relation from `item` to the previously unattached `received` clause. | L6 / L8 | -0.684 | +1 | 2 / – |
| massive/0040.csv#43 | “scores for the two ucl games going on right now” moves the `going` clause from `scores` to `games`. | L3 / L9 | -0.076 | 0 | 2 / 2 |
| mtop/0011.csv#68 | “Did anyone I know attend graduate school” puts `I know` inside the subject as a relative clause and connects auxiliary `Did` to `attend`. | L1 / L8 / L9 | -0.352 | 0 | 2 / – |
| massive/0002.csv#2 | “the basic things humans need” recovers `things` as the head and attaches `humans need` as its relative clause. The first makes `need` a nominal head. | L3 / L3 / L9 | +0.280 | +1 | – / 3 |
| mtop/0010.csv#85 | “ask what does he need that can be mailed easily” moves the relative clause from `ask` to the embedded `need` clause. | L3 / L8 | -0.890 | 0 | 2 / – |

### Question word or embedded question (3)

| Message | Words and circuit change | Grades 1 / 2 / 3 | Δ score | Δ wires | spaCy / rVSS |
| --- | --- | --- | ---: | ---: | --- |
| banking77/0014.csv#46 | “it kept getting declined, Why?” moves `Why` from the clause of `kept` into a follow-up fragment with ellipsis. | L1 / L1 / L10 | -0.822 | +2 | – / – |
| massive/0005.csv#9 | “what will the weather be like to today” makes `what` the endpoint of `like`. The first treats `like to` as one marker ending at `today`. | L3 / L10 / L10 | +0.176 | +1 | – / – |
| taskmaster-1/0003.csv#59 | “I don’t know how it happened” moves the embedded question from the preceding fragment to `know`, with `how` a modifier of `happened`. | L3 / L10 / L10 | +0.203 | -1 | – / – |

### Clause form (7)

| Message | Words and circuit change | Grades 1 / 2 / 3 | Δ score | Δ wires | spaCy / rVSS |
| --- | --- | --- | ---: | ---: | --- |
| banking77/0009.csv#48 | “but did it to the wrong account” changes from a fragment with auxiliary `did` and subject `it` to a statement with verb `did` and object `it`. | L1 / L9 / L1 | +0.236 | 0 | 2 / 2 |
| nvbench/0006.csv#24 | “bin date_address_from by time” changes nonfinite `bin` to an imperative and attaches the final chart phrase to it. | L1 / L10 / L10 | +0.470 | -1 | – / – |
| massive/0002.csv#20 | “event reminder mona tuesday” changes a declaration with invented verb `mona` into a reminder fragment with name and date material. | L1 / L8 / L10 | -0.112 | +1 | 2 / 1 |
| taskmaster-1/0005.csv#82 | “When is the next available showing?” changes a fragment with auxiliary `is` into an interrogative with main verb `is`. | L1 / L9 | +4.905 | 0 | 2 / 2 |
| banking77/0009.csv#18 | “I’m not sure” changes a fragment with auxiliary `’m` into a declaration with main verb `’m`. | L1 / L3 / L8 | +1.033 | 0 | 3 / 3 |
| massive/0008.csv#85 | “summarize week’s weather details” changes a fragment with `summarize` inside the week nominal into a command headed by `summarize`. | L1 / L9 | -0.587 | 0 | 2 / 1 |
| massive/0026.csv#83 | “on february fourteenth make dinner reservations” recovers the command `make` from a fragment that merges the date, verb and object. | L1 / L8 / L1 | -0.652 | +1 | 2 / – |

### Subject choice (3)

| Message | Words and circuit change | Grades 1 / 2 / 3 | Δ score | Δ wires | spaCy / rVSS |
| --- | --- | --- | ---: | ---: | --- |
| banking77/0008.csv#73 | “I forgot the code to access the app” moves `the code` from the subject of `access` to the object of `forgot`. | L3 / L9 / L8 | -0.700 | 0 | 2 / 3 |
| banking77/0015.csv#98 | “I think something may have happened” moves `something` from the object of `think` to the subject of `happened`. | L3 / L10 / L3 | -0.312 | 0 | – / – |
| smcalflow/0017.csv#71 | “make meeting with megan be from 1 to 3” changes the subject of `be` from `megan` to `meeting`, leaving `megan` as the endpoint of `with`. | L3 / L8 | -0.456 | +1 | 2 / – |

### Nominal grouping or head (7)

| Message | Words and circuit change | Grades 1 / 2 / 3 | Δ score | Δ wires | spaCy / rVSS |
| --- | --- | --- | ---: | ---: | --- |
| massive/0002.csv#52 | “detail of o. zaalima song” groups the full song name after `of`. The first leaves `song` as a separate object of `give`. | L3 / L3 / L9 | +0.536 | -1 | 3 / 3 |
| massive/0014.csv#81 | “turn to billy bob show” joins all three words under `show`. The first ends the `to` relation at `billy` and gives `turn` a separate object. | L3 / L9 | +0.181 | -1 | 2 / 2 |
| massive/0034.csv#80 | “post in twitter my visit to japan” splits the venue `twitter` from the posted item `my visit` and attaches `to japan` to the visit. | L3 / L9 | +0.263 | +1 | – / – |
| massive/0019.csv#83 | “reply to last received email” narrows the head from the entire descriptive phrase to `email`, with `last` and `received` as dependents. | L3 / L9 | -0.812 | 0 | 2 / 2 |
| mtop/0013.csv#16 | “Show Oma Y. Ayoub Moms upcoming birthdays” puts `Ayoub` back into the nominal containing the name. The first treats it as another command. | L1 / L10 / L1 | -0.248 | -3 | – / – |
| magicbrush/0004.csv#41 | “remove the candle stick” merges the two objects into one nominal headed by `stick`. | L3 / L9 | +1.014 | -1 | 2 / 2 |
| massive/0040.csv#92 | “thirty three thousand seven hundred and seventy four” restores one number by joining the detached `four` to the numeral. | L3 / L10 / L3 | -0.290 | -2 | – / – |

### Coordination scope (8)

| Message | Words and circuit change | Grades 1 / 2 / 3 | Δ score | Δ wires | spaCy / rVSS |
| --- | --- | --- | ---: | ---: | --- |
| banking77/0009.csv#92 | “but only got $20” joins `asked` and finite `got` as clauses. The first coordinates nominal material from “$100 cash … only” as the subject of nonfinite `got`. | L1 / L10 / L3 | +1.253 | -4 | – / – |
| mtop/0002.csv#44 | “remind me to take a break … and grab a drink” moves imperative `grab` from coordination with infinitival `take` to coordination with `remind`. | L1 / L8 | -0.435 | 0 | – / – |
| nvbench/0004.csv#35 | “a stacked bar chart … and group by course description” changes a coordination of `chart` and nominal `group` into a coordination of clauses including imperative `group`. | L3 / L3 / L10 | -0.505 | -1 | – / – |
| massive/0040.csv#89 | “after ten am or not” changes a nominal coordination of the time and `not` into clause-level coordination with an elliptical negated alternative. | L1 / L10 / L1 | +0.028 | 0 | – / – |
| nvbench/0003.csv#6 | “if the share count is bigger than 100 or the amount is bigger than 1000” coordinates the two conditions. The first coordinates `100` with `the amount`. | L3 / L9 | -0.710 | 0 | 2 / 2 |
| nvbench/0005.csv#17 | “account ids that have made financial transactions, as well as how many …” moves the additional question outside the `that` relative, linking it to the main question. | L3 / L9 | -0.942 | 0 | – / – |
| massive/0014.csv#78 | “between roman and grigorean calendar” changes a single nominal containing `and` into two conjuncts governed by `between`. | L3 / L9 | -0.971 | +2 | 1 / 2 |
| mtop/0015.csv#25 | “remind Brian to leave at 4 and send him an alert” coordinates imperative `send` with `remind`, outside the `to leave` infinitive. | L3 / L10 | -0.108 | 0 | – / – |

### Other — verb or auxiliary (8)

| Message | Words and circuit change | Grades 1 / 2 / 3 | Δ score | Δ wires | spaCy / rVSS |
| --- | --- | --- | ---: | ---: | --- |
| banking77/0011.csv#77 | “IM still waiting” moves the unsplit token `IM` from a nominal subject to the auxiliary slot of `waiting`. | L1 / L10 / L10 | -0.521 | -1 | – / – |
| magicbrush/0003.csv#5 | “Make the woman obese” drops the invented verb `obese` and places the result adjective on `Make`. | L1 / L9 | -0.837 | -2 | 2 / 2 |
| banking77/0014.csv#44 | “Why is my cash withdrawal … still not yet showing” makes `is` the auxiliary of `showing`. The first puts the two verbs in separate clauses. | L1 / L8 / L1 | +0.376 | -2 | 2 / 1 |
| massive/0014.csv#42 | “when is that meeting with my boss” makes `meeting` the head of “that meeting.” The first gives it a separate nonfinite clause. | L1 / L1 / L10 | -0.808 | -2 | 2 / – |
| massive/0024.csv#89 | “can you do name that tune” changes two separate nominal complements of `do` into the embedded clause `name that tune`. | L3 / L10 / L1 | +0.324 | +1 | 3 / 3 |
| presto/0024.csv#2 | “Have Lyft pick me up” recovers embedded verb `pick`, subject `Lyft` and object `me` from a nominal headed by “pick me.” | L3 / L8 | +0.535 | +3 | 2 / 2 |
| smcalflow/0013.csv#67 | “Where is my next appointment … going to be?” puts `is` and `going` in one clause, with `is` as auxiliary. | L1 / L10 / L1 | -0.240 | -2 | – / 1 |
| magicbrush/0014.csv#57 | “be blowing bubbles” moves `be` to the auxiliary slot and `blowing` from inside the noun phrase to the verb slot. | L1 / L8 / L1 | +0.081 | 0 | 2 / 2 |

### Other — marker or particle (5)

| Message | Words and circuit change | Grades 1 / 2 / 3 | Δ score | Δ wires | spaCy / rVSS |
| --- | --- | --- | ---: | ---: | --- |
| massive/0025.csv#89 | “the lights in here please” changes the two modifiers `in` and `here` into a relation marked `in` ending at `here`. | L3 / L10 | -0.660 | +2 | 1 / 2 |
| nvbench/0001.csv#57 | “could you sort in desc” turns modifier `in` plus object `desc` into a relation from `sort` to `desc`. | L3 / L9 / L10 | +0.388 | +1 | – / – |
| nvbench/0009.csv#60 | “list … from low to high” gives `from` and `to` their own relations from `list` to `low` and `high`. The first holds all four as modifiers. | L3 / L8 | -0.588 | +4 | 2 / – |
| banking77/0013.csv#38 | “topping off my card” switches `off` from a relation marker to a particle on `topping`, which then takes `my card` as its object. | L3 / L9 | -0.027 | -1 | 2 / 2 |
| presto/0027.csv#9 | “for umm for 8 am” treats `umm` as a hesitation and the first `for` as a restart. The first reading makes `umm` the object of a preposition. | L3 / L8 | +1.489 | -2 | 2 / 2 |

### Other — modifier or complement (2)

| Message | Words and circuit change | Grades 1 / 2 / 3 | Δ score | Δ wires | spaCy / rVSS |
| --- | --- | --- | ---: | ---: | --- |
| banking77/0003.csv#35 | “would like to know when it’s suppose to go though” moves the final modifier `though` from `like` to the nearby `go`. | L1 / L9 | -0.843 | 0 | – / – |
| massive/0020.csv#18 | “to let her know” adds `her` as a complement of `let`. Both readings already make `her` the subject of `know`. | L3 / L9 | -0.185 | 0 | 1 / 2 |

## Sources and verification

- **Cohort and order.** The unit is one original sample message, keyed by its benchmark ID and text. I used `sopsOfRow` and `readingsOf` to validate circuits, deduplicate by normalized core and preserve publication order. A valid greedy circuit normally comes first. In two rescues, `mtop/0011.csv#68` and `nvbench/0005.csv#17`, greedy decoding produced no finished circuit, so the first published circuit also came from the beam. Official c7 readings (`$SOP_NLU_RUNS/2026-11-30-official-1/readers/brainvss-v10kac7gb.sample.jsonl`) · [Official reading and outcome functions](../../../tests/benchmark/syntax/official/official-lib.mjs)
- **Verdicts.** I used the report’s `levelOf` precedence with pre-run label variants, this run’s checked verdicts joined to the item key, earlier NLU verdicts and registry memory, and the current-label fallback. `outcomeOf` gives the message result across its readings. All per-slot levels agreed with the archived c7 evaluation, and the official verdict loader reported zero problems. The linked-span supplement concerns joined messages. This analysis uses the individual-message sample. [Official report logic](../../../tests/benchmark/syntax/official/run-official.mjs) · [Scoring and verdict loading](../../../tests/benchmark/syntax/lib.mjs) · Item key (`$SOP_NLU_RUNS/2026-11-30-official-1/key/items.jsonl`) · [c7 evaluation totals](../../../strategies/brainvss/e1/RUNS.md)
- **Scores and reader agreement.** I replayed the saved move paths and matched their normalized cores to the published circuits. The local archive is `$SOP_NLU_LOCAL_DATA/official/2026-11-30-official-1/v10kac7nb-decoded.jsonl` (SHA-256 `5fca6bac3ed22155eb9648fed330bd3736864507d83e707a987b3f64896f518b`). It contains the original beam scores to three decimal places, so no model re-decode was necessary. The paired margins above can be inspected without this local archive. [Publication policy](../../../strategies/brainvss/e1/tools/nbest-readings.mjs) · spaCy circuits (`$SOP_NLU_RUNS/2026-11-30-official-1/readers/spacy-r101.sample.jsonl`) · rVSS circuits (`$SOP_NLU_RUNS/2026-11-30-official-1/readers/rvss-d20.sample.jsonl`)
- **Interpreting the case assignments.** The assigned class describes a visible change between the two official outcomes. For `smcalflow/0008.csv#23`, for example, the rejection note criticizes the treatment of “outside,” which both readings share. Only the source of “in Savannah” changes. That row counts as a prepositional attachment difference, with the reason for the judge’s differing verdicts unresolved.
