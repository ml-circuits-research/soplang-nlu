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

E1c groups 1,550 of the 2,581 fresh-f messages right, the held-out rVSS 1,898: a gap of 348 messages. The gap is not
one fault in how the stack or the boundary is represented. Both readers keep the same explicit stack and close one
wire per step, and E1c continues a run of closes as safely as rVSS. The 348 messages have three causes:

1. **72 messages: a coordination inside a clause or relation, never read right** (words read right 3 of 111; rVSS 120
   of 148). The gates were trained on the label's final tree, in which a conjunct waiting in its holder is not a member
   of the holder; the reader shows it. On the same model and the same 153 decisions, the gate is right 149 times with
   the training record and 11 times with the reader's own context. Proven, and repaired in the records (`prep.py --live`).
2. **40 messages: moves E1's walk cannot make** (184 labels, 7.1%, unreachable whatever the gates say): reopen and
   point (111 labels, rVSS reads 35), an open after the last word (67 labels, rVSS reads 5).
3. **236 messages: weaker single decisions**, four out of five on a nominal (does this word continue it, start a
   relation in it, or belong below), 1.6 to 1.8 times as many errors as rVSS at every depth and for any number of
   closes. Neither rVSS's richer view nor a plain scorer explains it in a probe on E1c's kinds; the kinds and the
   amount of training remain.

An oracle that gives E1c every gate decision lifts grouping from 61.4% to 85.3% (rVSS 73.5%): closes alone +10.7
points, opens alone +7.5, the levels after a first close +2.8, the words with several closes or opens +4.9, the other
words +15.4, the word keys alone +5.8. The owner's hypotheses: H1 (cleanup or normalisation wrong in reading) refuted,
reading computes what training computes (median score difference 0.00009 on 15,895 decisions); H2 (an extra bundle in
reading) true of the star (cosine 0.885, 0.972 with the address cleaned up) but no gate reads it, so it cannot move a
boundary; H3 (several closes or opens at one word) partly, such words are the hardest for both readers and hold 27% of
E1c's excess, the simple words 47%. Codex Astra and Codex Sol, asked without our conclusion, each found cause 1 in the
code, named reopen and point, and left the rest unallocated, as we do.

**The first repair, measured** (section 9): `e1l-s1`, E1c plus one epoch on the repaired records, against the control
`e1c-cont-s1` (E1c plus one epoch on the old records), fresh f, greedy:

| Readout | E1c | Control | `e1l-s1` | rVSS |
| --- | ---: | ---: | ---: | ---: |
| words where a coordination opens inside a clause or relation, read right | 3 / 112 | 4 / 118 | 90 / 120 | 120 / 148 |
| class B messages grouped right | 1 / 153 | 1 / 153 | 50 / 153 | 73 / 153 |
| words where a coordination opens at the message level, read right | 162 / 169 | 169 / 175 | 174 / 189 | 191 / 204 |
| class C grouped right (of 1,211) | 724 | 751 | 787 | 875 |
| class D grouped right (of 1,033) | 833 | 840 | 836 | 910 |
| grouping, all messages | 1,558 (60.4%) | 1,592 (61.7%) | 1,673 (64.8%) | 1,898 (73.5%) |
| exact circuits (of the 2,592 decoded) | 52.1% | 53.2% | 55.8% | 67.1 / 72.3% |
| the label's coordinations found exactly (conjuncts and holder) | 35.9% | 37.0% | 57.8% | 66.6% |

Against the control: 81 more messages grouped right (3.1 points), 2.6 points of exact circuits. Coordination at the
message level keeps its count (174 right, 169 before) but its rate falls from 96.6% to 92.1% (rVSS 93.6%): some
coordinations that belong at the message level now open lower. On the dev split (2,443 training messages never trained on, greedy) the same run against the same control: grouping 55.5% against 53.0%, exact circuits 46.1% against 44.3%, the label's coordinations found exactly 56.1% against 40.5%, valid circuits 98.7% against 95.6%. Under teacher forcing on the repaired
records, where the record shows what the reader sees, the coordination moves inside a wire are right 0.76, 0.72 and
0.71 at 2-3, 4-7 and 8+ words from the opener (rVSS 0.83, 0.79, 0.88); the 0.95, 0.91, 0.85 of E1c on the old records
were the leak. Remaining gap to rVSS: 225 messages (classes A1 and A2 40, B 23, C 88, D 74).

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

