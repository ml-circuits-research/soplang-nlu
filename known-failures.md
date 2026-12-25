[Home](docs/README.md) › [Formalizers](docs/formalizers/README.md) › WireVM feedback

# Known reader failures

Start here for open issues, reproductions and fixed cases. A valid circuit can still hide an argument that an application must identify.<br>
Keep the exact input, expected distinction, actual reading, reader version and a regression test when a defect is fixed.<br>
[Prior fixes](docs/history/fixed_failures.md) and [research notes](docs/history/improvements-ideas.md) are historical records.

## Left arrow in source order, fixed on 23 December

At 308409ea the validated syntax could retain `Wind Farm <- Substation`
while the ordered symbol was only `<`. The WebMeet rVSS development record
`sketch127-00990` showed the same loss for `Monthly Sum <- Logbook`.
The hyphen fell between two coverage units. The ordered coordinates and the
partition validator now share the same operator interval. This leaves
the circuit, signed numbers, quoted labels and token offsets intact.
[Regression tests](tests/operator-spans.test.mjs) exercise both directions.

## Portable reader build location, fixed on 22 December

At 587575ac, running `node portableLib/build.mjs --bundle-only` from the
repository root produced the WebMeet bundle
`0ebcc5f74057f06b59b13b179a419dd2e52aab478b070652a4f1ce0e428cd93e`.
Running `npm run build --prefix portableLib -- --bundle-only` instead produced
`47bcf4d376f9158892fc5453b7ec3ca0e0bee6dcbbafb0172abbc5e4b7496e5c`.
The input files were identical. esbuild used different relative paths in
module labels and initializers. This blocked the review before inference.
The bundler now sets its working directory to the package root. Both commands
reproduced the first file byte for byte on Node 22.23.2 and esbuild 0.25.12.
[Regression check](portableLib/bundle-location.test.mjs) and
[the pinned WebMeet hash](tests/fixtures/webmeet/source-order.json) are available.

## Open issues

