Rules commit: d4cecdd

| Group | Drawn | Converted | DeepSeek judged | DeepSeek complete | Codex judged | Codex complete |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| all | 2968 | 2944 | 2934 | 1034 | 1034 | 317 |
| no undecided linking key | 1566 | 1542 | 1535 | 543 | 543 | 317 |
| open decisions > 0 | 1468 | 1451 | 1448 | 486 | 486 | 4 |
| open decisions 0 | 1500 | 1493 | 1486 | 548 | 548 | 313 |
| source: clinc150 | 110 | 110 | 109 | 46 | 46 | 14 |
| source: fb-multilingual-2019 | 110 | 110 | 109 | 71 | 71 | 15 |
| source: generated-glm-2026-11-28 | 78 | 77 | 77 | 17 | 17 | 7 |
| source: generated-mistral-2026-11-28 | 110 | 110 | 109 | 45 | 45 | 13 |
| source: magicbrush | 110 | 104 | 104 | 59 | 59 | 21 |
| source: multiwoz | 110 | 110 | 110 | 19 | 19 | 3 |
| source: nlupp | 110 | 107 | 106 | 39 | 39 | 16 |
| source: presto | 110 | 110 | 109 | 35 | 35 | 9 |
| source: real-segments/gsm8k | 450 | 450 | 450 | 187 | 187 | 51 |
| source: real-segments/oasst2 | 450 | 447 | 447 | 124 | 124 | 53 |
| source: real-segments/wildchat | 450 | 441 | 441 | 137 | 137 | 40 |
| source: sgd | 110 | 109 | 109 | 23 | 23 | 8 |
| source: smcalflow | 110 | 110 | 109 | 34 | 34 | 12 |
| source: snips-built-in-intents | 110 | 110 | 110 | 42 | 42 | 5 |
| source: snips-nlu-benchmark | 110 | 110 | 110 | 53 | 53 | 15 |
| source: taskmaster | 110 | 110 | 109 | 26 | 26 | 9 |
| source: topv2 | 110 | 110 | 107 | 40 | 40 | 15 |
| source: treedst | 110 | 109 | 109 | 37 | 37 | 11 |
| undecided linking key | 1402 | 1402 | 1399 | 491 | 491 | 0 |

DeepSeek: 314 calls (1 failed), input 2875457 tokens (1038976 of them cached), output 3220661 tokens; USD at $0.30/$1.20 per million: 4.73; at $0.15/$0.60: 2.36
Codex: 51 calls (log lines)
Codex causes of rejected goals (rows DeepSeek called complete): [["form",513],["missing",101],["role",60],["type",27],["reference",16],["link",13],["split",8],["invented",5],["merged",5],["grammar",4]]

DeepSeek rejected goals: 2136 of 3656

| Failing check | Goals |
| --- | ---: |
| C4 roles | 933 |
| C1 complete | 621 |
| C2 references | 609 |
| C6 grammar kept | 609 |
| C5 type | 608 |
| C7 nothing invented | 369 |
| C3 number | 206 |

| Reason group (first matching theme of each reason) | Reasons | Example |
| --- | ---: | --- |
| pronoun or reference left unresolved | 886 | On the first day, they traveled 200 miles. -> C2: "they" left as concept="they" instead of being resolved to its referent |
| agent vs theme confusion | 499 | They are out for 4 hours. -> C4: subject of a state marked agent instead of theme |
| other | 384 | Rob has 24 baseball cards, and a few are doubles. -> C2: "a few/doubles" left as bare $i1 with no link to the 24 cards wire |
| statement / request typed wrongly (info vs task vs query) | 379 | These are the results: -> known 'the results' typed info instead of query |
| content word missing | 351 | They are out for 4 hours. -> C1: predicate "out" (being away) is missing entirely |
| modality, certainty, emphasis or attitude lost | 258 | However, the expansion does add another 30 hours of enjoyable gameplay. -> C6: emphatic "does add" loses its emphasis |
| time, place or other role key wrong | 246 | Please provide insight on working and living in Luxemburg -> 'working and living in Luxemburg' lost (topic/in= missing) |
| tense or aspect wrong or missing | 201 | If Ana will be 15 in 3 years, how old is Sarah? -> C6: future "will be" not kept |
| possessor or "of" relation wrong | 149 | In a house of 15, 3/5 of the people eat pizza. -> C4: 15 tagged possessor of house and the 3/5-of-people eater never linked as agent of eat |
| number, quantity or unit wrong | 141 | Birds had eaten 19 of the tomatoes. -> C4: the eaten tomatoes are the theme but are attached as topic while the number sits in theme |
| plural without quantity=several | 124 | 20 percent are Black Copper Marans, and 80 percent of the Black Copper Marans ar -> C3: "hens" is plural with no number and carries no quantity=several |
| negation lost | 118 | Are you sure that the numbers inside the black box are randomly changing? -> C6: polarity=asked is not a polarity the input states |
