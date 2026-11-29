# brainVSS E1c: why it groups words into wires worse than rVSS

This page: where E1c (the book's reader made recursive, with the stack parts added on 2026-11-29) loses against the
held-out rVSS on fresh sample f, class by class with counts; what the code does at those places; what an oracle
recovers for every type of decision; the verdict on the owner's three hypotheses; what Codex Astra and Codex Sol
answered when asked the same question without our conclusion; the fixes proposed. Kind: Explanation (a diagnosis).
Written 2026-11-30. Read with [README.md](README.md), [ASTRA-ROOT-CAUSE.md](ASTRA-ROOT-CAUSE.md),
[SOL-ROOT-CAUSE.md](SOL-ROOT-CAUSE.md) and the question both received, [ROOT-CAUSE-QUESTION.md](ROOT-CAUSE-QUESTION.md).

Words used. A **wire** is one line of a circuit (clause, nominal, relation, coordination). The reader keeps a **stack**
of open wires; at every word it may **close** wires (the close gate), **open** wires (the open gate), then it **places**
the word at a key of the wire on top. The **label's moves** are the moves a fixed procedure (the oracle,
`strategies/rvss/hierarchy-checks/v2/oracle2.mjs`) derives from the label's circuit. The **skeleton** of a reading is
its operations without the keys: open with its type, coordination with the stars it gathers, claim with its star,
place, close, and whether a closed wire is held aside. A reading with the label's skeleton has the label's grouping.
**Teacher forcing** = the reader is asked each decision on the label's own path. **Free running** = it reads alone.
**Fresh f** = the 2,581 messages of the fresh sample whose label derives, never trained on by either reader.
**E1c** = run `e1c-s1`. **Held-out rVSS** = `../b3/` epoch 8, trained without the fresh-f texts, teacher forcing only.

## Bottom line

[BOTTOM-LINE]

## 1. Where the lost messages are

Free running, fresh f. E1c is `e1c-s1` read with beam 8; rVSS's circuits are turned into moves by the same oracle
(`derive-circuits.mjs`). A message counts as grouped right when its whole skeleton is the label's.

**By class of message** (each message in the first class that applies; `rootcause/support.py`, `message-class.json`):