| Issue | Evidence and next check |
| --- | --- |
| Separate names and numbers inside one quoted value | [Editor regression cases](#editor-regression-cases). Distinguish bad attachment from missing access to part of an otherwise valid name. |
| Invalid coordination and slot types | [Rejected readings](#rejected-readings). Inspect the pilot and writer before retraining. Preserve the rejected circuit. |
| Distorted question structure and missing agreement | [Earlier service examples](#what-to-test-in-the-readers). Reproduce on current models before changing reader behavior. |
| Names of elements in drawing requests: a name read as a verb, a verb read into a nominal, list lines read across the line break | [Names of elements](#24-december-2026--names-of-elements-in-webmeet-drawing-requests). Reproduce the listed inputs on rVSS and brainVSS, then decide where a reading marks the name of an element. |
| Proposal, not a failure: the kind and the base form of each word, given beside the syntax by a module of its own | [Word detail beside the syntax](#25-december-2026--proposal-word-detail-beside-the-syntax). The readers and their output stay as they are. Done as the library `lib/words`, which stands alone, on the owner's word of 25 December. Open: its use by the WebMeet tools. |
| Speed of the portable rVSS reader in a browser: a third to a half of the wait for a reply in WebMeet | [Speed of the portable reader](#25-december-2026--speed-of-the-portable-rvss-reader). Measured, not changed: the loops of the vector operations run in JavaScript. |

## 25 December 2026 · Speed of the portable rVSS reader

Not a wrong reading: a measure, for whoever takes up the speed of the reader. Nothing in the reader was changed.

In WebMeet a visitor waits for the reading of syntax and then for the policy that picks tools. On the staged page of 25 December (headless Chromium, bundle `0ebcc5f74057f06b…`, rVSS `23342f01014c631b…`) the reading takes a third of the wait on messages of three sentences and close to a half on a message of six: 0.2 to 0.3 s of 0.9 s, and 0.76 s of 1.75 s. With the processor slowed six times, as on a phone, the reading of three sentences takes 0.7 to 1.5 s. The owner measured 15 to 28 s for a whole reply of six sentences on an Android phone on 25 December, before the policy reused its earlier steps.

A profile in Node 22 of ten readings of a message of six sentences (414 ms each): the WebAssembly kernel 11 in a hundred; `bundlePart` 9; the function at `soplang-nlu.mjs:995` 8; the one at `:2241` 7; `bind` 3; `:2256` 3; `readback`, `dot2`, `logSumExp`, `act`, `gelu` 1 to 2 each; the garbage collector 4; waiting 22. The binding, bundling and dot products of the vector operations are loops over typed arrays in JavaScript; only the linear layers are in the kernel.

**Repaired in part on 26 December** (owner's word of 25 December): the working memory of a reading stopped taking vectors once it held 512, so a long message computed most of them again. It now keeps those used last, and the kernel does four rows at a time. In Chromium a message of more than 45 words takes 484 ms for 731, one of about 80 words 609 for 736, a short one 148 for 169, with every one of 16,553 readings the same byte for byte ([details](portableLib/rvss/README.md)). The rest of this entry is the measure before it.

What would help, by this profile: the vector operations in the WebAssembly kernel beside the linear layers, with the same order of additions so that a reading stays the same bit for bit; fewer short-lived arrays in `bundlePart`.

Reproduce in wireVM-webmeet: `node --cpu-prof --import ./tools/simulation/starts162/hooks.mjs SCRIPT`, where SCRIPT calls `aligned(text)` of `tools/simulation/contrasts74/reader.mjs` on ten variants of one long message.

## 25 December 2026 · Proposal: word detail beside the syntax

This is a proposal from the WebMeet session, not a reader failure. State: done as a library of its own, `lib/words` ([library reference](docs/reference/library.md#libwords)), with `tests/words.test.mjs`; no application uses it yet.

**What an application lacks.** A reading gives "every", "the", "three" and "red" alike as a `dependent` of their nominal, and a verb as it is written ("stays", "removed"). The WebMeet drawing tool therefore keeps its own lists of English grammar words to tell them apart: about 110 of its 664 list entries (determiners 24, "all/every" words 8, cardinals 22, pronouns standing as a head 33, other pronoun lists 23; counted by the review of 25 December, 12:55, in wireVM-webmeet `review.md`). On 25 December a shape said in the plural, "Turn all the nodes into circles.", was not understood because the tool compared the written word with the singular it knows.

**What was built** (owner, 25 December: a library only for what is needed, reusable, in this repository, and not mixed with the semantic-goal layer, which failed). `lib/words` holds its own tables and imports nothing else of the package: the function words by class, written by hand; irregular forms and number words, generated from the table `en.forms` of the lexicon. It gives the classes of a function word, the verb of an auxiliary, the value of a number word, and whether a written word is a form of a given word. A first version built on `lib/goal-words.mjs` was replaced the same day.

- The syntax circuit is not changed by one byte. Models trained on it (the WebMeet policies) are not affected; only tools read the detail.
- No reader, strategy, schema or model of this repository is modified. One export line is added to `lib/index.mjs` and one to `portableLib/index.mjs`.
- Only function words are classed. A content word has no class.
- No dictionary of all English words is used: `baseForms` takes regular endings off in every way English allows and the caller compares the result with the words it knows. The two tables are about 27 KB.

**Measured on the lists of the WebMeet drawing tool** (`sop-llm-dataset/worlds/diagram/editor/parameters.json`, 25 December; words of one piece that the library knows as a function word, an auxiliary or a number): determiners 24 of 24, "all/every" words 8 of 8, cardinals 22 of 22, forms of "be" 14 of 14, pronouns of negation 4 of 4, the words for the speaker 3 of 3, heads without content 31 of 33 ("there" and "here" are not classed), negations 4 of 6 ("don't" written as one word is not; a reading gives "n't" apart). The tool's lists of verb forms shrink to base forms: "stay, stays, remain, remains" is two verbs, the 17 forms of its verbs of wanting are 13.

## 24 December 2026 · Names of elements in WebMeet drawing requests

The WebMeet policy copies the name of a node from the reading. Owner's direction of 24 December: the reading says which words name an element, the placeholders of the policy go exactly there, and neither a word list nor a rule in the tools works around a misreading. Reader: rVSS, model `23342f01014c631b…`, portable bundle `0ebcc5f74057f06b…`.

**What it costs, 25 December, 22:23.** On the 261 development requests `heldout-wordings` of nlu-demo, 109 come out right with none of six fits of the day. In 21 of the 109 a name of the request reaches the policy in no value, not even among the spans that WebMeet makes of the reading; among the other 152 requests that is so in none. On `graph-requests`, 1 of 48 and 0 of 152. The names: "paint shed", "Roll call", "transfer tunnel", "start grid", "start arch", "reading aloud", "Wake up" (first word a verb), "folk and blues", "Ink and Nibs", "letter from una" (a joining word inside the name), "Apricot jam", "Air taxis", "arrival board". (An entry of 22:13 said 44 of 109: it was measured without the spans that WebMeet uses and was wrong.) What an application needs: that adjacent words which stand where a name is expected be offered as one nominal, at least as a second reading.

Measured on 461 development requests of nlu-demo, `benchmarks/webmeet/cases/context/starts162` (261 written requests kept out of training and 200 new drawing requests): every node drawn by the model in the review slot of wireVM-webmeet, by what the reading says of the words of its name.

| The words of the name in the reading | Nodes asked for | Nodes nobody asked for |
| --- | ---: | ---: |
| exactly one nominal, its article apart | 770 | 39 |
| a part of one nominal | 45 | 18 |
| hold a word of a clause: verb, modifier, discourse | 29 | 23 |
| two nominals with a relation between | 8 | 8 |
| several nominals | 0 | 10 |
| not found in the text | 21 | 2 |

Reproduce in wireVM-webmeet: `tools/simulation/starts162/sets.sh models/review/candidate.zip FOLDER`, then `node --import ./tools/simulation/starts162/hooks.mjs tools/simulation/starts162/names-in-reading.mjs FOLDER --list`.

Failures, with the exact input, the reading and what an application needs:

| Input | Reading | Needed |
| --- | --- | --- |
| Our store works like this: cart, then checkout, then payment, then confirmation. | `syntax.clause form=imperative verb=checkout`, `syntax.clause form=imperative verb=confirmation`, `payment` under a fragment | four nominals in one coordination |
| seed, then plant, with an arrow between them | two clauses, `form=imperative verb=seed` and `verb=plant` | two nominals |
| Rent, food and transport each point to monthly budget. | `clause form=imperative verb=Rent complement=food`, `clause form=imperative verb=transport complement="each point"` | three nominals as the subject of `verb=point` |
| Commit triggers Unit Tests and Lint. | `clause form=imperative verb=Commit`, its complement a nominal `head=triggers` | `clause verb=triggers subject=Commit` |
| I need two separate pairs: Cat points to Mouse, and Dog points to Bone. | `nominal dependent=Cat head=points`, `nominal dependent=Dog head=points` | `clause verb=points` with the subjects `Cat` and `Dog` |
| Clover patch trains drought, drought trains Wax supply and honey jars. | `nominal dependent=Clover dependent=patch head=trains` | `clause verb=trains subject="Clover patch"` |
| geocoder⏎Map Tiles⏎Browser⏎feedback form⏎The first one points to all the others. | one nominal of five words, `geocoder Map Tiles Browser feedback` | one nominal a line |
| What we want:⏎* conductivity⏎* heater⏎Draw both lists as boxes, the wanted ones in pink. | `clause form=imperative discourse=heater verb=Draw` | `heater` a nominal of the list above |
| a) coil yard⏎b) scale house⏎c) forklift | `clause verb=coil`, nominal `yard b`; `clause verb=scale`, nominal `house c` | the letter with its mark, one nominal a line |

⏎ stands for a line break in the input. Names of two lower-case words whose first can be a verb are read as an order in 29 nodes that were asked for: release notes, finish photo, dye bath, color swatch.

Two requests rather than failures, for the direction above:

| Input | Reading | What an application cannot tell |
| --- | --- | --- |
| Draw a Staging box and a Production box. | `nominal dependent=Production head=box` | that `Production` is the name and `box` the word for the element; the same in "the Clinic box" and "a Report box" |
| We make bread, please draw how. · Tickets come in at Help Desk. | `bread` and `Tickets` are nominals like a name | that they name no element; 39 of the 100 nodes nobody asked for are exactly one nominal of this kind |

### Signs of a list and of a range are dropped, 24 December

rVSS, read through the WebMeet page of 24 December. The owner asked that "create 5 nodes with labels A1.. A5" and lists in any form work. The reading keeps the words and loses the sign between them, so an application cannot tell a range from a list, or one item of a list from the next.

| Input | What the reading gives | What the drawing tools need |
| --- | --- | --- |
| create 5 nodes with labels A1.. A5 | the words `A1` and `A5`, nothing between | the sign of range between the two names |
| Add A1, A2, A3. | `A1` `A2` `A3`, nothing between | the comma: these are three items, not a range |
| Add nodes A1-A5. | one literal word `A1-A5` | two names and the sign |
| nodes N1 – N6 please | `N1` and `N6` | the dash |
| 1) Parser 2) Cache 3) Queue | names "Parser 2" and "Cache 3" (review of 14:12) | "1)" opens an item; each item its own nominal |
| a line that starts with an asterisk or a bullet, one name per line | names not separated (review of 14:12) | the mark opens an item |
| Add Parser, then Cache, then Queue. | the middle name is lost on the page (review of 14:12) | three items |

The node tool of wireVM-webmeet (`wireVMTools/diagram/parameters/series.mjs`) now reads a series from the words alone and has to guess where the sign is gone: two names with the same stem side by side count as a series only when written as one word each, with a gap in their numbers and the sentence speaking of nodes. With the sign in the reading the guess would not be needed.

### Sentences of a story: time phrases and a shared subject, 24 December

rVSS, read through the drawing tools of wireVM-webmeet on 24 December. The owner asked that the page can draw what it understands of a story: who does what to whom, as nodes and labelled arrows. A prototype that reads only the clause, nominal and relation wires gives sensible relations for most clauses ("Ines held the lid" gives Ines, held, lid). Three readings put a wrong thing in the drawing.

| Input | What the reading gives | What a drawing of the story needs |
| --- | --- | --- |
| One morning a boy of about six was watching me through the window. | subject of `watching` is the nominal `One morning`; `a boy` hangs from it by a relation with no marker | subject `a boy`; `One morning` a time phrase of the clause, not an argument |
| That evening we carried the box to my allotment. | `That evening` is a complement of `carried`, beside `the box` | `That evening` a time phrase of the clause |
| So I pick them up and put them somewhere safe. | the second clause, `put`, has the form imperative and no subject | declarative, with the subject of the first clause |

A tool cannot tell "carried that evening" from "carried the box" without a list of nouns, which the owner's rule for tools forbids. A slot of its own for a nominal that says when, and the subject carried over a coordination, would be enough.

### Negations and exceptions in drawing requests, 24 December

rVSS, read through the drawing tools of wireVM-webmeet. The review of 24 December found that a change which a message rules out was made in 15 of 72 hidden messages. The tools now keep a node out of a call where the reading puts it under a negation, an exception or "instead of" (`wireVMTools/diagram/parameters/negation.mjs`). They read only clause, nominal, relation and coordination wires and lists of function words. These readings leave them nothing to go by:

| Input | What the reading gives | What the tools need |
| --- | --- | --- |
| Colour neither Parser nor Cache red. | one nominal, dependent `neither`, head `Parser nor Cache` | a coordination with conjunction `neither … nor`, or a negation, over two nominals `Parser` and `Cache` |
| No arrow from Parser to Cache. | nominal `No arrow` with relations `from` and `to`, under a fragment clause with no negation | a negation on the fragment or on the nominal: `No` is a dependent like any other word |
| Only Parser turns blue. | nominal with dependent `Only`, head `Parser` | acceptable as it is if `only` stays a dependent in every position ("turn only Parser blue", "Parser only") |
| Effective immediately, each node other than Buoy is to take the ellipse form. | a fragment clause with modifiers `Effective`, `immediately`, `other` and subject `each node`; a relation `than` from it to a clause `is` whose subject is `Buoy` | subject `each node` of `is to take`, with `other than Buoy` a relation from that nominal to `Buoy` |
| Point an arrow from Trees at Features, rather than from Checkout. | rejected reading | relations `from Trees`, `at Features`, and `rather than` to `from Checkout` |
| Make everything red but Kiln. | one clause with `discourse=but` and `modifier=Kiln`; no nominal for `Kiln` | a relation with the marker `but` from `everything` to a nominal `Kiln`, as "Delete everything but Parser." is read; the colour word between the two is what changes the reading |
| I put the older kids in charge of tuning, gave the pianist two extra solos and rearranged the seating. | the second clause, `gave`, has the form imperative and no subject; the third has no subject | three declarative clauses with the subject of the first |

"Aside from A and B, …" and "… other than A" come as a modifier of the clause (`Aside`, `other`) and a relation with the marker `from` or `than`; the tools join the two words. One marker `aside from`, `other than`, as "instead of" and "rather than" already come, would let that rule go.

### What the misread names cost, counted by steps

Same model and reader, the five sets of drawing cases of `benchmarks/webmeet/cases/context/starts162` in nlu-demo, 1,049 cases. A name is read well when its words are exactly one nominal, an article before it apart. Reproduce in wireVM-webmeet: `node --import ./tools/simulation/starts162/hooks.mjs tools/simulation/starts162/reading-share.mjs FOLDER`.

| Cases | Count | Whole drawings | Asked nodes right | Nodes nobody asked for | Asked arrows right |
| --- | ---: | ---: | ---: | ---: | ---: |
| every name written for the first time is read well | 619 | 62 of 100 | 95 of 100 | 53 | 76 of 100 |
| one name or more is not | 160 | 30 of 100 | 80 of 100 | 73 | 54 of 100 |
| no new name, only nodes already drawn | 270 | 53 of 100 | 98 of 100 | 14 | 89 of 100 |

A misread name stands in 15 of 100 cases. Those cases hold half of the nodes nobody asked for and half of the missing nodes. Read well, about two fifths of the node mistakes and one sixth of the arrow mistakes would go.

Of 2,113 names written for the first time, about one in ten is not one nominal. By how it is read:

| How the name is read | Names | Inputs, the name in question between ‹ › |
| --- | ---: | --- |
| a word of the name is a verb | 63 | Lead Front Gate into a new box, Payroll, and lead Payroll into another new one, ‹search index›. · Add Furnace first, then ‹Loading Dock›. · Okay now ‹test bench›, and an arrow to it from Quarry · ‹Start› points to Check Stock and Check Credit · ‹Wake up›, shower, breakfast, bus. · The ash blocks ‹sunlight›... · from Mast Rack, ‹paint shed›, Sail Loft and keel blocks · sends the same thing to ‹transfer tunnel›, concourse and Escalators |
| the nominal of the name holds the verb or the names after it | 71 | ‹Invoice queue› supplies Front Gate and backup server. · ‹Claims desk› reports to Greenhouse. · Greenhouse → Museum → Reservoir → ‹Studio› → Greenhouse, one nominal for the whole chain · Flow: claims desk => ‹Bakery›; claims desk => Clinic |
| a word of the name is a marker | 10 | New boxes: ‹To Do›, ‹In Progress›, Done. · add customs, ‹View of Mars›, air taxis · Two more: Comic crab, ‹Queen of Tides›. · ‹Exit to Kent› sends the same thing to transfer tunnel |
| a word of the name is a modifier or a discourse word | 10 | Now ‹Telescope›, pointing to Choir. · from the second to ‹Follow Up›. · Then ‹apron›, which gets pushed by Security |
| the name holds "and" | 3 | Put down Belt Loader, hold, ‹Lost and Found› and Baggage Cart · Put brush jars, ‹Ink and Nibs› and Easels in the top row |

What would help an application most, in this order: a word before a verb in the third person ("Start points", "Commit triggers", "Clover patch trains") is its subject, not an order; a sign such as → or => and a line break end a nominal; a run of capitalised words joined by "of", "to" or "and" is one name.

## 22 December 2026 · Source order for copying values across syntax slots

The portable rVSS reader with weights `23342f01014c` does not always place punctuation and names in
separate syntax slots. In `North Pier=Check Tickets`, a consumer needs both names and the intervening
symbol even when the learned slot includes the equals sign. In `New node please: Collect Gallery` the
reader treats part of the intended name as a verb. These are still open attachment questions.

Call `createReader` with `includeSourceOrder: true` to get `candidate.sourceOrder` on a valid reading.
Each part retains its original spelling, inclusive zero-based word indices and supporting syntax wire IDs.
Quotes and lexical hyphens protect literal values. Boundaries and symbols describe the source only.
A consumer still has to choose which words to copy. There is no correction to the predicted circuit.
For the 39 [development cases](tests/fixtures/webmeet/signs-before.json), the [portable replay](tests/fixtures/webmeet/source-order.json)
kept all circuits and placements identical. See [the comparison](experiments/webmeet/order.mjs),
[regression tests](tests/source-order.test.mjs) and [pworker jobs](tests/fixtures/webmeet/order-jobs.json).

## 22 December 2026 · Preserve hyphens and quoted nominal values

In the portable readers rVSS vsa2k2hmm-d22seg-e1 and brainVSS v24-ka-c24-slim, `Make second-place blue.` used to split the name between a dependent and a head. Reassembling the two with a space produced a different name. rVSS alone retained the hyphen in `Add a node named second-place.`. Quoting the name changed both readings.

The shared reader now tracks the original offsets of quoted and hyphenated spans. It preserves one exact value when the span covers complete slots in a single nominal. The head stays a head and a compound modifier stays a dependent. For `Make red-blue-green blue.`, reserve the compound if the first word allocation fails by taking its middle word for the modifier. Word indices and trained weights stay the same. [Contract tests](tests/literal-spans.test.mjs) cover straight and curly quotes, apostrophes, repeated words and hyphens.

Passages crossing wires retain the original syntax. The reader also exposes the spelling and supporting wire IDs in `candidate.literals`. A consumer using only `candidate.sop` still cannot copy every such passage as a single argument. In `Can the "second place" node from the right be blue?`, rVSS preserves the quoted nominal but still reads “node” as a verb. This is a separate attachment error.

## Open simulations · 18 December 2026

The rVSS model with SHA-256 starting `71d2eb8b` at `3ff239f1` read two continuations. Each numbered turn is zero-based. Keep the original archived readings intact.

- **Fixed in the shared writer.** In [810be855, turns 17 and 19](https://github.com/ml-circuits-research/sop-llm-dataset/tree/930b34d3/dataset/assistant/simulated-conversation-human-continue-2-8-v1), the source and target labels were identical on the wires. Minimal reproduction `Rename "Dina (manager" to "Dina (manager)".` Both nominal heads used to end in `manager`. The writer now preserves the matched bracket inside a quoted span. The two heads differ by the final parenthesis with both straight and curly quotation marks. Run `node --test tests/syntax-contract.test.mjs` and the CPU rVSS reader. The change preserves word indices. It does not combine separate syntax slots.
- **Open.** In the same session at turn 25, the quoted label “review before Thursday” split across three wires. Another nominal swallowed multiple quoted phrases. WireVM had no exact value for the first label and wrote only “review”. Check quotation boundaries and expose the whole phrase with its source span even when the inside has useful syntax.
- **Open.** [22244616, turns 9, 15 and 19](https://github.com/ml-circuits-research/sop-llm-dataset/tree/930b34d3/dataset/assistant/simulated-conversation-human-continue-2-9-v1) failed syntax validation. The originals are in the turns table. Each combines edits to several objects. Check clause and coordination coverage before mapping tool calls.

## Mixed dialogue and drawing

The [reference test archive](https://github.com/ml-circuits-research/sop-llm-dataset/tree/main/dataset/assistant/editor-reference-v1/reader-errors) records one additional failure among 13,169 distinct generated inputs on 16 December 2026. **My boss's name is Bill.** produced no usable reading with `rvss-1494a483bc701735-78e55c8bf3a1f84b`. The alternate reading with `brainvss-1494a483bc701735-885d4e8d00489af7` supplied the role and name. Check preservation of the speaker as owner, the boss as the person named and Bill as the name. A valid circuit alone does not establish those roles.

On 16 December 2026 at revision `237bdd5`, these three exact messages produced no usable rVSS circuit in WireVM. The simulator supplied them in the context of longer sessions. The same messages had valid brainVSS readings and the original plans then executed successfully. This measures the absence of a reading. A nonempty result alone does not validate the other analyses.

| Input | What to preserve |
| --- | --- |
| Connect Poduva to Pakoma. | Imperative, source Poduva and destination Pakoma. |
| Correction, my wife's name happens to be James. | A correction about the speaker's wife and the name James. |
| Correction, my son's name happens to be Linda. | A correction about the speaker's son and the name Linda. |

The [diagnostics](https://github.com/ml-circuits-research/sop-llm-dataset/tree/main/dataset/assistant/editor-dialogue-v1/reader-errors) preserve both reader identifiers and the second reading. Reproduce with [the dialogue input builder and compiler](https://github.com/ml-circuits-research/sop-wireVM/tree/main/experiments/editor/dialogue) and a fresh reading cache. The first request is from training. The two corrections are from the test split and must stay out of training.

A second check of 211,373 new turns with usable rVSS readings found 171,941 turns containing at least one explicit argument checked against a raw syntax value. In [87 occurrences](https://github.com/ml-circuits-research/sop-llm-dataset/tree/main/dataset/assistant/editor-dialogue-v1/reader-observations), a required role appeared only inside a longer value. “Who is my wedding with?” occurred 75 times, “Who is your wedding with?” four times and “Who is my training with?” eight times. The nominal heads were `wedding with` and `training with`. Preserve the event or activity independently of the final preposition. The editor exposed the individual words, so all 87 requests remained executable. This test detects boundaries only, across repeated synthetic forms. [Audit and counts](https://github.com/ml-circuits-research/sop-wireVM/blob/main/experiments/editor/dialogue/reader-audit.json).

## Editor regression cases

The first investigation used revision `2632f3f` on 16 December 2026. The set contains 411 failed attempts on 375 distinct English requests from the training partition. It was selected for rVSS failures. It cannot estimate the error rate of any reader on general traffic or rank them overall.

For “Create the group Flint; move Pearl and Atlas into that group.” rVSS emitted `head="group Flint"`. Both brainVSS and spaCy-direct emitted one nominal with `head="group"` and another with `head="Flint"`. Another rVSS example, “Make the link from Manager to Bean read Room.”, combined the target name, the verb and the new label in `head="Bean read Room"`.

See [case provenance](https://github.com/ml-circuits-research/sop-llm-dataset/tree/main/dataset/assistant/editor-wording-v1/reader-origins) when investigating a failure. Of the first 411 cases, 387 preserve the exact scene and 24 use a representative training scene because the initial log recorded only the wording template. All 411 fail the original argument check on the stored reproduction. The [subsequent rVSS observations](https://github.com/ml-circuits-research/sop-llm-dataset/tree/main/dataset/assistant/editor-wording-v1/reader-observations) stay separate. A row where the original check already passes contributes no recovery. To reproduce, follow the linked instructions below, adding `--observations` for the subsequent cases.

[The validator](lib/syntax.mjs) allows a quoted span of adjacent words. [The rVSS writer](strategies/rvss/writer.mjs) merges neighboring words when the pilot assigns them to the same node and slot, with explicit exceptions. Splitting every multiword head would also change legitimate multiword names. The downstream editor can preserve the whole span and expose its individual words with the same source. This makes a name addressable without fixing incorrect grammatical roles. A regression test for the reader must inspect the original slots before this extra access is enabled.

[The frozen cases](https://github.com/ml-circuits-research/sop-llm-dataset/tree/432b6f8e/dataset/assistant/editor-wording-v1/reader-cases) retain the requests, calls, accepted or rejected syntax and failures, including cases subsequently recovered. [Reproduction instructions](https://github.com/ml-circuits-research/sop-wireVM/tree/6bd297e0/experiments/editor/paraphrases#replaying-the-initial-reader-failures) use `panel_replay.py`. The capture recorded revision `a65dc70` at export. Its changes since `2632f3f` are documentation only. Reader weights were unchanged. We used the first result from each reader and en_core_web_lg 3.8.0 for spaCy-direct.

| Reader | Reference calls with original inputs and with access to individual words |
| --- | --- |
| rVSS | 0 to 392 out of 411. Seven invalid circuits and twelve unresolved compound labels remain. |
| brainVSS | 383 to 407 out of 411. Four unresolved labels remain. |
| spaCy-direct | 399 to 399 out of 411. All twelve remaining cases require a multiword label. Some also lack an isolated shape name. |

For “Create a green star-labelled Core switch”, spaCy-direct placed `star-labelled` together and the words of the label among several other nominal properties. BrainVSS emitted the label as its own nominal. For “Make a orange star and label it Account locked.” all three initially failed to provide the requested label. Test adjacent name words, separate properties, hyphenated modifiers, repeated names and signed numbers together. A correction must preserve both the whole label and the ability to address the parts. The extra word access is a WireVM option for new models. The reader itself still needs work.

## Rejected readings

The first pass had seven distinct rVSS messages without a valid circuit. Reproduce with the same installed release and unmodified English input.

| Input | First validator finding |
| --- | --- |
| Arrange Core, Exit and Client in a top-down tree. | `unknown-key` for `to` on x0 |
| Create a group Atlas containing both North and Gate | `mixed-conjuncts` on x6 |
| Can this arrow be aimed at Ridge rather than where it is? | `coordination-needs-two-conjuncts` on x4 |
| Could you move Open up 11 pixels and across 31 pixels to the right? | `coordination-needs-two-conjuncts` on x4 |
| Change the link from Bean to Sale so it goes to Inbox. | `expected-quoted-words` for a modifier pointing to x10 |
| Set Record to x 521 and y -576. | `expected-quoted-words` for a modifier pointing to x8 |
| Add a node labeled Atlas to the canvas, and by the way the colors so far are nice | `ellipsis-outside-fragment` on x11 |

## Fixes and previous investigations

## Signed integer arguments · 16 December

Previously the coverage tokenizer discarded a standalone minus sign as punctuation. “Move API to x 320 and y -30.” could expose only `30`, and “y -20” could become one span. The syntax checker and station tokenizer now keep a leading sign attached to an integer at a token boundary. Dates, decimal values, ranges like `10-20` and identifiers like `AB-6` retain their previous token boundaries. This change uses the existing weights.

Run `node --test tests/syntax-contract.test.mjs` and `npm test --prefix portableLib` with the native and portable readers installed. The four signed inputs in [the portable test](portableLib/rvss/fixtures.mjs) all expose their signed arguments as separate, citable values. Downstream models can still choose the wrong reference. A request to move by a distance also requires the editor to support relative distances.

## Drawing commands · rVSS · 16 December

The reader at ef6683f2, cache key `rvss-1494a483bc701735`, read 13,880 distinct generated English user messages. In the [WireVM drawing experiment](https://github.com/ml-circuits-research/sop-wireVM/tree/main/experiments/diagram_dialogue), 72 of 5,802 added **training** dialogues had no verified complete path. These messages contain repeated wording with different names. The counts describe this generator, not the overall reader error rate.

- **31 messages returned no valid circuit.** Thirty use the relative clause in “Hi there, I need to create a group Atlas that contains both Gate and Beam.” The other is “I think I need to draw an arrow from North to the teal node — can you help?” Please check relative-clause attachment, coordination and splitting at the dash. The failed return does not establish which one caused it.
- **41 more dialogues returned a circuit but lacked at least one required standalone literal.** All 41 were checked for exact case-insensitive literal availability. Words survive inside a larger span. The editor cannot cite them separately as an object, an old name, a new name or a colour. This is an interface limitation even where the larger span is allowed by the syntax schema.

| Editing operation | Dialogues | Input sample | Literal seen by WireVM | Useful distinction |
|---|---:|---|---|---|
| Add | 16 | Place a diagram node named Beam here. This project is coming together. | Beam here | Name versus location adverb |
| Rename | 10 | Swap the name Panel for West on the diagram | Panel for West | Old and new names related by a preposition |
| Group | 9 | Under new group Panel, place Peak and Leaf. | group Panel | Category and identifying name |
| Colour | 4 | Give Peak the red fill on the current canvas. | Peak the red fill | Object and requested attribute |
| Label | 2 | Arrow — apply label Ridge to it. | label Ridge | Category and label value |

An independent control on 1,124 archived WebMeet requests found all required values present. In all 423 requests ending with “Thanks!”, the reader emitted a separate discourse fragment. The earlier erroneous selection of that word as a name was downstream in WireVM. Keep this distinction when changing the reader.

Reproduce with the [data archive](https://github.com/ml-circuits-research/sop-llm-dataset/tree/main/dataset/toolVSS/diagram-wording-v1) and `python "$DD/wording_audit.py"` from sop-wireVM after loading the data. The drawing policy never tokenizes fused spans or repairs the parse itself.

## Previous service audit · 15 December

**Priority.** Check the grammatical role of clock markers, then incomplete readings of questions.
Keep relative calendar arithmetic and assignments to service fields in WireVM.

## What the 42% measures

The first archived toolVSS transfer model chose the right method in 3,076 of 3,678 local calls
and got the whole operation right in 1,556 (42.3%). The model trained with spaCy-direct and used rVSS at inference.
The active service and earlier operations were already observed. The test measures exact agreement with a simulator.

Of 2,122 failures, 39 had even one nonempty message without an accepted reading in the observed prefix.
A valid circuit may still have the wrong subject, verb or attachment. This count only bounds complete reading failures.

## What to test in the readers

**“At 6:05 am the returning flight arrives.”**
rVSS makes an imperative clause with `verb="am"`. Keep the time together and preserve “arrives” as the predicate.

**“No, make that 9:30 am on the 4th of March.”**
spaCy-direct makes “9:30” the subject of “am”. Check the time attachment and preserve the correction.

**“From who and for how much?”**
rVSS links an ellipsis to a clause without a verb. Validate both parallel fragments before accepting that edge.

**“From which city to depart from?”**
rVSS returns a missing `from` and a wrong target type. Check repeated markers with a stranded preposition.

**“Is there anything else I can assist you with today?”**
brainVSS reports `no finished reading`. Record why all candidates terminate. Check a valid alternative before returning empty.

Across 68,481 distinct nonempty test messages, 68 had no accepted rVSS circuit and one had no spaCy-direct circuit.
On 2,625 messages with a single free-standing “am” after a clock-like number, spaCy-direct marked it as a
verb or auxiliary on 337, rVSS on one. This diagnostic flags suspicious parses. It cannot tell whether they changed a call.
On the smaller shared panel of 99 such messages, brainVSS flagged none and failed to finish one reading.

Use “I am leaving at 6:05 am.” as a contrast. The three readers currently keep the auxiliary and time distinct here.
Vary positions, hours, punctuation and verbs on fresh data. Count wrong predicates, rejected circuits and regressions on real auxiliaries separately.
Keep the [alignment and ellipsis checks](docs/schema/rules.md) and enforce the [syntax boundary](docs/schema/correctness.md).

## Clock correction, 15 December 2026

The built-in spaCy-direct and spaCy beam readers now reparse a verbal clock suffix
with the time as one token. Source characters and offsets are preserved. The rule
excludes “am I” and does not reinterpret “I am”. It requires a valid 12-hour numeral.
The [before and after audit](docs/handoffs/wirevm-clocks.json) on the same full spaCy-direct population
found **0 of 2,625** flagged predicates after the change, down from 337.
All 567 changed messages contained a numeric “am” expression. No accepted reading became empty.
Other attachments can still be wrong, including “arrives” read as a noun in the first example.
No trained chat result is attributed to this correction.

With the English large pipeline configured, run
`node --test tests/spacy-clock.test.mjs` for both readers.
For the aggregate check, read the same sorted test texts in an empty cache and
run the audit script’s `literal_audit` on that mapping with the 2019 simulation year.

## What belongs in WireVM

* rVSS retained the words in 6,787 of 6,795 date mentions and 6,603 of 6,609 time mentions
  matched by the existing narrow recognizer. The remaining mentions had no reading.
  This checks the presence of words, without proving attachment or covering relative dates.
* In “the 4th of March” the words and the relation can survive while the downstream converter expects month first.
  “This Sunday” needs an explicit reference date. A reader must never guess the service calendar.
* In 1,453 failures at least one logged value was unavailable to its field. Only 222 lacked exclusively dates or times.
  Of 224 missing time arguments, 217 already existed under another role.
  The receiving fields had no learned time unit. This calls for testing transfer with evidence, including wrong transfers.

## Reproduce

Use this checkout at `162d1cf`, rVSS `vsa2k2hmm-d22seg-e1`, brainVSS `v24-ka-c24-slim`
and spaCy-direct with `en_core_web_lg` 3.8.0. Run each sentence through [createReader](docs/guides/run-a-formalizer.md#read-one-message-from-code).
Inspect the first candidate, `error` and `rejected[].check.findings`.

After [preparing both caches and the sample](https://github.com/ml-circuits-research/sop-wireVM/blob/7623ff9f/experiments/trajectory/replay-readers.md)
in sop-wireVM, keep the sample cache at `$BASE/sample/cache` and run

```bash
source experiments/trajectory/readers.sh
python "$J/reader_audit.py"
```

[Audit and counts](https://github.com/ml-circuits-research/sop-wireVM/blob/7623ff9f/experiments/trajectory/reader-audit.json) · [Method](https://github.com/ml-circuits-research/sop-wireVM/blob/7623ff9f/experiments/trajectory/reader_audit.py).
Examples and measurements use the [Schema-Guided Dialogue test split by Rastogi et al.](https://github.com/ml-circuits-research/sop-llm-dataset/blob/65efa5d2/dataset/toolVSS/DISCOURSE.md)
under [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/). The contrast is an additional control.
Keep inspected test messages out of training.

---

Up: [Formalizers](docs/formalizers/README.md) · Next: [Run a formalizer](docs/guides/run-a-formalizer.md)

## WebMeet rejected readings · 22 December 2026

rVSS `vsa2k2hmm-d22seg-e1`, same weights in both runs. The [source inventory](tests/fixtures/webmeet/sources.json) identifies the simulation receipts. The [166 inputs](tests/fixtures/webmeet/failures.jsonl.gz) are visible training material. The [original circuits](tests/fixtures/webmeet/before.jsonl.gz) and [candidate circuits](tests/fixtures/webmeet/after.jsonl.gz) share the same order and IDs.

- In `We had a long debate about where to put Mexico City`, clause x4 had no verb. A clause without a verb must be a fragment. A fragment can share an explicit verb through an existing ellipsis chain only.
- In `answer48-neutral.risk-3`, the single word “more” was a dependent with no head. A lone nominal span must have a head. See the [structural regression tests](tests/rvss-structure.test.mjs). The validator still rejects competing subjects.
- [Before](tests/fixtures/webmeet/before.json), the reader rejected 131 of 100,553 supplied drawing texts and 35 of 3,780 interview replies. Another 100 drawing assignments had no text. [After](tests/fixtures/webmeet/after.json), 100 of the 131 and 13 of the 35 yield valid syntax. **Open** issues remain on 31 drawing texts and 22 replies, including duplicate roles, missing keys, quotations and malformed conjunctions. Syntactic validity alone cannot establish correct attachment.
- [Paired controls](tests/fixtures/webmeet/controls.json) show 300 identical accepted circuits on the short drawing panel. In a [separate audit](tests/fixtures/webmeet/targets.json) of the earlier relabel54 run, all 300 circuits were valid. Fourteen requests lacked a complete downstream value. The words were present in the reader output. This overlap with policy errors cannot assign a causal fraction to the reader.

Reproduce from the workspace with [collection](experiments/webmeet/collect.py), [replay](experiments/webmeet/replay.mjs), [controls](experiments/webmeet/controls.mjs) and [target inventory](experiments/webmeet/boundary.mjs). Use a fresh output prefix for replay and a clean copy for controls. The original browser bundle is in nlu-demo at 83233b42. Build the candidate with `node portableLib/build.mjs --bundle-only`. [Run ledger](tests/fixtures/webmeet/jobs.json) includes the initial failed import and the full test run. The repository isolation test already failed on d04bb33f with the same 66 distinct findings.
