# Linked spans of the joined texts, seed 1

A **linked span** is a maximal run of consecutive messages of a joined text that a reader tied together with wires
or references crossing the junctions (how it is scored: [docs/validation/official-benchmark.md](../../../docs/validation/official-benchmark.md)).
Until 2026-11-30 their messages counted as "merged across a junction" (not accepted, no judge). Since then each span
goes to the judge (Codex Sol, `gpt-6.2-sol`, `judge-batch.mjs --mode full`) with the rules and one added rule
([`judging/RULES-linked-spans.md`](../judging/RULES-linked-spans.md)): packet 25, 12 items (n 500-511), 3 Codex calls
(one retry of item 506, whose first corrected circuit was not valid).

| Joined texts, seed 1 | spaCy | rVSS (stream, k=2,m=0) |
| --- | ---: | ---: |
| Linked spans (messages in them) | 1 (2) | 12 (25) |
| Spans with no valid sub-circuit (messages) | 0 | 1 (2) |
| Spans accepted by the judge (messages) | 0 | 0 |
| Spans rejected or corrected (messages) | 1 (2) | 11 (23) |
| Before: merged / rejected / GOAL | 2 / 27 / 81.9% | 24 / 48 / 54.4% |
| After: merged / rejected / GOAL | 0 / 29 / 81.9% | 1 / 71 / 54.4% |

The judge accepted no span: in every one the link joins messages the words do not tie (two unrelated commands
coordinated, a question folded into a command), and most spans also carry errors inside a message. The rule did
not make the judge lenient; a plausible link would have counted.

| n | Reader | Span | Verdict |
| ---: | --- | --- | --- |
| 500 | spacy | Change that meeting to be in conference room D. how big is japan | L1: 'how big is japan' is a separate interrogative clause, but the circuit makes it declarative and ties it to 'Change that meeting'. |
| 501 | rvss | Post on Twitter Good morning guys and gals. what will be the temperature today for miami florida | L1: 'Post' is the verb of a command, and 'what will be the temperature today' opens a separate interrogative clause that the circuit makes declarative. |
| 502 | rvss | I need to make an appointment. Read this Facebook message sorry Twitter message | L3: 'this Facebook message' is one nominal, and 'sorry Twitter message' corrects that nominal without coordinating it with 'I need to make an appointment'. |
| 503 | rvss | Please remind me of Billy's doctor appointment today at 2:15 this afternoon. Actually, just take it with portrait mode | L1: 'Actually' introduces 'just take it with portrait mode', but the circuit makes it a modifier of 'remind'. |
| 504 | rvss | Actually just make it the next day. actually never mind | L1: 'never' negates 'mind' in 'actually never mind', but the circuit puts it in the clause headed by 'make'. |
| 505 | rvss | let the tiled floor be made of plain granite. Start the next timer | L4: The circuit coordinates 'let the tiled floor be made of plain granite' with 'Start the next timer', although the words give two unrelated commands. |
| 507 | rvss | Tell me when the second event starts. For those records from the products and each product's manufacturer, show me about the correlation between code and revenue , and group by attribute headquarter in a scatter chart. What's on tap for my weekend | L1: 'group by attribute headquarter' is a command coordinated with 'show me', but the circuit puts 'group' in the clause 'What’s on tap for my weekend'. |
| 508 | rvss | When does Bands on the Bayfront start? list out my schedule today | L1: 'When does Bands on the Bayfront start' is a question with 'start' as its verb, but the circuit folds it into a declarative clause headed by 'list'. |
| 509 | rvss | Let's play Baldur's Gate Dark Alliance on my laptop please. what exhibits or shows are scheduled at the metropolitan theater | L1: 'shows' is a noun coordinated with 'exhibits', and 'are scheduled' belongs to the interrogative clause that the circuit splits into several clauses. |
| 510 | rvss | Show me Khan Academy Kids. Did anyone decline the office party invitation | L4: The circuit coordinates 'Show me Khan Academy Kids' with 'Did anyone decline the office party invitation', although the words give an independent command and question. |
| 511 | rvss | Find me a good deal on a bicycle online, no wait I mean in person. Log lunch in MyFitnessPal | L3: 'online' is made the head of 'a bicycle online', and the circuit wrongly merges 'in person' with the separate command 'Log lunch in MyFitnessPal'. |
| 506 | rvss | Show me my order status for Sears. I am a new customer, and I happened to look at my app and there is a charge I am not familiar with. Could you tell me why the extra charge is there | L3: 'Show me my order status for Sears' is a separate request and is incorrectly included in the coordination that begins with 'I am a new customer'. |