E1c reads alone, greedy and with no branching inside a word (every decision takes its best option), and an oracle
overrides ONE class of decisions with the label's, as long as the reading is still on the label's path (same skeleton
so far); keys, close atoms, holder keys, claims and gathers stay the reader's (`rootcause/oracle_decode.py`,
`oracle_summary.py`). Figures are estimates over the 2,581 messages from 1,040 read with every oracle (the first 678
of the sample in file order, all read, plus a random 362 of the other 1,903, weighted); a recovered share has an
uncertainty of about 2 points. "Exact" = the circuit written equals the circuit the label's moves write.

| The oracle gives | Grouping | Exact | Decisions it changed per 100 messages |
| --- | ---: | ---: | ---: |
| nothing (the plain greedy reading) | 61.4% | 52.3% | 0 |
| **closes, the first decision at a word**: does the wire on top close before this word | +6.3 | +2.9 | 16 |
| **levels**: the later close decisions at a word (after one close, how far the closing goes) | +2.8 | +2.4 | 8 |
| **closes, all** (how many wires close at each word) | +10.7 | +6.3 | 29 |
| **opens, count**: does the word open a wire here (the type stays the reader's) | +4.4 | +0.8 | 7 |
| **opens, count and type** | +7.5 | +3.5 | 13 |
| closes and open counts together | +18.8 | +7.7 | 45 |
| **every gate** (closes, opens with type) | +23.8 (85.3%) | +11.5 (63.8%) | 58 |
| every gate, only at words where the label closes 2+ or opens 2+ wires | +4.9 | +3.4 | 17 |
| every gate, only at the other words | +15.4 | +6.5 | 30 |
| every gate, only at words where a coordination opens inside a clause or relation | +1.8 | +1.5 | 4 |
| every gate, everywhere else | +20.4 | +9.3 | 48 |
| the key of every placed word, no gate (random 362 only; base there 62.2% and 51.1%) | +5.8 | +5.5 | 8 |
| every gate and every word key (random 362 only) | +26.2 (88.4%) | +20.2 (71.3%) | 58 |

What the table says. (1) No single type of decision holds the gap: closes alone recover 10.7 points of grouping,
opens alone 7.5, both together 23.8: a failing message usually has a second wrong gate behind the first, of the other
type. (2) With every gate right E1c would group 85.3% of the messages, above rVSS's 73.5%; what remains is the 7.1%
of labels the walk cannot write, wrong claims, gathers and held-aside choices, and closes a wrong key forbids. (3) The
first close decision at a word is worth more than twice the level decisions that follow it (6.3 against 2.8). (4) The
words with several closes or opens are worth 4.9 points, the other words 15.4. (5) The word keys alone recover 5.8
points of grouping: a wrong key (a head keyed as a dependent, or the converse) fixes the boundary that follows.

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
of 256 key stars (its softmax is sharp: its largest attention weight is 0.71 on average in G1 and 0.80 in G2); so inside one memory evidence does not add up, it selects one of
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

| Evidence | Count |
| --- | --- |
| free running, words where a coordination opens inside a clause or relation, read right | E1c 3 of 111; rVSS 120 of 148 |
| the "stay" just before it (second decision at the word) wrong | E1c 81 of 87; rVSS 13 of 117 |
| teacher forcing, coordination moves right 2 to 7 words after the opener (training-style records) | E1c 0.946 and 0.910; rVSS 0.828 and 0.791: E1c looks better than rVSS exactly where it never reads right |
| context check, same model, the label's path, the wire's members the same in the record and in the reader (15,895 gate decisions of 450 messages) | right 15,707 with the record, 15,704 with the reader's context; median difference of the two scores 0.00009 |
| context check, members different (479 decisions, all while a conjunct waits) | right 468 with the record, 229 with the reader's context |
| ... of which the stay before the coordination (153) | right 149 with the record, 11 with the reader's context |
| ... of which other stays while a conjunct waits, as in a list without conjunction (86) | right 84 with the record, 49 with the reader's context |
| ... of which the open gate, label coordination (153) | right 150 with the record, 85 with the reader's context |
| teacher forcing, class B messages with every move right | 34 of 153 with the training records; free running 1 of 153 |
| the label's coordination-inside-a-wire words, all gates given by the oracle only at those words | grouping +1.8 points (about 46 messages), exact +1.5; the other class B messages have another error on the way |

(`rootcause/context_check.py`: the 450 messages are the 153 of class B and the first 297 others; the close gate and the
open gate are scored twice at every decision of the label's path, once from the training record through
`train.forward`, once from the reader's own state through `decode.Reader.ctx`.) The reader's own decisions are also
disturbed in the wires above a waiting conjunct (4.5% of the decisions with the same members have a score that differs
by more than 0.05), with almost no effect on which answer wins.

After the repair (`prep.py --live`, records v4, section 7) the same check finds no decision whose members differ and
no score that differs by more than 0.09 (200 messages, the class B ones first; median 0.00008).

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

**Is the gate short of information, or of a scorer that can use it?** (`rootcause/probe.py`.) A plain two-layer
network, a measuring instrument and not a design, was trained to take the close decision from E1c's own kinds, on the
close records of 15,000 training messages (235,585 decisions), and read on the 34,636 close decisions of fresh f under
teacher forcing:

| Reader of the close decision | Wrong | Label closes | Label stays | First decision at the word | Later ones |
| --- | ---: | ---: | ---: | ---: | ---: |
| E1c's own close gate | 2.39% | 3.54% | 1.90% | 1.95% | 3.94% |
| plain network on what the gate sees (kinds of the word, of the opener, previous member and last child of the wire on top, of its holder and the wire below, their keys, empty keys, types, distances, the next two words) | 2.99% | 4.38% | 2.39% | 2.55% | 4.49% |
| the same plus rVSS's view parts (kinds of the words -3..+4, three earlier members with keys, closes already made at this word, depth) | 2.95% | 4.64% | 2.22% | 2.50% | 4.48% |

The view parts add 0.04 points. The plain network, with 6% of the training messages, does not beat the gate. So this
probe supports neither "the gate lacks rVSS's view" nor "the gate's scorer wastes what it sees", on E1c's kinds. Both
readings sit on the same kinds, and what they leave open is the kinds themselves (E1's were first trained for keys with
the grouping given, rVSS's for every move from the start) and the amount of training. Two more facts point the same
way. The stack parts added in E1c carry almost nothing under teacher forcing: with G3 (holder and wire below)
switched off the close gate is right 97.58% (from 97.65%), with the vote numbers off 97.67%. And each extra epoch
has kept giving about a point (README). The measurement that would decide: the same probe fed with the held-out rVSS's
kinds of the same words; it was not run.

## 5. The owner's three hypotheses

**H1. "Vector cleanup or normalisation may be wrong in reading; this would make the stack and gate signals noisy."**
Verdict: **refuted as a fault of reading; a softness of the kinds is real, by design, in training and in reading alike.**

- Reading computes what training computes. On the label's path, wherever the wire's members are the same, the reader's
  close and open scores equal the training forward's: 15,895 gate decisions, median difference 0.00009, the same answer
  in all but 3 (15,707 right against 15,704). The only decisions where reading differs from training are the 479 with
  different members (cause 1), which is a difference of state, not of cleanup or normalisation.
- What is soft: a word's kind is not snapped to one of the 64 kind stars. The largest of its 64 probabilities is 0.16
  on average, never above 0.9, below 0.5 for 94% of words; the kind star (the mixture) has modulus 0.28 per dimension
  where a clean star has 1. A closed wire's kind is sharper (largest probability 0.35 on average; above 0.9 for 17%).
  A pair code (kind of the opener x kind of the word) is therefore a product of two mixtures, and its best key in the
  gate memory has cosine 0.15 with it. The memory still answers by one key most of the time (largest attention weight
  0.71 on average in G1, 0.80 in G2), because the similarity is multiplied by sqrt(D) and by a learned 25
  (`rootcause/tf_ablate.py`, first 160 messages).
- Making the cleanup hard or the vectors unit at reading time makes every decision worse (teacher forcing, 600
  fresh-f messages, `rootcause/tf_ablate.py`; base: close gate right 97.65%, open gate 99.07%, word key 96.67%,
  messages with every move right 59.2%). Every word's kind snapped to its nearest kind star: close 80.7%, open 80.7%,
  key 75.6%, messages 0.5%. Every closed wire's kind snapped: close 96.97%, the closed wire's place 91.1% (from
  99.45%), messages 27.0%. Kind stars brought to unit modulus: close 95.58%, key 88.1%, messages 22.8%. Gate memory
  queries brought to unit modulus: close 96.03%, messages 49.3%. The reader was trained on the soft mixtures and uses
  them: a kind here is a point among the 64 kind stars, not one of them. A sharper cleanup can only be judged by
  training with it, which was not done.
- rVSS computes its kinds the same way (same window, same soft cleanup, 64 kind stars), so this softness is not what
  separates the two readers.

**H2. "Reading may compose more by bundling than the star compile does; some drawing in reading may add an extra bundle
that hurts."** Verdict: **true of the reading's star, refuted as a cause of grouping errors.**

- The compile binds every member with its named key star. The reading binds it with the voted address, a
  phase-normalised sum of up to five drawings: one bundle more per member. The voted address has similarity 0.79 on
  average with the label's key star (above 0.5 for 83% of placements), and the reading's constellation has cosine 0.897
  with the compiled one under teacher forcing. That cosine is computed with the label's children, origins and receivers,
  so it says nothing about grouping (Astra's and Sol's remark).
- No decision of the reader reads the voted address or the constellation star. The key is read by cleanup (the nearest
  named key star), and from then on every context uses the decided key: the previous member's key star, the filled
  keys, the closed wire's kind (built with the named key stars of the decided keys, `decode.py` `do_close`). The decoder
  never builds the word-track constellation; it writes moves, and the circuit is replayed from them. So the extra
  bundle can cost a key at cleanup (word keys are right 97.9% under teacher forcing) and it lowers the star's cosine
  for the verifier and the embeddings; it cannot move a boundary.
- Numbers (teacher forcing, 600 fresh-f messages; base: close gate 97.65%, open gate 99.07%, word key 96.67%,
  per-wire cosine 0.885). The voted address cleaned up to its named key star before binding, as the compile does:
  cosine 0.972, every gate and key decision unchanged. One drawing removed from the vote: without the opener drawing
  word keys 71.5%, cosine 0.759; without the beacon 88.7%, 0.676; without the pair drawing 92.8%, 0.817; without the
  path 96.2%, 0.832; without the backward drawing 96.67% (it acts only in claims), 0.872. No drawing hurts: each one
  removed lowers the keys or the cosine. The gates move by at most 0.06 points in all five (they read the drawings only
  through the 56 vote numbers `gs`; with `gs` switched off the close gate is right 97.67%, the open gate 98.99%).

**H3. "Multiple opens or closes at one word may be discovered badly. Why does rVSS do better?"** Verdict: **partly:
such words are the hardest for both readers, but they are not where E1c loses to rVSS, and E1 lacks no mechanism for them.**

- Both readers find several closes the same way, one close per step on the same explicit stack. E1c continues a run of
  closes as safely as rVSS: a second close wrong 9 / 1,026 against 7 / 1,305, a third 17 / 632 against 21 / 819.
- Words with 2+ closes or 2+ opens are 6 to 7 times as dangerous as the others for both: first divergences 342 / 1,824
  = 18.8% (E1c) and 255 / 2,117 = 12.1% (rVSS), against 2.83% and 1.65% at the other words. E1c's handicap is smaller
  there (ratio 1.56) than at the simple words (1.71). Of E1c's excess of first divergences over rVSS, 27% is at such
  words, 47% at words with at most one close and one open, 20% at coordinations inside a wire, 6% at reopen and point.
- The one decision of a run of closes where E1c is far worse than rVSS is the stop after one close (94 / 1,895 against
  25 / 2,147): 81 of the 94 are cause 1; the rest is 13 / 1,808 against 12 / 2,030.
- The oracle (section 2): every gate given only at the words with 2+ closes or 2+ opens recovers 4.9 points of grouping (3.4 of exact
  circuits); given only at the other words, 15.4 (6.5); the level decisions alone (how far a run of closes goes)
  recover 2.8, the first close decision at a word 6.3.
- Why rVSS does better, in the order the counts support: it shows its decisions the same state in training and in
  reading (cause 1: 72 messages); it has reopen and point (35 messages); and on the ordinary decisions its view and its
  scorer read more of the state (cause 3: 236 messages; table in section 3).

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
| share of the gap the mismatch causes | "unmeasured" | measured: the same model, the same 153 stay decisions before a coordination inside a wire: right 149 with the training record, 11 with the reader's context (section 4); class B: 1 of 153 grouped right, rVSS 73 |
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
no decision whose members differ. Expected: the oracle at those words alone recovers 1.8 points of grouping; rVSS's rate on class B would be 72 messages (2.8 points). Result of the first run: the in-wire coordination words read right go from 4 of 118 (control) to 90 of 120, class B from 1 to 50 of 153, grouping +3.1 points, exact +2.6 (table in the bottom line).

**Fix 2. Let the walk write what the labels contain (repair).** (a) After the last word, the open gate is asked at the
message level even when nothing is held aside, so a coordination can open over the closed top wires (60 labels; the
training records already hold this decision, the decoder never asks it), and a wire that may still receive something is
not closed by force (7 labels). (b) Reopen and point, rVSS's two remaining moves (111 labels; rVSS reads 35 of them). Part (a) is built
(`decode.py --end-open`) and measured: no reading of `e1c-s1` changes, because at the message level the open gate sees
no members and cannot tell that there are top wires to gather; it needs the message level described like a wire.
What to measure: the labels the walk can write (now 2,397 of 2,581; `rootcause/support.py`), and grouping on classes A1
and A2 (now 0).

**Fix 3. A gate that adds up the evidence (a proposal: it changes the book's gate).** The 236 messages of cause 3 need better single decisions at nominal boundaries. Three candidates, none decided by the
measurements of this page:

- **Variant (a): give the gate rVSS's view parts.** The probe does not support it (0.04 points on the close decision).
- **Variant (b): close, open and place competing in one softmax over whole moves** (Sol's proposal, rVSS's form). The
  oracle shows why it could matter: closes and opens fail together (10.7 + 7.5 points apart, 23.8 together), and the
  word keys decide boundaries (5.8 points), so three decisions scored apart are one decision in fact. It replaces the
  book's separate gates by one vote; it must list every legal move (E1c's `--joint` did not, and read worse).
- **The kinds.** If rVSS's kinds fed to the probe read the close decision clearly better than E1c's, the cheapest fix is
  to train E1's kinds on every decision from the start (or to start from rVSS's kind stars; the two readers have the
  same kind mechanism), with no change to the gates.

Order proposed: the probe with rVSS's kinds first (hours, no GPU), then (b) on the repaired records with matched
training, then (a) only if the probe on better kinds shows the view parts adding something.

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

Data (git-ignored): `$SOP_NLU_LOCAL_DATA/brainvss/rootcause/` (`diverge.json`, `gates.json`, `fine.json`, `classes.json`,
`support.json`, `context-check-e1c.json`, `oracle.json`, `tf-ablate.json`, `probe.json`, the readings of every oracle).

```sh
R=$SOP_NLU_LOCAL_DATA/brainvss/rootcause; G=$SOP_NLU_LOCAL_DATA/brainvss/b1/fresh-f.jsonl; PY=/home/salboaie/nlp-venv/bin/python; S=strategies/brainvss/e1
node $S/derive-circuits.mjs $SOP_NLU_LOCAL_DATA/brainvss/b3/rvss-nf.jsonl $G $R/rvss-nf.moves.jsonl $R/rvss-nf.outs.jsonl
E=$SOP_NLU_LOCAL_DATA/brainvss/e1/decode/e1c-s1-fresh-f-b8n-decoded.jsonl
$PY $S/rootcause/diverge.py $G $R/diverge.json e1c_raw=$E rvss=$R/rvss-nf.moves.jsonl
$PY $S/rootcause/gates.py $G $R/gates.json e1c=$E rvss=$R/rvss-nf.moves.jsonl
$PY $S/rootcause/fine.py $G $R/fine.json e1c=$E rvss=$R/rvss-nf.moves.jsonl
$PY $S/rootcause/support.py $G $R/support.json $R/diverge.e1c_raw.rows.jsonl $E
$PY $S/rootcause/context_check.py $SOP_NLU_LOCAL_DATA/brainvss/e1/runs/e1c-s1 $R/context-check-e1c.json --kw-first --limit 450
$PY $S/rootcause/tf_ablate.py $SOP_NLU_LOCAL_DATA/brainvss/e1/runs/e1c-s1 $R/tf-ablate.json --limit 1000
$PY $S/rootcause/probe.py $SOP_NLU_LOCAL_DATA/brainvss/e1/runs/e1c-s1 $R/probe.json
```

## 9. Handover (2026-11-30, night): what landed, what to run next

**Short names.** `v3` = the records all E1c runs were trained on (`$SOP_NLU_LOCAL_DATA/brainvss/e1/v3/`); `v4` = the live
records (`prep.py --live`, `$SOP_NLU_LOCAL_DATA/brainvss/e1/v4/`); `e1l-s1` = `e1c-s1` plus one epoch on v4 ("l" for live);
`e1c-cont-s1` = `e1c-s1` plus one epoch on v3, the control (trained by `rootcause-opus/night.sh` with the same
arguments); `b1` = greedy decode (beam 1, branching 3 nats inside a word); `b1eo` = the same with `--end-open`.

**State of each change.**

| Change | Flag (default) | Commit | Records, runs | State |
| --- | --- | --- | --- | --- |
| contexts from the live state, one function for records and reader | `prep.py --live` (off); `context.py` `live_members` is always used by `decode.py` `members()` (same output as before) | 0f55c06 (and 5652acd for the lines in `model.py`, `train.py`, `decode.py`) | records v4: fresh f 2,581 messages, 515 context wires; train 241,893 messages, 74,440 context wires. Run `e1l-s1` | landed and measured: `e1l-s1` against `e1c-cont-s1` on fresh f (greedy): in-wire coordination words 90 / 120 against 4 / 118, class B 50 against 1 of 153, grouping 64.8% against 61.7%, exact 55.8% against 53.2%. Records v4 and `e1l-s1` are the base to build on |
| the open gate asked at the message level after the last word | `decode.py --end-open` (off) | 3efd058 | no training needed (the records already hold the decision); decodes `rootcause/decode/*-b1eo-*` | landed; measured on `e1c-s1` (fresh f, greedy): not one of the 2,592 readings changes. The move is now reachable, but the open gate never chooses it: at the message level its context has no members (the message level has no rows), so it cannot see the top wires it would gather. The gate needs the message level described like a wire (its closed top wires as members); rVSS sees their number and the last closed wire and still groups only 5 of the 67 right |
| reopen and point | not built | | | to do |
| variant (a), the gates with rVSS's view parts | not built | | | to do |
| variant (b), close, open and place in one softmax | not built (E1c step 2, `--joint`, is an earlier partial form that read worse: README) | | | to do |

How the live records work: `model.resolve` reads a wire's members from rows. Where the members as they stand are a
prefix of the wire's final rows, nothing changes. Where they are not (74,440 states of the training set), `prep.py`
writes a **context wire**: an extra wire of depth 0 whose rows are those members with the keys they hold then; the
record's new column `C_CX` (and `C_H`, `C_A` for the holder and the wire below) points to it. Context wires have no
star: weight 0 in the cosine, left out of the mean cosine, skipped by the kind track. Old records (24 columns) and old
runs are read exactly as before.

**What the next agent must run, in this order.**

First, side by side (one needs the GPU, the other only the CPU):

- **A matched-budget run** (the main cause not yet tested: the amount of training). E1 has had 5 epochs in all and one
  single epoch with its stack parts; the held-out rVSS had 8 epochs (`../b3/heldout.sh`: 2 epochs from scratch, then one
  epoch per stage at lr 0.005; teacher forcing only: the roll-in data of rVSS's dag12 stage was left out of the held-out
  run, so roll-in is not part of the match). Run: E1 with the stack parts on the live records (v4), continued from
  `e1l-s1` one epoch at a time to 8 epochs with the stack parts (`rootcause/night.sh train <run> --init <previous run>`
  needs its `--init` made a parameter), each epoch decoded greedy on the dev split (`night.sh decode <run> dev b1`) and
  the last one on fresh f. Readouts: dev grouping and exact per epoch, and the class table on fresh f at the end. Every
  extra epoch has given about a point so far (README), and with G3 switched off the close gate loses 0.07 points: the
  stack parts are barely trained. Roll-in (training on the reader's own states) can be added after, as a separate step;
  E1 has none, and its teacher-forced and free-running results were within a point before the records were repaired.
- **The probe with rVSS's kinds** (item 0 below).

Then:

0. **The probe with rVSS's kinds** (hours, CPU): `rootcause/probe.py` with the kind posteriors of the held-out rVSS
   (`$SOP_NLU_LOCAL_DATA/brainvss/b3/runs/heldout-e8`, same kind mechanism, `strategies/rvss/model/net.py` `kinds`) in place of
   E1c's. If the close decision then reads clearly better than 2.99% wrong, the kinds are the limit, and the first
   experiment is E1 trained with its kinds free from the start on every decision (or started from rVSS's kind stars).
1. **Reopen and point** (class A1: 111 fresh-f labels, rVSS groups 35 right; E1 0). rVSS's form (`core.State.apply`,
   `closed_reachable`, `point_cands`, `net.py` choice stars) is the reference: reopen is a move that takes a chain of
   closed wires back onto the stack; point adds a reference key to the wire on top. For E1 this needs: a gate option
   (reopen before the word; point right after an open), a choice among the candidate wires (the route book placing the
   incoming word in each candidate, or the gather gate's form), their records in `prep.py` (today `ev(op, [-1])`: always
   counted wrong), and the two moves in `decode.py`. Keep the 7 labels of class A2 that need a forced close relaxed for later.
2. **Variant (a): the gates with rVSS's view parts**, on v4, one epoch from `e1l-s1`, against a control with the same
   extra epoch. The probe gives it little chance (the parts add 0.04 points on the close decision); run it after (b)
   unless step 0 changes the picture. The parts, by what the probe measured (on E1c's kinds and the close decisions of fresh f under teacher forcing, E1c's gate is wrong 2.39%, a plain two-layer network on the same information 2.99% (trained on 15,000 messages), the same plus rVSS's view parts 2.95%: the view parts add 0.04 points, and the scorer is not shown to waste information; the kinds and the amount of training remain as candidates (section 4, cause 3)): the kinds of the words -3..+4 around the word;
   the last three members of the wire before the previous one, with their keys; how many wires were already closed at
   this word; the depth (1, 2, 3+). `rootcause/probe.py` holds their exact definition from the records (`feats`, block
   "extras"). They must be built by one function for `prep.py` and `decode.py` (as `context.py`), and
   `rootcause/context_check.py` must then show equal scores on the label's path.
3. **Variant (b): close, open and place in one softmax**, on v4, matched training. Every legal move of the word must be
   in it (rVSS: 45 labels in one softmax); the earlier `--joint` listed only some alternatives and its scores had no
   common scale (README, E1c step 2). Keep the per-gate cross-entropy beside it in a first run.

**The probe (information or scorer).** on E1c's kinds and the close decisions of fresh f under teacher forcing, E1c's gate is wrong 2.39%, a plain two-layer network on the same information 2.99% (trained on 15,000 messages), the same plus rVSS's view parts 2.95%: the view parts add 0.04 points, and the scorer is not shown to waste information; the kinds and the amount of training remain as candidates (section 4, cause 3)

**Readouts to use** (all on fresh f, greedy `b1`, the same `decode.py` for every run compared; `rootcause/night.sh classes`):

| Readout | E1c now | Target (rVSS) |
| --- | --- | --- |
| words where a coordination opens inside a clause or relation, read right | 3 / 112 (greedy) | 120 / 148 |
| class B messages grouped right | 1 / 153 | 73 / 153 |
| words where a coordination opens at the message level, read right (must not fall) | 162 / 169 (greedy) | 191 / 204 |
| classes A1, A2 grouped right | 0 / 111, 0 / 67 | 35, 5 |
| classes C and D grouped right | 724 / 1,211 and 833 / 1,033 (greedy) | 875 and 910 |
| grouping (whole skeleton) and exact circuit, all messages | 60.4% and 52.1% (greedy) | 73.5% and 67.1 / 72.3% |
| `rootcause/context_check.py --data <records>`: decisions whose members differ; largest score difference | v3: 479 of 16,374; v4: 0, 0.084 | 0 |
| `rootcause/support.py`: labels the walk can write | 2,397 / 2,581 | 2,581 |

**Pitfalls.**

- Teacher-forcing numbers of the v3 records are inflated exactly where the reader fails (coordination moves 0.95
  against 3 / 111 read): never accept a gate change on teacher forcing alone; decode. With v4 records teacher forcing
  and reading see the same state, so their numbers can be compared again.
- A run trained on v3 must be evaluated under teacher forcing on v3, a run trained on v4 on v4 (`--eval`); free-running
  decodes do not depend on the records.
- Any new gate input needs both builders (records and reader). Check them with `context_check.py` before training:
  this defect was exactly two builders that disagreed.
- `decode.py` is shared and changes often (`--branch-atoms`, `--relax-head`, `--end-open`): compare runs decoded by the
  same commit; `rootcause-opus/night.sh` and `rootcause/night.sh decode` both use the working tree's `decode.py`.
- The GPU queue (`tools/gpu-run.sh`) is not first come first served among waiting jobs; a job can wait more than an hour.
- `first divergence` counts are conditional on the reader having reached the word; a fix of an early class exposes later
  ones. Use the class table and whole-message grouping for gains, the first-divergence tables for where to look.
- The oracle runs (section 2) are greedy with branching 0 (pure per-decision); `b1` branches inside a word within 3
  nats. Their bases differ by about half a point.
- 267 of E1c's first grouping divergences come after one of its own wrong word keys, and the declared constraints then
  forbid some closes; `decode.py --relax-head` (rootcause-opus) addresses one form of it. A gate change can look worse
  than it is when a key error blocks the close it wanted.