| Class of message | n | E1c grouped right | rVSS grouped right | Gap (messages) |
| --- | ---: | ---: | ---: | ---: |
| A1. the label needs reopen or point (rVSS's two moves that E1 does not have) | 111 | 0 | 35 (31.5%) | 35 |
| A2. the label opens a wire after the last word where E1's walk has already ended the message | 67 | 0 | 5 (7.5%) | 5 |
| A3. another move the walk cannot make | 6 | 0 | 0 | 0 |
| B. the walk can write the label; a coordination opens inside a clause or a relation | 153 | 1 (0.7%) | 73 (47.7%) | 72 |
| C. none of the above; some word closes 2 or more wires, or opens 2 or more | 1,211 | 709 (58.5%) | 875 (72.3%) | 166 |
| D. none of the above | 1,033 | 840 (81.3%) | 910 (88.1%) | 70 |
| all | 2,581 | 1,550 (60.1%) | 1,898 (73.5%) | 348 |

Classes A and B hold 337 messages (13.1% of the sample) where E1c is right once; rVSS reads 113 of them. They are 112
of the 348 messages of the gap (32%). The other 236 (68%) are in C and D, where E1c is not blocked but decides worse.

**By kind of first divergence** (the first word whose skeleton differs from the label's; `rootcause/diverge.py`):

| First divergence | E1c | rVSS |
| --- | ---: | ---: |
| closes fewer wires than the label, then opens the same types (same material, attached lower) | 224 | 169 |
| closes more wires than the label, then opens the same types (same material, attached higher) | 212 | 102 |
| closes more wires, and other opens | 139 | 85 |
| closes fewer wires, and other opens | 97 | 51 |
| opens too few (places the word where the label opens a wire) | 126 | 105 |
| opens too many (opens where the label places) | 77 | 63 |
| type of what opens | 79 | 46 |
| the label needs reopen or point | 39 | 16 |
| a closed wire held aside where the label attaches it, or the converse | 24 | 11 |
| claims, gathers, or closes after an open | 14 | 24 |
| no reading (the circuit does not derive) | 0 | 11 |
| all | 1,031 | 683 |

The number of closes at a word is wrong first in 672 messages of E1c against 407 of rVSS: 265 of the 348 (76%). In
797 of E1c's 1,002 first divergences inside the words the wire on top is a nominal (rVSS 480 of 651).

**By what the label does at the word** (hazard = first divergences / words reached with the skeleton still right, so a
class is normalised by how often it occurs and by how often the reader got there; `rootcause/fine.py`,
`word-classes.json`; "excess" = E1c's divergences minus rVSS's scaled to E1c's reach):

| The label at the word | E1c | rVSS | Ratio | E1c's excess |
| --- | ---: | ---: | ---: | ---: |
| at most 1 close and at most 1 open | 514 / 18,172 = 2.83% | 332 / 20,106 = 1.65% | 1.71 | 211 (47%) |
| 2+ closes or 2+ opens | 342 / 1,824 = 18.75% | 255 / 2,117 = 12.05% | 1.56 | 119 (27%) |
| a coordination opens inside a clause or relation | 108 / 111 = 97.3% | 27 / 145 = 18.6% | 5.2 | 87 (20%) |
| reopen or point | 38 / 38 | 14 / 58 = 24.1% | 4.1 | 28 (6%) |

By the number of leading closes (all words): 0 closes 420 / 15,885 = 2.64% against 280 / 17,718 = 1.58%; 1 close
344 / 3,147 = 10.93% against 176 / 3,388 = 5.19%; 2 closes 103 / 427 = 24.1% against 94 / 518 = 18.2%; 3+ closes
135 / 686 = 19.7% against 101 / 851 = 11.9%. By the number of opens: 0 opens 2.85% against 1.26%; 1 open 5.08% against
3.10%; 2 opens 183 / 900 = 20.3% against 135 / 1,003 = 13.5%. By depth of the stack before the word: 1 wire 2.65%
against 1.72%; 2 wires 5.98% against 2.81%; 4 wires 8.13% against 4.42%; 6+ wires 14.5% against 8.3%.

**The close decisions one by one** (`rootcause/gates.py`). At a word where the label closes k wires, a reader that
closes one wire at a time takes k + 1 decisions: "close" for the wires 0..k-1 from the top, then "stay" for wire k.
Wrong / asked, on the words reached with the skeleton right:

| Decision at the word | E1c | rVSS | Ratio |
| --- | ---: | ---: | ---: |
| first decision, the label closes | 274 / 4,260 = 6.43% | 180 / 4,757 = 3.78% | 1.70 |
| first decision, the label stays | 174 / 13,304 = 1.31% | 112 / 15,137 = 0.74% | 1.77 |
| second decision, the label closes again | 9 / 1,026 = 0.88% | 7 / 1,305 = 0.54% | 1.6 |
| second decision, the label stays (stop after one close) | 94 / 1,895 = 4.96% | 25 / 2,147 = 1.16% | 4.3 |
| ... of which a coordination then opens there | 81 / 87 = 93.1% | 13 / 117 = 11.1% | 8.4 |
| ... of which anything else | 13 / 1,808 = 0.72% | 12 / 2,030 = 0.59% | 1.2 |
| third decision, the label closes again | 17 / 632 = 2.69% | 21 / 819 = 2.56% | 1.05 |
| third decision, the label stays | 53 / 296 = 17.9% | 39 / 372 = 10.5% | 1.7 |
| fourth and later, the label closes again | 24 / 633 = 3.8% | 15 / 750 = 2.0% | 1.9 |
| fourth and later, the label stays | 25 / 233 = 10.7% | 12 / 349 = 3.4% | 3.1 |

Continuing a run of closes is as safe in E1c as in rVSS. Stopping it is where E1c is worse, and nearly all of that is
one case: after one close, staying in the wire below so that a coordination can open in it (81 of 94). By type of the
wire asked: a nominal that should close is missed 286 / 4,377 (rVSS 187 / 4,978), a nominal that should stay is closed
206 / 6,419 (rVSS 134 / 7,305); a relation that should close is missed 2 times in 1,211, a clause 34 in 942.

**Coordinations by where they open** (words reached with the skeleton right): at the message level E1c has the word's
skeleton right in 167 of 173 (rVSS 191 of 204); inside a clause 0 of 52 (rVSS 52 of 66); inside a relation 3 of 59
(rVSS 68 of 82). At its 108 failures E1c closes more wires and opens the coordination higher, mostly at the message
level over a whole clause, in 88; closes more and opens none in 12; other 8. The greedy decode, `e1cc` (E1c with the
coordination drawing) and `e1b` (no stack parts) do the same (92%, 87%, 95% wrong at the "stay" before such a
coordination). The fresh-f labels have 347 coordinations at the message level, 95 inside a clause, 113 inside a relation.

**Keys before grouping.** 267 of E1c's 1,031 first grouping divergences come after a wrong word key of its own earlier
in the message (rVSS: 105 of 683). In 80 of the 324 where E1c closes fewer wires than the label, the label's next close
was not allowed in E1c's state by a declared constraint (a nominal closes only with a head: E1c had keyed the head as a
dependent). rVSS runs with those constraints off; the same count on its readings is 32 of 223.

**Messages with the skeleton right but a label wrong:** E1c 193 (close atoms or holder key 133, word key 57, claim key
3); rVSS 119 (102, 12, 5).

## 2. What an oracle recovers, per type of decision

[ORACLE]

## 3. The mechanism: how E1 holds the stack and what each gate sees

**The stack.** Both readers keep the open wires in the same explicit list (`core.State.stack`); it is not a VSA vector
in either. Both close one wire per step: several closes at one word are several decisions in a row, each on the wire
that has just come to the top. Neither has one decision "close down to level j".

**E1's walk at a word s** (`decode.py`, `step_word`):

| Step | Decision | What it reads |
| --- | --- | --- |
| 1 | close gate of the wire X on top: close or stay (asked only if the declared constraints let X close) | below |
| 1a | a closing wire: its close atoms, then its key in the wire below, or held aside | the route book's cleanup of its condensed kind star |
| 2 | open gate of s in the wire on top: nothing, nominal, relation, clause, coordination (at most 3 opens per word) | the same vector as the close gate, on the new top |
| 3 | the key of s in the wire on top | the route book (five drawings, vote, cleanup) |

After 1 and after 2 the walk returns to 1. After the last word every wire that can close is closed, and the message
ends at the first moment the message level holds nothing aside.

**What the close gate and the open gate see** (`model.py`, `core`, `stack_gates`; one vector of 7 numbers per context):

| Part | Content |
| --- | --- |
| linear part | the kind of s (64 probabilities), the type of X, which keys of X are still empty, how many stars are held aside (0 to 3), two distances (to X's first word, to X's previous member) |
| G1 (gate memory 1) | one bound code: type of X x kind of X's opener x kind of s x distance; nearest of 256 learned key stars; the value is 7 gate numbers |
| G2 | the same with X's previous member in place of the opener |
| G3 (E1c) | one bundle bound with the kind of s: for X, its holder and the next wire below, each a sum of five role-bound stars (type, opener kind, last member kind, last closed child's kind with its key, empty keys), each tagged with a depth star (0, 1, 2); nearest of 256 keys |
| G4, G5 (E1c) | type of X x kind of s x kind of the next word (of the word after it) |
| gs (E1c) | 56 numbers: the route book's votes for s placed in X and in the holder, as a word or as the opener of a nominal, relation, clause |

What the gates do not see: how many wires were already closed at this word; the last closed wire as such (only as the
new top's last member); the depth of the stack beyond three wires; the keys of X's earlier members (only which keys are
filled); the key X will take in its holder (E1 chooses it when X closes; rVSS when X opens, and then shows it to every
later decision); the words before s other than through X's opener and previous member.

**Can E1 express several closes or opens at one word?** Yes, as a chain: the probability of k closes is the product of
k "close" answers and one "stay" answer, each read on a window of three wires. Continuing the chain works (table in
section 1). **Can it know the depth?** Only "no holder" or "no wire below the holder". **Is the boundary signal
representable from what the gate sees?** For ordinary words yes: the gate has the kinds on both sides of the boundary
and the state of the two wires that compete for the word. For the stay before a coordination inside a wire it is not a
question of representation: the state the reader is in at that moment does not occur in training (section 4, cause 1).

**VSA arithmetic of the gate signals.** A phase-normalised bundle of k stars keeps about 0.886/sqrt(k) of each. In G3 a
role's star keeps 0.886/sqrt(5) x 0.886/sqrt(3) = 0.20 of itself in the query, 9 times the scatter of unrelated stars
at D = 1024 (0.022): the three wires are readable, the bundle is within capacity. A gate memory answers by the nearest
of 256 key stars (its softmax is sharp: [SIGNALS]); so inside one memory evidence does not add up, it selects one of
256 cells; evidence adds only across the five memories and the linear part. rVSS scores each move by the similarity of
each part of its view (a bundle of 5 to 30 terms) to prototype stars, which is linear in the terms: every term of the
view adds its vote.

**rVSS, for the same decisions** (`strategies/rvss/model/core.py`, `net.py`):

| Aspect | rVSS | E1c |
| --- | --- | --- |
| the state shown in training and in reading | one function (`State.view`) on the live state, in both | two builders: training from the label's final tree (`prep.py`, `model.resolve`), reading from the live state (`decode.ctx`) |
| what a decision sees | the kinds of the words -3..+4; the wire on top in full (opener, its key in its holder, last 6 words with their keys, last 5 children with keys and types, filled keys, size); the holder (3 words, 2 children); the grandparent's opener; the depth (1 to 8); the types of the top 3 wires as one atom; the stars held aside with type and depth; the last closed wire (type, where it went); the last two moves; the moves since the last placed word | the table above |
| the decision | one softmax over 45 whole moves: `close` with its atoms, `place` with its key, `open` with its type and its key in the holder, `coord`, `claim`, `reopen`, `point` | close gate (2 options), then open gate (5), then the key (cleanup); the holder key when the wire closes; no reopen, no point |
| scoring | per move and per part of the view, similarity to 4 prototype stars, summed over the parts | five nearest-key memories plus linear parts, summed |
| declared constraints (a nominal closes only with a head, ...) | off (it learned them) | on: a wrong key can forbid a close |
| training | cross-entropy on the label's moves, teacher forcing, 8 epochs | gate, key and atom cross-entropies and the per-wire cosine, teacher forcing, 5 epochs in all (1 with the stack parts) |

## 4. Diagnosis

### Cause 1 (proven): the gates are trained on a state the reader never sees, wherever a conjunct waits in its holder

Under the oracle's conventions a coordination opens at its conjunction. Until then each finished conjunct sits in the
holder, at the key the coordination will take ("I need [two bedrooms] and ...": the nominal is the clause's complement
for now); when the coordination opens it gathers the conjunct out of the holder.

- **Reading** (`decode.py`, `members`, `ctx`): the holder's context is built from its children as they stand. The
  waiting conjunct is there: it is the previous member, its key is filled, it is the last closed child.
- **Training** (`prep.py`, `nb_of`; `model.py`, `resolve`): the holder's context is built from the label's final
  tree: "the longest prefix of the wire's final rows that are already members". In the final tree the conjunct belongs
  to the coordination, not to the holder, and the coordination's row is not a member yet. So the record shows the holder
  without the conjunct: its key empty, the previous member several words back.

Two consequences. In training the missing conjunct is itself the answer (a wire whose last words belong to nobody
visible is a wire where a coordination is about to open): a leak. In reading the conjunct is present, a state the gate
only ever met with the other answer (a finished clause or relation followed by "and": close it), so it closes up to the
message level and coordinates there. Evidence:

[CONTEXT]

rVSS builds its view with one function on the live state in training and in reading, so it has no such gap.

### Cause 2 (proven): moves the walk cannot make

Whatever the gates answer, E1's walk cannot write 184 of the 2,581 labels (7.1%; `rootcause/support.py` replays the
label's moves through the rules of `step_word`):

| First move the walk cannot make | Labels | rVSS groups right |
| --- | ---: | ---: |
| reopen (65) or point (46): not built | 111 | 35 |
| after the last word, a coordination opens at the message level over closed top wires (the walk ends the message as soon as nothing is held aside; the README says the message level "may still open ... a coordination", and the training records contain that decision) | 60 | 5 of the 67 |
| after the last word, a wire opens while another could still close (closing is forced) | 7 | (in the 67) |
| other (a close a declared constraint forbids on the label itself, a coordination with nothing to gather on top) | 6 | 0 |

### Cause 3 (measured, not reduced to one defect): weaker single decisions at nominal boundaries

In classes C and D (2,244 messages, 236 of the gap) nothing blocks E1c; its decisions are wrong 1.6 to 1.8 times as
often as rVSS's, at every depth and for every number of closes, and four times out of five on a nominal: does this word
continue the nominal ("Pet food", "Bar A", "Idea 260 240"), start a relation inside it, or belong to the wire below
("the attendee on Design review", "a room called Birch on the third floor")? The largest excesses over rVSS by the
label's event: a word that continues a nominal (118 / 4,974 against 52 / 5,713); a nominal that stays while a
marker-less relation and a nominal open in it (62 / 257 against 28 / 283); one close then the word placed in the clause
(49 / 855 against 16 / 918); one close then a relation in the clause (81 / 442 against 55 / 480); three or more closes
then a relation in the clause (53 / 131 against 36 / 168); the first word of a message opening a nominal (34 / 805
against 14 / 803).

[PROBE]

## 5. The owner's three hypotheses

[VERDICTS]

## 6. What Codex Astra and Codex Sol answered

Both received [ROOT-CAUSE-QUESTION.md](ROOT-CAUSE-QUESTION.md): the mechanism as code excerpts, the tables of
section 1, twenty failing messages, and the owner's three hypotheses, without our diagnosis and without the context
check. One error in what they were sent: it says rVSS was trained "teacher forcing, then roll-in"; the held-out rVSS
had no roll-in (the dag12 roll-in data was left out), so the roll-in they both list as a possible confound is not one.

**Astra** ([ASTRA-ROOT-CAUSE.md](ASTRA-ROOT-CAUSE.md)):

- "The strongest code-level explanation is a training/reading mismatch at precisely the point where a holder must stay
  open for an internal coordination": training lists the holder's final children and `nb_of` stops at the first one
  not yet a member, so the temporary conjunct is absent; reading enumerates the current children and sees it. It gives
  this as the reason for the direction of the error (81 / 87 wrong stays before a coordination against 1 / 378 before a
  relation), and adds that the share of the lost messages it causes "is unmeasured".
- 35 messages of the gap are in the labels that need reopen or point (an action-set limit).
- The remaining 236 start at ordinary nominal boundaries. Two mechanisms it holds credible: wrong keys before the
  decision that change what may close (its example: "dorms" keyed as a dependent, so the nominal cannot close at
  "split"), and rVSS's different evidence (recent keyed words, the wire's key in its holder, the last closed wire, the
  move history, the word window, one score in which `close` competes with the particular `place` or `open`). "No
  defensible allocation of the remaining 236 messages among those causes is possible from these runs."
- H1 undecided (no decoder-only cleanup error shown; the 1/sqrt(D) scale in the gate memories deserves a saturation
  check). H2 undecided (the 0.897 cosine is computed with the label's children and origins, so it validates no
  free-running grouping). H3 confirmed "as a localized failure, especially stopping repeated closes"; "there is no
  missing general multi-pop operation"; "multiplicity cannot explain the whole gap".
- Other defects it lists: the kind of a child taken from its final contents (wrong before a reopen); claim contexts
  after a coordination has gathered (training forces zero members, reading shows them); stay records written without
  the reader's test that the wire may close; the end of the message (its examples 11 and 19 need a coordination opened
  after the last word, which the walk excludes).
- Fixes: (1) inside the design, train the existing gates on the exact live state and the legal decisions of the reader,
  with one context builder; (2) a proposed extension, give the close gate explicit evidence of what staying would allow
  (the just-closed child, the competing continuations), tested first with the binary gate, then with the alternatives
  scored together.

**Sol** ([SOL-ROOT-CAUSE.md](SOL-ROOT-CAUSE.md)):

- "E1c most often loses the grouping by choosing the wrong stack level for the next word. The clearest case is an inner
  coordination." Its main defect in the code is the same one: "the main training replay reconstructs a final-tree prefix
  where decoding uses live membership ... a train/read mismatch on a correct oracle history, with future tree membership
  influencing which past evidence training exposes."
- Reopen and point: "a proven action-support gap" (114 labels, rVSS reads 35).
- The same split of the gap: 35 (unsupported moves), 77 (inner coordination outside that class), 236 (neither).
- H1 undecided, H2 undecided as a cause of grouping errors, H3 confirmed "as a difficult decision regime": "308 of the
  351 excess in-word divergences occur at words whose labels have zero or one leading close ... a multi-pop operation
  would leave the main decision problem intact."
- Other defects: the alternative records of the soft receivers describe the wire below before the close that leads to
  it; the end-of-message loop; the reader's close rule absent from training; a possible overflow in the decoder's
  `log1p(exp(g))` (no evidence that it happens).
- Fixes: (1) inside the design, train the gates on the live replay with one state-to-context path and the same legality
  checks, let legal opens after the last word compete, show the close gate what just closed; (2) a proposed change to
  the book, one learned next-action distribution in which close, coordination, open and place compete on the repaired
  state, with the holder key at open and reopen/point as separate switches.

**Where the three diagnoses agree.** All three found, independently, the same defect behind the coordinations inside a
wire (the final-tree prefix in training against the live members in reading), the same support gap (reopen, point), the
same reading of the multiple closes (both readers pop one wire at a time; a multi-pop move is not what is missing), and
the same first fix (one context builder, the gates trained on the state as read). Neither Codex model had our context
check or the oracle runs.

**Where this page adds to them or differs.**

| Point | Astra and Sol | This page |
| --- | --- | --- |
| share of the gap the mismatch causes | "unmeasured" | measured: [CONTEXT-SHORT] |
| H1 | undecided, ask for a comparison of the two paths on identical states | measured (section 5) |
| H2 | undecided | refuted for grouping: no gate reads the voted address or the reading's star (section 5) |
| H3 | "confirmed" as a hard regime, not as the cause of the gap | the same counts; verdict "partly" (section 5) |
| the end of the message | seen in two examples, not counted | 67 labels cannot be written (cause 2) |
| a wrong key that forbids a close | proposed as a mechanism, not counted | 80 of E1c's first divergences (rVSS's readings: 32) |
| roll-in as a confound | listed by both | not one: our question was wrong on this point, the held-out rVSS had no roll-in |
| one softmax over whole moves (Sol's second fix) | proposed | to be tried only on the repaired records and with every legal move in it: the local softmax tried in E1c step 2 listed only some alternatives and read worse (README) |

## 7. Fixes

Ordered by certainty and by gain per effort. Fixes 1 and 2 repair E1 inside the book's design: no part is dropped
or replaced. Fix 3 changes the gate and is a proposal for the owner.

**Fix 1. One state for training and for reading (repair).** `prep.py` must describe every wire by its members as they
stand at the decision (a waiting conjunct included, at the key it holds for now), for the wire asked, its holder and
the wire below; the simplest way is one context function used by `prep.py` and `decode.py`. The same repair covers the
smaller gaps of the same kind that Astra and Sol list (claim contexts after a coordination has gathered; the close test
the reader applies and training does not). Then one epoch from `e1c`. What to measure: the stay before a coordination
inside a wire (now 81 / 87 wrong; rVSS 13 / 117); such coordination words read right (3 / 111; rVSS 120 / 148); class B
(1 / 153; rVSS 73); coordination at the message level must not fall (167 / 173); `rootcause/context_check.py` must show
no decision whose members differ. Expected: [FIX1-GAIN].

**Fix 2. Let the walk write what the labels contain (repair).** (a) After the last word, the open gate is asked at the
message level even when nothing is held aside, so a coordination can open over the closed top wires (60 labels; the
training records already hold this decision, the decoder never asks it), and a wire that may still receive something is
not closed by force (7 labels). (b) Reopen and point, rVSS's two remaining moves (111 labels; rVSS reads 35 of them).
What to measure: the labels the walk can write (now 2,397 of 2,581; `rootcause/support.py`), and grouping on classes A1
and A2 (now 0).

**Fix 3. A gate that adds up the evidence (a proposal: it changes the book's gate).** [FIX3]

## 8. Files

| File | What |
| --- | --- |
| `rootcause/diverge.py` | the moves cut per word, the first skeleton divergence and its kind, hazards by class |
| `rootcause/gates.py` | the close decisions one by one along the label's path |
| `rootcause/fine.py` | hazard by the label's exact event at the word, sorted by E1c's excess over rVSS |
| `rootcause/support.py` | the labels E1's walk cannot write; grouping divergences after a wrong key |
| `rootcause/context_check.py` | the gates' scores with the training record's context against the decoder's context, on the label's path |
| `rootcause/oracle_decode.py`, `oracle_summary.py` | greedy E1c with an oracle for one class of decisions; what each recovers |
| `rootcause/tf_ablate.py` | teacher forcing with hard cleanup, unit modulus, one drawing or one gate part removed |
| `rootcause/probe.py` | a plain network on what the gate sees, and on that plus rVSS's view |
| `rootcause/build_pack.py` | builds the question sent to Astra and Sol |

Data (git-ignored): `.local-data/brainvss/rootcause/` (`diverge.json`, `gates.json`, `fine.json`, `classes.json`,
`support.json`, `context-check-e1c.json`, `oracle.json`, `tf-ablate.json`, `probe.json`, the readings of every oracle).

```sh
R=.local-data/brainvss/rootcause; G=.local-data/brainvss/b1/fresh-f.jsonl; PY=/home/salboaie/nlp-venv/bin/python; S=strategies/brainvss/e1
node $S/derive-circuits.mjs .local-data/brainvss/b3/rvss-nf.jsonl $G $R/rvss-nf.moves.jsonl $R/rvss-nf.outs.jsonl
E=.local-data/brainvss/e1/decode/e1c-s1-fresh-f-b8n-decoded.jsonl
$PY $S/rootcause/diverge.py $G $R/diverge.json e1c_raw=$E rvss=$R/rvss-nf.moves.jsonl
$PY $S/rootcause/gates.py $G $R/gates.json e1c=$E rvss=$R/rvss-nf.moves.jsonl
$PY $S/rootcause/fine.py $G $R/fine.json e1c=$E rvss=$R/rvss-nf.moves.jsonl
$PY $S/rootcause/support.py $G $R/support.json $R/diverge.e1c_raw.rows.jsonl $E
$PY $S/rootcause/context_check.py .local-data/brainvss/e1/runs/e1c-s1 $R/context-check-e1c.json --kw-first --limit 450
$PY $S/rootcause/tf_ablate.py .local-data/brainvss/e1/runs/e1c-s1 $R/tf-ablate.json --limit 1000
$PY $S/rootcause/probe.py .local-data/brainvss/e1/runs/e1c-s1 $R/probe.json
```
